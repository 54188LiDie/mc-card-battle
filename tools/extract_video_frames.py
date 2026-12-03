# -*- coding: utf-8 -*-
"""从参考视频提取等间隔关键帧，拼成 contact sheet 供分析。"""
import os, sys, json
import cv2

VIDEOS = {
    'ult': r'C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-11\Ori\e54b73793cdf35f269904336edeef240.mp4',
    'skill1_stage1': r'C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-11\Ori\0d06f326982fb7dd7accbe8e1bda8748.mp4',
    'skill2_stage2': r'C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-11\Ori\098a72c7317324a07d3031ef82d2361a.mp4',
    'skill2_stage1': r'C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-11\Ori\21171bc7bcd9cd2ab50bee96a9d66f32.mp4',
    'slash_redblack': r'C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-11\Ori\2d8774766b2e6c2c4d285c1c3f3afbce.mp4',
}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'outputs', 'vfx_ref')
os.makedirs(OUT, exist_ok=True)
COLS, ROWS, TW = 5, 4, 300
CELL_W, CELL_H = TW, int(TW * 9 / 16) + 22

def sheet(path, key):
    cap = cv2.VideoCapture(path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    dur = n / fps
    W = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    H = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    count = COLS * ROWS
    print('%s: %.2fs %dfps %dx%d %d frames' % (key, dur, fps, W, H, n))
    canvas = None
    if dur <= 0:
        cap.release(); return
    for i in range(count):
        t = dur * i / count
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, frame = cap.read()
        if not ok:
            continue
        h = int(frame.shape[0] * TW / frame.shape[1])
        frame = cv2.resize(frame, (TW, h))
        cell = __import__('numpy').zeros((CELL_H, CELL_W, 3), dtype='uint8')
        cell[:h, :TW] = frame
        cv2.putText(cell, '%.2fs' % t, (6, h + 16), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1, cv2.LINE_AA)
        if canvas is None:
            canvas = __import__('numpy').zeros((CELL_H * ROWS, CELL_W * COLS, 3), dtype='uint8')
        r, c = divmod(i, COLS)
        canvas[r * CELL_H:(r + 1) * CELL_H, c * CELL_W:(c + 1) * CELL_W] = cell
    cap.release()
    if canvas is not None:
        out = os.path.join(OUT, key + '_sheet.jpg')
        cv2.imwrite(out, canvas, [cv2.IMWRITE_JPEG_QUALITY, 88])
        print('  ->', out)

if __name__ == '__main__':
    targets = sys.argv[1:] or list(VIDEOS.keys())
    for k in targets:
        p = VIDEOS.get(k)
        if p and os.path.exists(p):
            sheet(p, k)
        else:
            print('MISSING', k, p)
