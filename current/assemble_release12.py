#!/usr/bin/env python3
"""Assemble 1.2 from the exact 1.1 APK, preserving original engine and old hooks."""
from pathlib import Path
import zipfile,sys
here=Path(__file__).resolve().parent
with zipfile.ZipFile(sys.argv[1]) as z:s=z.read('assets/game/offline.js').decode()
assert s== (here/'offline_release11.js').read_text()
for a,b in [("writer:'1.1'","writer:'1.2'"),("diag10.version='1.1';","diag10.version='1.2';"),('1.1 首次快照','1.2 首次快照'),('存檔救援 · 1.1','存檔救援 · 1.2'),('存檔與診斷（1.1）','存檔與診斷（1.2）'),('外部自動備份（1.1）','外部自動備份（1.2）'),('離線生態・1.1','離線生態・1.2'),('1.1 存檔容量','1.2 存檔容量')]:s=s.replace(a,b)
Path(sys.argv[2]).write_text(s+'\n'+(here/'speed_release12.js').read_text(),encoding='utf-8')
