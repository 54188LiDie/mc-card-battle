# -*- coding: utf-8 -*-
"""v32.91 版本 bump：手机版特效/字幕缩小 + 技能/普攻/卡牌特效朝向修复"""
import os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

REPL = [
    (b'board.css?v=63', b'board.css?v=64'),
    (b'board.css\\?v=63', b'board.css\\?v=64'),
    (b'style.css?v=7', b'style.css?v=8'),
    (b'style.css\\?v=7', b'style.css\\?v=8'),
    (b'game.js?v=104', b'game.js?v=105'),
    (b'game.js\\?v=104', b'game.js\\?v=105'),
    (b'1.3.101', b'1.3.102'),
    (b'1\\.3\\.101', b'1\\.3\\.102'),
]

TARGETS = [
    os.path.join(ROOT, 'mobile-app/www/index.html'),
    os.path.join(ROOT, 'mobile-app/www/sw.js'),
]
# 产物校验脚本绑定的是旧产物，保持原样
SKIP = {'verify_pc_asar_v3290.js', 'verify_pc_asar_v3291.js',
        'verify_apk_v3290.py'}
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
