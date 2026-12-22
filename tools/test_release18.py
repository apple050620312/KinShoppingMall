#!/usr/bin/env python3
"""Run 1.8 regressions using disposable copies of historical test fixtures."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import os
import json
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent.parent


def run(args, env=None):
    subprocess.run([str(x) for x in args], check=True, env=env)


def capture(args, env):
    return subprocess.run([str(x) for x in args], env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          encoding='utf-8', errors='replace')


def replace_once(source, old, new):
    assert source.count(old) == 1, (old, source.count(old))
    return source.replace(old, new, 1)


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    with tempfile.TemporaryDirectory(prefix='kin-tests18-') as temp:
        temp = Path(temp)
        work = temp / 'current'
        shutil.copytree(ROOT / 'current', work, ignore=shutil.ignore_patterns('__pycache__'))
        fixture = temp / 'fixture.json'
        shutil.copyfile(ROOT / 'personal_history/KinShoppingMall_1.3_Import_Day90.json', fixture)
        for name in ['test_release13.js', 'test_auto13.js']:
            path = work / name
            source = path.read_text(encoding='utf-8')
            assert 'offline_release13.js' in source
            source = source.replace('offline_release13.js', 'offline_release18.js')
            source = source.replace('存檔救援 · 1.3', '存檔救援 · 1.8')
            if name == 'test_release13.js':
                source = replace_once(source, "require('./core11')", "require('./core11_release16')")
                source = replace_once(source, "t.read().point===50,'native next day costs ten points exactly once'",
                                      "t.read().point===48,'native next day costs twelve points exactly once'")
            else:
                source = replace_once(source, 'window.test13={read,write,auto13Run,auto13Step', 'window.test13={read,write,auto17PlanSettlement,auto13Run,auto13Step')
                source = replace_once(source, 'var native=clone(initial);native.userOps.push(plan.op);mem.local=JSON.stringify(native);', 'var native=clone(initial);native.userOps.push(plan.op);var nativeLogic=new YHLogicContext();nativeLogic.setCoreConfigs(ConfigManager.instance.coreConfig);var nativeStaff=t.auto17PlanSettlement(nativeLogic,clone(native.userOps),clone(native.data),native.tTime);native.userOps.push(...nativeStaff.generated);mem.local=JSON.stringify(native);')
                source = replace_once(source, "t.read().point===initial.point-40,'new days charge exactly ten points'",
                                      "t.read().point===initial.point-48,'new days charge exactly twelve points'")
                source = source.replace('reset(10);', 'reset(12);')
                source = replace_once(source, "t.read().point===10,'cancel at complete day boundary'",
                                      "t.read().point===12,'cancel at complete day boundary'")
                source = replace_once(source, "t.read().point===10&&t.read().kinAssist.auto13.holdDay===undefined",
                                      "t.read().point===8&&t.read().kinAssist.auto13.holdDay===undefined")
            path.write_text(source, encoding='utf-8', newline='\n')
        # The 1.7 employee suite is kept frozen; point the disposable copy at the 1.8 source.
        guard = work / 'test_staff_guard17.js'
        source = guard.read_text(encoding='utf-8')
        assert source.count('offline_release17.js') == 2
        guard.write_text(source.replace('offline_release17.js', 'offline_release18.js'), encoding='utf-8', newline='\n')
        env = os.environ.copy()
        env['KIN_DAILY_SOURCE'] = 'offline_release18.js'
        env['KIN_POINT_SOURCE'] = 'offline_release18.js'
        env['KIN_MAKEUP_SOURCE'] = 'offline_release18.js'
        env.pop('KIN_RESTOCK_SOURCE', None)
        # The suites are independent processes; run a few at a time and print each log in order.
        suites = [
            ['node', work / 'test_core10.js', fixture],
            ['node', work / 'test_codec_release1.js'],
            ['node', work / 'test_release13.js', fixture, work / 'engine'],
            ['node', work / 'test_auto13.js', fixture, work / 'engine'],
            ['node', work / 'test_staff_guard17.js', fixture, work / 'engine'],
            ['node', work / 'test_daily14.js', fixture, work / 'engine'],
            ['node', work / 'test_point15.js', fixture, work / 'engine'],
            ['node', work / 'test_makeup16.js', fixture, work / 'engine'],
            ['node', work / 'test_restock16.js'],
            ['node', work / 'test_frame18.js', fixture, work / 'engine'],
        ]
        with ThreadPoolExecutor(max_workers=3) as pool:
            for result in pool.map(lambda x: capture(x, env), suites):
                print(result.stdout, end='', flush=True)
                if result.returncode:
                    raise SystemExit(result.stderr or f'Suite failed: {result.args}')
        original = json.loads(fixture.read_text(encoding='utf-8'))
        original.pop('meta', None)
        original['save']['point'] = -37
        negative = temp / 'negative.json'
        negative.write_text(json.dumps(original, ensure_ascii=False), encoding='utf-8')
        normalized = temp / 'normalized.json'
        run(['node', work / 'save_tool15.js', 'normalize', negative, normalized], env)
        assert json.loads(normalized.read_text(encoding='utf-8'))['save'] == original['save']
        print('PASS standalone 1.5 JSON tool preserves negative balance and all save fields', flush=True)
        packed = work / 'synthetic_large_fixture.json'
        run(['node', work / 'save_tool15.js', 'test-fixture', fixture, packed], env)
        run([sys.executable, work / 'test_dex_release1.py', work / 'classes.dex',
             'KinShoppingMall_Beta2_D90_1797277000000_12345678.json', packed], env)
    print('PASS 1.8 regression suites on disposable files; no Android device tests performed', flush=True)


if __name__ == '__main__':
    main()
