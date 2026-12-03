# -*- coding: utf-8 -*-
"""v32.28 丰富卡牌种类 APK 内容验证
覆盖：版本号 / 12张新卡模板 / handleUseCard分支 / 效果tick / 营火tick / 保护减伤 /
      锋利修补挂钩 / getHandLimit / AI收录 / 广播白名单 / 前端图标状态chip / v32.27 回归
"""
import zipfile, re, sys, os

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'
if not os.path.exists(APK):
    APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.28.apk'

results = []
def report(name, ok, detail=''):
    results.append(ok)
    print(('PASS' if ok else 'FAIL') + ' | ' + name + ((' | ' + detail) if detail else ''))

z = zipfile.ZipFile(APK)
P = 'assets/public/'
def rd(p):
    return z.read(P + p).decode('utf-8', 'ignore')

idx = rd('index.html')
sw = rd('sw.js')
ls = rd('js/local-server.js')
gs = rd('js/game.js')
bc = rd('css/board.css')
m2 = rd('css/mobile-v2.css')

def B(x):
    return bool(x)

NEW_CARDS = ['mending', 'protection_book', 'sharpness_book', 'shulker_shell', 'guardian_eye',
  'nether_star', 'snowball', 'thunder_cloud', 'campfire', 'bottle_of_enchanting', 'stonecutter', 'brewing_stand']

# ============ 版本 ============
report('V01 版本号 index (local-server?v=49 / game?v=51 / board.css?v=42)',
       'js/local-server.js?v=49' in idx and 'js/game.js?v=51' in idx and 'css/board.css?v=42' in idx)
report('V02 Service Worker v1.3.39', "CACHE_NAME = 'mc-card-battle-v1.3.39'" in sw)

# ============ v32.28 新卡 ============
report('V03 12张新卡全部进入 CARD_TEMPLATES（含稀有度）',
       all(B(re.search(r"\{ id: '%s'[\s\S]{0,220}rarity: '(common|rare|epic|legendary)'" % c, ls)) for c in NEW_CARDS))
report('V04 handleUseCard 12个手写分支',
       all("card.id === '%s'" % c in ls for c in NEW_CARDS))
report('V05 雪球/切石机在通用damage分支之前（分支顺序正确）',
       ls.index("card.id === 'snowball'") < ls.index("card.type === 'damage'")
       and ls.index("card.id === 'stonecutter'") < ls.index("card.type === 'damage'"))
report('V06 可闪名单包含雪球/切石机', "'snowball', 'stonecutter']" in ls)
report('V07 效果tick：守卫之眼/雷云/下界之星/保护/修补',
       all(k in ls for k in ["e.type === 'guardian_mark'", "e.type === 'thunder_cloud'",
                             "e.type === 'nether_star'", "e.type === 'protection'", "e.type === 'mending'"]))
report('V08 天候联动判定用 weather.id（对象取值）',
       "state.weather && state.weather.id === 'cold'" in ls and "state.weather && state.weather.id === 'storm'" in ls)
report('V09 营火tick：kind=campfire 敌烧友疗 + campfire_burn 广播',
       B(re.search(r"trap\.kind === 'campfire'[\s\S]{0,900}type: 'burn'", ls))
       and "event: 'campfire_burn'" in ls and "event: 'campfire_lit'" in ls)
report('V10 applyDamage 保护固定减伤-2',
       B(re.search(r"e\.type === 'protection'[\s\S]{0,300}hpDamage = Math\.max\(1, hpDamage - 2\)", ls)))
report('V11 handleAttack 挂钩：锋利+5层耗 / 修补回4血',
       B(re.search(r"e\.type === 'sharpness'[\s\S]{0,400}sharp\.stacks--", ls))
       and B(re.search(r"e\.type === 'mending'[\s\S]{0,300}mendHeal", ls)))
report('V12 isControlImmune 纳入下界之星', "e.type === 'control_immune' || e.type === 'nether_star'" in ls)
report('V13 getHandLimit + 旧固定7上限全替换',
       'function getHandLimit(p)' in ls and not re.search(r'7 - \w+\.hand\.length', ls))
report('V14 AI selfBuffTypes 收录 v32.28 卡',
       B(re.search(r"'mending', 'protection_book', 'sharpness_book', 'shulker_shell', 'nether_star', 'brewing_stand', 'campfire', 'bottle_of_enchanting'", ls)))
report('V15 广播白名单 handLimitBonus', 'handLimitBonus: gp.handLimitBonus || 0,' in ls)
report('V16 前端：12卡图标', all(("'%s': '" % c) in gs for c in NEW_CARDS))
report('V17 前端：6状态chip + 负面清单',
       all(k in gs for k in ["'guardian_mark':", "'thunder_cloud':", "'nether_star':", "'mending':", "'protection':", "'sharpness':"])
       and "'guardian_mark','thunder_cloud']" in gs)
report('V18 前端：营火渲染 + 自助卡直用 + CSS',
       B(re.search(r"trap\.kind === 'campfire'[\s\S]{0,300}🔥", gs))
       and "card.id === 'bottle_of_enchanting' || card.id === 'brewing_stand'" in gs
       and '.ground-trap-campfire' in bc and '@keyframes campfireFlicker' in bc)

# ============ v32.27 回归 ============
report('V19 回归：氛围层/闪电/粒子函数',
       'function ensureWeatherAmbient()' in gs and 'function syncWeatherAmbient(weather)' in gs
       and 'function spawnStormStrikeFx(targetId)' in gs and 'function spawnBurstAt(' in gs)
report('V20 回归：打击感 hit-crit + heavy 震屏',
       "(d.isCritical || (d.damage || 0) >= 15) ? 'hit-crit' : 'hit-flash'" in gs
       and "if (isUltimate) shakeBoard('heavy');" in gs)
report('V21 回归：死亡溶解 + 血条脉冲',
       B(re.search(r'piece-die-out[\s\S]{0,120}setTimeout\(\(\) => el\.remove\(\), 650\)', gs))
       and '.piece-hp-bar.hp-low .piece-hp-fill' in bc)
report('V22 回归：WEATHER_TYPES 5 种 + CYCLE=3',
       all(("id: '%s', name:" % k) in ls for k in ['clear', 'storm', 'fog', 'heat', 'cold'])
       and 'const WEATHER_CYCLE = 3;' in ls)
report('V23 回归：祭坛 + AI难度 + 地形改造（v32.30：水桶走 terrainHit 水系）',
       "ALTAR: { id: 'altar'" in ls and 'skillMissRate' in ls
       and "terrainHit(room, state, tx, ty, 'water', player, '【水桶】')" in ls)
report('V24 回归：8 角色平衡数值',
       B(re.search(r"'evoker': \{[\s\S]{0,300}hp: 36", ls))
       and B(re.search(r"'wither': \{[\s\S]{0,300}hp: 45", ls))
       and B(re.search(r"'sha': \{[\s\S]{0,300}hp: 22", ls)))
report('V25 贴图/视频资源已打包',
       P + 'images/baizhou.jpg' in z.namelist()
       and z.read(P + 'images/baizhou.jpg')[:3] == b'\xff\xd8\xff')

# ===== v32.29 AI 移动修复 =====
report('V26 getEffectiveMoveRange：减速只能走1格（与 handleMove 同口径）',
       B(re.search(r'function getEffectiveMoveRange\(state, player\)[\s\S]{0,400}move_restricted[\s\S]{0,60}return 1;', ls)))
report('V27 AI 五个寻路函数改用有效移动范围',
       B(re.search(r'function findBestMove\(board, aiPlayer, enemy, state\)[\s\S]{0,200}getEffectiveMoveRange', ls))
       and 'const maxIdx = Math.min(path.length - 1, Math.max(1, moveRange));' in ls
       and B(re.search(r'function findWanderMove\(board, aiPlayer, state\)[\s\S]{0,200}getEffectiveMoveRange', ls))
       and B(re.search(r'function findRetreatMove\(board, aiPlayer, enemies, state\)[\s\S]{0,200}getEffectiveMoveRange', ls)))
report('V28 tryAIMove 落地兜底 + aiMoveLockedReason 硬控判定',
       'function aiCanStandAt(state, aiPlayer, x, y)' in ls
       and 'function tryAIMove(room, aiPlayer, target)' in ls
       and B(re.search(r'function aiMoveLockedReason\(aiPlayer\)[\s\S]{0,400}move_ban', ls))
       and 'if (aiMoveLockedReason(aiPlayer)) return false;' in ls)
report('V29 handleMove 拒绝分支返回 false（>=12）且 AI 行动预算 4200',
       ls.count('return rejectMove(') >= 12
       and 'const aiTimeTight = aiElapsed > 4200;' in ls)
report('V30 前端移动高亮同口径（减速高亮1格 + 提示）',
       B(re.search(r"const hasSlow = \(myPlayer\.effects \|\| \[\]\)\.some\(e => e && e\.type === 'move_restricted'\);", gs))
       and 'const range = hasSlow ? 1 : (myPlayer.moveRange || 2);' in gs)
report('V31 刹·觉醒改为冷却1回合（触发写入 skillCooldowns）',
       "ultimate: { id: 'awaken', name: '觉醒', cd: 1," in ls
       and "target.skillCooldowns['awaken'] = 1; // v32.29：觉醒冷却1回合" in ls
       and 'const awakenOnCooldown = !!(target.skillCooldowns' in ls)
report('V32 执行之龙加强（340/8/8、二阶段460/19/16、龙息18、冲撞12|24、能量35、大招6）',
       B(re.search(r"'execution_dragon': \{[^}]*hp: 340, maxHp: 340, attack: 8", ls))
       and 'phaseStats = { hp: 460, attack: 19, armor: 16,' in ls
       and 'const dcDamage = kbMoved === 0 ? 24 : 12;' in ls
       and B(re.search(r'hp: 35,\r?\n\s+maxHp: 35,', ls))
       and "{ id: 'dragon_breath', name: '龙息', cd: 4," in ls)

# ===== v32.30 地形与技能属性联动 =====
report('V31 新地形类型 冰山/毒雾（v32.30）',
       "ICE: { id: 'ice', name: '冰山', passable: false" in ls
       and "POISON: { id: 'poison', name: '毒雾'" in ls)
report('V32 terrainHit 中央调度 + 燃烧地块/进入点燃（v32.30）',
       'function terrainHit(room, state, x, y, element, attacker, sourceName)' in ls
       and 'state.board[y][x].burning = 7;' in ls
       and 'applyTerrainBurn(unit, 3, state)' in ls
       and 'applyCellEntryEffects(room, state, player)' in ls)
report('V33 岩浆+水→黑曜石、山脉4击、水域2火/1冰（v32.30）',
       '拾得一张【黑曜石】' in ls
       and 'cell.terrainHits >= 4' in ls
       and 'cell.fireHits >= 2' in ls
       and "setTerrain(TERRAIN_TYPES.ICE, 'water_frozen'" in ls)
report('V34 祭坛限定觉醒之战 + 每回合+1金锭（v32.30）',
       'generateBoard(8, mapId, isEvolution)' in ls
       and 'player.gold = (player.gold || 0) + altarGold;' in ls)
report('V35 冰雹每大回合削甲1（v32.30）',
       B(re.search(r'p\.armor = Math\.max\(0, \(p\.armor \|\| 0\) - 1\)', ls))
       and "name: '冰雹'" in ls
       and "cold_chill', duration: 1, coldArmor: 2" not in ls)
report('V36 前端地形状态渲染 + 新地形样式（v32.30）',
       'function renderTerrainStates()' in gs
       and "case 'terrain_strike':" in gs
       and '.board-cell.ice' in bc
       and '.burning-cell' in bc)

n = len(results)
print('===== APK VERIFY: %d/%d PASS =====' % (sum(results), n))
sys.exit(0 if all(results) else 1)