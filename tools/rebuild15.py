#!/usr/bin/env python3
"""Independently rebuild and compare the archived 1.5 release."""
from pathlib import Path
import argparse
import hashlib
import shutil
import subprocess
import sys
import tempfile
import zipfile

from apk_history import ROOT, restore
from verify_bundle import verify

REFERENCE_HASH = 'ed11594f7bea850a528d7fd1a4734dde35709c5951699422f8adc1369af54c4e'
CERT_HASH = 'bc229cb5ffaab1d23a9530027d2bce5e2606df3ffd2cc7e1ed6fb0c05e3b81a5'


def run(args):
    subprocess.run([str(x) for x in args], check=True)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--output', type=Path, required=True)
    p.add_argument('--tests', action='store_true')
    args = p.parse_args()
    output = args.output.resolve()
    assert not output.exists() and not output.is_relative_to(ROOT), 'Choose a new output outside the archive'
    verify()
    reference = ROOT / 'apks/KinShoppingMall_1.5.apk'
    assert hashlib.sha256(reference.read_bytes()).hexdigest() == REFERENCE_HASH
    with tempfile.TemporaryDirectory(prefix='kin-rebuild15-') as temp:
        temp = Path(temp)
        work = temp / 'current'
        shutil.copytree(ROOT / 'current', work, ignore=shutil.ignore_patterns('__pycache__'))
        base = temp / 'release14.apk'
        base.write_bytes(restore('1.4'))
        beta1 = temp / 'Beta1.apk'
        beta1.write_bytes(restore('Beta1'))
        native = temp / 'native.dex'
        run([sys.executable, work / 'build_dex_beta2.py', beta1, native])
        assert native.read_bytes() == (work / 'classes.dex').read_bytes()
        assembled = temp / 'assembled15.js'
        run([sys.executable, work / 'assemble_release15.py', base, assembled])
        assert assembled.read_bytes() == (work / 'offline_release15.js').read_bytes()
        built = temp / 'rebuilt.apk'
        run([sys.executable, work / 'build_release15.py', base, assembled, ROOT / 'signing/kin11.p12',
             built, '--password-file', ROOT / 'signing/signing_password.txt'])
        sys.path.insert(0, str(work))
        from build_release13 import verifyv2
        assert verifyv2(built.read_bytes()) == verifyv2(reference.read_bytes()) == CERT_HASH
        with zipfile.ZipFile(built) as a, zipfile.ZipFile(reference) as b:
            names = lambda z: {n for n in z.namelist() if not n.upper().startswith('META-INF/')}
            assert names(a) == names(b) and all(a.read(n) == b.read(n) for n in names(a))
        print('PASS 1.5 assembled JS, native DEX, certificate and all non-signature entries match release', flush=True)
        if args.tests:
            run([sys.executable, ROOT / 'tools/test_release15.py'])
        output.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(built, output)
    print('PASS independent 1.5 rebuild:', output, 'SHA256', hashlib.sha256(output.read_bytes()).hexdigest(), flush=True)


if __name__ == '__main__':
    main()
