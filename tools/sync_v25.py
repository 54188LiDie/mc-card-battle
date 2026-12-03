# -*- coding: utf-8 -*-
"""v25 sync: www -> android assets (mtime-based incremental)"""
import os, shutil, sys

SRC = r"c:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\www"
DST = r"c:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\src\main\assets\public"

copied, removed = 0, 0
src_files = {}
for root, dirs, files in os.walk(SRC):
    for f in files:
        p = os.path.join(root, f)
        rel = os.path.relpath(p, SRC)
        src_files[rel] = p

dst_files = {}
for root, dirs, files in os.walk(DST):
    for f in files:
        p = os.path.join(root, f)
        rel = os.path.relpath(p, DST)
        dst_files[rel] = p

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

# remove dst files no longer in src (skip cordova dirs)
for rel in list(dst_files.keys()):
    if rel not in src_files:
        dp = os.path.join(DST, rel)
        try:
            os.remove(dp)
            removed += 1
        except OSError:
            pass

print("copied:", copied, "removed:", removed)

# verify critical cordova files
cv = os.path.join(DST, "cordova.variables.gradle")
bg = os.path.join(DST, "..", "..", "build.gradle")
print("cordova.variables.gradle exists:", os.path.exists(cv))
ok = False
try:
    with open(bg, "r", encoding="utf-8") as fh:
        content = fh.read()
    ok = "apply from" in content and "cordova.variables.gradle" in content
    print("build.gradle apply-from ok:", ok)
    print("cdvPluginPostBuildExtras present:", "cdvPluginPostBuildExtras" in content)
except Exception as e:
    print("build.gradle read fail:", e)
