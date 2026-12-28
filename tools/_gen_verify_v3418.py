# -*- coding: utf-8 -*-
"""从 v34.16 验包脚本派生 v34.18 验包脚本：版本串替换 + v34.17/18 新断言。"""
import io, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = io.open(os.path.join(ROOT, 'tools', 'verify_apk_v3416.py'), encoding='utf-8').read()

repls = [
    ('v34.16 APK 产物验证：NULL零值黑暗君主 / 视野机制 / 极简特效 / 全量防回退',
     'v34.18 APK 产物验证：地狱空间视角 / 圆形日月时钟 / 时间行者 / 香蕉猫CD4 / 全量防回退'),
    (r"D:/破晓之战S7执行者/outputs/v34.16/破晓之战S7执行者-v34.16.0.apk",
     r"D:/破晓之战S7执行者/outputs/v34.18/破晓之战S7执行者-v34.18.0.apk"),
    ("check('VER SW v1.3.229', 'mc-card-battle-v1.3.229' in sw)",
     "check('VER SW v1.3.231', 'mc-card-battle-v1.3.231' in sw)"),
    ("check('VER game?v=208', 'js/game.js?v=208' in idx)",
     "check('VER game?v=210', 'js/game.js?v=210' in idx)"),
    ("check('VER local-server?v=187', 'js/local-server.js?v=187' in idx)",
     "check('VER local-server?v=188', 'js/local-server.js?v=188' in idx)"),
    ("check('VER board?v=113 style?v=20 audio?v=31 daily?v=5',\n      'css/board.css?v=113' in idx and 'css/style.css?v=24' in idx and\n      'js/audio.js?v=31' in idx and 'js/daily.js?v=5' in idx)",
     "check('VER board?v=114 style?v=25 audio?v=31 daily?v=5',\n      'css/board.css?v=114' in idx and 'css/style.css?v=25' in idx and\n      'js/audio.js?v=31' in idx and 'js/daily.js?v=5' in idx)"),
    ("check('VER 页脚 v34.16', 'v34.16 · 点击检查更新' in idx)",
     "check('VER 页脚 v34.18', 'v34.18 · 点击检查更新' in idx)"),
    ("check('VER battle-v3?v=45', 'css/battle-v3.css?v=45' in idx)",
     "check('VER battle-v3?v=45', 'css/battle-v3.css?v=45' in idx)"),
    ('"moonfall: (charData.ultimate && charData.ultimate.cd) || 7" in ls',
     '"moonfall: (charData.ultimate && charData.ultimate.cd) || 4" in ls'),
    ("print('APK v34.16 TOTAL", "print('APK v34.18 TOTAL"),
    # v34.17/v34.18 版本串与角色池前移导致的历史精确断言兼容
    ("'css/battle-v3.css?v=44' in idx and",
     "re.search(r'css/battle-v3\\.css\\?v=(4[4-9]|[5-9]\\d)', idx) and"),
    (r"""re.search(r"'null_lord', 'dread_lord'\]", ls)""",
     r"""re.search(r"'null_lord', 'dread_lord'(?:, 'time_traveler')?\]", ls)"""),
    (r"""re.search(r"def\.id === 'null_lord'[\s\S]{0,30}def\.id === 'dread_lord' \? 1 : HP_BALANCE_MULT", ls)""",
     r"""re.search(r"def\.id === 'null_lord'[\s\S]{0,30}def\.id === 'dread_lord'(?: \|\| def\.id === 'time_traveler')? \? 1 : HP_BALANCE_MULT", ls)"""),
]
for a, b in repls:
    if a not in src:
        if a.startswith("check('VER battle-v3"):
            continue
        raise SystemExit('MISSING REPLACEMENT SOURCE: ' + a[:100])
    src = src.replace(a, b)

extra = r'''
# --- v34.17 地狱空间视角切换 + 圆形日相/月相时钟 ---
check('V3417-1 圆形日相/月相时钟 DOM + CSS + 12点 + 8图入包',
      re.search(r'<div id="daynight-indicator"[\s\S]{0,260}class="dn-clock-dots"[\s\S]{0,260}class="dn-phase-img"', idx) and
      re.search(r"var TIME_CLOCK_PHASES = \{", gj) and
      re.search(r'images/time/sun_noon\.svg', gj) and
      re.search(r'images/time/moon_midnight\.svg', gj) and
      re.search(r'for \(var i = 0; i < 12; i\+\+\)', gj) and
      re.search(r'\.dn-dot \{', vcss) and
      re.search(r'\.dn-clock-face \{', vcss) and
      all(('assets/public/images/time/' + n + '.svg') in NAMES
          for n in ('sun_dawn','sun_morning','sun_forenoon','sun_noon','sun_afternoon','sun_dusk','moon_ziye','moon_midnight')))
check('V3417-2 地狱空间视角切换 + 主地图移除双方 + 胜者传送回原位',
      'dread.inHellDuel = true; target.inHellDuel = true;' in ls and
      'function isPlayerInHellDuel(state, player)' in ls and
      'winMain.inHellDuel = false;' in ls and
      '#game-screen.in-hell-duel .board-wrapper' in scss and
      'if (!pp.inHellDuel) return;' in gj and
      'if (p.inHellDuel) {' in gj and
      "screen.classList.add('in-hell-duel')" in gj and
      "screen.classList.remove('in-hell-duel')" in gj and
      'inHellDuel: !!gp.inHellDuel' in ls)

# --- v34.18 时间行者 + 香蕉猫大招 CD4 ---
check('V3418-1 时间行者定义/三处注册/头像入包',
      "'time_traveler': { id: 'time_traveler'" in ls and
      "name: '时间行者'" in ls and
      "image: 'images/time_traveler.jpg'" in ls and
      "'time_traveler'" in ls[ls.find('const AI_CHAR_POOL'):ls.find('const AI_CHAR_POOL')+3000] and
      "id: 'time_traveler'" in ls[ls.find('function getShopCharacters'):] and
      'assets/public/images/time_traveler.jpg' in NAMES)
check('V3418-2 时间行者面板数值 + 大招CD7 + 香蕉猫大招CD4',
      re.search(r"hp: 85, maxHp: 85, attack: 3, chargedAttack: 5,\s*attackRange: 2, moveRange: 2, armor: 4", ls) and
      "ultimate: { id: 'tt_chaos_timeline', name: '错乱时空', cd: 7" in ls and
      "ultimate: { id: 'moonfall', name: '月辉坠星', cd: 4" in ls and
      '大招月辉坠星(cd4)' in ls and
      "moonfall: (charData.ultimate && charData.ultimate.cd) || 4" in ls)
check('V3418-3 时间穿梭：15伤害 + 时段选择 + 同步左上角时钟',
      "case 'tt_time_jump':" in ls and
      "const TT_TIME_PHASES = ['noon', 'afternoon', 'dusk', 'ziye', 'midnight'];" in ls and
      'function ttSetTimePhase(room, state, phaseId)' in ls and
      "event: 'day_night_change', dayNight: state.dayNight" in ls and
      "event: 'tt_time_jump', playerId: player.id, phase: ttPhase" in ls and
      'function showTimeJumpModal()' in gj and
      "$('tt-time-jump-modal')" in gj and
      "case 'day_night_change':" in gj)
check('V3418-4 传送门：5格内原地+落点配对 + 2大回合 + 踏入传送',
      'portals: [],' in ls and
      "case 'tt_portal':" in ls and
      'turnsLeft: 2' in ls and
      'function ttCheckPortalTeleport(room, state, player)' in ls and
      "event: 'tt_portal_teleport'" in ls and
      'function renderPortals()' in gj and
      '.board-cell.tt-portal-cell' in gj and
      '.board-cell.tt-portal-cell {' in bcss)
check('V3418-5 时光倒流：回上回合损血 + 全技能CD-1',
      "case 'tt_rewind_heal':" in ls and
      'lastTurnHpLoss: 0,' in ls and
      'q.lastTurnHpLoss || 0' in ls and
      'q.skillCooldowns[sid] = Math.max(0, q.skillCooldowns[sid] - 1);' in ls and
      "event: 'tt_rewind_heal'" in ls)
check('V3418-6 错乱时空：过去3回合快照 + 刷新队友大招 + 恢复30%生命',
      'timeSnapshots: [],' in ls and
      'function ttCaptureRoundSnapshot(state)' in ls and
      'function ttRestoreRoundSnapshot(room, state, snap, caster)' in ls and
      "case 'tt_chaos_timeline':" in ls and
      'var ttChosen = typeof data.snapshotIndex' in ls and
      'p.hp + Math.round((p.maxHp || p.hp) * 0.30)' in ls and
      'p.skillCooldowns[u.id] = 0;' in ls and
      'function showChaosTimelineModal()' in gj and
      "$('tt-chaos-timeline-modal')" in gj and
      "skillId: 'tt_chaos_timeline', snapshotIndex: idx" in gj)
check('V3418-7 时间行者图标/名称/AI/事件特效',
      "'tt_time_jump': '⏳'" in gj and
      "'tt_chaos_timeline': '🕰️'" in gj and
      "'tt_time_jump': '时间穿梭'" in gj and
      "'tt_chaos_timeline': 0" in ls and
      "'tt_chaos_timeline': 4" in ls and
      "ev === 'tt_chaos_timeline'" in gj and
      "case 'tt_chaos_timeline': AudioSystem.play" in gj)
'''

target = "passed = sum(1 for _, c in results if c)"
if target not in src:
    raise SystemExit('MISSING FOOTER')
src = src.replace(target, extra + '\n' + target)
out = os.path.join(ROOT, 'tools', 'verify_apk_v3418.py')
io.open(out, 'w', encoding='utf-8').write(src)
print('written', out)
