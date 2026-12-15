#!/usr/bin/env python3
"""Run the archived 1.3 suites on disposable copies without building/signing an APK."""
from pathlib import Path
import shutil
import tempfile
from apk_history import ROOT
from rebuild import tests

if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='kin-tests-') as td:
        work = Path(td) / 'current'
        shutil.copytree(ROOT / 'current', work, ignore=shutil.ignore_patterns('__pycache__'))
        fixture = Path(td) / 'fixture.json'
        shutil.copyfile(ROOT / 'personal_history/KinShoppingMall_1.3_Import_Day90.json', fixture)
        tests(work, fixture)
    print('PASS archived 1.3 test suites; no actual Android device tests performed')
