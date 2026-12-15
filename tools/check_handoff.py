#!/usr/bin/env python3
"""Strict fresh-extraction checks, with no signing key/password output."""
import argparse
import hashlib
import json
import sys
import zipfile
from pathlib import Path
from apk_history import ROOT, catalog, restore
from verify_bundle import verify


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--history', action='store_true', help='Reconstruct and verify every archived APK')
    a = p.parse_args()
    n = verify()
    expected = {line.split('  ', 1)[1] for line in (ROOT/'MANIFEST.sha256').read_text(encoding='utf-8').splitlines() if line}
    actual = {x.relative_to(ROOT).as_posix() for x in ROOT.rglob('*') if x.is_file() and not set(x.relative_to(ROOT).parts).intersection({'.git', '__pycache__'})} - {'MANIFEST.sha256'}
    if expected != actual:
        raise SystemExit(f'Unexpected/missing archived files: {sorted(actual-expected)} / {sorted(expected-actual)}')
    state = json.loads((ROOT/'PROJECT_STATE.json').read_text(encoding='utf-8'))
    apk = ROOT/state['latest_apk']
    assert hashlib.sha256(apk.read_bytes()).hexdigest() == state['latest_apk_sha256']
    fixture = ROOT/state['historical_test_save']
    assert hashlib.sha256(fixture.read_bytes()).hexdigest() == state['historical_test_save_sha256']
    with zipfile.ZipFile(apk) as z:
        assert z.testzip() is None
        pairs = {'assets/game/offline.js': state['source'], 'assets/game/offline.html': 'current/offline.html', 'AndroidManifest.xml': 'current/AndroidManifest.xml', 'classes.dex': 'current/classes.dex', 'assets/game/resource/test/total_config.json': 'current/engine/total_config.json'}
        for f in (ROOT/'current/engine').glob('*.js'):
            pairs['assets/game/js/'+f.name] = f.relative_to(ROOT).as_posix()
        for member, rel in pairs.items():
            assert z.read(member) == (ROOT/rel).read_bytes(), rel
        js = z.read('assets/game/offline.js')
        assert b'KinSpeed12' not in js and b'KinAuto13' in js and b'kinMigrationSeed' not in js
    print(f'PASS manifest coverage ({n} files), released APK CRC/hash, historical fixture, and {len(pairs)} exact source/engine/DEX entries')
    if a.history:
        for version in catalog()['versions']:
            restore(version)
            print('PASS exact archived APK:', version)
    print('PASS private handoff baseline. Run tools/rebuild.py --tests for signing and behavior verification.')

if __name__ == '__main__':
    main()
