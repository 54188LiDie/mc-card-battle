# -*- coding: utf-8 -*-
"""v32.82 版本 bump：罪烨新皮肤「下界领主」+ 手机版禁用视角自动移动"""
import os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

REPL = [
    (b'local-server.js?v=83', b'local-server.js?v=84'),
    (b'local-server.js\\?v=83', b'local-server.js\\?v=84'),
    (b'game.js?v=94', b'game.js?v=95'),
    (b'game.js\\?v=94', b'game.js\\?v=95'),
    (b'1.3.90', b'1.3.91'),
    (b'1\\.3\\.90', b'1\\.3\\.91'),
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
