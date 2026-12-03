# -*- coding: utf-8 -*-
"""v32.96 版本 bump：站位调整 + 卸下武器 + 主题地图 + 特效清理 + 阎魔刀连招解锁"""
import os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# local-server 95->96, game 109->110, pve.js 21->22, pve.css 21->22, sw 1.3.106->1.3.107
REPL = [
    (b'local-server.js?v=95', b'local-server.js?v=96'),
    (b'local-server.js\\?v=95', b'local-server.js\\?v=96'),
    (b'game.js?v=109', b'game.js?v=110'),
    (b'game.js\\?v=109', b'game.js\\?v=110'),
    (b'pve.js?v=21', b'pve.js?v=22'),
    (b'pve.js\\?v=21', b'pve.js\\?v=22'),
    (b'pve.css?v=21', b'pve.css?v=22'),
    (b'pve.css\\?v=21', b'pve.css\\?v=22'),
    (b'1.3.106', b'1.3.107'),
    (b'1\\.3\\.106', b'1\\.3\\.107'),
    # v32.96 改动了 board.css（sprite-fx will-change）与 battle-v3.css（站位面板）
    (b'board.css?v=64', b'board.css?v=65'),
    (b'board.css\\?v=64', b'board.css\\?v=65'),
    (b'battle-v3.css?v=19', b'battle-v3.css?v=20'),
    (b'battle-v3.css\\?v=19', b'battle-v3.css\\?v=20'),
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
    'verify_apk_v3290.py', 'verify_apk_v3291.py', 'verify_apk_v3292.py',
    'verify_apk_v3293.py', 'verify_apk_v3294.py', 'verify_apk_v3295.py',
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

# PC 版本号 32.95.0 -> 32.96.0（无 BOM）
pkg = os.path.join(ROOT, 'desktop-app', 'package.json')
src = open(pkg, 'rb').read()
out = src.replace(b'"version": "32.95.0"', b'"version": "32.96.0"')
if out != src:
    open(pkg, 'wb').write(out)
    print('patched desktop-app/package.json')
    total += 1

print('total replacements:', total)
