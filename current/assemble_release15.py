#!/usr/bin/env python3
"""Assemble 1.5 from the exact signed 1.4 APK and one-time correction module."""
from pathlib import Path
import hashlib
import sys
import zipfile

here = Path(__file__).resolve().parent
base = Path(sys.argv[1])
assert hashlib.sha256(base.read_bytes()).hexdigest() == 'b07d1d6064f56940583ae75cff42e9f977dc667ab5039683d019cd864bfbbd24'
with zipfile.ZipFile(base) as apk:
    assert apk.testzip() is None
    source = apk.read('assets/game/offline.js').decode('utf-8')
assert source.encode('utf-8') == (here / 'offline_release14.js').read_bytes()

def once(before, after):
    global source
    assert source.count(before) == 1, (before, source.count(before))
    source = source.replace(before, after, 1)

once("!Number.isFinite(s.point)||s.point<0||!Number.isFinite(s.lastPointRestore)",
     "!Number.isFinite(s.point)||!Number.isFinite(s.lastPointRestore)")
once("Number.isFinite(s.point)&&s.point>=0&&Number.isFinite(s.lastPointRestore)",
     "Number.isFinite(s.point)&&Number.isFinite(s.lastPointRestore)")
once("must(s.point>=10,'經營點不足');", "must(s.point>=12,'經營點不足');")
once("must(s.point>=10,'經營點不足，未開啟新營業日');", "must(s.point>=12,'經營點不足，未開啟新營業日');")
assert source.count('s.point-=10;') == 2
source = source.replace('s.point-=10;', 's.point-=12;')
once("if(auto13Points(s)<10)return {stop:'經營點不足（每個新營業日需 10 點）'};",
     "if(auto13Points(s)<12)return {stop:'經營點不足（每個新營業日需 12 點）'};")
once('cost=10*(days-(p.active?1:0))', 'cost=12*(days-(p.active?1:0))')
once("controls.push(ex,im,snap,refresh,exportOld,restoreOld,exportAuto13);fileRow.append(ex,im,exportAuto13);",
     "const exportPoint15=btn('匯出補扣前 JSON',operation(async()=>{const text=egret.localStorage.getItem(POINT_ADJUST15_BACKUP);must(text,'尚未建立補扣前備份');verifySave10(text);start('export',text);}));controls.push(ex,im,snap,refresh,exportOld,restoreOld,exportAuto13,exportPoint15);fileRow.append(ex,im,exportAuto13,exportPoint15);")
for old, new in [("writer:'1.4'", "writer:'1.5'"), ("diag10.version='1.4';", "diag10.version='1.5';"),
                 ('1.4 首次快照', '1.5 首次快照'), ('存檔救援 · 1.4', '存檔救援 · 1.5'),
                 ('存檔與診斷（1.4）', '存檔與診斷（1.5）'), ('外部自動備份（1.4）', '外部自動備份（1.5）'),
                 ('離線生態・1.4', '離線生態・1.5'), ('1.4 存檔容量', '1.5 存檔容量')]:
    assert old in source, old
    source = source.replace(old, new)
once('  function installPanel(){', (here / 'point_adjust15.js').read_text(encoding='utf-8') + '\n  function installPanel(){')
output = Path(sys.argv[2])
assert not output.exists(), 'Choose a new output path'
output.write_text(source, encoding='utf-8', newline='\n')
print('PASS assembled 1.5 source from exact 1.4 baseline')
