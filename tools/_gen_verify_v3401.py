# -*- coding: utf-8 -*-
"""从 verify_apk_v3400.py 派生 verify_apk_v3401.py：精确替换版本字面量 + 追加 v34.01 检查块"""
import os

BASE = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(BASE, 'verify_apk_v3400.py')
dst = os.path.join(BASE, 'verify_apk_v3401.py')

with open(src, 'r', encoding='utf-8') as f:
    s = f.read()

repl = [
    ("outputs/v34.00/破晓之战S7执行者-v34.00.0.apk",
     "outputs/v34.01/破晓之战S7执行者-v34.01.0.apk"),
    ("check('VER SW v1.3.213', 'mc-card-battle-v1.3.213' in sw)",
     "check('VER SW v1.3.214', 'mc-card-battle-v1.3.214' in sw)"),
    ("check('VER game?v=189', 'js/game.js?v=193' in idx)",
     "check('VER game?v=194', 'js/game.js?v=194' in idx)"),
    ("check('VER local-server?v=171', 'js/local-server.js?v=174' in idx)",
     "check('VER local-server?v=175', 'js/local-server.js?v=175' in idx)"),
    ("check('VER 页脚 v34.00', 'v34.00 · 点击检查更新' in idx)",
     "check('VER 页脚 v34.01', 'v34.01 · 点击检查更新' in idx)"),
    ("'js/points.js?v=6' in idx", "'js/points.js?v=7' in idx"),
    ("V3392-2 points.js?v=5 版本串(产物)", "V3392-2 points.js?v=7 版本串(产物)"),
    ("print('APK v34.00 TOTAL", "print('APK v34.01 TOTAL"),
    (r'''      "if (!isMyTurn && skillId !== 'sans_miss')" in gj and''',
     r'''      re.search(r"if \(!isMyTurn && skillId !== 'sans_miss'( && skillId !== 'ld1_guard')?\)", gj) and'''),
    (r'''      'if (!isSansMissResponse && state.players[state.currentPlayerIndex].id !== gamePlayer.id)' in ls)''',
     r'''      re.search(r"if \(!isSansMissResponse( && !isLidie1GuardFree)? &&\s*state\.players\[state\.currentPlayerIndex\]\.id !== gamePlayer\.id\)", ls))'''),
]
for a, b in repl:
    assert a in s, 'MISSING: ' + a
    s = s.replace(a, b)

block = """# --- v34.01：冲锋每小回合 / 格挡无CD跨回合 / 形态元素 / PVE点券专门入口 ---
check('V3401-1 冲锋每小回合推进所有活跃冲锋（遍历 state.ld1Charges + owner 定位）',
      'var charges = state.ld1Charges.filter(function (c) {' in ls and
      'var owner = (state.players || []).find(function (p) { return p.id === charge.ownerId && p.alive; });' in ls)
check('V3401-2 武术格挡无CD（技能定义 cd:0 且无 CD 设置残留）',
      "id: 'ld1_guard', name: '武术格挡', cd: 0" in ls and
      'skillCooldowns.ld1_guard' not in ls)
check('V3401-3 格挡服务端跨回合放行（isLidie1GuardFree）',
      "var isLidie1GuardFree = data.action === 'use_skill' && data.skillId === 'ld1_guard'" in ls and
      'if (!isSansMissResponse && !isLidie1GuardFree &&' in ls)
check('V3401-4 格挡前端跨回合放行（skillId !== ld1_guard）',
      "if (!isMyTurn && skillId !== 'sans_miss' && skillId !== 'ld1_guard')" in gj)
check('V3401-5 形态元素覆盖（烈炎火 / 紫电电磁，真伤除外）',
      "if (attacker.lidie1Form === 'lieyan') opts.element = 'fire';" in ls and
      "else if (attacker.lidie1Form === 'zidian') opts.element = 'lightning';" in ls)
check('V3401-6 PVE 中心点券养成补给专门入口（直达 shop/pve）',
      "PointsUI.open('shop','pve')" in idx and
      '点券养成补给' in idx)
"""

anchor = "passed = sum(1 for _, c in results if c)"
assert anchor in s
s = s.replace(anchor, block + "\n" + anchor, 1)

with open(dst, 'w', encoding='utf-8') as f:
    f.write(s)
print('written:', dst)
