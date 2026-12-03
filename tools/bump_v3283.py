# -*- coding: utf-8 -*-
"""v32.83 版本 bump：李蝶二号分身 + AI 不移动修复 + 罪烨焚烬调整 + PC全屏修复 + PVE接管队友"""
import os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

REPL = [
    (b'local-server.js?v=84', b'local-server.js?v=85'),
    (b'local-server.js\\?v=84', b'local-server.js\\?v=85'),
    (b'game.js?v=95', b'game.js?v=96'),
    (b'game.js\\?v=95', b'game.js\\?v=96'),
    (b'board.css?v=59', b'board.css?v=60'),
    (b'board.css\\?v=59', b'board.css\\?v=60'),
    (b'style.css?v=5', b'style.css?v=6'),
    (b'style.css\\?v=5', b'style.css\\?v=6'),
    (b'1.3.91', b'1.3.92'),
    (b'1\\.3\\.91', b'1\\.3\\.92'),
]

TARGETS = [
    os.path.join(ROOT, 'mobile-app/www/index.html'),
    os.path.join(ROOT, 'mobile-app/www/sw.js'),
]
SKIP = {'verify_pc_asar_v3277.js'}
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
