#!/usr/bin/env python3
"""Run 1.4 regressions on disposable copies of the historical test fixture."""
from pathlib import Path
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent.parent


def run(args, env=None):
    subprocess.run([str(x) for x in args], check=True, env=env)


def main():
    with tempfile.TemporaryDirectory(prefix='kin-tests14-') as temp:
        temp = Path(temp)
        work = temp / 'current'
        shutil.copytree(ROOT / 'current', work, ignore=shutil.ignore_patterns('__pycache__'))
        fixture = temp / 'fixture.json'
        shutil.copyfile(ROOT / 'personal_history/KinShoppingMall_1.3_Import_Day90.json', fixture)
        # Adapt only the source filename and the versioned rescue heading in disposable test copies.
        for name in ['test_release13.js', 'test_auto13.js']:
            path = work / name
            source = path.read_text(encoding='utf-8')
            assert 'offline_release13.js' in source
            source = source.replace('offline_release13.js', 'offline_release14.js')
            source = source.replace('存檔救援 · 1.3', '存檔救援 · 1.4')
            path.write_text(source, encoding='utf-8', newline='\n')
        env = os.environ.copy()
        env.pop('KIN_DAILY_SOURCE', None)
        run(['node', work / 'test_core10.js', fixture], env)
        run(['node', work / 'test_codec_release1.js'], env)
        run(['node', work / 'test_release13.js', fixture, work / 'engine'], env)
        run(['node', work / 'test_auto13.js', fixture, work / 'engine'], env)
        run(['node', work / 'test_daily14.js', fixture, work / 'engine'], env)
        packed = work / 'synthetic_large_fixture.json'
        run(['node', work / 'save_tool.js', 'test-fixture', fixture, packed], env)
        run([sys.executable, work / 'test_dex_release1.py', work / 'classes.dex',
             'KinShoppingMall_Beta2_D90_1797277000000_12345678.json', packed], env)
    print('PASS 1.4 regression suites on disposable files; no Android device tests performed', flush=True)


if __name__ == '__main__':
    main()
