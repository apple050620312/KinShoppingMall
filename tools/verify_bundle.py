#!/usr/bin/env python3
"""Verify all archived files and, optionally, each historical APK reconstructed exactly."""
from pathlib import Path
import argparse,hashlib,sys
from apk_history import ROOT,catalog,restore

def verify(root=ROOT):
    root=root.resolve();entries=set();count=0
    for line in (root/'MANIFEST.sha256').read_text(encoding='utf-8').splitlines():
        if not line:continue
        h,name=line.split('  ',1);p=(root/name).resolve()
        if not p.is_relative_to(root) or name in entries or len(h)!=64:raise ValueError('Invalid manifest entry '+name)
        # Some private archived backups exceed several GiB; hash them as a
        # stream instead of allocating their entire contents in memory.
        with p.open('rb') as f:actual=hashlib.file_digest(f,'sha256').hexdigest()
        if actual!=h:raise ValueError('Integrity mismatch '+name)
        entries.add(name);count+=1
    print('PASS archive manifest:',count,'files')
    return count

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--history',action='store_true');a=p.parse_args();verify()
    if a.history:
        for k in catalog()['versions']:restore(k);print('PASS exact archived APK:',k)
if __name__=='__main__':main()
