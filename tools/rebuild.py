#!/usr/bin/env python3
"""Rebuild 1.3 from its exact 1.2 base and original private key. No prior chat/files needed."""
from pathlib import Path
import argparse,subprocess,sys,tempfile,shutil,zipfile,hashlib,os
from apk_history import ROOT,restore
from verify_bundle import verify
FINGERPRINT='bc229cb5ffaab1d23a9530027d2bce5e2606df3ffd2cc7e1ed6fb0c05e3b81a5'

def run(args,cwd=None):subprocess.run([str(x) for x in args],cwd=cwd,check=True)
def tests(work,save):
    run(['node',work/'test_core10.js',save]);run(['node',work/'test_codec_release1.js']);run(['node',work/'test_release13.js',save,work/'engine']);run(['node',work/'test_auto13.js',save,work/'engine'])
    packed=work/'synthetic_large_fixture.json';run(['node',work/'save_tool.js','test-fixture',save,packed]);run([sys.executable,work/'test_dex_release1.py',work/'classes.dex','KinShoppingMall_Beta2_D90_1797277000000_12345678.json',packed]);print('PASS current regression suites')
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--output',type=Path,required=True,help='new output APK path');p.add_argument('--tests',action='store_true');p.add_argument('--skip-manifest',action='store_true',help='for intentional source edits only');a=p.parse_args();out=a.output.resolve()
    if out.exists():raise FileExistsError('Choose a new output APK path')
    if out.is_relative_to(ROOT):raise ValueError('Output must be outside the archive directory')
    if not a.skip_manifest:verify()
    out.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='kin-rebuild-') as td:
        work=Path(td)/'current';shutil.copytree(ROOT/'current',work);beta3=Path(td)/'Beta3.apk';beta3.write_bytes(restore('Beta3'));base=Path(td)/'release1.apk';base.write_bytes(restore('1.0'));base11=Path(td)/'release11.apk';base11.write_bytes(restore('1.1'));base12=Path(td)/'release12.apk';base12.write_bytes(restore('1.2'));b1=Path(td)/'Beta1.apk';b1.write_bytes(restore('Beta1'))
        native=Path(td)/'native.dex';run([sys.executable,work/'build_dex_beta2.py',b1,native]);assert native.read_bytes()==(work/'classes.dex').read_bytes(),'Native DEX differs from archived source output';print('PASS native DEX reproduction byte-for-byte')
        oldjs=work/'assembled1.js';run([sys.executable,work/'assemble_release1.py',beta3,oldjs]);assert oldjs.read_bytes()==(work/'offline_release1.js').read_bytes();
        with zipfile.ZipFile(base) as prev:assert prev.read('assets/game/offline.js')==oldjs.read_bytes()
        js11=work/'assembled11.js';run([sys.executable,work/'assemble_release11.py',base,js11]);assert js11.read_bytes()==(work/'offline_release11.js').read_bytes();
        with zipfile.ZipFile(base11) as prev:assert prev.read('assets/game/offline.js')==js11.read_bytes()
        js12=work/'assembled12.js';run([sys.executable,work/'assemble_release12.py',base11,js12]);assert js12.read_bytes()==(work/'offline_release12.js').read_bytes()
        with zipfile.ZipFile(base12) as prev:assert prev.read('assets/game/offline.js')==js12.read_bytes()
        js=work/'assembled13.js';run([sys.executable,work/'assemble_release13.py',base12,js]);assert js.read_bytes()==(work/'offline_release13.js').read_bytes();print('PASS game JS reproduction byte-for-byte (1.0 through 1.3)')
        with zipfile.ZipFile(base) as z:assert z.read('classes.dex')==native.read_bytes()
        sys.path.insert(0,str(work));from build_release13 import verifyv2
        key=ROOT/'signing/kin11.p12';pw=ROOT/'signing/signing_password.txt';built=Path(td)/'rebuilt.apk'
        run([sys.executable,work/'build_release13.py',base12,js,key,built,'--password-file',pw]);assert verifyv2(built.read_bytes())==FINGERPRINT
        ref=ROOT/'apks/KinShoppingMall_1.3.apk'
        with zipfile.ZipFile(built) as z,zipfile.ZipFile(ref) as r:
            names=lambda x:{n for n in x.namelist() if not n.upper().startswith('META-INF/')}
            assert names(z)==names(r) and all(z.read(n)==r.read(n) for n in names(z))
        print('PASS all non-signature APK entries and signing certificate identical to original release')
        if a.tests:tests(work,ROOT/'personal_history/KinShoppingMall_1.3_Import_Day90.json')
        shutil.copyfile(built,out)
    print('PASS independent rebuild:',out,'SHA256',hashlib.sha256(out.read_bytes()).hexdigest())
if __name__=='__main__':main()
