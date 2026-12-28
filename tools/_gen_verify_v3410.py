# -*- coding: utf-8 -*-
"""从 v34.07 验包脚本派生 v34.10 验包脚本：版本串替换 + v34.08/09/10 新断言。"""
import io, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = io.open(os.path.join(ROOT, 'tools', 'verify_apk_v3407.py'), encoding='utf-8').read()

repls = [
    ('v33.91 APK 产物验证：战神之刃夺取 / 本地账号多存档 / 战神形态技能组+金粒 / 全量防回退',
     'v34.10 APK 产物验证：NULL零值黑暗君主 / 视野机制 / 极简特效 / 全量防回退'),
    (r"D:/破晓之战S7执行者/outputs/v34.07/破晓之战S7执行者-v34.07.0.apk",
     r"D:/破晓之战S7执行者/outputs/v34.10/破晓之战S7执行者-v34.10.0.apk"),
    ('check(\'VER SW v1.3.220\', \'mc-card-battle-v1.3.220\' in sw)',
     'check(\'VER SW v1.3.223\', \'mc-card-battle-v1.3.223\' in sw)'),
    ('check(\'VER game?v=197\', \'js/game.js?v=197\' in idx)',
     'check(\'VER game?v=200\', \'js/game.js?v=200\' in idx)'),
    ('check(\'VER local-server?v=181\', \'js/local-server.js?v=181\' in idx)',
     'check(\'VER local-server?v=183\', \'js/local-server.js?v=183\' in idx)'),
    ('check(\'VER pve?v=56 / pve.css?v=40\', \'js/pve.js?v=56\' in idx and \'css/pve.css?v=40\' in idx)',
     'check(\'VER pve?v=57 / pve.css?v=40\', \'js/pve.js?v=57\' in idx and \'css/pve.css?v=40\' in idx)'),
    ('check(\'VER board?v=112 style?v=18 audio?v=31 daily?v=4\',\n      \'css/board.css?v=112\' in idx and \'css/style.css?v=18\' in idx and\n      \'js/audio.js?v=31\' in idx and \'js/daily.js?v=5\' in idx)',
     'check(\'VER board?v=112 style?v=20 audio?v=31 daily?v=5\',\n      \'css/board.css?v=112\' in idx and \'css/style.css?v=20\' in idx and\n      \'js/audio.js?v=31\' in idx and \'js/daily.js?v=5\' in idx)'),
    ("check('VER 页脚 v34.07', 'v34.07 · 点击检查更新' in idx)",
     "check('VER 页脚 v34.10', 'v34.10 · 点击检查更新' in idx)"),
    ("print('APK v34.07 TOTAL", "print('APK v34.10 TOTAL"),
    # v34.08 起历史精确断言已随功能替换（fx-engine v8 / 饰品掉率替换首通规则）
    ("check('V3400-1 fx-engine.js?v=7 版本串（产物索引）',\n      'js/fx-engine.js?v=7' in idx)",
     "check('V3400-1 fx-engine.js?v=8 版本串（产物索引）',\n      'js/fx-engine.js?v=8' in idx)"),
    ("check('V3404-7 饰品通过副本掉落（按章节档位）',\n      'var accDrop = st.reward.acc || pickAccByStar(accStar)' in pv and\n      'function pickAccByStar(star)' in pv)",
     "check('V3404-7 饰品通过副本掉落（v34.08 按难度掷骰替换首通）',\n      'function grantAccDrops(s, st, diff, drops, accStar)' in pv and\n      'var ids = rollAccDrops(diff, accStar);' in pv and\n      'function pickAccByStar(star)' in pv)"),
    ('re.search(r"kind: \'acc\', name: ACC_DEFS\[accDrop\]\.name", pv))',
     're.search(r"drops.push\(\{ kind: \'acc\', name: ACC_DEFS\[id\]\.name", pv))'),
]
for a, b in repls:
    if a not in src:
        raise SystemExit('MISSING REPLACEMENT SOURCE: ' + a[:80])
    src = src.replace(a, b)

extra = r'''
# --- v34.08 极简特效 / SSR 数值（防回退） ---
check('V3408-1 极简线条+粒子模式入包',
      re.search(r"MINIMAL = \{", read('js/fx-engine.js')) and
      re.search(r"function playMinimalFx\(d\)", gj) and
      re.search(r"fx_event.*isMinimalFxEnabled\(\).*playMinimalFx", gj))
check('V3408-2 SSR 鼻涕弹9伤与地形属性/喷嚏炮每发+10',
      re.search(r"charaHit\(room, state, player, t, 9, \{ element: sbElement, skillId: 'snot_bullet'", ls) and
      re.search(r"function ssrBulletElement\(state, player\)", ls) and
      re.search(r"function sneezeCannonDamage\(absorbed\)", ls) and
      re.search(r"20 \+ 10 \* \(absorbed \|\| 0\)", ls))
check('V3408-3 饰品爆率替换首通规则',
      re.search(r"ACC_DROP_RATE = \{ normal: 0\.15, hard: 0\.50, hell: 1 \}", pv) and
      re.search(r"ACC_HELL_EXTRA_RATE = 0\.50", pv) and
      re.search(r"function rollAccDrops\(diff, star\)", pv))

# --- v34.09 视野机制（防回退） ---
check('V3409-1 视野半径映射与迷雾-1',
      re.search(r"var VISION_RADIUS_BY_PHASE = \{", gj) and
      re.search(r"noon: 6", gj) and re.search(r"midnight: 1", gj) and
      re.search(r"if \(me && me\.fogHidden\) base = base - 1", gj) and
      re.search(r"return Math\.max\(1, base\)", gj))
check('V3409-2 视野外棋子/面板隐藏（全模式显示层）',
      re.search(r"vision-hidden", gj) and
      re.search(r"\.piece\.vision-hidden, \.player-panel\.vision-hidden \{ display: none !important; \}", scss))

# --- v34.10 NULL 黑暗君主 ---
check('V3410-1 角色定义：刺客 攻7血45甲3距2 + 四技能ID/CD',
      re.search(r"'null_lord': \{ id: 'null_lord', name: 'NULL零值'", ls) and
      re.search(r"hp: 45, maxHp: 45, attack: 7, chargedAttack: 10, attackRange: 2, moveRange: 2, armor: 3", ls) and
      re.search(r"class: '刺客'", ls) and
      all(re.search(r"id: '%s'" % s, ls) for s in ('null_annihilate', 'null_smoke', 'null_spread', 'null_reign')))
check('V3410-2 三处注册 + 头像入包',
      re.search(r"'snake_him', 'ssr', 'null_lord'\]", ls) and
      re.search(r"ownedCharacters\.includes\('null_lord'\)", ls) and
      re.search(r"def\.id === 'null_lord' \? 1 : HP_BALANCE_MULT", ls) and
      ('assets/public/images/null_lord.jpg' in NAMES))
check('V3410-3 湮灭之息：叠层/引爆/易伤/随机减CD/以NULL阵营判定溅射',
      re.search(r"type: 'nihil_breath', stacks: 0, srcId: srcId, label: '湮灭之息'", ls) and
      re.search(r"ampPct: 0\.06 \* layers", ls) and
      re.search(r"source: 'null_nihil_burst'", ls) and
      re.search(r"return owner \? !isSameTeam\(state, q, owner\) : !isSameTeam\(state, q, target\)", ls) and
      re.search(r"NULL_MINOR_SKILLS\.concat\(\['null_reign'\]\)", ls))
check('V3410-4 君临：×1.75 + 每层+5 + 移动+1 + 2大回合递减',
      re.search(r"damage = Math\.round\(damage \* 1\.75\)", ls) and
      re.search(r"var nlBonus = nullReignDamageBonus\(attacker, target\)", ls) and
      re.search(r"player\.characterId === 'null_lord' && \(player\.nullReignTurns \|\| 0\) > 0\) base \+= 1", ls) and
      re.search(r"p\.nullReignTurns--", ls) and
      re.search(r"event: 'null_reign_end'", ls))
check('V3410-5 四技能服务端 case + 黑雾无法选中 + AOE +  broadcasts',
      all(re.search(r"case '%s':" % s, ls) for s in ('null_annihilate', 'null_smoke', 'null_spread', 'null_reign')) and
      re.search(r"type: 'vanish', duration: nsTurns, source: 'null_smoke'", ls) and
      re.search(r"isVanished\(naTarget\)", ls) and
      re.search(r"event: 'null_smoke'", ls) and re.search(r"event: 'null_spread'", ls) and
      re.search(r"event: 'null_nihil_apply'", ls) and re.search(r"event: 'null_nihil_burst'", ls))
check('V3410-6 AI 决策注册（范围/优先级/tryUseSkill）',
      re.search(r"'null_annihilate': 2, 'null_smoke': 3, 'null_spread': 2, 'null_reign': 0", ls) and
      re.search(r"'null_reign': 1, 'null_spread': 2, 'null_annihilate': 3, 'null_smoke': 4", ls))
check('V3410-7 前端技能图标/名称/目标链路/状态栏',
      re.search(r"'null_annihilate': '🌑', 'null_smoke': '🌫️', 'null_spread': '💀', 'null_reign': '👑'", gj) and
      re.search(r"'null_annihilate': '湮灭之力', 'null_smoke': '黑雾', 'null_spread': '湮灭扩散', 'null_reign': '君临'", gj) and
      re.search(r"skillId === 'null_annihilate'\) setHint", gj) and
      re.search(r"skillId === 'null_smoke'\) hintText", gj) and
      re.search(r"'nihil_breath':\s*\['🌑', '湮灭'\]", gj))
check('V3410-8 黑色雾气特效（CSS + 池化节点 + fx_event 接入）',
      re.search(r"\.null-mist-fx \{", scss) and
      re.search(r"@keyframes nullMistSwirl", scss) and
      re.search(r"function spawnNullMistAt\(p, size, ms\)", gj) and
      re.search(r"el\.className = 'null-mist-fx'", gj) and
      re.search(r"function playNullFx\(d\)", gj) and
      re.search(r"playNullFx\(msg\.data\)", gj))

'''
marker = "passed = sum(1 for _, c in results if c)"
if marker not in src:
    raise SystemExit('MISSING SUMMARY MARKER')
src = src.replace(marker, extra + marker)

out = os.path.join(ROOT, 'tools', 'verify_apk_v3410.py')
io.open(out, 'w', encoding='utf-8').write(src)
print('generated ' + out)
