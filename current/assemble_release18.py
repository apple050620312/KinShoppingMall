#!/usr/bin/env python3
"""Assemble 1.8 from the exact signed 1.7 APK and frame performance module."""
from pathlib import Path
import hashlib
import sys
import zipfile

here = Path(__file__).resolve().parent
base = Path(sys.argv[1])
assert hashlib.sha256(base.read_bytes()).hexdigest() == 'e444dce8d0aa13b65590e687a1cda4252bd8cc1094ad548e97473b37f4eb2dfa'
with zipfile.ZipFile(base) as apk:
    assert apk.testzip() is None
    source = apk.read('assets/game/offline.js').decode('utf-8')
assert source.encode('utf-8') == (here / 'offline_release17.js').read_bytes()


def once(before, after):
    global source
    assert source.count(before) == 1, (before, source.count(before))
    source = source.replace(before, after, 1)


# The per-call save parse is superseded by frame_perf18.js; keep a single definition.
start = source.index('  YHOnlineGiftMananger.prototype.getOnlineLeftTime=function(){const s=read()')
once(source[start:source.index('\n', start) + 1], '')
for old, new in [("writer:'1.7'", "writer:'1.8'"), ("diag10.version='1.7';", "diag10.version='1.8';"),
                 ('1.7 首次快照', '1.8 首次快照'), ('存檔救援 · 1.7', '存檔救援 · 1.8'),
                 ('存檔與診斷（1.7）', '存檔與診斷（1.8）'), ('外部自動備份（1.7）', '外部自動備份（1.8）'),
                 ('離線生態・1.7', '離線生態・1.8'), ('1.7 存檔容量', '1.8 存檔容量')]:
    assert old in source, old
    source = source.replace(old, new)
once('  function installPanel(){', (here / 'frame_perf18.js').read_text(encoding='utf-8') + '\n  function installPanel(){')
assert source.count('getOnlineLeftTime=function') == 1
output = Path(sys.argv[2])
assert not output.exists(), 'Choose a new output path'
output.write_text(source, encoding='utf-8', newline='\n')
print('PASS assembled 1.8 source from exact 1.7 baseline')
