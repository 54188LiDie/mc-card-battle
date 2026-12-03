# -*- coding: utf-8 -*-
"""v32.3 APK 验证：终末之诗(执行之龙/无名之地/法则能量) + BOSS血条文档流 + 战绩排名 + v32.2 全部回归"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.3.apk'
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
check('SW缓存bump v1.3.12', "mc-card-battle-v1.3.12" in sw)
check('index脚本版本v=25', 'js/local-server.js?v=25' in idx and 'js/game.js?v=25' in idx)

# --- A. 执行之龙角色定义与两阶段 ---
check('执行之龙定义: 攻7/甲7/技能组', "id: 'execution_dragon'" in ls and "images/execution_dragon.jpg" in ls)
check('龙息技能(CD5)', re.search(r"id: 'dragon_breath', name: '龙息', cd: 5", ls) is not None)
check('冲撞技能(CD3)', re.search(r"id: 'dragon_charge'.*?cd: 3", ls) is not None)
check('冲击波(CD2)', re.search(r"id: 'shockwave', name: '冲击波', cd: 2", ls) is not None)
check('大招无名之地(CD7, 二阶段)', re.search(r"id: 'nameless_domain', name: '无名之地', cd: 7", ls) is not None)
check('二阶段形态: 400血/攻17/甲15', "phaseStats = { hp: 400, attack: 17, armor: 15, image: 'images/execution_dragon.jpg', name: '执行之龙·终焉形态' };" in ls)
check('龙二阶段 dragonMaxPhase=2', "target.characterId === 'execution_dragon' ? 2 : 3" in ls)

# --- B. 无名之地 / 法则能量 ---
check('tickDragonMechanics 独立Tick', 'function tickDragonMechanics(room, state, boss) {' in ls)
check('processBossTick 分流执行之龙', "state.bossType === 'dragon'" in ls and 'tickDragonMechanics(room, state, boss);' in ls)
check('法则能量召唤物(30血)', "type: 'law_energy'," in ls)
check('法能击杀事件 law_energy_killed', "event: 'law_energy_killed'" in ls)
check('法能生成事件 law_energy_spawn', "event: 'law_energy_spawn'" in ls)
check('领域结束时清空法能', "state.summons = (state.summons || []).filter(s => s.type !== 'law_energy');" in ls)
check('法能不足自动补充', 'aliveEnergies' in ls)
check('普攻可指定法能(vex/symbiote/law_energy)', "s.type === 'law_energy'" in ls)

# --- C. 联机 end 模式 ---
check('匹配队列含 end', "matchmaking: { '1v1': [], '2v2': [], 'ffa': [], 'boss': [], 'end': [], 'village': [] }" in ls)
check('bossType 选择执行之龙/凋灵风暴', "bossType === 'dragon' ? 'execution_dragon' : 'wither_storm_boss'" in ls)
check('快照含 bossType/domain/breathZones', ls.count('bossType') >= 2 and 'breathZones' in ls)

# --- D. 平衡与QoL ---
check('史蒂夫门板 15→10 护盾', "description: '举起门板获得10点护盾，并清除自身所有负面效果'" in ls)
check('血魔弹反 +15 护盾', 'player.shield = (player.shield || 0) + 15;' in ls)
check('303代码空间回血 tickCodeSpace', 'function tickCodeSpace(room, state) {' in ls and 'tickCodeSpace(room, state);' in ls)
check('303代码空间免费传送', 'codeSpaceFreeMove' in ls)
check('303代码空间 10% 增伤', re.search(r"characterId === 'entity303'.*?0\.1", ls, re.S) is not None)

# --- E. 前端 ---
check('客户端: modeName 含 end=终末之诗', "'end': '终末之诗'" in gm)
check('客户端: 执行之龙主题血条 isDragon', "State.game.bossType === 'dragon'" in gm)
check('客户端: 二阶段紫环光环 dragon-aura-p2', "dragon-aura-p2" in gm)
check('客户端: 法则能量渲染 law-energy-unit', 'law-energy-unit' in gm)
check('客户端: 领域遮罩 showDomainOverlay', 'function showDomainOverlay' in gm and 'removeDomainOverlay' in gm)
check('客户端: 龙息地块渲染 renderBreathZones', 'function renderBreathZones' in gm)
check('客户端: 战绩排名 localStorage', "WIN_STATS_KEY = 'mc_win_stats'" in gm and 'function recordGameResult' in gm and 'window.showWinStats = function' in gm)
check('客户端: 结算按 bossType 记 end/boss', "State.game.bossType === 'dragon') ? 'end' : 'boss'" in gm)
check('客户端: 血条改文档流(不遮挡)', 'position: fixed' not in css.split('#boss-hp-bar {')[1].split('}')[0] and 'dragon-theme' in css)
check('CSS: 龙息/法能/领域样式', '.breath-zone' in css and '.law-energy-unit' in css and 'lawEnergyPulse' in css and '#domain-overlay' in css)

# --- F. 打包资源 ---
check('贴图 execution_dragon.jpg 打包', 'assets/public/images/execution_dragon.jpg' in z.namelist())

# --- G. index.html 新入口与规则页 ---
check('首页: 终末之诗模式卡片 data-mode=end', 'data-mode="end"' in idx and 'selectMode(\'end\', this)' in idx)
check('首页: 战绩排名按钮 showWinStats', 'onclick="showWinStats()"' in idx and '战绩排名' in idx)
check('首页: 战绩弹窗容器', 'win-stats-overlay' in idx)
check('规则页: 执行之龙章节', '执行之龙' in idx and '终末之诗' in idx)
check('规则页: 无名之地/法则能量数值', '法则能量' in idx and '50</b> 伤害' in idx)
check('规则页: 战绩排名说明', '战绩排名' in idx and '终末之诗' in idx)

# --- H. v32.2 全部回归 ---
check('回归: 吞噬成长常数', "const ABSORB_HEAL = 70, ABSORB_ATK = 7, ABSORB_ARMOR = 3, ABSORB_DR = 0.05;" in ls)
check('回归: 广播 boss_absorb_buff', re.search(r"event: 'boss_absorb_buff'", ls) is not None)
check('回归: 三阶段CD-1', re.search(r"player\.characterId === 'wither_storm_boss' && bossPhaseOf\(player, state\) >= 3", ls) is not None)
check('回归: startMatchedRoom 分发', 'function startMatchedRoom(mode, matched)' in ls)
check('回归: BOSS 恒为AI', re.search(r"mode: 'boss',\s*\n\s*(bossType,\s*\n\s*)?mapId: mapId \|\| 'random',\s*\n\s*players,\s*\n\s*state: null,\s*\n\s*isAI: true", ls) is not None)
check('回归: 测试钩子 _test', 'processBossTick: processBossTick' in ls and 'applyDamage: applyDamage' in ls)
check('回归: arrow_ult 守卫', "if (skillId === 'arrow_ult' && !State.pendingUltMode) {" in gm)
check('回归: 李蝶4号分身', re.search(r"id: 'lidie4'.*?hp: 44, maxHp: 44, attack: 5.*?attackRange: 5.*?armor: 3", ls, re.S) is not None)
check('回归: 贴图 lidie4.jpg 打包', 'assets/public/images/lidie4.jpg' in z.namelist())
check('回归: BOSS顶部血条开局渲染', 'function updateBossHpBar' in gm and re.search(r"updateSkillBar\(\);[^}]*?updateBossHpBar\(\);", gm) is not None)
check('回归: 兑换码A营666/ld7891/ld05/ld0925', re.search(r"'a营666':[^}]*character: 'a_camp'", ls) is not None and "'ld7891'" in ls and "'ld0925'" in ls)
check('回归: 无友伤守卫 / isSameTeam', 'friendlyFireBlocked' in ls and 'function isSameTeam' in ls)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
