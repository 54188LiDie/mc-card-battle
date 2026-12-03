# -*- coding: utf-8 -*-
# v32.38 校验：改名/创造进化/地形导电/天候侵蚀/镜头常驻/终末地跳字/AI思考头像
import zipfile, sys, re, os

APK = None
for f in os.listdir('mobile-app/android/app/build/outputs/apk/debug'):
    if f.endswith('.apk'):
        APK = os.path.join('mobile-app/android/app/build/outputs/apk/debug', f)
if not APK:
    print('NO APK FOUND'); sys.exit(2)
print('APK:', APK)

checks = []
z = zipfile.ZipFile(APK)
names = z.namelist()

def read(name):
    for n in names:
        if n.endswith(name):
            return z.read(n).decode('utf-8', 'ignore')
    return ''

server = read('js/local-server.js')
game = read('js/game.js')
html = read('index.html')
board = read('css/board.css')
style = read('css/style.css')
battlecss = read('css/battle-v3.css')
swjs = read('sw.js')
keybinds = read('js/keybinds.js')

def C(desc, *conds):
    checks.append((desc, all(conds)))

# S2 改名
C('S2 改名 破晓之战S6创世之力', '<title>破晓之战S6创世之力</title>' in html, 'S6 创世之力' in html)
# 创造进化
C('S3 创造进化核心', 'function createGenesisDeck' in server, 'function mergeGenesisCards' in server,
  "case 'merge_cards':" in server, "mode === 'genesis' ? 2" in server)
C('S4 抽2+手牌上限10', "state.mode === 'genesis' ? 2 : (nextPlayer.chestMinecartActive ? 2 : 1)" in server,
  'if (p && p.isGenesis) return 10 +' in server)
C('S5 前端合成入口', "selectMode('genesis', this)" in html, 'window.toggleMergeMode' in game,
  "action: 'merge_cards'" in game, 'merge-mode-btn' in html)
# 地形导电+天候侵蚀
C('S6 导电地块', "cell.conductiveTurns = 3;" in server, "if (room) broadcastGameState(room, { event: 'terrain_conductive'" in server,
  'conductive_cell' in server)
C('S7 天候侵蚀', 'function tickWeatherTerrainElements' in server, "heat: 'fire', cold: 'ice', storm: 'lightning', clear: 'nature'" in server,
  'envOnly: true, silent: true' in server, "event: 'weather_terrain_sweep'" in server)
# 镜头常驻
C('S8 镜头常驻', 'function centerCameraOnPiece' in game, 'function markCamInteract' in game,
  'function recenterCameraIfIdle' in game, len(re.findall(r'markCamInteract\(\)', game)) >= 5)
# 终末地跳字
C('S9 终末地跳字', 'endfieldFloatPop' in board, 'background-clip: text' in board,
  '.float-text.float-elem-lightning' in board)
# AI思考头像
C('S10 AI思考头像', 'ai-thinking-face' in game, 'ai-thinking-face' in style, 'characterId: current.characterId' in server)
# 导电渲染
C('S11 导电地块渲染', 'function renderConductiveCells' in game, '.cell-conductive-mark' in board)
# 版本号
C('S12 版本参数', 'local-server.js?v=64' in html, 'game.js?v=70' in html, 'board.css?v=53' in html, 'css/battle-v3.css?v=4' in html)
C('S13 天候随机侵蚀', 'opts.all' in server, '约1/3' in server)
C('S14 视角锁定', 'State._camInit' in game)
C('S15 流浪者：定义/商店/AI池/技能case/落霜tick/白名单', "'wanderer': { id: 'wanderer', name: '流浪者'" in server,
  "case 'slow_arrow': {" in server, "case 'fine_snow': {" in server, "case 'frost_fall': {" in server,
  'function tickFrostZones' in server, "'wanderer', 'creeper', 'zui_ye']" in server,
  server.count('frostZones: state.frostZones || [],') + server.count('frostZones: room.state.frostZones || [],') >= 2)
C('S16 流浪者前端：选目标/highlight/渲染/CSS/贴图', "skillId === 'frost_fall' ||" in game,
  'function renderFrostZones' in game, '.board-cell.frost-zone' in board)
C('S17 苦力怕：定义/技能/爆炸/分身/被动', "'creeper': { id: 'creeper', name: '苦力怕'" in server,
  "case 'creeper_copy': {" in server, "case 'creeper_vanish': {" in server,
  "case 'creeper_blast': {" in server, "case 'creeper_soul_swap': {" in server,
  'function creeperExplode' in server, 'function isVanished' in server,
  'creeper_clone' in server, 'chargedCreeper' in server)
C('S18 苦力怕前端+贴图', "creeper_soul_swap" in game, 'vanish-active' in board,
  'function createCreeperCopyFx' in game or 'creeper_copy' in game,
  any(n.endswith('images/creeper.jpg') for n in names),
  any(n.endswith('images/creeper_charged.jpg') for n in names),
  any(n.endswith('images/wanderer.jpg') for n in names))
C('S19 罪烨：定义/技能/被动/虚影/火盾/大招', "'zui_ye': { id: 'zui_ye', name: '罪烨'" in server,
  "case 'flame_slash': {" in server, "case 'ash_burn': {" in server,
  "case 'ember_ghost': {" in server, "case 'jun_yan_armor': {" in server,
  'function zuiyeApplyBurn' in server, 'function zuiyeOnFireHit' in server,
  'zuiye_phantom' in server, 'zuiyeFireShield' in server, "'wanderer', 'creeper', 'zui_ye']" in server)
C('S20 罪烨前端+CSS+贴图', "skillId === 'flame_slash'" in game, "case 'jun_yan_armor':" in game,
  'zuiye-phantom' in board, 'zuiye-ult-aura' in board, 'zuiye-flame-cell' in board,
  any(n.endswith('images/zuiye.jpg') for n in names))
C('S21 流浪者技能目标修复（细雪/焚烬坐标兜底 + 落霜敌我过滤）',
  'let fsX = data.targetX, fsY = data.targetY' in server,
  'let abX = data.targetX, abY = data.targetY' in server,
  'const fsById = state.players.find(' in server,
  'const abById = state.players.find(' in server,
  'const judge = caster || null;' in server,
  'isSameTeam(state, p, judge)' in server,
  "if (String(s.ownerId) === String(judge.id)) return;" in server,
  'frostZoneStrike(room, state, zone, caster);' in server,
  "const mustPickEnemy = ['fine_snow', 'ash_burn', 'poison_arrow']" in game,
  "|| skillId === 'flame_slash' || skillId === 'fine_snow' || skillId === 'ash_burn' ||" in game)
C('S23 横屏UI：新结构（self-slot/boss-slot/ult-slot/卡牌信息/旋转提示）', 'id="self-slot"' in html, 'id="boss-slot"' in html, 'id="ult-slot"' in html, 'id="card-info-dock"' in html, 'id="rotate-hint"' in html, 'battle-top' in html, 'battle-bottom' in html)
C('S24 横屏UI：battle-v3.css 样式（网格布局/玩家面板/技能按钮/竖屏提示）', '.battle-main' in battlecss, '.player-panel' in battlecss, '.skill-btn' in battlecss, '#rotate-hint' in battlecss, '.hand-area' in battlecss, 'skill-btn.stance-active' in battlecss)
# v32.48 快捷键/键位编辑器/闪避S键/余火2回合
C('S25 v32.48 快捷键+键位编辑器+闪避S', 'Keybinds' in html and 'js/keybinds.js?v=1' in html,
  'KeyW' in game and "code === 'KeyS'" in game and 'key-cap key-cap-r' in game,
  'pkzs_keybind_slots_v1' in keybinds, 'kb-edit-overlay' in battlecss,
  'key-cap key-cap-static' in html and '>S</span>' in html)
C('S26 v32.48 余火2回合+复活随机', "duration: 2, source: 'ember_ghost'" in server,
  '进入虚影状态2个大回合' in server, 'player_respawn' in server, 'checkDeath: checkDeath' in server)
C('S27 v32.48 sw缓存1.3.58', '1.3.58' in swjs, '/public/js/keybinds.js' in swjs)

ok = sum(1 for d, r in checks if r)
for d, r in checks:
    print(('PASS' if r else 'FAIL'), '|', d)
print()
print('========== verify_apk_v3238: %d/%d ==========' % (ok, len(checks)))
sys.exit(0 if ok == len(checks) else 1)
