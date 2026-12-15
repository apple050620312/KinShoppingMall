#!/usr/bin/env python3
"""Restore the contents of a past development archive, including exact APK/key files."""
from pathlib import Path
import argparse,hashlib,json,shutil
from apk_history import ROOT,restore
m=json.loads((ROOT/'history/maintenance_catalog.json').read_text(encoding='utf-8'))
p=argparse.ArgumentParser(description=__doc__);p.add_argument('version',choices=m);p.add_argument('output',type=Path);a=p.parse_args()
if a.output.exists():raise FileExistsError('Choose a new output directory')
shutil.copytree(ROOT/'history/maintenance_archives'/a.version,a.output)
for name,r in m[a.version]['substitutions'].items():
    b=restore(r['apk_version']) if 'apk_version' in r else (ROOT/r['file']).read_bytes()
    assert len(b)==r['bytes'] and hashlib.sha256(b).hexdigest()==r['sha256']
    dest=a.output/name;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(b)
print('PASS restored maintenance contents:',a.version,str(a.output))
