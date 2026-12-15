#!/usr/bin/env python3
"""Assemble 1.6 from the exact signed 1.5 APK and makeup module."""
from pathlib import Path
import hashlib
import sys
import zipfile

here = Path(__file__).resolve().parent
base = Path(sys.argv[1])
assert hashlib.sha256(base.read_bytes()).hexdigest() == 'ed11594f7bea850a528d7fd1a4734dde35709c5951699422f8adc1369af54c4e'
with zipfile.ZipFile(base) as apk:
    assert apk.testzip() is None
    source = apk.read('assets/game/offline.js').decode('utf-8')
assert source.encode('utf-8') == (here / 'offline_release15.js').read_bytes()

def once(before, after):
    global source
    assert source.count(before) == 1, (before, source.count(before))
    source = source.replace(before, after, 1)

once((here / 'core11.js').read_text(encoding='utf-8'), (here / 'core11_release16.js').read_text(encoding='utf-8'))
once('依最近最多 7 個結算日、庫存與原版熱度估算；非保證銷量。',
     '優先填滿貨車與倉儲可用容量，再依近期需求分配；受現金與供應商限制，可能占用大部分現金。')
once("controls.push(ex,im,snap,refresh,exportOld,restoreOld,exportAuto13,exportPoint15);fileRow.append(ex,im,exportAuto13,exportPoint15);",
     "const exportMakeup16=btn('匯出補發前 JSON',operation(async()=>{const text=egret.localStorage.getItem(POINT_MAKEUP16_BACKUP);must(text,'尚未建立補發前備份');verifySave10(text);start('export',text);}));controls.push(ex,im,snap,refresh,exportOld,restoreOld,exportAuto13,exportPoint15,exportMakeup16);fileRow.append(ex,im,exportAuto13,exportPoint15,exportMakeup16);")
for old, new in [("writer:'1.5'", "writer:'1.6'"), ("diag10.version='1.5';", "diag10.version='1.6';"),
                 ('1.5 首次快照', '1.6 首次快照'), ('存檔救援 · 1.5', '存檔救援 · 1.6'),
                 ('存檔與診斷（1.5）', '存檔與診斷（1.6）'), ('外部自動備份（1.5）', '外部自動備份（1.6）'),
                 ('離線生態・1.5', '離線生態・1.6'), ('1.5 存檔容量', '1.6 存檔容量')]:
    assert old in source, old
    source = source.replace(old, new)
once('  function installPanel(){', (here / 'point_makeup16.js').read_text(encoding='utf-8') + '\n  function installPanel(){')
output = Path(sys.argv[2])
assert not output.exists(), 'Choose a new output path'
output.write_text(source, encoding='utf-8', newline='\n')
print('PASS assembled 1.6 source from exact 1.5 baseline')
