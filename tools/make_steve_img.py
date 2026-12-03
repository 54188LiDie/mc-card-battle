# -*- coding: utf-8 -*-
# v29: 程序化绘制史蒂夫像素画贴图（透明背景PNG，彻底解决白背景/黑块问题）
from PIL import Image

S = 16  # 逻辑像素 16x16

# 颜色表（RGBA）
C = {
    'hair':  (59, 42, 26, 255),
    'skin':  (198, 152, 117, 255),
    'white': (245, 245, 245, 255),
    'iris':  (60, 52, 142, 255),
    'nose':  (150, 106, 74, 255),
    'mouth': (105, 62, 42, 255),
    'beard': (90, 62, 40, 255),
    'shirt': (0, 165, 165, 255),
    'sleeve':(0, 132, 132, 255),
    'hand':  (198, 152, 117, 255),
    'pants': (66, 66, 138, 255),
    'outline': (25, 20, 16, 255),
}

img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
px = img.load()

def rect(x0, y0, x1, y1, color):  # 含头不含尾
    for y in range(y0, y1):
        for x in range(x0, x1):
            px[x, y] = C[color]

# ---- 头部 (cols 4-11, rows 0-7) ----
rect(4, 0, 12, 2, 'hair')          # 顶部头发
rect(4, 2, 5, 4, 'hair')           # 左侧发
rect(11, 2, 12, 4, 'hair')         # 右侧发
rect(4, 2, 12, 8, 'skin')          # 脸
# 眼睛（row 3）：白+紫瞳
rect(5, 3, 6, 4, 'white'); rect(6, 3, 7, 4, 'iris')
rect(9, 3, 10, 4, 'iris'); rect(10, 3, 11, 4, 'white')
# 鼻子（rows 4-5）
rect(7, 4, 9, 6, 'nose')
# 嘴（row 6）+ 胡子下巴（row 7）
rect(6, 6, 10, 7, 'mouth')
rect(5, 7, 11, 8, 'beard')

# ---- 身体 (rows 8-15) ----
rect(5, 8, 11, 13, 'shirt')        # 上衣
rect(3, 8, 5, 12, 'sleeve')        # 左臂袖
rect(11, 8, 13, 12, 'sleeve')      # 右臂袖
rect(3, 12, 5, 14, 'hand')         # 左手
rect(11, 12, 13, 14, 'hand')       # 右手
rect(5, 13, 11, 16, 'pants')       # 裤子

# ---- 描边：对每个非透明像素的透明邻居画深色描边 ----
outline_pixels = []
for y in range(S):
    for x in range(S):
        if px[x, y][3] != 0:
            for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
                nx, ny = x+dx, y+dy
                if 0 <= nx < S and 0 <= ny < S and px[nx, ny][3] == 0:
                    outline_pixels.append((nx, ny))
for (x, y) in outline_pixels:
    px[x, y] = C['outline']

# ---- 放大到 256x256（最近邻，保持像素锐利） ----
big = img.resize((256, 256), Image.NEAREST)
out = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\www\images\steve.png'
big.save(out)
print('SAVED', out)
