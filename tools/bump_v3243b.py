# -*- coding: utf-8 -*-
"""v32.43 修正旧套件断言：转义版本正则 + 流浪者 S9 指向新链路 + 描述文案"""
import io, os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
files = sorted(glob.glob(os.path.join(ROOT, 'tools', 'test_*.js'))) + \
        sorted(glob.glob(os.path.join(ROOT, 'tools', 'verify_*.js'))) + \
        sorted(glob.glob(os.path.join(ROOT, 'tools', 'verify_*.py')))

PAIRS = [
    # 正则转义形式 1\.3\.52 → 1\.3\.53
    ('1\\.3\\.52', '1\\.3\\.53'),
    # 描述文案里的历史版本号
    ('local-server?v=60 / game?v=62 / board.css?v=51', 'local-server?v=63 / game?v=65 / board.css?v=53'),
    ('local-server?v=61 / game?v=63 / board.css?v=51', 'local-server?v=63 / game?v=65 / board.css?v=53'),
    ('local-server?v=62 / game?v=64 / board.css?v=53', 'local-server?v=63 / game?v=65 / board.css?v=53'),
    ('local-server?v=62 / game?v=64 / board.css?v=52', 'local-server?v=63 / game?v=65 / board.css?v=53'),
    # v32.40 套件 S9：细雪已从「选棋子」迁到「选地块」链路
    ('gameSrc.includes("skillId === \'alloy_dagger\' || skillId === \'fine_snow\'")',
     'gameSrc.includes("|| skillId === \'flame_slash\' || skillId === \'fine_snow\' || skillId === \'ash_burn\' ||")'),
]

for p in files:
    s = io.open(p, encoding='utf-8', newline='').read()
    orig = s
    for a, b in PAIRS:
        s = s.replace(a, b)
    if s != orig:
        io.open(p, 'w', encoding='utf-8', newline='').write(s)
        print('updated', os.path.basename(p))
