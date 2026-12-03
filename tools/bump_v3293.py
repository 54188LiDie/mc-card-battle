# -*- coding: utf-8 -*-
"""v32.93 版本 bump：PVE 独立武器池 + 装备成长/词条 + 末影龙咆哮"""
import os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# local-server 92->93, game 106->107, pve.js 18->19, pve.css 18->19, sw 1.3.103->1.3.104
REPL = [
    (b'local-server.js?v=92', b'local-server.js?v=93'),
    (b'local-server.js\\?v=92', b'local-server.js\\?v=93'),
    (b'game.js?v=106', b'game.js?v=107'),
    (b'game.js\\?v=106', b'game.js\\?v=107'),
    (b'pve.js?v=18', b'pve.js?v=19'),
    (b'pve.js\\?v=18', b'pve.js\\?v=19'),
    (b'pve.css?v=18', b'pve.css?v=19'),
    (b'pve.css\\?v=18', b'pve.css\\?v=19'),
    (b'1.3.103', b'1.3.104'),
    (b'1\\.3\\.103', b'1\\.3\\.104'),
]

TARGETS = [
    os.path.join(ROOT, 'mobile-app/www/index.html'),
    os.path.join(ROOT, 'mobile-app/www/sw.js'),
]
# 历史产物校验脚本绑定旧构建，保持原样
SKIP = {
    'verify_pc_asar_v3290.js', 'verify_pc_asar_v3291.js', 'verify_pc_asar_v3292.js',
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
