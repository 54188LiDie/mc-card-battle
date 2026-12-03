import os, subprocess, re
import imageio_ffmpeg
from PIL import Image, ImageDraw

ff = imageio_ffmpeg.get_ffmpeg_exe()
base = r"C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-11\Ori"
out = r"C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\tools\_chara_frames"
os.makedirs(out, exist_ok=True)

videos = [
    ("01_blaster1", "0d06f326982fb7dd7accbe8e1bda8748.mp4"),
    ("02_blaster2", "bba6b142806fbb239fcde0c66220d089.mp4"),
    ("03_blaster1_white", "5de50ea0e5dd3db90a9c10e710bbf564.mp4"),
    ("04_blaster2_white", "40fb0c9a112ba962f1bd42716a44e8a1.mp4"),
    ("05_spin1_red", "2d8774766b2e6c2c4d285c1c3f3afbce.mp4"),
    ("06_spin2_red", "63cef336ec860a3f90c7d92da10dac5d.mp4"),
    ("07_spin2_normal", "098a72c7317324a07d3031ef82d2361a.mp4"),
    ("08_ult", "e54b73793cdf35f269904336edeef240.mp4"),
]

CELL_W, CELL_H = 320, 200
COLS, ROWS = 4, 3

for tag, name in videos:
    src = os.path.join(base, name)
    d = subprocess.run([ff, "-i", src], capture_output=True, text=True, errors="ignore")
    dur = 0
    m = re.search(r"Duration:\s*(\d+):(\d+):([\d.]+)", d.stderr)
    if m:
        dur = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
    print(tag, name, "duration", round(dur, 2))
    frames = []
    n = COLS * ROWS
    for i in range(n):
        t = min(dur - 0.05, (i + 0.3) * dur / n) if dur > 0 else i * 0.2
        tmp = os.path.join(out, tag + "_f%02d.jpg" % i)
        subprocess.run([ff, "-y", "-ss", "%.3f" % t, "-i", src, "-frames:v", "1",
                        "-vf", "scale=%d:%d:force_original_aspect_ratio=decrease,pad=%d:%d:(ow-iw)/2:(oh-ih)/2:black" % (CELL_W, CELL_H, CELL_W, CELL_H),
                        "-q:v", "4", tmp], capture_output=True)
        if os.path.exists(tmp):
            frames.append((t, tmp))
    if frames:
        sheet = Image.new("RGB", (CELL_W * COLS, CELL_H * ROWS), (16, 16, 20))
        draw = ImageDraw.Draw(sheet)
        for i, (t, p) in enumerate(frames):
            im = Image.open(p).convert("RGB")
            x, y = (i % COLS) * CELL_W, (i // COLS) * CELL_H
            sheet.paste(im, (x, y))
            draw.rectangle([x, y, x + 62, y + 18], fill=(0, 0, 0))
            draw.text((x + 4, y + 3), "%.2fs" % t, fill=(255, 255, 255))
        dst = os.path.join(out, tag + "_sheet.jpg")
        sheet.save(dst, quality=88)
        print("  ->", dst, "frames", len(frames))
print("done")
