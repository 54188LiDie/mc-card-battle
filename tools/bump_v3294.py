# -*- coding: utf-8 -*-
"""v32.94 版本 bump：6★武器/防具词条 + 阎魔刀技能槽/技力/连招"""
import os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# local-server 93->94, game 107->108, pve.js 19->20, pve.css 19->20, sw 1.3.104->1.3.105
REPL = [
    (b'local-server.js?v=93', b'local-server.js?v=94'),
    (b'local-server.js\\?v=93', b'local-server.js\\?v=94'),
    (b'game.js?v=107', b'game.js?v=108'),
    (b'game.js\\?v=107', b'game.js\\?v=108'),
    (b'pve.js?v=19', b'pve.js?v=20'),
    (b'pve.js\\?v=19', b'pve.js\\?v=20'),
    (b'pve.css?v=19', b'pve.css?v=20'),
    (b'pve.css\\?v=19', b'pve.css\\?v=20'),
    (b'1.3.104', b'1.3.105'),
    (b'1\\.3\\.104', b'1\\.3\\.105'),
]

TARGETS = [
    os.path.join(ROOT, 'mobile-app/www/index.html'),
    os.path.join(ROOT, 'mobile-app/www/sw.js'),
]
# 历史产物校验脚本绑定旧构建，保持原样；新专项测试已是 94 不需要替换
SKIP = {
    'verify_pc_asar_v3290.js', 'verify_pc_asar_v3291.js', 'verify_pc_asar_v3292.js', 'verify_pc_asar_v3293.js',
    'verify_apk_v3290.py', 'verify_apk_v3291.py', 'verify_apk_v3292.py', 'verify_apk_v3293.py',
    'test_v3294_equip_yamato.js',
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
