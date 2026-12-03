# -*- coding: utf-8 -*-
"""还原 v33.48 轻量化前的原始视频/BGM（从 tools/_assets_original_v3348/）"""
import os, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKUP = os.path.join(ROOT, 'tools', '_assets_original_v3348')
WWW = os.path.join(ROOT, 'mobile-app', 'www')

n = 0
for root, dirs, files in os.walk(BACKUP):
    for f in files:
        rel = os.path.relpath(os.path.join(root, f), BACKUP)
        dst = os.path.join(WWW, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(os.path.join(root, f), dst)
        n += 1
        print('还原', rel)
print('共还原 %d 个文件' % n)
