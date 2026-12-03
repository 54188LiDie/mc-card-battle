# -*- coding: utf-8 -*-
"""v33.21: 把用户提供的黑底白骷髅贴图抠成透明背景（保留封闭眼窝/牙缝），
   生成无黑底 PNG 用于 Gaster Blaster 炮台。"""
from PIL import Image
from collections import deque
import os

SRC = r'C:/Users/admin/Desktop/裁剪旋转.webp'
DST = r'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www/images/sans_blaster_skull.png'

im = Image.open(SRC).convert('RGB')
w, h = im.size
px = im.load()

# 亮度缓存
lum = [[0] * w for _ in range(h)]
for y in range(h):
    for x in range(w):
        r, g, b = px[x, y]
        lum[y][x] = (r * 299 + g * 587 + b * 114) // 1000

DARK = 70          # 视为“黑”的阈值
# 从四边 BFS，找出与边缘连通的黑色区域（真正的背景）
bg = [[False] * w for _ in range(h)]
q = deque()
for x in range(w):
    for y in (0, h - 1):
        if lum[y][x] < DARK and not bg[y][x]:
            bg[y][x] = True; q.append((x, y))
for y in range(h):
    for x in (0, w - 1):
        if lum[y][x] < DARK and not bg[y][x]:
            bg[y][x] = True; q.append((x, y))
while q:
    x, y = q.popleft()
    for nx, ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
        if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx] and lum[ny][nx] < DARK:
            bg[ny][nx] = True; q.append((nx, ny))

out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
op = out.load()
for y in range(h):
    for x in range(w):
        L = lum[y][x]
        if bg[y][x]:
            # 背景：全透明（边缘抗锯齿处给一点过渡）
            op[x, y] = (255, 255, 255, 0)
        else:
            # 骷髅本体：白色不透明；封闭黑（眼窝/牙缝）保留深色不透明；灰阶做半透明过渡
            if L >= 128:
                a = 255
            elif L >= DARK:
                a = int(255 * (L - DARK) / (128 - DARK))  # 边缘灰过渡
            else:
                a = 255  # 封闭在骷髅内部的黑洞，保留
            if L < DARK:
                # 眼窝用极深蓝黑，避免纯黑在深色背景里“消失”
                op[x, y] = (8, 14, 30, a)
            else:
                op[x, y] = (255, 255, 255, a)

# 裁掉四周全透明边
bbox = out.getbbox()
if bbox:
    out = out.crop(bbox)
out.save(DST, 'PNG', optimize=True)
print('saved', DST, out.size, 'bytes', os.path.getsize(DST))

# 复制一份到 PC 镜像（同步脚本会覆盖，这里仅确保即时可用）
print('bg pixels:', sum(1 for y in range(h) for x in range(w) if bg[y][x]))
