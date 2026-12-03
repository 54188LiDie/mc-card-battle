# -*- coding: utf-8 -*-
"""同步 电脑端：mobile-app/www -> desktop-app/www (mtime-based incremental mirror)

电脑端(Electron)通过 HTTP 从 desktop-app/www 提供静态资源，
并通过 host-server.js require desktop-app/www/js/local-server.js 运行游戏逻辑，
因此完整镜像 mobile-app/www 即可让 PC 端与手机端保持同一版本。
"""
import os, shutil

ROOT = r"c:\Users\admin\WorkBuddy\2026-06-25-10-42-17"
SRC = os.path.join(ROOT, "mobile-app", "www")
DST = os.path.join(ROOT, "desktop-app", "www")

copied, removed = 0, 0

src_files = {}
for root, dirs, files in os.walk(SRC):
    for f in files:
        p = os.path.join(root, f)
        src_files[os.path.relpath(p, SRC)] = p

dst_files = {}
for root, dirs, files in os.walk(DST):
    for f in files:
        p = os.path.join(root, f)
        dst_files[os.path.relpath(p, DST)] = p

for rel, sp in src_files.items():
    dp = os.path.join(DST, rel)
    need = False
    if not os.path.exists(dp):
        need = True
    else:
        s_m = os.path.getmtime(sp)
        d_m = os.path.getmtime(dp)
        if abs(s_m - d_m) > 1 or os.path.getsize(sp) != os.path.getsize(dp):
            need = True
    if need:
        os.makedirs(os.path.dirname(dp), exist_ok=True)
        shutil.copy2(sp, dp)
        copied += 1

# 删除 desktop 中多余文件（保持纯镜像；desktop-app/www 无 PC 专属文件）
for rel in list(dst_files.keys()):
    if rel not in src_files:
        try:
            os.remove(os.path.join(DST, rel))
            removed += 1
        except OSError:
            pass

print("copied:", copied, "removed:", removed)

# 校验关键文件存在
for key in ["index.html", "sw.js", "js/local-server.js", "js/game.js",
            "css/board.css", "css/mobile-v2.css", "images/lidie4.jpg",
            "images/boss_storm_p1.jpg", "images/symbiote.jpg"]:
    p = os.path.join(DST, key)
    print(("OK  " if os.path.exists(p) else "MISS") + " " + key)
