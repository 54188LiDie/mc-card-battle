# -*- coding: utf-8 -*-
"""v32.95 版本 bump：阎魔刀替换技能组 + 固定快捷键 + 每回合限一次 + 防具改名"""
import os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# local-server 94->95, game 108->109, pve.js 20->21, pve.css 20->21, sw 1.3.105->1.3.106
REPL = [
    (b'local-server.js?v=94', b'local-server.js?v=95'),
    (b'local-server.js\\?v=94', b'local-server.js\\?v=95'),
    (b'game.js?v=108', b'game.js?v=109'),
    (b'game.js\\?v=108', b'game.js\\?v=109'),
    (b'pve.js?v=20', b'pve.js?v=21'),
    (b'pve.js\\?v=20', b'pve.js\\?v=21'),
    (b'pve.css?v=20', b'pve.css?v=21'),
    (b'pve.css\\?v=20', b'pve.css\\?v=21'),
    (b'1.3.105', b'1.3.106'),
    (b'1\\.3\\.105', b'1\\.3\\.106'),
]

TARGETS = [
    os.path.join(ROOT, 'mobile-app/www/index.html'),
    os.path.join(ROOT, 'mobile-app/www/sw.js'),
]
# 历史产物校验脚本绑定旧构建（保持原样）；新专项测试已是 95，不需要替换
SKIP = {
    'verify_pc_asar_v3290.js', 'verify_pc_asar_v3291.js', 'verify_pc_asar_v3292.js',
    'verify_pc_asar_v3293.js', 'verify_pc_asar_v3294.js',
    'verify_apk_v3290.py', 'verify_apk_v3291.py', 'verify_apk_v3292.py',
    'verify_apk_v3293.py', 'verify_apk_v3294.py',
    'test_v3295_yamato_slot.js',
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
print('total replacements:', total)
