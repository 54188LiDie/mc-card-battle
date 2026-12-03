# -*- coding: utf-8 -*-
"""v32.81 版本 bump：潜能满级专属强化（local-server / game / pve.js / pve.css / board.css）"""
import os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

REPL = [
    (b'local-server.js?v=82', b'local-server.js?v=83'),
    (b'local-server.js\\?v=82', b'local-server.js\\?v=83'),
    (b'game.js?v=93', b'game.js?v=94'),
    (b'game.js\\?v=93', b'game.js\\?v=94'),
    (b'pve.js?v=15', b'pve.js?v=16'),
    (b'pve.js\\?v=15', b'pve.js\\?v=16'),
    (b'pve.css?v=15', b'pve.css?v=16'),
    (b'pve.css\\?v=15', b'pve.css\\?v=16'),
    (b'board.css?v=58', b'board.css?v=59'),
    (b'board.css\\?v=58', b'board.css\\?v=59'),
    (b'1.3.89', b'1.3.90'),
    (b'1\\.3\\.89', b'1\\.3\\.90'),
]

TARGETS = [
    os.path.join(ROOT, 'mobile-app/www/index.html'),
    os.path.join(ROOT, 'mobile-app/www/sw.js'),
]
SKIP = {'verify_pc_asar_v3277.js', 'bump_v3280.py', 'bump_v3281.py'}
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
