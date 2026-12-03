# -*- coding: utf-8 -*-
"""v32.4 APK 验证：暮色巫妖王(4技能+大招) + 僵尸手动控制 + 终末之诗增强 + v32.3/v32.2 回归"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.4.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')
css = read('css/board.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('SW缓存bump v1.3.13', "mc-card-battle-v1.3.13" in sw)
check('index脚本版本v=26', 'js/local-server.js?v=26' in idx and 'js/game.js?v=26' in idx)

# --- A. 暮色巫妖王角色定义与商店/AI池 ---
check('角色定义 twilight_lich(攻3/血60/甲4/距2)', re.search(r"'twilight_lich': \{ id: 'twilight_lich'.*?hp: 60, maxHp: 60, attack: 3.*?attackRange: 2.*?armor: 4", ls, re.S) is not None)
check('角色贴图 images/twilight_lich.jpg', "image: 'images/twilight_lich.jpg'" in ls)
check('AI池含 twilight_lich', "'lidie4', 'twilight_lich']" in ls)
check('商店角色暮色巫妖王(250)', "{ id: 'twilight_lich', name: '暮色巫妖王', rarity: 'epic'" in ls and 'price: 250' in ls)

# --- B. 四技能定义 ---
check('护盾法杖(CD2)', re.search(r"id: 'shield_staff', name: '护盾法杖', cd: 2", ls) is not None)
check('僵尸法杖(CD3)', re.search(r"id: 'zombie_staff', name: '僵尸法杖', cd: 3", ls) is not None)
check('瞬移(CD2)', re.search(r"id: 'blink_teleport', name: '瞬移', cd: 2", ls) is not None)
check('大招誓约之剑(CD2)', re.search(r"id: 'sword_oath', name: '誓约之剑', cd: 2", ls) is not None)

# --- C. 僵尸召唤物与手动控制 ---
check('僵尸召唤物(moveRange/移动标记)', 'function handleControlZombie(room, player, data) {' in ls)
check('僵尸控制走 zombieAction(move/attack)', "if (zCmd === 'move')" in ls and "if (zCmd === 'attack')" in ls)
check('game_action 路由 control_zombie', "case 'control_zombie':" in ls)
check('真人僵尸不自动行动(分流)', 'manualThisRound' in ls and 'processSummonsAtTurnStart' in ls)
check('召唤物快照下发 moveUsed/attackUsed/moveRange', 'moveUsed: !!s.moveUsed' in ls and 'attackUsed: !!s.attackUsed' in ls and 'moveRange: s.moveRange || 0' in ls)
check('控制事件广播 zombie_controlled', "event: 'zombie_controlled'" in ls)

# --- D. 终末之诗增强 ---
check('龙完全无敌 isDragonInvulnerable', 'function isDragonInvulnerable(state, target) {' in ls)
check('龙息每小回合结算 tickBreathZonesPerTurn', 'function tickBreathZonesPerTurn(room, state) {' in ls and 'tickBreathZonesPerTurn(room, state);' in ls)
check('法则能量可被技能攻击(法能分支)', "s.type === 'law_energy'" in ls)
check('代码空间穿梭修复(排除高山拦截)', 'if (dist > 1 && !codeSpaceFreeMove) {' in ls)

# --- E. 前端 ---
check('客户端: 僵尸渲染 zombie-unit', 'zombie-unit' in gm)
check('客户端: 僵尸贴图 images/zombie.jpg', "background-image:url('images/zombie.jpg')" in gm)
check('客户端: 长按控制 attachZombieLongPress', 'function attachZombieLongPress(el, summonId)' in gm)
check('客户端: 控制条 zombie-control-bar', "bar.id = 'zombie-control-bar'" in gm)
check('客户端: 发送 control_zombie 指令', "action: 'control_zombie', summonId: zombieControlId, zombieAction: 'move'" in gm)
check('客户端: zombie_controlled 刷新控制条', "if (zombieControlId) refreshZombieControlUI();" in gm)
check('客户端: 回合切换退出控制', "if (zombieControlId) exitZombieControl();" in gm)

# --- F. 打包资源 ---
check('贴图 zombie.jpg 打包', 'assets/public/images/zombie.jpg' in z.namelist())
check('贴图 twilight_lich.jpg 打包', 'assets/public/images/twilight_lich.jpg' in z.namelist())

# --- G. index.html 规则页 ---
check('规则页: 暮色巫妖王章节', '暮色巫妖王' in idx and '👑 暮色巫妖王（辅助）' in idx)
check('规则页: 僵尸长按控制说明', '长按僵尸图标可控制其行动' in idx)
check('规则页: 龙息5个小回合', '5 个小回合' in idx or '5个小回合' in idx)
check('规则页: 执行之龙完全无敌', '完全无敌' in idx)
check('规则页: 法则能量可被普攻与技能攻击', '可被普攻与技能攻击' in idx)
check('规则页: AI优先攻击法则能量', '优先攻击法则能量' in idx)

# --- H. v32.3 回归 ---
check('回归: 执行之龙两阶段(400/17/15)', "phaseStats = { hp: 400, attack: 17, armor: 15" in ls)
check('回归: 无名之地(CD7)', re.search(r"id: 'nameless_domain', name: '无名之地', cd: 7", ls) is not None)
check('回归: end 模式匹配队列', "'end': []" in ls)
check('回归: 战绩排名 localStorage', "WIN_STATS_KEY = 'mc_win_stats'" in gm and 'window.showWinStats = function' in gm)
check('回归: BOSS血条文档流(不遮挡)', 'position: fixed' not in css.split('#boss-hp-bar {')[1].split('}')[0])

# --- I. v32.2/v32.0 回归 ---
check('回归: 吞噬成长常数', "const ABSORB_HEAL = 70, ABSORB_ATK = 7, ABSORB_ARMOR = 3, ABSORB_DR = 0.05;" in ls)
check('回归: startMatchedRoom 分发', 'function startMatchedRoom(mode, matched)' in ls)
check('回归: 测试钩子 _test 扩展', 'handleControlZombie: handleControlZombie' in ls and 'isDragonInvulnerable: isDragonInvulnerable' in ls)
check('回归: 李蝶4号分身', re.search(r"id: 'lidie4'.*?hp: 44, maxHp: 44, attack: 5", ls, re.S) is not None)
check('回归: 无友伤守卫 isSameTeam', 'friendlyFireBlocked' in ls and 'function isSameTeam' in ls)
check('回归: 兑换码A营666/ld7891/ld05/ld0925', "'ld7891'" in ls and "'ld0925'" in ls and "'ld05'" in ls)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
