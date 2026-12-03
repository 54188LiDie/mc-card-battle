# -*- coding: utf-8 -*-
"""v32.92 版本 bump：实体303强化 + 史蒂夫加强"""
import os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 本地服务 91->92，game 105->106，sw 1.3.102->1.3.103
# 无 CSS 改动：board.css?v=64 / style.css?v=8 / pve.js?v=18 / pve.css?v=18 / battle-v3.css?v=19 保持
REPL = [
    (b'local-server.js?v=91', b'local-server.js?v=92'),
    (b'local-server.js\\?v=91', b'local-server.js\\?v=92'),
    (b'game.js?v=105', b'game.js?v=106'),
    (b'game.js\\?v=105', b'game.js\\?v=106'),
    (b'1.3.102', b'1.3.103'),
    (b'1\\.3\\.102', b'1\\.3\\.103'),
]

TARGETS = [
    os.path.join(ROOT, 'mobile-app/www/index.html'),
    os.path.join(ROOT, 'mobile-app/www/sw.js'),
]
# 旧版本产物校验脚本绑定历史产物，保持原样
SKIP = {
    'verify_pc_asar_v3290.js', 'verify_pc_asar_v3291.js',
    'verify_apk_v3290.py', 'verify_apk_v3291.py',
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
