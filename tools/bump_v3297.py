# -*- coding: utf-8 -*-
"""v32.97 版本 bump：5 把新 6★武器（裁决/远古法典/守城重弓/绿宝石法球/复苏之杖）"""
import os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# local-server 96->97, pve.js 22->23, sw 1.3.107->1.3.108
# game.js/CSS 未改动，保持版本号不变
REPL = [
    (b'local-server.js?v=96', b'local-server.js?v=97'),
    (b'local-server.js\\?v=96', b'local-server.js\\?v=97'),
    (b'pve.js?v=22', b'pve.js?v=23'),
    (b'pve.js\\?v=22', b'pve.js\\?v=23'),
    (b'1.3.107', b'1.3.108'),
    (b'1\\.3\\.107', b'1\\.3\\.108'),
]

TARGETS = [
    os.path.join(ROOT, 'mobile-app/www/index.html'),
    os.path.join(ROOT, 'mobile-app/www/sw.js'),
]
# 历史产物校验脚本绑定旧构建（保持原样）；新专项测试用新版本号
SKIP = {
    'verify_pc_asar_v3277.js', 'verify_pc_asar_v3288.js', 'verify_pc_asar_v3289.js',
    'verify_pc_asar_v3290.js', 'verify_pc_asar_v3291.js', 'verify_pc_asar_v3292.js',
    'verify_pc_asar_v3293.js', 'verify_pc_asar_v3294.js', 'verify_pc_asar_v3295.js',
    'verify_pc_asar_v3296.js',
    'verify_apk_v3290.py', 'verify_apk_v3291.py', 'verify_apk_v3292.py',
    'verify_apk_v3293.py', 'verify_apk_v3294.py', 'verify_apk_v3295.py',
    'verify_apk_v3296.py',
}
for p in sorted(glob.glob(os.path.join(ROOT, 'tools', '*.js'))):
    if os.path.basename(p) in SKIP:
        continue
    TARGETS.append(p)

total = 0
for p in TARGETS:
    if not os.path.isfile(p):
        continue
    src = open(p, 'rb').read()
    out = src
    n = 0
    for a, b in REPL:
        c = out.count(a)
        if c:
            out = out.replace(a, b)
            n += c
    if n:
        open(p, 'wb').write(out)
        total += n
        print('patched %-52s %d' % (os.path.relpath(p, ROOT), n))

# PC 版本号 32.96.0 -> 32.97.0（无 BOM）
pkg = os.path.join(ROOT, 'desktop-app', 'package.json')
src = open(pkg, 'rb').read()
out = src.replace(b'"version": "32.96.0"', b'"version": "32.97.0"')
if out != src:
    open(pkg, 'wb').write(out)
    print('patched desktop-app/package.json')
    total += 1

print('total replacements:', total)
