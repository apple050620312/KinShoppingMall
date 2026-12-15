#!/usr/bin/env python3
"""Assemble 1.7 from the exact signed 1.6 APK and staff guard module."""
from pathlib import Path
import hashlib
import sys
import zipfile

here = Path(__file__).resolve().parent
base = Path(sys.argv[1])
assert hashlib.sha256(base.read_bytes()).hexdigest() == '1f14f6ebf597a293ca21ad16fa710333bb3d41ad32b67db7f05826b603826de7'
with zipfile.ZipFile(base) as apk:
    assert apk.testzip() is None
    source = apk.read('assets/game/offline.js').decode('utf-8')
assert source.encode('utf-8') == (here / 'offline_release16.js').read_bytes()


def once(before, after):
    global source
    assert source.count(before) == 1, (before, source.count(before))
    source = source.replace(before, after, 1)


once('const measured=settleWithAnalyticsB2(logic,settlementOps,clone8(s.data));',
     'const measured=sim13?auto17GuardedSettlement(logic,settlementOps,clone8(s.data),s.tTime):settleWithAnalyticsB2(logic,settlementOps,clone8(s.data));')
once('沿用原版營業、員工、事件與智慧進貨，不會代買鑽石、借款或改建。',
     '沿用原版營業、事件與智慧進貨。快進時自動晉升符合原版條件的員工，薪資不足時加到可接受的最低金額；不會降薪。若員工仍將離職，本日不提交並停止。')
once('不播放營業動畫；保留正常經營點消耗。停止後重新載入，不會自動進入下一天。模擬前存檔可從「存檔與診斷」匯出。',
     '不播放營業動畫；保留正常經營點消耗。若員工將因心情過低離職，該日不提交並停止。模擬前存檔可從「存檔與診斷」匯出。')
for old, new in [("writer:'1.6'", "writer:'1.7'"), ("diag10.version='1.6';", "diag10.version='1.7';"),
                 ('1.6 首次快照', '1.7 首次快照'), ('存檔救援 · 1.6', '存檔救援 · 1.7'),
                 ('存檔與診斷（1.6）', '存檔與診斷（1.7）'), ('外部自動備份（1.6）', '外部自動備份（1.7）'),
                 ('離線生態・1.6', '離線生態・1.7'), ('1.6 存檔容量', '1.7 存檔容量')]:
    assert old in source, old
    source = source.replace(old, new)
once('  function installPanel(){', (here / 'staff_guard17.js').read_text(encoding='utf-8') + '\n  function installPanel(){')
output = Path(sys.argv[2])
assert not output.exists(), 'Choose a new output path'
output.write_text(source, encoding='utf-8', newline='\n')
print('PASS assembled 1.7 source from exact 1.6 baseline')
