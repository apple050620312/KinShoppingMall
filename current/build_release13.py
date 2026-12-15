#!/usr/bin/env python3
"""Build from 1.2 with the same package ID and existing private key.
V1 via jarsigner; align STORED entries before producing and verifying Android V2.
"""
from pathlib import Path
import argparse, copy, hashlib, os, struct, subprocess, tempfile, zipfile
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.serialization import pkcs12
P=lambda n:struct.pack('<I',n)
Q=lambda n:struct.pack('<Q',n)
LP=lambda b:P(len(b))+b
MAGIC=b'APK Sig Block 42'; ALG=0x0103; V2=0x7109871a
OLD_PACKAGE='local.kin.shoppingmall.a11v1'; PACKAGE='local.kin.shoppingmall.a11v1'
OLD_VERSION='208.4077-offline-v1.2.0'; VERSION='208.4077-offline-v1.3.0'; VERSION_CODE=4096

def locate(b):
    e=b.rfind(b'PK\x05\x06',max(0,len(b)-65557));assert e>=0 and e+22+struct.unpack_from('<H',b,e+20)[0]==len(b)
    c=struct.unpack_from('<I',b,e+16)[0];size=struct.unpack_from('<I',b,e+12)[0];assert c+size==e and b[c:c+4]==b'PK\x01\x02';return c,e

def cdpatch(eocd,offset):
    a=bytearray(eocd);struct.pack_into('<I',a,16,offset);return bytes(a)

def digest(parts):
    pieces=[]
    for part in parts:
        for i in range(0,len(part),1048576):
            ch=part[i:i+1048576];pieces.append(hashlib.sha256(b'\xa5'+P(len(ch))+ch).digest())
    return hashlib.sha256(b'\x5a'+P(len(pieces))+b''.join(pieces)).digest()

def getlp(b,i=0):
    n=struct.unpack_from('<I',b,i)[0];end=i+4+n;assert end<=len(b);return b[i+4:end],end

def sequence(b):
    i=0
    while i<len(b):
        v,i=getlp(b,i);yield v
    assert i==len(b)

def signv2(b,key,cert):
    c,e=locate(b);assert b[c-16:c]!=MAGIC
    dg=digest((b[:c],b[c:e],b[e:]));der=cert.public_bytes(serialization.Encoding.DER);pub=key.public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)
    signed=LP(LP(P(ALG)+LP(dg)))+LP(LP(der))+LP(b'')
    sig=key.sign(signed,padding.PKCS1v15(),hashes.SHA256());signer=LP(signed)+LP(LP(P(ALG)+LP(sig)))+LP(pub)
    value=LP(LP(signer));pair=Q(4+len(value))+P(V2)+value;size=len(pair)+24;block=Q(size)+pair+Q(size)+MAGIC
    return b[:c]+block+b[c:e]+cdpatch(b[e:],c+len(block))

def verifyv2(b):
    c,e=locate(b);assert b[c-16:c]==MAGIC
    size=struct.unpack_from('<Q',b,c-24)[0];start=c-size-8;assert struct.unpack_from('<Q',b,start)[0]==size
    pos=start+8;v=None
    while pos<c-24:
        n=struct.unpack_from('<Q',b,pos)[0];assert n>=4 and pos+8+n<=c-24;id=struct.unpack_from('<I',b,pos+8)[0]
        if id==V2:v=b[pos+12:pos+8+n]
        pos+=8+n
    assert pos==c-24 and v is not None
    signers,end=getlp(v);assert end==len(v);signer,=sequence(signers)
    signed,i=getlp(signer);sigs,i=getlp(signer,i);pub,i=getlp(signer,i);assert i==len(signer)
    dgs,j=getlp(signed);certs,j=getlp(signed,j);attrs,j=getlp(signed,j);assert j==len(signed)
    drec,=sequence(dgs);srec,=sequence(sigs);alg=struct.unpack_from('<I',drec)[0];assert alg==struct.unpack_from('<I',srec)[0]==ALG
    dg,k=getlp(drec,4);assert k==len(drec);sig,k=getlp(srec,4);assert k==len(srec)
    der,=sequence(certs);cert=x509.load_der_x509_certificate(der);key=cert.public_key();assert key.public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)==pub
    key.verify(sig,signed,padding.PKCS1v15(),hashes.SHA256());assert dg==digest((b[:start],b[c:e],cdpatch(b[e:],start)))
    return cert.fingerprint(hashes.SHA256()).hex()

def manifest(b):
    a=bytearray(b);assert struct.unpack_from('<I',a,1272)[0]==4095
    for before,after in [(OLD_PACKAGE,PACKAGE),(OLD_VERSION,VERSION)]:
        x,y=before.encode('utf-16le'),after.encode('utf-16le');assert len(x)==len(y) and a.count(x)==1;a=a.replace(x,y,1)
    struct.pack_into('<I',a,1272,VERSION_CODE);return bytes(a)

def copyzip(src,dst,patch=None,strip=False):
    with zipfile.ZipFile(src) as r,zipfile.ZipFile(dst,'w',allowZip64=False,compresslevel=6) as w:
        assert len(r.namelist())==len(set(r.namelist()))
        for info in r.infolist():
            if strip and info.filename.upper().startswith('META-INF/'):continue
            v=r.read(info);new=copy.copy(info);new.extra=b'';new.flag_bits=0
            if patch and info.filename in patch:v=patch[info.filename]
            if new.compress_type==zipfile.ZIP_STORED:
                pos=w.fp.tell()+30+len(new.filename.encode('utf-8'));pad=(-pos)%4
                if pad:new.extra=struct.pack('<HH',0xcafe,pad)+b'\0'*pad
            w.writestr(new,v)

def main():
    p=argparse.ArgumentParser();p.add_argument('base',type=Path);p.add_argument('js',type=Path);p.add_argument('key',type=Path);p.add_argument('out',type=Path);p.add_argument('--password-file',type=Path,required=True);a=p.parse_args()
    password=a.password_file.read_text().strip();key,cert,_=pkcs12.load_key_and_certificates(a.key.read_bytes(),password.encode());assert key and cert
    assert verifyv2(a.base.read_bytes())==cert.fingerprint(hashes.SHA256()).hex(),"Signing key does not match 1.2"
    with zipfile.ZipFile(a.base) as z:
        assert z.testzip() is None;js=a.js.read_bytes();assert b'kinMigrationSeed' not in js and b'Kin11Core' in js and b'KinBeta1' in js and b'KinBeta2' in js and b'b3World' in js and b'KinRelease1' in js and b'firstGiftDefinition11' in js and b'KinAuto13' in js and b'KinSpeed12' not in js
        patch={'AndroidManifest.xml':manifest(z.read('AndroidManifest.xml')),'assets/game/offline.js':js}
    with tempfile.TemporaryDirectory() as d:
        unsigned=Path(d)/'unsigned.apk';aligned=Path(d)/'aligned.apk';copyzip(a.base,unsigned,patch,True)
        # jarsigner's V1 digest is over entry bytes, so alignment/repacking is safe before V2.
        subprocess.run(['jarsigner','-keystore',str(a.key),'-storetype','PKCS12','-storepass',password,'-sigalg','SHA256withRSA','-digestalg','SHA-256',str(unsigned),'kin11'],check=True)
        copyzip(unsigned,aligned)
        a.out.write_bytes(signv2(aligned.read_bytes(),key,cert))
    fp=verifyv2(a.out.read_bytes());assert fp==cert.fingerprint(hashes.SHA256()).hex()
    with zipfile.ZipFile(a.out) as z,zipfile.ZipFile(a.base) as old:
        assert z.testzip() is None
        before={n for n in old.namelist() if not n.upper().startswith('META-INF/')};after={n for n in z.namelist() if not n.upper().startswith('META-INF/')};assert before==after
        changed={n for n in before if z.read(n)!=old.read(n)};assert changed==set(patch),changed
        with a.out.open('rb') as f:
            for info in z.infolist():
                if info.compress_type!=zipfile.ZIP_STORED:continue
                f.seek(info.header_offset+26);nl,xl=struct.unpack('<HH',f.read(4));assert (info.header_offset+30+nl+xl)%4==0,info.filename
    subprocess.run(['jarsigner','-verify',str(a.out)],check=True)
    print('Verified V1/V2 content digest and certificate, ZIP CRC and 4-byte alignment, only manifest and offline JS changed')
    print('Package',PACKAGE,'version',VERSION_CODE,VERSION,'certificate SHA256',fp)
    print('APK SHA256',hashlib.sha256(a.out.read_bytes()).hexdigest())
if __name__=='__main__':main()
