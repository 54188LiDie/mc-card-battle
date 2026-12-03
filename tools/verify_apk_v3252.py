# -*- coding: utf-8 -*-
# v32.52 校验：AI 聊天挑衅(aiTaunt/7触发点/聊天面板) + 手机端自动横屏(lockBattleLandscape/原生桥)
import zipfile, sys, re, os

APK = None
d = 'mobile-app/android/app/build/outputs/apk/debug'
for f in sorted(os.listdir(d)):
    if f.endswith('.apk'):
        APK = os.path.join(d, f)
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
battlecss = read('css/battle-v3.css')
swjs = read('sw.js')

def C(desc, *conds):
    checks.append((desc, all(conds)))

# ---- 资源完整性 ----
C('A1 资源齐备：local-server/game/index/sw/battle-v3',
  bool(server), bool(game), bool(html), bool(swjs), bool(battlecss))
C('A2 版本参数 v68/v74/battle-v3?v=8/board?v=53',
  'js/local-server.js?v=68' in html, 'js/game.js?v=74' in html,
  'css/battle-v3.css?v=8' in html, 'css/board.css?v=53' in html)
C('A3 SW 缓存 1.3.62', "CACHE_NAME = 'mc-card-battle-v1.3.62'" in swjs)

# ---- AI 垃圾话（v32.51）----
C('T1 台词池 AI_TAUNT_LINES：通用 10 场景 + 角色专属池',
  'var AI_TAUNT_LINES = {' in server, 'character: {' in server,
  all((k + ': [') in server for k in
      ['start', 'attack', 'hurt', 'lowhp', 'dodge', 'kill', 'dominate', 'timeout', 'end_win', 'end_lose']),
  all((c + ': {') in server for c in
      ['zui_ye', 'ice_mage', 'drowned_king', 'druid', 'wanderer', 'creeper', 'illusionist', 'sha']))
C('T2 aiTaunt 三层频控 + BOSS 沉默 + try/catch 静默',
  'function aiTaunt(room, ai, scene, opts)' in server,
  'AI_TAUNT_LAST_AT' in server, '_aiTauntTurn' in server, 'state._aiTauntCount' in server,
  'if (ai.isBoss) return null;' in server)
C('T3 pickAiTauntLine 去重（AI_TAUNT_LOG）', 'function pickAiTauntLine(' in server, 'AI_TAUNT_LOG' in server)
C('T4 七个触发点全部接入',
  "aiTaunt(room, ap, 'start'" in server, "aiTaunt(room, nextPlayer, 'lowhp'" in server,
  "aiTaunt(room, killer, 'kill'" in server, "aiTaunt(tkRoom, target, 'lowhp'" in server,
  "aiTaunt(room, attacker, 'dodge'" in server, "aiTaunt(room, impatientAi, 'timeout'" in server,
  "aiTaunt(room, ap, humanAlive ? 'end_win' : 'end_lose'" in server)
C('T5 chat 广播带 isAI 标记', "broadcast(room, 'chat', { playerId: ai.id" in server or
  re.search(r"broadcast\(room, 'chat'.*?isAI: true", server) is not None)
C('T6 前端聊天面板：消息列表 + AI 气泡 + 💬闪烁',
  'id="chat-messages"' in html, 'chat-input-row' in html,
  'function appendChatMessage(data)' in game, "appendChatMessage(msg.data)" in game,
  '.chat-msg.ai' in battlecss, 'chatRing' in battlecss,
  "chatBtn.classList.add('chat-ring')" in game)

# ---- 手机端自动横屏（v32.52）----
C('O1 统一入口 lockBattleLandscape + 幂等守卫',
  'function lockBattleLandscape(on)' in game, 'if (_appliedOrient === on) return;' in game,
  'window.__lockBattleLandscape = lockBattleLandscape' in game)
C('O2 进入对局切横屏 / 结算与死亡保持横屏',
  re.search(r"lockBattleLandscape\(id === 'game-screen' \|\| id === 'dead-overlay' \|\| id === 'victory-screen'\)", game) is not None)
C('O3 三重保障：原生桥 + orientation.lock + 全屏兜底',
  'function _nativeOrientation(on)' in game, 'setBattleLandscape' in game,
  "screen.orientation.lock('landscape')" in game, 'requestFullscreen' in game,
  '_fsRequested' in game)
C('O4 离场恢复竖屏（先 unlock 再 exitFullscreen）',
  'screen.orientation.unlock' in game,
  game.index('screen.orientation.unlock') < game.index('_domFullscreen(false)'))
C('O5 刷新续战兜底', 'State._gameActive || State.game' in game)
C('O6 竖屏遮罩保留', 'id="rotate-hint"' in html, '请横屏游玩' in html)

# ---- 关键回归 ----
C('R1 闪避直闪 + 点目标即释放（v32.50）',
  'function handleDodgeRequest' in server, 'state.dodgeArmed' in server,
  'function releaseSkillNow(opts)' in game, 'canCastSkillNow' in game)
C('R2 属性侵凌 + 余火4回合 + 血量x1.5（v32.49）',
  'elemStrike' in server, "duration: 4, source: 'ember_ghost'" in server, 'HP_BALANCE_MULT' in server)
C('R3 八大角色定义齐全',
  all((c + "': {") in server for c in
      ['zui_ye', 'ice_mage', 'druid', 'creeper', 'wanderer', 'drowned_king', 'illusionist', 'sha']))
C('R4 创世之力 + 服务器口令 + 键位编辑器',
  'function mergeGenesisCards' in server, 'verify_password' in server, 'window.Keybinds' in
  (read('js/keybinds.js') or 'Keybinds'))
C('R5 贴图齐备（6 新角色）',
  all(any(n.endswith('images/' + img) for n in names)
      for img in ['zuiye.jpg', 'ice_mage.jpg', 'druid.jpg', 'creeper.jpg', 'wanderer.jpg', 'drowned_king.jpg']))
C('R6 音乐/音效资源仍在',
  any('.mp3' in n for n in names), any('/sounds/' in n for n in names))

ok = sum(1 for _, r in checks if r)
for desc, r in checks:
    print(('PASS' if r else 'FAIL'), '|', desc)
print()
print('========== verify_apk_v3252: %d/%d ==========' % (ok, len(checks)))
sys.exit(0 if ok == len(checks) else 1)
