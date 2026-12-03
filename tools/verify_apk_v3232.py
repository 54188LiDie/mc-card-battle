# -*- coding: utf-8 -*-
"""v32.32 冰术师+跳字体系 APK 内容验证
覆盖：版本号 / 冰术师角色定义+AI三处+商店 / 四技能分支 / 被动霜寒体质 / hp_float通用跳字 /
      激流7伤+每回合3次 / 末影珍珠3金 / 三叉戟1格导电 / 前端白名单+元素着色+特效CSS / v32.28~v32.31 回归
"""
import zipfile, re, sys, os

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.32.apk'
if not os.path.exists(APK):
    APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'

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
report('V01 版本号 index (local-server?v=51 / game?v=53 / board.css?v=44)',
       'js/local-server.js?v=51' in idx and 'js/game.js?v=53' in idx and 'css/board.css?v=44' in idx)
report('V02 Service Worker v1.3.41', "CACHE_NAME = 'mc-card-battle-v1.3.41'" in sw)

# ============ v32.32 冰术师 ============
report('V01A 冰术师角色定义：法师 epic 攻2血45距3 + 四技能 + 贴图引用',
       B(re.search(r"'ice_mage': \{ id: 'ice_mage', name: '冰术师', rarity: 'epic', icon: '❄️', class: '法师', image: 'images/ice_mage\.jpg', hp: 45, maxHp: 45, attack: 2", ls))
       and "{ id: 'ice_wall', name: '冰墙', cd: 3," in ls
       and "{ id: 'ice_chunk_impact', name: '冰块冲击', cd: 2," in ls
       and "{ id: 'ice_shield', name: '冰盾', cd: 3," in ls
       and "{ id: 'ice_ult', name: '冰冰冰', cd: 4," in ls)
report('V01B 冰术师被动：冰伤-33% / 火伤+10% / 冰盾未指定元素转冰',
       B(re.search(r"ice_mage'[\s\S]{0,80}dmgElement === 'ice'[\s\S]{0,200}damage \* 0\.67", ls))
       and B(re.search(r"damage \* 1\.1", ls))
       and 'hasIceShield' in ls)
report('V01C 冰术师 AI 三处：AI_CHAR_POOL / 商店 / 射程表+优先级',
       "'sha', 'baizhou', 'drowned_king', 'ice_mage']" in ls
       and "{ id: 'ice_mage', name: '冰术师', rarity: 'epic', icon: '❄️', price: 250" in ls
       and "'ice_wall': 1, 'ice_chunk_impact': 4, 'ice_shield': 0, 'ice_ult': 3" in ls
       and "'ice_chunk_impact': 1, 'ice_ult': 2, 'ice_wall': 3, 'ice_shield': 4" in ls)
report('V01D 冰墙/冰块冲击/冰盾/冰冰冰 四个服务端 case',
       all(("case '%s':" % s) in ls for s in ['ice_wall', 'ice_chunk_impact', 'ice_shield', 'ice_ult']))
report('V01E 冰冻状态：handleMove拒绝 + 跳过回合（stun||frozen）',
       "e.type === 'frozen'" in ls
       and B(re.search(r"rejectMove\('frozen'", ls)))
report('V01F tickIceChunks 定义+大回合挂钩+测试钩子导出',
       'function tickIceChunks(room, state)' in ls
       and B(re.search(r'tickIceChunks\(room, state\);', ls))
       and 'tickIceChunks: tickIceChunks,' in ls)
report('V01G 广播白名单 hasIceShield×2 + riptideUses×2 + iceChunks×2',
       ls.count('hasIceShield: gp.hasIceShield || false,') == 2
       and ls.count('riptideUses: gp.riptideUsesThisTurn || 0,') == 2
       and 'iceChunks: room.state.iceChunks || [],' in ls
       and 'iceChunks: state.iceChunks || [],' in ls)
report('V01H 通用 hp_float 广播（含元素+来源）',
       B(re.search(r"event: 'hp_float'[\s\S]{0,400}sourceName", ls))
       and 'event: \'hp_float\'' in ls)
report('V01I 前端冰术师注册：useSkill白名单 + 图标名映射 + 高亮 + 音效特效',
       "skillId === 'ice_chunk_impact' || skillId === 'ice_ult'" in gs
       and "'ice_wall': '🧊', 'ice_chunk_impact': '🎯', 'ice_shield': '🛡️', 'ice_ult': '🌨️'" in gs
       and "'ice_wall': '冰墙', 'ice_chunk_impact': '冰块冲击', 'ice_shield': '冰盾', 'ice_ult': '冰冰冰'" in gs
       and 'case \'ice_chunk_impact\':' in gs and 'case \'ice_ult_cast\':' in gs)
report('V01J 前端通用选目标（onCellClick 通用分支修复）',
       "State.actionMode === 'skill_target' && State.skillTargetId" in gs)
report('V01K 元素跳字着色：fire红/ice蓝/lightning黄/nature绿',
       '.float-text.float-elem-fire' in bc and '.float-text.float-elem-ice' in bc
       and '.float-text.float-elem-lightning' in bc and '.float-text.float-elem-nature' in bc
       and 'float-elem-fire' in gs and 'float-elem-ice' in gs)
report('V01L 跳字去重 markFloatShown + handleHpFloatEvent',
       gs.count('markFloatShown') >= 2 and gs.count('handleHpFloatEvent') >= 2)
report('V01M 蓝色冲击波特效 + 三尖刺地刺 + 迷雾消散 CSS',
       '.blue-shockwave' in bc and '.spike-fx' in bc
       and '@keyframes fogDissolve' in bc and 'ground-trap-spike' in gs)
report('V01N 冰块巡航渲染 + ice_chunk_move 事件 + CSS',
       'renderIceChunks' in gs and 'ice_chunk_move' in gs and '.ice-chunk-fx' in bc)
report('V01O 冰术师贴图已打包', P + 'images/ice_mage.jpg' in z.namelist()
       and z.read(P + 'images/ice_mage.jpg')[:3] == b'\xff\xd8\xff')

# ============ v32.32 需求杂项 ============
report('V02A 激流伤害 15→7（近战×1.1）',
       "const rpDmg = Math.round(7 * ((player.drownedForm || 'melee') === 'melee' ? 1.1 : 1));" in ls)
report('V02B 激流每回合3次限制',
       'if ((player.riptideUsesThisTurn || 0) >= 3)' in ls
       and 'player.riptideUsesThisTurn = (player.riptideUsesThisTurn || 0) + 1;' in ls)
report('V02C 末影珍珠售价 3 金',
       "pearl_card:    { name: '末影珍珠', icon: '🟢', cost: 3," in ls)
report('V02D 三叉戟周围1格移动+导电',
       B(re.search(r'function applyCellEntryEffects\(room, state, unit\)', ls))
       and B(re.search(r"trap\.kind !== 'trident'[\s\S]{0,60}return false", ls))
       and 'applyConductive(unit, 1, state, tridentOwner);' in ls)

# ============ v32.28 新卡回归 ============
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
       B(re.search(r"isCampfire\) newHtml = .<div class=.ground-trap-icon.>🔥</div>", gs))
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

# ===== v32.29 AI 移动修复 回归 =====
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

# ===== v32.30 地形与技能属性联动 回归 =====
report('V33 新地形类型 冰山/毒雾（v32.30）',
       "ICE: { id: 'ice', name: '冰山', passable: false" in ls
       and "POISON: { id: 'poison', name: '毒雾'" in ls)
report('V34 terrainHit 中央调度 + 燃烧地块/进入点燃（v32.30）',
       'function terrainHit(room, state, x, y, element, attacker, sourceName)' in ls
       and 'state.board[y][x].burning = 7;' in ls
       and 'applyTerrainBurn(unit, 3, state)' in ls
       and 'applyCellEntryEffects(room, state, player)' in ls)
report('V35 岩浆+水→黑曜石、山脉4击、水域2火/1冰（v32.30）',
       '拾得一张【黑曜石】' in ls
       and 'cell.terrainHits >= 4' in ls
       and 'cell.fireHits >= 2' in ls
       and "setTerrain(TERRAIN_TYPES.ICE, 'water_frozen'" in ls)
report('V36 祭坛限定觉醒之战 + 每回合+1金锭（v32.30）',
       'generateBoard(8, mapId, isEvolution)' in ls
       and 'player.gold = (player.gold || 0) + altarGold;' in ls)
report('V37 冰雹每大回合削甲1（v32.30）',
       B(re.search(r'p\.armor = Math\.max\(0, \(p\.armor \|\| 0\) - 1\)', ls))
       and "name: '冰雹'" in ls
       and "cold_chill', duration: 1, coldArmor: 2" not in ls)
report('V38 前端地形状态渲染 + 新地形样式（v32.30）',
       'function renderTerrainStates()' in gs
       and "case 'terrain_strike':" in gs
       and '.board-cell.ice' in bc
       and '.burning-cell' in bc)

# ===== v32.31 溺尸王 回归 =====
report('V39 角色定义：溺尸王 射手/战士 epic 攻5血30甲4距2 + 四技能 + 贴图引用',
       B(re.search(r"'drowned_king': \{ id: 'drowned_king', name: '溺尸王', rarity: 'epic', icon: '🔱', class: '射手/战士', image: 'images/drowned_king\.jpg', hp: 30, maxHp: 30, attack: 5", ls))
       and "{ id: 'lightning_rod', name: '引雷', cd: 2," in ls
       and "{ id: 'riptide', name: '激流', cd: 0," in ls
       and "{ id: 'drowned_form_switch', name: '转换', cd: 2," in ls
       and "ultimate: { id: 'trident_carnival', name: '三叉戟狂欢', cd: 3," in ls)
report('V40 出生近战初始化 armor+3 + drownedForm',
       "(charData.armor || 0) + (charData.id === 'drowned_king' ? 3 : 0)" in ls
       and "drownedForm: charData.id === 'drowned_king' ? 'melee' : undefined" in ls)
report('V41 AI 三处：AI_CHAR_POOL / 商店 / 优先级+射程表（v32.32 池含冰术师）',
       "'sha', 'baizhou', 'drowned_king', 'ice_mage']" in ls
       and "{ id: 'drowned_king', name: '溺尸王', rarity: 'epic', icon: '🔱', price: 250" in ls
       and "'trident_carnival': 1, 'lightning_rod': 2, 'drowned_form_switch': 3, 'riptide': 4" in ls
       and "'lightning_rod': 4, 'riptide': 6, 'drowned_form_switch': 0, 'trident_carnival': 0" in ls)
report('V42 引雷：7电磁+雷雨30%攻真伤+导电+落点三叉戟+lightning_strike',
       B(re.search(r"case 'lightning_rod':[\s\S]{0,3000}applyDamage\(lrTarget, 7, state, player\)", ls))
       and B(re.search(r"case 'lightning_rod':[\s\S]{0,3000}applyConductive\(lrTarget, lrStorm \? 2 : 1, state, player\)", ls))
       and B(re.search(r"case 'lightning_rod':[\s\S]{0,3000}Math\.round\(player\.attack \* 0\.3\)", ls))
       and B(re.search(r"case 'lightning_rod':[\s\S]{0,3000}kind: 'trident'", ls))
       and B(re.search(r"case 'lightning_rod':[\s\S]{0,3000}event: 'lightning_strike'", ls)))
report('V43 激流：水域/雷雨门槛 + BFS≤6 + 7伤近战×1.1 + 落格进格触发',
       B(re.search(r"case 'riptide':[\s\S]{0,500}rpCell\.id === 'water'", ls))
       and B(re.search(r"case 'riptide':[\s\S]{0,2000}bfsPathLimited\(state\.board, player\.position\.x, player\.position\.y, rpX, rpY, 6\)", ls))
       and "const rpDmg = Math.round(7 * ((player.drownedForm || 'melee') === 'melee' ? 1.1 : 1));" in ls
       and B(re.search(r"case 'riptide':[\s\S]{0,3000}applyCellEntryEffects\(room, state, player\)", ls)))
report('V44 转换 + 三叉戟狂欢（10+5真伤 导电每层+50% 清除）',
       B(re.search(r"case 'drowned_form_switch':[\s\S]{0,800}player\.drownedForm = 'ranged';[\s\S]{0,400}player\.attack \+= 3;", ls))
       and B(re.search(r"case 'drowned_form_switch':[\s\S]{0,3000}player\.attackRange = 2;", ls))
       and B(re.search(r"case 'trident_carnival':[\s\S]{0,2000}const mult = 1 \+ 0\.5 \* layers;", ls))
       and B(re.search(r"case 'trident_carnival':[\s\S]{0,1500}Math\.round\(10 \* mult\)", ls))
       and B(re.search(r"case 'trident_carnival':[\s\S]{0,1500}Math\.round\(5 \* mult\)", ls))
       and B(re.search(r"case 'trident_carnival':[\s\S]{0,5000}tcKeys\.forEach\(k => delete state\.groundTraps\[k\]\)", ls)))
report('V45 远程普攻：导电每层+15 + 10%攻真伤',
       'const condFlat = 15 * target.conductive;' in ls
       and 'const dkTrue = Math.max(1, Math.round(player.attack * 0.1));' in ls
       and 'applyDamage(target, dkTrue, state, player, { ignoreArmor: true })' in ls)
report('V46 雷雨被动 tickDrownedConductive + 大回合挂钩 + 三叉戟不倒计时',
       'function tickDrownedConductive(room, state)' in ls
       and B(re.search(r'tickDrownedConductive\(room, state\);', ls))
       and "if (trap && trap.kind === 'trident') return;" in ls)
report('V47 广播白名单两处 conductive/drownedForm + 测试钩子',
       ls.count('conductive: gp.conductive || 0,') == 2
       and ls.count('drownedForm: gp.drownedForm || null,') == 2
       and 'bfsPathLimited: bfsPathLimited,' in ls
       and 'tickDrownedConductive: tickDrownedConductive,' in ls)
report('V48 前端白名单 + 导电chip + 三叉戟渲染 + CSS + 贴图打包（v32.32：选目标已通用化）',
       gs.count("skillId === 'lightning_rod' || skillId === 'riptide'") >= 2
       and "State.actionMode === 'skill_target' && State.skillTargetId" in gs
       and "'lightning_rod': '引雷', 'riptide': '激流', 'drowned_form_switch': '转换', 'trident_carnival': '三叉戟狂欢'" in gs
       and "case 'lightning_rod':" in gs
       and "chips.push({ icon: '🔱', text: '导电' + p.conductive" in gs
       and 'ground-trap-trident' in gs and '.ground-trap-trident .ground-trap-icon' in bc
       and '@keyframes tridentPulse' in bc
       and P + 'images/drowned_king.jpg' in z.namelist()
       and z.read(P + 'images/drowned_king.jpg')[:3] == b'\xff\xd8\xff')

n = len(results)
print('===== APK VERIFY: %d/%d PASS =====' % (sum(results), n))
sys.exit(0 if all(results) else 1)
