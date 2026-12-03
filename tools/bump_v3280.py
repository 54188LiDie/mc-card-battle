# -*- coding: utf-8 -*-
"""v32.80 版本 bump：尖牙本体图标移除（game.js / board.css 改动）"""
import os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

REPL = [
    (b'game.js?v=92', b'game.js?v=93'),
    (b'game.js\\?v=92', b'game.js\\?v=93'),
    (b'board.css?v=57', b'board.css?v=58'),
    (b'board.css\\?v=57', b'board.css\\?v=58'),
    (b'1.3.88', b'1.3.89'),
    (b'1\\.3\\.88', b'1\\.3\\.89'),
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
    with open(p, 'rb') as f:
        src = f.read()
    out = src
    n = 0
    for a, b in REPL:
        c = out.count(a)
        if c:
            out = out.replace(a, b)
            n += c
    if n:
        with open(p, 'wb') as f:
            f.write(out)
        total += n
        print('patched %-52s %d' % (os.path.relpath(p, ROOT), n))
print('total replacements:', total)
