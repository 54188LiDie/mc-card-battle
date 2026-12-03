# -*- coding: utf-8 -*-
"""处理实体303两形态贴图 -> 棋盘用256x256"""
import os
from PIL import Image

SRC1 = r"D:\ai游戏制作\WorkBuddy\3031(3).jpeg"
SRC2 = r"D:\ai游戏制作\WorkBuddy\裁剪旋转 (3).jpeg"
OUT = r"C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\www\images"
os.makedirs(OUT, exist_ok=True)

for p in (SRC1, SRC2):
    im = Image.open(p)
    print(os.path.basename(p), im.size, im.mode)

# 形态1(镰刀)：人物居中，镰刀伸向左侧 —— 裁剪主体
im1 = Image.open(SRC1).convert("RGB")
w, h = im1.size
sx, sy = w / 1080.0, h / 1080.0
c1 = im1.crop((int(300*sx), int(30*sy), int(1080*sx), int(1060*sy)))

# 形态2(太刀)：人物偏左，大剑在右
im2 = Image.open(SRC2).convert("RGB")
w2, h2 = im2.size
sx2, sy2 = w2 / 1080.0, h2 / 1080.0
c2 = im2.crop((int(120*sx2), int(360*sy2), int(1080*sx2), int(1080*sy2)))

for name, c in (("entity303_form1.jpg", c1), ("entity303_form2.jpg", c2)):
    cw, ch = c.size
    side = min(cw, ch)
    # 居中取正方形
    left = (cw - side) // 2
    top = max(0, int((ch - side) * 0.35))  # 偏上取人物
    sq = c.crop((left, top, left + side, top + side)).resize((256, 256), Image.LANCZOS)
    sq.save(os.path.join(OUT, name), quality=92)
    print("saved", name, sq.size)
