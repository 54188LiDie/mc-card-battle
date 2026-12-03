# -*- coding: utf-8 -*-
"""v30.8 本地数据存储 APK 验证：本地存档 + 合并保护 + 兑换码输入兜底"""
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
check('回归: SW缓存bump v1.3.3', 'mc-card-battle-v1.3.3' in sw)
check('回归: 长按技能详情', 'attachSkillLongPress' in gm)
check('回归: script版本号v=17', 'js/game.js?v=17' in idx)

# --- v30.8 新增：本地数据存储 ---
check('存储: 客户端saveLocalPlayerData', 'function saveLocalPlayerData' in gm)
check('存储: 启动加载本地存档loadLocalPlayerData', 'loadLocalPlayerData' in gm)
check('存储: 兑换成功落地本地', gm.count('saveLocalPlayerData(); // v30.8') >= 6, '共%d处' % gm.count('saveLocalPlayerData(); // v30.8'))
check('存储: 服务端gems取max合并', 'Math.max(player.gems, msg.data.gems)' in ls)
check('存储: 服务端角色并集合并', '_mergedChars' in ls)
check('兑换: 失焦键盘兜底', 'initRedeemKeyboardFallback' in gm)
check('兑换: 焦点加固preventScroll', 'preventScroll' in gm)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
