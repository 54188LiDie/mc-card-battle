import os, subprocess, sys
import imageio_ffmpeg
ff = imageio_ffmpeg.get_ffmpeg_exe()
src = r"C:\Users\admin\Documents\Tencent Files\3587549421\nt_qq\nt_data\Video\2026-11\Ori\ecece06b3ab14914b524b442c43771c3.mp4"
out = r"C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\tools\_ut_frames"
os.makedirs(out, exist_ok=True)
# probe duration
p = subprocess.run([ff, "-i", src], capture_output=True, text=True, errors="ignore")
print([l.strip() for l in p.stderr.splitlines() if "Duration" in l][:1])
# 每 0.4s 抽一帧，最多 24 帧
for i in range(24):
    t = i * 0.4
    dst = os.path.join(out, "f%02d.jpg" % i)
    subprocess.run([ff, "-y", "-ss", "%.2f" % t, "-i", src, "-frames:v", "1", "-q:v", "3", dst],
                   capture_output=True)
print("frames:", len([f for f in os.listdir(out) if f.endswith('.jpg')]))
