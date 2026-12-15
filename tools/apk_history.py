#!/usr/bin/env python3
"""Exact binary APK archival deltas; standard library only. No external dependencies.
Copy ranges reference the exact archived current APK, not an extracted or rebuilt APK.
"""
from pathlib import Path
import argparse,hashlib,struct,zipfile,io,json
MAGIC=b'KINAPKDELTA1\n'
ROOT=Path(__file__).resolve().parent.parent

def sha(b):return hashlib.sha256(b).digest()
def payloads(b):
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        assert len(z.namelist())==len(set(z.namelist()))
        out={}
        for x in z.infolist():
            p=x.header_offset;assert b[p:p+4]==b'PK\x03\x04'
            n,e=struct.unpack_from('<HH',b,p+26);p+=30+n+e
            assert p+x.compress_size<=len(b)
            out[x.filename]=(p,x.compress_size)
        return out

def create(base,target):
    bp,tp=payloads(base),payloads(target);out=bytearray(MAGIC+sha(base)+sha(target)+struct.pack('<Q',len(target)));pos=0
    def literal(a,b):
        if b>a:out.extend(b'L'+struct.pack('<Q',b-a)+target[a:b])
    for name,(p,n) in sorted(tp.items(),key=lambda i:i[1]):
        if n<64 or name not in bp:continue
        q,m=bp[name]
        if n==m and target[p:p+n]==base[q:q+m]:
            assert p>=pos;literal(pos,p);out.extend(b'C'+struct.pack('<QQ',q,n));pos=p+n
    literal(pos,len(target));out.extend(b'E');return bytes(out)

def recover(base,delta):
    f=io.BytesIO(delta)
    def read(n):
        b=f.read(n)
        if len(b)!=n:raise ValueError('Truncated delta')
        return b
    if read(len(MAGIC))!=MAGIC or read(32)!=sha(base):raise ValueError('Wrong exact base APK')
    expected=read(32);size=struct.unpack('<Q',read(8))[0]
    if size>512*1024*1024:raise ValueError('Unexpected target size')
    out=bytearray()
    while True:
        op=read(1)
        if op==b'E':break
        if op==b'L':
            n=struct.unpack('<Q',read(8))[0]
            if n>size-len(out):raise ValueError('Literal exceeds size')
            out.extend(read(n))
        elif op==b'C':
            p,n=struct.unpack('<QQ',read(16))
            if p+n>len(base) or n>size-len(out):raise ValueError('Invalid copy range')
            out.extend(base[p:p+n])
        else:raise ValueError('Unknown delta opcode')
    if f.read(1) or len(out)!=size or sha(out)!=expected:raise ValueError('Recovered file hash mismatch')
    return bytes(out)

def catalog(root=ROOT):return json.loads((root/'history/apk_catalog.json').read_text(encoding='utf-8'))
def restore(version,root=ROOT):
    c=catalog(root);r=c['versions'][version];base=(root/c['base']).read_bytes()
    if 'delta' in r:b=recover(base,(root/r['delta']).read_bytes())
    else:b=(root/r['file']).read_bytes()
    if len(b)!=r['bytes'] or sha(b).hex()!=r['sha256']:raise ValueError('Catalog mismatch '+version)
    return b

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--all',action='store_true');p.add_argument('--only',choices=catalog()['versions']);p.add_argument('--output',type=Path,default=Path('restored_apks'));p.add_argument('--verify-only',action='store_true');a=p.parse_args()
    if not (a.all or a.only or a.verify_only):p.error('Use --all, --only VERSION, or --verify-only')
    c=catalog();versions=[a.only] if a.only else list(c['versions']);a.output.mkdir(parents=True,exist_ok=True) if not a.verify_only else None
    for k in versions:
        b=restore(k);r=c['versions'][k];print('PASS',k,len(b),sha(b).hex())
        if not a.verify_only:
            out=a.output/Path(r['filename']).name
            if out.exists() and out.read_bytes()!=b:raise FileExistsError(out)
            if not out.exists():out.write_bytes(b)
if __name__=='__main__':main()
