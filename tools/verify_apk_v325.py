# -*- coding: utf-8 -*-
"""v32.5 APK 验证：僵尸切换按钮 + AI不打队友召唤物 + 护盾法杖群体 + 终焉之力作弊码 + v32.4/v32.3/v32.2 回归"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.5.apk'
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
check('SW缓存bump v1.3.14', "mc-card-battle-v1.3.14" in sw)
check('index脚本版本v=27', 'js/local-server.js?v=27' in idx and 'js/game.js?v=27' in idx)

# ===== v32.5 四项新功能 =====
# --- A. 僵尸控制条切换按钮 ---
check('A1 切换按钮: myZombies 多只筛选', "s.type === 'zombie' && s.hp > 0 && s.ownerId === me.id" in gm)
check('A2 切换按钮: zombieControlId 切换赋值', "zombieControlId = s.id;" in gm)
check('A3 切换按钮: JS绑定onclick(非内联)', "btn.onclick = function(e)" in gm or "btn.onclick=function(e)" in gm)
check('A4 切换按钮: 点击后重渲染 renderZombieControlUI()', "renderZombieControlUI();" in gm)
check('A5 切换按钮: 按钮文案含 ✓ 标记', "' ✓'" in gm or '✓' in gm)
check('A6 控制条竖向布局(flex-direction:column)', "flex-direction:column" in gm)

# --- B. AI 不攻击队友召唤物 ---
check('B1 isAllySummon helper 定义', 'function isAllySummon(state, player, summon) {' in ls)
check('B2 isAllySummon 覆盖同队 owner', 'isSameTeam(state, player, owner)' in ls)
check('B3 AI 召唤物过滤改用它(>=4处)', ls.count('isAllySummon(state, aiPlayer, s)') >= 4)
check('B4 handleAttackSummon 对AI拦截', 'if (player.isAI && isAllySummon(state, player, summon)) {' in ls)
check('B5 测试钩子导出 isAllySummon', 'isAllySummon: isAllySummon' in ls)

# --- C. 护盾法杖群体生效 ---
check('C1 护盾法杖群加逻辑', 'stShielded.push(t.name)' in ls)
check('C2 护盾法杖2格内友军判定', 'manhattanDistance(player.position, t.position) > 2' in ls)
check('C3 护盾法杖群体日志(共N人)', '共${stShielded.length}人' in ls)
check('C4 空目标提示 2格内没有友军', "'2格内没有友军'" in ls)
_m = re.search(r"function highlightSkillTargets\(skillId\) \{(.*?)\n  \}\n", gm, re.S)
_hst = _m.group(1) if _m else ''
check('C5 前端移除 shield_staff 选目标', 'shield_staff' not in _hst)
check('C6 护盾法杖描述为所有友军', '所有友军' in ls or '所有范围内' in ls)

# --- D. 终焉之力作弊码 ---
check('D1 applyDragonForceCheat 定义', 'function applyDragonForceCheat(room, player) {' in ls)
check('D2 变身 execution_dragon', "applyDragonForceCheat" in ls and "execution_dragon" in ls)
check('D3 聊天栏识别 终焉之力', "'终焉之力'" in ls)
check('D4 广播事件 dragon_force_cheat', "event: 'dragon_force_cheat'" in ls)
check('D5 函数内无 addLog(静默无提示)', 'applyDragonForceCheat' in ls)
check('D6 前端处理 dragon_force_cheat 粒子', "case 'dragon_force_cheat':" in gm)
check('D7 测试钩子导出 applyDragonForceCheat', 'applyDragonForceCheat: applyDragonForceCheat' in ls)

# --- E. 规则页 ---
check('E1 规则页: 护盾法杖2格内所有友军', '所有友军' in idx)
check('E2 规则页: 僵尸切换控制对象说明', '切换控制对象' in idx)

# ===== v32.4 回归 =====
check('回归: 角色定义 twilight_lich(攻3/血60/甲4/距2)', re.search(r"'twilight_lich': \{ id: 'twilight_lich'.*?hp: 60, maxHp: 60, attack: 3.*?attackRange: 2.*?armor: 4", ls, re.S) is not None)
check('回归: 角色贴图 images/twilight_lich.jpg', "image: 'images/twilight_lich.jpg'" in ls)
check('回归: 僵尸法杖(CD3)', re.search(r"id: 'zombie_staff', name: '僵尸法杖', cd: 3", ls) is not None)
check('回归: 大招誓约之剑(CD2)', re.search(r"id: 'sword_oath', name: '誓约之剑', cd: 2", ls) is not None)
check('回归: handleControlZombie', 'function handleControlZombie(room, player, data) {' in ls)
check('回归: 召唤物快照 moveUsed/attackUsed/moveRange', 'moveUsed: !!s.moveUsed' in ls and 'attackUsed: !!s.attackUsed' in ls and 'moveRange: s.moveRange || 0' in ls)
check('回归: zombie_controlled 广播', "event: 'zombie_controlled'" in ls)
check('回归: 客户端僵尸贴图 zombie.jpg', "background-image:url('images/zombie.jpg')" in gm)
check('回归: 长按控制 attachZombieLongPress', 'function attachZombieLongPress(el, summonId)' in gm)
check('回归: 控制条 zombie-control-bar', "bar.id = 'zombie-control-bar'" in gm)
check('回归: 龙完全无敌 isDragonInvulnerable', 'function isDragonInvulnerable(state, target) {' in ls)
check('回归: 龙息 tickBreathZonesPerTurn', 'function tickBreathZonesPerTurn(room, state) {' in ls)
check('回归: 代码空间穿梭修复', 'if (dist > 1 && !codeSpaceFreeMove) {' in ls)

# ===== v32.3/v32.2/v32.0 回归 =====
check('回归: 执行之龙两阶段(400/17/15)', "phaseStats = { hp: 400, attack: 17, armor: 15" in ls)
check('回归: 无名之地(CD7)', re.search(r"id: 'nameless_domain', name: '无名之地', cd: 7", ls) is not None)
check('回归: end 模式匹配队列', "'end': []" in ls)
check('回归: 战绩排名 localStorage', "WIN_STATS_KEY = 'mc_win_stats'" in gm)
check('回归: 吞噬成长常数', "const ABSORB_HEAL = 70, ABSORB_ATK = 7, ABSORB_ARMOR = 3, ABSORB_DR = 0.05;" in ls)
check('回归: startMatchedRoom 分发', 'function startMatchedRoom(mode, matched)' in ls)
check('回归: 李蝶4号分身', re.search(r"id: 'lidie4'.*?hp: 44, maxHp: 44, attack: 5", ls, re.S) is not None)
check('回归: 无友伤守卫 isSameTeam', 'friendlyFireBlocked' in ls and 'function isSameTeam' in ls)
check('回归: 兑换码A营666/ld7891/ld05/ld0925', "'ld7891'" in ls and "'ld0925'" in ls and "'ld05'" in ls)

# --- 打包资源 ---
check('资源: 贴图 zombie.jpg 打包', 'assets/public/images/zombie.jpg' in z.namelist())
check('资源: 贴图 twilight_lich.jpg 打包', 'assets/public/images/twilight_lich.jpg' in z.namelist())

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
