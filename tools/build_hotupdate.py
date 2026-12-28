# -*- coding: utf-8 -*-
"""
v34.33 增量热更新清单生成器：python tools/build_hotupdate.py
  扫描 mobile-app/www/ 全部文件 → hotupdate/manifest.json
    { "version": "34.33.0", "native": 1, "files": { "js/game.js": ["<sha1>", 字节数], ... }, "deleted": [...] }
  客户端更新时把清单逐项与本地文件比对 sha1，只下载「新增 + 内容变化」的文件；未变化的文件不下载。
  deleted 由上一版清单（git HEAD 中的 hotupdate/manifest.json）对比得出。
发布流程：先跑本脚本并提交推送（清单版本须等于 GitHub Release 的版本号），再发布 Release。
原生层（Java / Electron main.js、preload.js、hot-update.js）有改动时，把 hotupdate/native.rev 加 1，
并同步修改 UpdateBridge.NATIVE_REV 与 desktop-app/hot-update.js 的 NATIVE_REV。
"""
import os, sys, io, json, hashlib, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'mobile-app', 'www')
OUT_DIR = os.path.join(ROOT, 'hotupdate')
OUT = os.path.join(OUT_DIR, 'manifest.json')

def detect_version():
    # 优先取 Android versionName（与 APK / Release 版本一致）
    try:
        with io.open(os.path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), encoding='utf-8') as f:
            for line in f:
                if 'versionName' in line:
                    return line.split('"')[1]
    except Exception:
        pass
    return '0'

def scan(base):
    files = {}
    for dp, _, fs in os.walk(base):
        for name in fs:
            full = os.path.join(dp, name)
            rel = os.path.relpath(full, base).replace('\\', '/')
            if rel.startswith('.') or name.endswith('.part'):
                continue
            h = hashlib.sha1()
            with open(full, 'rb') as f:
                for chunk in iter(lambda: f.read(1 << 16), b''):
                    h.update(chunk)
            files[rel] = [h.hexdigest(), os.path.getsize(full)]
    return files

def previous():
    try:
        raw = subprocess.check_output(['git', 'show', 'HEAD:hotupdate/manifest.json'], cwd=ROOT, stderr=subprocess.DEVNULL)
        return json.loads(raw.decode('utf-8')).get('files', {})
    except Exception:
        return {}

def main():
    version = sys.argv[1] if len(sys.argv) > 1 else detect_version()
    native = int(io.open(os.path.join(OUT_DIR, 'native.rev'), encoding='utf-8').read().strip() or '1')
    files = scan(SRC)
    prev = previous()
    added = sorted(k for k in files if k not in prev)
    changed = sorted(k for k in files if k in prev and prev[k][0] != files[k][0])
    deleted = sorted(k for k in prev if k not in files)
    same = len(files) - len(added) - len(changed)
    diff_bytes = sum(files[k][1] for k in added + changed)
    total_bytes = sum(v[1] for v in files.values())
    manifest = {'version': version, 'native': native, 'files': dict(sorted(files.items())), 'deleted': deleted}
    if not os.path.isdir(OUT_DIR):
        os.makedirs(OUT_DIR)
    with io.open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(manifest, f, ensure_ascii=False, separators=(',', ':'))
    print('[hotupdate] 版本 %s  原生修订 %d  文件 %d 个 / %.1f MB' % (version, native, len(files), total_bytes / 1048576))
    if prev:
        print('[hotupdate] 对比上一版清单：新增 %d · 变更 %d · 删除 %d · 未变化 %d' % (len(added), len(changed), len(deleted), same))
        print('[hotupdate] 老用户只需下载约 %.1f KB（未变化的 %d 个文件不重复下载）' % (diff_bytes / 1024, same))
        for k in (added + changed)[:12]:
            print('    %-46s %8.1f KB' % (k, files[k][1] / 1024))
        if len(added) + len(changed) > 12:
            print('    ... 共 %d 个' % (len(added) + len(changed)))
    else:
        print('[hotupdate] 首次生成清单（无上一版可对比）')
    print('[hotupdate] 已写入', os.path.relpath(OUT, ROOT))

if __name__ == '__main__':
    main()
