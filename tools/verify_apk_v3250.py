# -*- coding: utf-8 -*-
# v32.50 校验：闪避快捷键直闪(dodge_request/dodgeArmed) + 点目标即释放(取消常驻/确认开关) + 流畅度(合帧镜头)
import zipfile, sys, re, os

APK = None
for f in sorted(os.listdir('mobile-app/android/app/build/outputs/apk/debug')):
    if f.endswith('.apk'):
        APK = os.path.join('mobile-app/android/app/build/outputs/apk/debug', f)
if not APK:
    print('NO APK FOUND'); sys.exit(2)
print('APK:', APK, '(%.1f MB)' % (os.path.getsize(APK) / 1048576.0))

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
battlecss = read('css/battle-v3.css')
swjs = read('sw.js')

def C(desc, *conds):
    checks.append((desc, all(conds)))

# ---- 资源完整性 ----
C('A1 资源齐备：local-server/game/index/sw/battle-v3',
  bool(server), bool(game), bool(html), bool(swjs), bool(battlecss))
C('A2 版本参数 v66/v72/battle-v3?v=6/board?v=53',
  'js/local-server.js?v=66' in html, 'js/game.js?v=72' in html,
  'css/battle-v3.css?v=6' in html, 'css/board.css?v=53' in html)
C('A3 SW 缓存 1.3.60', "CACHE_NAME = 'mc-card-battle-v1.3.60'" in swjs)

# ---- 闪避：服务端 ----
C('D1 服务端 dodge_request 路由 + handleDodgeRequest',
  "case 'dodge_request':" in server, 'function handleDodgeRequest' in server,
  "kind === 'cancel'" in server)
C('D2 待闪避态 dodgeArmed 三处受击自动闪避',
  (server.count('state.dodgeArmed === ') >= 3), 'dodgeArmed = p.id' in server,
  "auto: true" in server)
C('D3 dodge_result 反馈（成功/取消/无卡/次数上限四类）',
  "'dodge_result'" in server, "reason: 'accepted'" in server,
  "reason: 'no_card'" in server, "reason: noCard ? 'no_card' : 'limit'" in server,
  "message: '已取消待闪避'" in server, "'已就绪，下一次受击自动闪避'" in server)
C('D4 _test 钩子导出 handleDodgeRequest/canDodge/getDodgeCardInHand',
  'handleDodgeRequest:' in server, 'canDodge:' in server, 'getDodgeCardInHand:' in server)

# ---- 闪避：前端 ----
C('D5 前端 dodge_request/dodge_result/dodge_armed 消息处理',
  "send('dodge_request'" in game, "case 'dodge_result':" in game, "case 'dodge_armed':" in game)
C('D6 闪避待命 UI + 样式（dodge-armed 呼吸描边）',
  'function updateDodgeArmedUI(' in game, '.dodge-armed' in battlecss, 'dodgeArmedBreath' in battlecss)
C('D7 KeyS 提到"非我回合"守卫之前 + triggerDodgeKey 稳定入口',
  (game.index("if (e.code === 'KeyS')") < game.index("if (State.game.currentPlayerId !== State.game.myId) return;",
   game.index("document.addEventListener('keydown'"))),
  'function triggerDodgeKey(' in game)

# ---- 快捷键无效的根因修复 ----
C('D8 safeSfx 安全音效封装（定义在 IIFE 顶部，音频未解锁不再中断快捷键）',
  'function safeSfx(name)' in game,
  game.index('function safeSfx(name)') < game.index('const State = {'),
  (game.count("safeSfx('click')") >= 5),
  not re.search(r"if \(e\.code === 'KeyS'\) \{\s*e\.preventDefault\(\);\s*AudioSystem\.play", game))
C('D9 快捷键其余按键（W/Q/E/1-3/R）仍在',
  "code === 'KeyW'" in game, "code === 'KeyQ'" in game,
  "code === 'KeyE'" in game, "code === 'KeyR'" in game)

# ---- 点目标即释放 ----
C('S1 releaseSkillNow(fromBoard) + canCastSkillNow 预检',
  'function releaseSkillNow(opts)' in game, 'opts.fromBoard' in game,
  'function canCastSkillNow(skillId)' in game)
C('S2 三处点目标接入即释放（onCellClick/onPieceClick/召唤物）',
  game.count('releaseSkillNow({ fromBoard: true })') >= 3)
C('S3 二次选择技能保留确认 illusion_clone/arrow_ult',
  'var SKILL_NEEDS_CONFIRM = { illusion_clone: true, arrow_ult: true }' in game)
C('S4 取消按钮常驻 + 使用按钮按开关显示',
  'id="btn-skill-cancel"' in html, 'function showSkillCancelOnly()' in game,
  'window.cancelSkill =' in game, "e.code === 'Escape'" in game,
  'id="btn-skill-confirm" onclick="confirmSkill()" style="display:none;"' in html)
C('S5 释放确认开关（顶部 ⚡ + localStorage 默认关）',
  'id="skill-confirm-toggle"' in html, 'window.toggleSkillConfirm' in game,
  "var SKILL_CONFIRM_KEY = 'mc_skill_confirm'" in game)
C('S6 冷却中不放空炮：canCastSkillNow 返回提示文案',
  "return '技能冷却中（剩余 '" in game, "return '技能被禁用'" in game)

# ---- 流畅度 ----
C('P1 镜头 rAF 合帧 + 尺寸缓存 + 棋盘 DOM 跳过',
  'function scheduleCameraWrite()' in game, '_camBoundsCache' in game,
  '_lastBoardKey' in game, '_camRafPending' in game)
C('P2 合帧写入被 mousemove/touchmove/wheel 复用',
  game.count('scheduleCameraWrite()') >= 4)

# ---- 关键回归：既有系统仍在 ----
C('R1 属性侵凌 + 焚烬延迟回位 + 余火4回合（v32.49）',
  'elemStrike' in server, '_ashReturnTo' in server, "duration: 4, source: 'ember_ghost'" in server)
C('R2 血量x1.5（HP_BALANCE_MULT）', 'HP_BALANCE_MULT' in server)
C('R3 罪烨/冰术师/德鲁伊/苦力怕/流浪者/溺尸王 六大角色定义齐全',
  "'zui_ye': {" in server, "'ice_mage': {" in server, "'druid': {" in server,
  "'creeper': {" in server, "'wanderer': {" in server, "'drowned_king': {" in server)
C('R4 创世之力创造进化 + 服务器口令',
  'function mergeGenesisCards' in server, 'verify_password' in server)
C('R5 贴图齐备（6 角色）',
  all(any(n.endswith('images/' + img) for n in names)
      for img in ['zuiye.jpg', 'ice_mage.jpg', 'druid.jpg', 'creeper.jpg', 'wanderer.jpg', 'drowned_king.jpg']))
C('R6 音乐/音效资源仍在',
  any('.mp3' in n for n in names), any('/sounds/' in n for n in names))

ok = sum(1 for d, r in checks if r)
for d, r in checks:
    print(('PASS' if r else 'FAIL'), '|', d)
print()
print('========== verify_apk_v3250: %d/%d ==========' % (ok, len(checks)))
sys.exit(0 if ok == len(checks) else 1)
