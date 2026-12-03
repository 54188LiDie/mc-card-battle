# -*- coding: utf-8 -*-
"""提取指定时间点的原始高清帧，可裁剪棋盘区域。"""
import os, sys, json
import cv2

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'outputs', 'vfx_ref')
os.makedirs(OUT, exist_ok=True)

# key -> (path, [times], crop (x1,y1,x2,y2) or None)
JOBS = {
    's1s1': (r'C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-11\Ori\0d06f326982fb7dd7accbe8e1bda8748.mp4',
             [0.30, 0.36, 0.42, 0.50, 0.60, 0.75], (700, 200, 1900, 950)),
    's2s1': (r'C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-11\Ori\21171bc7bcd9cd2ab50bee96a9d66f32.mp4',
             [0.42, 0.50, 0.55, 0.61, 0.68], (700, 200, 1900, 950)),
    's2s2': (r'C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-11\Ori\098a72c7317324a07d3031ef82d2361a.mp4',
             [0.75, 0.90, 1.03, 1.28, 1.41], (700, 200, 1900, 950)),
    'ult':  (r'C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-11\Ori\e54b73793cdf35f269904336edeef240.mp4',
             [1.82, 2.12, 2.43, 3.03, 3.34, 3.94, 4.55, 4.85], (400, 100, 2100, 1000)),
}

if __name__ == '__main__':
    for key, (path, times, crop) in JOBS.items():
        cap = cv2.VideoCapture(path)
        for t in times:
            cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
            ok, frame = cap.read()
            if not ok:
                print('MISS', key, t); continue
            if crop:
                x1, y1, x2, y2 = crop
                frame = frame[y1:y2, x1:x2]
            out = os.path.join(OUT, '%s_t%03d.png' % (key, int(t * 100)))
            cv2.imwrite(out, frame)
            print(out, frame.shape)
        cap.release()
