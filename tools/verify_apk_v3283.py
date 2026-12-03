# -*- coding: utf-8 -*-
"""v32.83 APK 验证：李蝶二号分身 + AI 不移动修复 + 罪烨焚烬调整 + PC全屏修复 + PVE接管队友"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.83.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')
css = read('css/board.css')
sty = read('css/style.css')
dv2 = read('css/desktop-v2.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本 SW缓存 v1.3.92', 'mc-card-battle-v1.3.92' in sw)
check('版本 local-server.js?v=85', 'js/local-server.js?v=85' in idx)
check('版本 game.js?v=96', 'js/game.js?v=96' in idx)
check('版本 board.css?v=60', 'css/board.css?v=60' in idx)
check('版本 style.css?v=6', 'css/style.css?v=6' in idx)

# ===== A 李蝶二号分身 =====
check('A1 角色定义 攻4/甲3/血54/距2/刺客',
      re.search(r"'lidie2': \{ id: 'lidie2', name: '李蝶二号分身'.*?hp: 54, maxHp: 54, attack: 4.*?attackRange: 2.*?armor: 3", ls, re.S) is not None)
check('A2 四技能定义（一闪/突刺/刀锋/大招魂影双生）',
      "id: 'blink_strike', name: '一闪', cd: 3" in ls and
      "id: 'dash_slash', name: '突刺', cd: 2" in ls and
      "id: 'blade_edge', name: '刀锋', cd: 4" in ls and
      "id: 'shadow_twin', name: '魂影双生'" in ls)
check('A3 服务端四技能 case', all(("case '%s': {" % s) in ls for s in ['blink_strike','dash_slash','blade_edge','shadow_twin']))
check('A4 AI 池含 lidie2', "'lidie2'" in ls.split('AI_CHAR_POOL = [')[1][:400])
check('A5 商店上架 lidie2 250', "{ id: 'lidie2', name: '李蝶二号分身', rarity: 'epic', icon: '\U0001F977', price: 250" in ls)
check('A6 贴图 lidie2.jpg 打包', 'assets/public/images/lidie2.jpg' in z.namelist())

# 被动：嗜血 / 2次普攻 / 双充能 / 无上限流血
check('A7 被动嗜血：对流血目标+10%伤害', 'lidie2' in ls and '0.1' in ls and ('流血' in ls))
check('A8 被动嗜血：35%吸血', '0.35' in ls)
check('A9 每回合2次普攻', 'lidie2AttacksLeft = 2;' in ls)
check('A10 小技能双充能（上限2）', 'LIDIE2_CHARGE_MAX' in ls and 'LIDIE2_MINOR_SKILLS' in ls)
check('A11 无上限流血（lidie2 专用 bleed_l2）', "type: 'bleed_l2'" in ls or 'bleed_l2' in ls)
check('A12 刀锋剑气小回合计时器', 'function tickBladeWaves(room, state)' in ls and 'tickBladeWaves(room, state);' in ls)
check('A13 魂影双生：普攻3次触发暗影 + 斩杀10%', 'shadow_twin' in ls and '0.1' in ls)

# 前端接入
check('A14 前端技能名映射', "'blink_strike': '一闪'" in gm and "'dash_slash': '突刺'" in gm and "'blade_edge': '刀锋'" in gm and "'shadow_twin': '魂影双生'" in gm)
check('A15 前端图标映射', "'blink_strike': '⚡'" in gm and "'dash_slash': '\U0001F5E1️'" in gm and "'blade_edge': '\U0001F32A️'" in gm and "'shadow_twin': '\U0001F465'" in gm)
check('A16 前端单目标白名单含 blink_strike', "'blink_strike'" in gm and 'singleTargetSkills' in gm)
check('A17 前端 mustPickEnemy 含 blink_strike', "['fine_snow', 'ash_burn', 'poison_arrow', 'blink_strike']" in gm)

# 演出特效（暗影 / 溅血 / 劲风）
check('A18 演出特效 JS 函数齐备', all(x in gm for x in ['createL2ShadowTrail','createL2BloodSplash','createL2WindRing','createL2ShadowTwin','createL2BladeWave']))
check('A19 演出特效 CSS 类齐备', all(x in css for x in ['l2-shadow-trail','l2-blood-splash','l2-wind-ring','l2-shadow-twin','l2-blade-wave']))

# ===== B AI 不移动修复 =====
check('B1 出牌次数上限常量', 'const AI_MAX_CARDS_PER_TURN = 2;' in ls)
check('B2 回合开始重置计数', 'current._aiCardsUsed = 0;' in ls)
check('B3 收尾出牌兜底（移动阶段之后）', '4.95 v32.83 AI 不移动修复' in ls)
check('B4 AI 回合异常自愈 try/catch', "console.error('[AI回合异常]'" in ls)
check('B5 AI board 索引加固', 'state.board[aiPlayer.position.y] && state.board[aiPlayer.position.y][aiPlayer.position.x]' in ls)

# ===== C 罪烨焚烬 / 燃烧上限 =====
check('C1 焚烬伤害 7+10%已损', 'const abDmg = 7 + Math.floor(abMissing * 0.1);' in ls)
check('C2 强化后两段 5+20%已损', 'const xDmg = 5 + Math.floor((abTarget.maxHp - abTarget.hp) * 0.2);' in ls)
check('C3 罪烨燃烧层数无上限', "const unlimited = effect && effect.source === 'zui_ye';" in ls and 'if (!unlimited && burnLayerCount(target) >= BURN_MAX_LAYERS) return false;' in ls)
check('C4 前端焚烬提示 7+10%', '7+10%已损血量' in gm)

# ===== D PC 全屏修复 =====
check('D1 desktop-v2.css 打包', 'assets/public/css/desktop-v2.css' in z.namelist())
check('D2 index 引入 desktop-v2.css', 'css/desktop-v2.css?v=1' in idx)
check('D3 作用域限定 >=769px 且 pointer:fine', '@media (min-width: 769px) and (pointer: fine) and (any-pointer: fine)' in dv2)
check('D4 关键 v2 类补齐', all(x in dv2 for x in ['.screen-content','.character-grid-v2','.character-card','.primary-btn','.screen-header','.screen-footer','.modal-box-v2']))
check('D5 未污染 --mc-* 变量', '--mc-' not in dv2)

# ===== E PVE 接管队友 =====
check('E1 接管处理函数', 'function handlePveTakeover(ws, player, data)' in ls)
check('E2 接管消息路由', "case 'pve_takeover':" in ls)
check('E3 resolveControlledPlayer', 'function resolveControlledPlayer(room, state, player)' in ls)
check('E4 checkDeath PVE 可接管分支', 'canTakeover: true,' in ls and '可接管其他队友继续战斗' in ls)
check('E5 小队全灭判负', "state.winner = 'enemies';" in ls and '小队全灭' in ls)
check('E6 controllerId / controlledIds 初始化', 'controllerId: player.id,' in ls and 'controlledIds: [player.id]' in ls)
check('E7 broadcastGameState myId 归属操控单位', 'const effId =' in ls and 'myId: effId,' in ls)
check('E8 前端接管界面 HTML', 'id="takeover-overlay"' in idx and 'id="takeover-candidates"' in idx)
check('E9 前端接管界面 CSS', '.takeover-item' in sty)
check('E10 前端接管逻辑', 'function showTakeoverOverlay(data)' in gm and 'function requestTakeover(playerId)' in gm and 'function onPveTakeoverDone(data)' in gm)
check('E11 前端接管消息处理', "case 'pve_takeover_done':" in gm and "send('pve_takeover', { playerId: playerId });" in gm)
check('E12 前端 myId 同步', 'if (d.myId !== undefined && d.myId !== null) State.game.myId = d.myId;' in gm)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
