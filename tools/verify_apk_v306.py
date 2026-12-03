# -*- coding: utf-8 -*-
"""v30.6 底层逻辑优化 APK 验证：性能 + 架构 + 联机健壮性"""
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

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 性能 ---
check('性能: 战斗日志上限300', 'state.log.splice(0' in ls)
check('性能: 广播共享快照(sharedData构建一次)', 'const sharedData = {' in ls and "Object.assign({}, event, sharedData" in ls)
check('性能: 广播不再per-receiver重算players映射', ls.count('formAbilitiesForPlayer(gp)') == 3)
check('性能: 粒子预算仍在', '_particleBudget' in gm)

# --- 架构 ---
check('架构: 服务端导出CHARACTER_DEFINITIONS', 'global.CHARACTER_DEFINITIONS = CHARACTER_DEFINITIONS' in ls)
check('架构: 前端选人从服务端定义派生', 'window.CHARACTER_DEFINITIONS' in gm and 'Object.keys(defs).map' in gm)
check('架构: 前端保留硬编码兜底', "id: 'steve', name: '史蒂夫'" in gm)
check('架构: 队友过滤isSameTeam仍在', 'function isSameTeam' in ls)

# --- 联机健壮性 ---
check('联机: 死连接清扫器', '_hbSweepTimer' in ls and '60000' in ls)
check('联机: ping下发', "adapter.send('ping')" in ls or "adapter.send(\"ping\")" in ls)
check('联机: 客户端pong回应', "State.ws.send('pong')" in gm)
check('联机: 对局内断线提示', '与主机断开连接，正在尝试重连' in gm)
check('联机: JSON解析容错(客户端)', 'Parse error' in gm)
check('联机: JSON解析容错(主机)', 'message parse error' in ls)

# --- 回归关键点 ---
check('回归: 村庄选人character传递', 'character: data.character' in ls)
check('回归: SW缓存bump', "mc-card-battle-v1.3.1" in sw)
check('回归: 立即开始按钮', 'btn-force-start' in idx)
check('回归: 长按技能详情', 'attachSkillLongPress' in gm)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
