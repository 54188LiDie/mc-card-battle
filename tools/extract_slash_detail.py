# -*- coding: utf-8 -*-
import os, cv2
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'outputs', 'vfx_ref')
p = r'C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-11\Ori\2d8774766b2e6c2c4d285c1c3f3afbce.mp4'
cap = cv2.VideoCapture(p)
for t in [1.70, 1.78, 1.82, 1.86, 1.94, 2.00, 2.06, 2.14]:
    cap.set(cv2.CAP_PROP_POS_MSEC, t*1000)
    ok, f = cap.read()
    if not ok: print('MISS', t); continue
    f = f[200:950, 600:1950]
    out = os.path.join(OUT, 'slash_t%03d.png' % int(t*100))
    cv2.imwrite(out, f)
    print(out, f.shape)
# 大招斩击高清
p2 = r'C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-11\Ori\e54b73793cdf35f269904336edeef240.mp4'
cap2 = cv2.VideoCapture(p2)
for t in [2.43, 3.03, 3.34, 3.94, 4.55]:
    cap2.set(cv2.CAP_PROP_POS_MSEC, t*1000)
    ok, f = cap2.read()
    if not ok: continue
    f = f[200:950, 500:2000]
    out = os.path.join(OUT, 'ult2_t%03d.png' % int(t*100))
    cv2.imwrite(out, f)
    print(out, f.shape)
