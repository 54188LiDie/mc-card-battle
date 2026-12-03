# -*- coding: utf-8 -*-
"""启动 electron(desktop-app) 并用 node CDP 探针测试兑换码输入，一条命令内完成"""
import subprocess, os, time, urllib.request, json, sys

ROOT = r'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17'
env = {k: v for k, v in os.environ.items() if k not in ('ELECTRON_RUN_AS_NODE', 'ELECTRON_OVERRIDE_DIST_PATH') and 'proxy' not in k.lower()}

elec = subprocess.Popen([
    ROOT + '/node_modules/electron/dist/electron.exe',
    '--remote-debugging-port=9225',
    ROOT + '/desktop-app'
], env=env, cwd=ROOT + '/desktop-app')

try:
    # 等 CDP 就绪
    cdp_ok = False
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(30):
        time.sleep(1)
        try:
            r = opener.open('http://127.0.0.1:9225/json/version', timeout=3)
            cdp_ok = True
            break
        except Exception:
            continue
    print('cdp ready:', cdp_ok)
    if cdp_ok:
        node = r'C:/Users/admin/.workbuddy/binaries/node/versions/22.22.2-3/node.exe'
        probe = ROOT + '/tools/probe_v308_cdp.js'
        src = open(probe, encoding='utf-8').read().replace('9224', '9225')
        open(probe, 'w', encoding='utf-8').write(src)
        rr = subprocess.run([node, probe], env=env, cwd=ROOT, capture_output=True, text=True, timeout=90, encoding='utf-8', errors='replace')
        print(rr.stdout)
        if rr.returncode != 0 and rr.stderr:
            print('STDERR:', rr.stderr[-800:])
finally:
    elec.terminate()
    try:
        elec.wait(5)
    except Exception:
        elec.kill()
