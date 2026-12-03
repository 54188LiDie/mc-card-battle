# -*- coding: utf-8 -*-
"""v30.7 局域网直接联机 APK 验证：自动搜索 + 扫码主机面板 + 明文流量放行"""
import zipfile, sys, io

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'
z = zipfile.ZipFile(APK)
names = z.namelist()

def read(n):
    return z.read('assets/public/' + n).decode('utf-8')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')
qrlib = z.read('assets/public/js/lib_qrcode.js').decode('utf-8', 'ignore')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- v30.7 新增：局域网直接联机 ---
check('联机: 二维码库已打包', 'QR Code Generator' in qrlib and len(qrlib) > 50000, '%d bytes' % len(qrlib))
check('联机: index.html引入二维码库', 'js/lib_qrcode.js' in idx)
check('联机: 自动搜索主机scanLanHosts', 'window.scanLanHosts' in gm and '/api/host-info' in gm)
check('联机: 扫描目标带端口(Map ip->port)', 'const targets = new Map()' in gm)
check('联机: 一键连接connectHostAddr', 'window.connectHostAddr' in gm)
check('联机: 主机面板二维码showHostPanelModal', 'window.showHostPanelModal' in gm and 'createImgTag' in gm)
check('联机: 电脑端主机入口hostpc', 'hostpc' in gm and '联机主机运行中' in gm)
check('联机: 自动联机优先+回退离线', 'State._autoRemote' in gm and '无法连接主机' in gm)
check('联机: 打开弹窗自动搜索', 'scanLanHosts();' in gm)

# --- 回归关键点（继承v30.6） ---
check('回归: 广播共享快照', 'const sharedData = {' in ls)
check('回归: 队友过滤isSameTeam', 'function isSameTeam' in ls)
check('回归: 村庄选人character传递', 'character: data.character' in ls)
check('回归: SW缓存bump v1.3.2', 'mc-card-battle-v1.3.2' in sw)
check('回归: 长按技能详情', 'attachSkillLongPress' in gm)
check('回归: script版本号v=16', 'js/game.js?v=16' in idx)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
