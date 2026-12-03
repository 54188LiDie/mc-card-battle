# -*- coding: utf-8 -*-
"""v32.43 版本断言批量更新：v62→v63 / v64→v65 / v52→v53 / 1.3.52→1.3.53 / 32.42.0→32.43.0"""
import io, os, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
files = sorted(glob.glob(os.path.join(ROOT, 'tools', 'test_*.js'))) + \
        sorted(glob.glob(os.path.join(ROOT, 'tools', 'verify_*.js'))) + \
        sorted(glob.glob(os.path.join(ROOT, 'tools', 'verify_*.py')))

PAIRS = [
    ('local-server.js?v=62', 'local-server.js?v=63'),
    ('game.js?v=64', 'game.js?v=65'),
    ('board.css?v=52', 'board.css?v=53'),
    ('1.3.52', '1.3.53'),
    ('1\\\\.3\\\\.52', '1\\\\.3\\\\.53'),
    ('32.42.0', '32.43.0'),
]

for p in files:
    s = io.open(p, encoding='utf-8', newline='').read()
    orig = s
    for a, b in PAIRS:
        s = s.replace(a, b)
    if s != orig:
        io.open(p, 'w', encoding='utf-8', newline='').write(s)
        print('updated', os.path.basename(p))
