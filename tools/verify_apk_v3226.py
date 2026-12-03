# -*- coding: utf-8 -*-
"""v32.26 APK 内容验证：zipfile 解 APK 内 assets 做关键点断言
覆盖：天候系统 / 祭坛 / 地形改造 / 森林掩护+高地 / 8角色平衡 / AI三档难度 + 全量回归
"""
import zipfile, re, sys, os

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'
if not os.path.exists(APK):
    APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.26.apk'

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
au = rd('js/audio.js')

def B(x):
    return bool(x)

# ============ 版本 ============
report('V01 版本号 index (game?v=47 / local-server?v=46 / board.css?v=39 / mobile-v2.css?v=17)',
       'js/game.js?v=47' in idx and 'js/local-server.js?v=46' in idx
       and 'board.css?v=39' in idx and 'mobile-v2.css?v=17' in idx)
report('V02 Service Worker v1.3.35', "CACHE_NAME = 'mc-card-battle-v1.3.35'" in sw)

# ============ 天候系统 ============
report('V03 WEATHER_TYPES 5 种（clear/storm/fog/heat/cold）',
       all(("id: '%s', name:" % k) in ls for k in ['clear', 'storm', 'fog', 'heat', 'cold']))
report('V04 轮换周期 WEATHER_CYCLE=3 + 牌堆双晴天', 'const WEATHER_CYCLE = 3;' in ls
       and "return ['clear', 'clear'].concat(rest);" in ls)
report('V05 weatherAt 按 3 大回合取天气', 'function weatherAt(bigTurn, deck)' in ls)
report('V06 refreshWeather 挂在新一轮开始（isNextTurn 分支）',
       B(re.search(r"if \(isNextTurn\) \{[\s\S]{0,400}refreshWeather\(room, state\);", ls)))
report('V07 回合开始结算 tickWeatherAtTurnStart',
       'function tickWeatherAtTurnStart(room, state, player)' in ls
       and 'tickWeatherAtTurnStart(room, state, nextPlayer);' in ls)
report('V08 雷雨：最高单位 4 点真伤（直接扣血无视护盾）',
       B(re.search(r"w\.id === 'storm'[\s\S]{0,900}被【雷雨】劈中，受到\$\{dmg\}点真实伤害", ls)))
report('V09 酷暑：非水域单位 -2', B(re.search(r"w\.id === 'heat'[\s\S]{0,600}id === 'water'", ls)))
report('V10 寒潮：护甲 -2 + cold_chill 到期还原',
       B(re.search(r"w\.id === 'cold'[\s\S]{0,600}cold_chill", ls))
       and "e.type === 'cold_chill'" in ls and '_prevArmor' in ls)
report('V11 浓雾射程 -1 挂在 handleAttack（effectiveAttackRange）',
       'const atkRangeNow = effectiveAttackRange(state, player);' in ls
       and '浓雾中射程' in ls)

# ============ 祭坛 ============
report('V12 ALTAR 地形类型', "ALTAR: { id: 'altar', name: '远古祭坛'" in ls)
report('V13 generateBoard 放置祭坛并记 board._altar',
       B(re.search(r"board\[altarPick\.y\]\[altarPick\.x\] = \{ \.\.\.TERRAIN_TYPES\.ALTAR[\s\S]{0,120}board\._altar = altarPick;", ls)))
report('V14 结束回合占领 updateAltarOccupation',
       'function updateAltarOccupation(room, state, player)' in ls
       and 'updateAltarOccupation(room, state, player);' in ls)
report('V15 祭坛增益 ALTAR_BUFF {draw:1, shield:4, heal:2}',
       'const ALTAR_BUFF = { draw: 1, shield: 4, heal: 2 };' in ls)
report('V16 祭坛 +1 抽牌被消费',
       'const altarDrawBonus = nextPlayer._altarExtraDraw || 0;' in ls)
report('V17 createGameState 初始 weather+altar',
       B(re.search(r'weatherDeck,[\s\S]{0,200}weather: \{[\s\S]{0,300}altar: altarPos', ls)))
report('V18 天候+祭坛进入两处快照',
       'weather: room.state.weather || null' in ls
       and 'weather: state.weather || null' in ls
       and 'altar: room.state.altar || null' in ls
       and 'altar: state.altar || null' in ls)

# ============ 地形改造 / 地形互动 ============
report('V19 森林掩护：远程伤害 -2（距离>1 才生效，排除召唤物来源）',
       B(re.search(r"v32\.26 森林掩护[\s\S]{0,900}tCell\.id === 'forest'[\s\S]{0,200}manhattanDistance\(attacker\.position, target\.position\) > 1[\s\S]{0,160}damage = Math\.max\(1, damage - 2\);", ls)))
report('V20 高地视野：贴山 +1（isPlayerOnHighland）',
       'function isPlayerOnHighland(board, player)' in ls
       and B(re.search(r'effectiveAttackRange\(state, player\) \{[\s\S]{0,400}isPlayerOnHighland', ls)))
report('V21 水桶浇灭岩浆 → 平原',
       B(re.search(r"v32\.26 地形改造：水桶可以浇灭[\s\S]{0,700}TERRAIN_TYPES\.PLAIN[\s\S]{0,800}reason: 'water_bucket'", ls)))
report('V22 岩浆桶煮沸水域 → 岩浆',
       B(re.search(r"lava_bucket[\s\S]{0,1200}v32\.26 地形改造：如果目标站在水域上[\s\S]{0,300}TERRAIN_TYPES\.LAVA", ls)))
report('V23 火矢煮沸水域 → 岩浆',
       B(re.search(r"case 'fire_arrow'[\s\S]{0,1600}v32\.26 地形改造：火矢射入水域", ls)))

# ============ AI 难度 ============
report('V24 AI_DIFFICULTY 三档（easy/normal/hard）',
       all(("easy:" in ls or "'easy'" in ls) for _ in [0])
       and "easy:   { id: 'easy'," in ls and "normal: { id: 'normal'," in ls and "hard:   { id: 'hard'," in ls)
report('V25 createAIGame 读取 aiDifficulty',
       B(re.search(r"aiDifficulty: AI_DIFFICULTY\[data\.aiDifficulty\] \? data\.aiDifficulty : 'normal'", ls)))
report('V26 AI 技能失误率 skillMissRate', 'skillMissRate' in ls and '_aiDiff.skillMissRate' in ls)
report('V27 AI 思考延迟随难度 thinkMs', 'aiDiffOf(room).thinkMs' in ls)
report('V28 AI 有效射程统一 aiAtkRangeNow',
       'const aiAtkRangeNow = effectiveAttackRange(state, aiPlayer);' in ls
       and 'aiAtkRangeNow' in ls)
report('V29 AI 天气走位 findWeatherAwareMove',
       'function findWeatherAwareMove(state, aiPlayer, enemies, room)' in ls
       and B(re.search(r'_aiDiff\.useEnv[\s\S]{0,300}findWeatherAwareMove\(state, aiPlayer', ls)))

# ============ 角色平衡（v32.26 微调） ============
report('V30 唤魔者 hp36 / fangs cd2',
       B(re.search(r"'evoker': \{[\s\S]{0,300}hp: 36, maxHp: 36", ls))
       and B(re.search(r"'evoker': \{[\s\S]{0,1600}fangs[\s\S]{0,200}cd: 2,", ls)))
report('V31 白昼 attack 6 / chargedAttack 9',
       B(re.search(r"'baizhou': \{[\s\S]{0,300}hp: 35, maxHp: 35, attack: 6, chargedAttack: 9", ls)))
report('V32 刹 hp22', B(re.search(r"'sha': \{[\s\S]{0,300}hp: 22, maxHp: 22", ls)))
report('V33 幻术师 armor 3', B(re.search(r"'illusionist': \{[\s\S]{0,300}armor: 3", ls)))
report('V34 凋灵 hp45', B(re.search(r"'wither': \{[\s\S]{0,300}hp: 45, maxHp: 45", ls)))
report('V35 金契傀儡 stomp cd3', B(re.search(r"'golem_golden': \{[\s\S]{0,1200}stomp[\s\S]{0,200}cd: 3,", ls)))
report('V36 猪灵祭司 attack 3', B(re.search(r"'piglin_priest': \{[\s\S]{0,300}attack: 3,", ls)))

# ============ 前端 ============
report('V37 天候横幅 DOM + 渲染函数',
       'id="weather-banner"' in idx and 'function renderWeatherBanner(' in gs)
report('V38 难度选择 DOM + 持久化',
       'id="ai-difficulty-row"' in idx and 'window.selectDifficulty' in gs
       and 'mc_ai_difficulty' in gs)
report('V39 create_ai_game 载荷带 aiDifficulty',
       'aiDifficulty: State.aiDifficulty || ' in gs)
report('V40 祭坛渲染 renderAltarCells + 地形改造 applyTerrainChange',
       'function renderAltarCells(' in gs and 'function applyTerrainChange(' in gs)
report('V41 新事件处理（weather_change/strike/chill/altar_captured/altar_buff/terrain_changed）',
       all(("case '%s'" % e) in gs for e in
           ['weather_change', 'weather_strike', 'weather_chill', 'altar_captured', 'altar_buff', 'terrain_changed']))

# ============ 全量回归 ============
report('V42 回归：终极进化金锭（函数 + 注入20张）',
       'function grantEvolutionTurnGold' in ls and 'i < 20' in ls)
report('V43 回归：时停易伤2大回合 + 巫妖王57/10',
       '持续2个大回合' in ls and 'LICH_SHIELD_AMOUNT = 10;' in ls)
report('V44 回归：BGM + 采样库', 'BGM_LIB' in au and 'SAMPLE_LIB' in au)
report('V45 回归：AI 寻路 findPathStep / findWanderMove',
       'function findPathStep' in ls and 'function findWanderMove' in ls)
report('V46 回归：蓄力上限4 + 贴图资源',
       'const CHARGE_MAX_LEVEL = 4;' in ls
       and z.read(P + 'images/baizhou.jpg')[:3] == b'\xff\xd8\xff'
       and z.read(P + 'videos/baizhou_ult.mp4')[4:8] == b'ftyp')

n = len(results)
print('===== APK VERIFY: %d/%d PASS =====' % (sum(results), n))
sys.exit(0 if all(results) else 1)
