# -*- coding: utf-8 -*-
# v30.5 APK 验证：电脑端本地主机 + 手机联机对战
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'

checks = []
def check(name, ok, detail=''):
    checks.append(ok)
    print(('PASS' if ok else 'FAIL') + ' | ' + name + ((' | ' + detail) if detail else ''))

z = zipfile.ZipFile(APK)
def read(name):
    return z.read('assets/public/' + name).decode('utf-8', errors='ignore')

ls = read('js/local-server.js')
gm = read('js/game.js')
html = read('index.html')
sw = read('sw.js')

# ---- 主机接入接口（local-server.js 双端复用）----
check('服务端: attachRealSocket接口', 'attachRealSocket: function' in ls)
check('服务端: handleRealDisconnect断连处理', 'handleRealDisconnect' in ls)
check('服务端: welcome带seq防乱序', 'welcomeSeq = (playerInfo.welcomeSeq || 0) + 1' in ls)
check('服务端: set_user_data不收空角色列表', "msg.data.characters.length > 0" in ls)
check('服务端: 断连判胜广播game_over', 'opponentDisconnected: true' in ls)

# ---- 手机端联机UI ----
check('前端: 主菜单联机对战入口', 'showJoinHostModal()' in html and '联机对战' in html)
check('前端: 连接主机按钮', 'connectToHost()' in html or 'connectToHost' in gm)
check('前端: _remoteServer连接优先', "if (State._remoteServer)" in gm)
check('前端: onopen同步set_user_data', "type: 'set_user_data'" in gm)
check('前端: 空角色列表不发', "_chars && _chars.length > 0" in gm)
check('前端: welcome seq守卫', 'State._welcomeSeq' in gm)
check('前端: 记住主机地址', "localStorage.setItem('mc_host_ip'" in gm)
check('前端: 返回离线模式按钮', 'disconnectHost' in gm)
check('前端: 断线提示', 'opponentDisconnected' in gm)

# ---- 回归关键点 ----
check('回归: force_start立即开始', "case 'force_start':" in ls)
check('回归: 村庄选人传character', 'character: data.character' in ls)
check('回归: 长按技能详情', 'attachSkillLongPress' in gm)
check('回归: 高亮排除建筑格>=9处', gm.count('isBuildingAtFE(x') >= 9, 'count=' + str(gm.count('isBuildingAtFE(x')))

check('SW: 缓存版本已bump', 'mc-card-battle-v1.3.0' in sw)

fails = [i for i, ok in enumerate(checks) if not ok]
print('===== 结果: %d/%d PASS =====' % (len(checks) - len(fails), len(checks)))
sys.exit(1 if fails else 0)
