#!/usr/bin/env python3
"""Build 1.8 from the exact signed 1.7 APK and the existing signing identity."""
from pathlib import Path
import argparse
import hashlib
import shutil
import struct
import subprocess
import sys
import tempfile
import zipfile

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.serialization import pkcs12
from build_release13 import copyzip, signv2, verifyv2

BASE_HASH = 'e444dce8d0aa13b65590e687a1cda4252bd8cc1094ad548e97473b37f4eb2dfa'
CERT_HASH = 'bc229cb5ffaab1d23a9530027d2bce5e2606df3ffd2cc7e1ed6fb0c05e3b81a5'
PACKAGE = 'local.kin.shoppingmall.a11v1'
OLD_VERSION = '208.4077-offline-v1.7.0'
NEW_VERSION = '208.4077-offline-v1.8.0'


def manifest_info(data):
    """Read the actual AXML string pool and manifest attributes, including code offset."""
    u16 = lambda pos: struct.unpack_from('<H', data, pos)[0]
    u32 = lambda pos: struct.unpack_from('<I', data, pos)[0]
    assert u16(0) == 3 and u32(4) == len(data), 'Invalid binary XML'
    strings, attrs, pos = [], {}, u16(2)

    def length8(p):
        n = data[p]; p += 1
        if n & 0x80:
            n = ((n & 0x7f) << 8) | data[p]; p += 1
        return n, p

    def length16(p):
        n = u16(p); p += 2
        if n & 0x8000:
            n = ((n & 0x7fff) << 16) | u16(p); p += 2
        return n, p

    while pos < len(data):
        typ, header, size = struct.unpack_from('<HHI', data, pos)
        assert header >= 8 and size >= header and pos + size <= len(data)
        if typ == 1:
            count, _, flags, start, _ = struct.unpack_from('<IIIII', data, pos + 8)
            for i in range(count):
                p = pos + start + u32(pos + header + 4 * i)
                if flags & 0x100:
                    _, p = length8(p); length, p = length8(p)
                    strings.append(data[p:p + length].decode('utf-8'))
                else:
                    length, p = length16(p)
                    strings.append(data[p:p + length * 2].decode('utf-16le'))
        elif typ == 0x102:
            _, name, start, attr_size, count = struct.unpack_from('<IIHHH', data, pos + 16)
            if strings[name] == 'manifest':
                assert not attrs and attr_size >= 20
                for i in range(count):
                    p = pos + 16 + start + i * attr_size
                    _, key, _, value_size, _, value_type, value = struct.unpack_from('<IIIHBBI', data, p)
                    assert value_size == 8
                    attrs[strings[key]] = (strings[value] if value_type == 3 else value, p + 16, value_type)
        pos += size
    assert pos == len(data) and attrs
    return attrs, strings


def updated_manifest(data):
    attrs, _ = manifest_info(data)
    assert attrs['package'][0] == PACKAGE and attrs['versionName'][0] == OLD_VERSION
    assert attrs['versionCode'][0] == 4100 and attrs['versionCode'][2] == 0x10
    old, new = OLD_VERSION.encode('utf-16le'), NEW_VERSION.encode('utf-16le')
    assert len(old) == len(new) and data.count(old) == 1
    out = bytearray(data.replace(old, new, 1))
    struct.pack_into('<I', out, attrs['versionCode'][1], 4101)
    updated, strings = manifest_info(out)
    assert updated['package'][0] == PACKAGE and updated['versionCode'][0] == 4101
    assert updated['versionName'][0] == NEW_VERSION and 'android.permission.INTERNET' not in strings
    return bytes(out)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('base', type=Path)
    p.add_argument('source', type=Path)
    p.add_argument('key', type=Path)
    p.add_argument('output', type=Path)
    p.add_argument('--password-file', type=Path, required=True)
    args = p.parse_args()
    assert not args.output.exists(), 'Choose a new output path'
    base = args.base.read_bytes()
    assert hashlib.sha256(base).hexdigest() == BASE_HASH and verifyv2(base) == CERT_HASH
    password = args.password_file.read_bytes().strip()
    key, cert, _ = pkcs12.load_key_and_certificates(args.key.read_bytes(), password)
    assert key and cert and cert.fingerprint(hashes.SHA256()).hex() == CERT_HASH
    source = args.source.read_bytes()
    assert b'kinMigrationSeed' not in source and b'KinAuto13' in source and b'KinSpeed12' not in source and b'auto17GuardedSettlement' in source and b'onlineState18' in source
    with zipfile.ZipFile(args.base) as apk:
        assert apk.testzip() is None
        patch = {'AndroidManifest.xml': updated_manifest(apk.read('AndroidManifest.xml')),
                 'assets/game/offline.js': source}
    with tempfile.TemporaryDirectory(prefix='kin-release18-') as temp:
        temp = Path(temp)
        assembled = temp / 'assembled.js'
        subprocess.run([sys.executable, str(Path(__file__).with_name('assemble_release18.py')),
                        str(args.base), str(assembled)], check=True)
        assert assembled.read_bytes() == source, 'Source was not produced by the 1.8 assembly chain'
        unsigned, aligned, built = temp / 'unsigned.apk', temp / 'aligned.apk', temp / 'release.apk'
        copyzip(args.base, unsigned, patch, True)
        subprocess.run(['jarsigner', '-keystore', str(args.key), '-storetype', 'PKCS12',
                        '-storepass:file', str(args.password_file), '-sigalg', 'SHA256withRSA',
                        '-digestalg', 'SHA-256', str(unsigned), 'kin11'], check=True)
        copyzip(unsigned, aligned)
        built.write_bytes(signv2(aligned.read_bytes(), key, cert))
        assert verifyv2(built.read_bytes()) == CERT_HASH
        with zipfile.ZipFile(built) as current, zipfile.ZipFile(args.base) as previous:
            assert current.testzip() is None
            names = lambda z: {n for n in z.namelist() if not n.upper().startswith('META-INF/')}
            assert names(current) == names(previous)
            changed = {n for n in names(current) if current.read(n) != previous.read(n)}
            assert changed == set(patch), changed
            for info in current.infolist():
                if info.compress_type == zipfile.ZIP_STORED:
                    with built.open('rb') as f:
                        f.seek(info.header_offset + 26)
                        name_len, extra_len = struct.unpack('<HH', f.read(4))
                    assert (info.header_offset + 30 + name_len + extra_len) % 4 == 0
        subprocess.run(['jarsigner', '-verify', str(built)], check=True)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(built, args.output)
    print('PASS 1.8 APK: exact base, V1/V2 certificate, CRC, alignment, package and only intended entries changed')
    print('APK SHA256', hashlib.sha256(args.output.read_bytes()).hexdigest())


if __name__ == '__main__':
    main()
