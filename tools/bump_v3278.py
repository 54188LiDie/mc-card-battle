# -*- coding: utf-8 -*-
"""v32.78 版本 bump：源码资源引用 / SW 缓存名 / 所有回归套件的 S1 断言同步

用二进制替换以保留 sw.js 的 BOM 与原换行；verify_*_v3277 是 32.77 产物校验脚本，跳过。
"""
import glob
import os

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), '..'))
REPL = [
    (b'local-server.js?v=79', b'local-server.js?v=80'),
    (b'game.js?v=90', b'game.js?v=91'),
    (b'pve.js?v=14', b'pve.js?v=15'),
    (b'pve.css?v=14', b'pve.css?v=15'),
    (b'battle-v3.css?v=15', b'battle-v3.css?v=16'),
    (b'1.3.86', b'1.3.87'),
    (b'1\\.3\\.86', b'1\\.3\\.87'),
]
SKIP = {'verify_pc_asar_v3277.js'}

targets = [
    os.path.join(ROOT, 'mobile-app', 'www', 'index.html'),
    os.path.join(ROOT, 'mobile-app', 'www', 'sw.js'),
]
targets += sorted(glob.glob(os.path.join(ROOT, 'tools', '*.js')))

changed = []
for p in targets:
    if os.path.basename(p) in SKIP:
        continue
    with open(p, 'rb') as fh:
        data = fh.read()
    new = data
    hits = 0
    for old, rep in REPL:
        n = new.count(old)
        if n:
            new = new.replace(old, rep)
            hits += n
    if new != data:
        with open(p, 'wb') as fh:
            fh.write(new)
        changed.append((os.path.relpath(p, ROOT), hits))

for name, hits in changed:
    print('BUMP %-48s %d' % (name, hits))
print('files changed: %d' % len(changed))
