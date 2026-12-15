#!/usr/bin/env python3
"""Assemble 1.4 from the exact signed 1.3 APK and the reviewed source module."""
from pathlib import Path
import hashlib
import sys
import zipfile

here = Path(__file__).resolve().parent
base = Path(sys.argv[1]).read_bytes()
assert hashlib.sha256(base).hexdigest() == '30bbfd87e6beefaf923ee41a441c98da2be2fabec567c10e2b3870d502ce7fa8', 'Wrong 1.3 baseline APK'
with zipfile.ZipFile(Path(sys.argv[1])) as apk:
    assert apk.testzip() is None
    source = apk.read('assets/game/offline.js').decode('utf-8')
assert source.encode('utf-8') == (here / 'offline_release13.js').read_bytes(), 'Wrong 1.3 source'

def once(before, after):
    global source
    assert source.count(before) == 1, (before, source.count(before))
    source = source.replace(before, after, 1)

once('isOpen(MapType.In_Daily_Reward)&&c&&welfareView().proxyMgr.allConditionFactoryCheck(c.conditions)',
     '(isOpen(MapType.In_Daily_Reward)||isOpen(MapType.In_Vip_Center))&&c&&welfareView().proxyMgr.allConditionFactoryCheck(c.conditions)')
for old, new in [("writer:'1.3'", "writer:'1.4'"), ("diag10.version='1.3';", "diag10.version='1.4';"),
                 ('1.3 首次快照', '1.4 首次快照'), ('存檔救援 · 1.3', '存檔救援 · 1.4'),
                 ('存檔與診斷（1.3）', '存檔與診斷（1.4）'), ('外部自動備份（1.3）', '外部自動備份（1.4）'),
                 ('離線生態・1.3', '離線生態・1.4'), ('1.3 存檔容量', '1.4 存檔容量')]:
    assert old in source, old
    source = source.replace(old, new)
once('  function installPanel(){', (here / 'resource_reward14.js').read_text(encoding='utf-8') + '\n  function installPanel(){')
output = Path(sys.argv[2])
assert not output.exists(), 'Choose a new output path'
output.write_text(source, encoding='utf-8', newline='\n')
print('PASS assembled 1.4 source from exact 1.3 baseline')
