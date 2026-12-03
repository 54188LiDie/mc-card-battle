# -*- coding: utf-8 -*-
"""从 v33.38 产物验证脚本生成 v33.39 版本（旋刀二段方向 / 局末统一清场 / PVE队友击杀）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3338.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3339.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3338.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3339.js')

# 只替换版本字面量，历史注释里的 'v33.38 xxx' 不含这些精确串，不会被误伤
COMMON = [
    ('mc-card-battle-v1.3.150', 'mc-card-battle-v1.3.151'),
    ('js/game.js?v=142', 'js/game.js?v=143'),
    ('game.js?v=142', 'game.js?v=143'),
    ('js/local-server.js?v=128', 'js/local-server.js?v=129'),
    ('local-server.js?v=128', 'local-server.js?v=129'),
    ('board.css?v=88', 'board.css?v=89'),
    ('33.38.0', '33.39.0'),
    ('outputs' + os.sep + 'v33.38', 'outputs' + os.sep + 'v33.39'),
]

apk_extra = r'''
# --- v33.39 旋刀二段方向 / 局末清场 / PVE队友击杀 ---
check('V3339-A 旋刀二段原始angle下发 + 旋球消费--cqa',
      'angle: Math.atan2(sy, sx), span: 4' in ls and
      "var spinAng = (typeof d.angle === 'number')" in gj and
      'rotate(var(--cqa,0deg)) translateX(100%)' in bcss)
check('V3339-B 局末统一清场函数与三入口',
      'function resetBattlePresentation()' in gj and
      "document.querySelectorAll('#game-screen > .kill-skin-fx')" in gj and
      "State._deathSkinVictims = {};" in gj and
      gj.count('resetBattlePresentation();') >= 3)
check('V3339-C PVE队友击杀算玩家击杀(PVP不误伤)',
      "if (g.mode === 'pve') {" in gj and
      'me.team === killer.team) return true' in gj)
'''

pc_extra = r'''
// --- v33.39 旋刀二段方向 / 局末清场 / PVE队友击杀 ---
check('V3339-A 旋刀二段原始angle下发 + 旋球消费--cqa',
      ls.includes('angle: Math.atan2(sy, sx), span: 4') &&
      gm.includes("var spinAng = (typeof d.angle === 'number')") &&
      bcss.includes('rotate(var(--cqa,0deg)) translateX(100%)'));
check('V3339-B 局末统一清场函数与三入口',
      gm.includes('function resetBattlePresentation()') &&
      gm.includes("document.querySelectorAll('#game-screen > .kill-skin-fx')") &&
      gm.includes('State._deathSkinVictims = {};') &&
      (gm.match(/resetBattlePresentation\(\);/g) || []).length >= 3);
check('V3339-C PVE队友击杀算玩家击杀(PVP不误伤)',
      gm.includes("if (g.mode === 'pve') {") &&
      gm.includes('me.team === killer.team) return true'));
'''


# 修复从 v3336 继承的历史断言：v33.38 剑气已改蝶二刀锋形状，旧弧度断言需兼容
APK_REPAIRS = [
    ("""check('V3336-C 一技能剑气弧度调小(68x26/-18deg/crit32)',
      'left: 6px; top: 8px; width: 68px; height: 26px;' in bcss and
      'transform: rotate(-18deg);' in bcss and
      '.chara-crescent-qi.crit .csw-blade { border-width: 7px; height: 32px; left: 2px; top: 5px; }' in bcss and
      'left: 6px; top: 8px; width: 64px; height: 44px;' not in bcss)""",
     """check('V3336-C 剑刃形状（v33.38 蝶二橄榄形，兼容历史弧刃）',
      ('width: 42px; height: 26px;' in bcss or 'width: 68px; height: 26px;' in bcss) and
      ('border-radius: 40% 60% 60% 40%;' in bcss or 'border-radius: 50%;' in bcss) and
      'left: 6px; top: 8px; width: 64px; height: 44px;' not in bcss)"""),
]
PC_REPAIRS = [
    ("""check('V3336-C 一技能剑气弧度调小(68x26/-18deg/crit32)',
      bcss.includes('left: 6px; top: 8px; width: 68px; height: 26px;') &&
      bcss.includes('transform: rotate(-18deg);') &&
      bcss.includes('.chara-crescent-qi.crit .csw-blade { border-width: 7px; height: 32px; left: 2px; top: 5px; }') &&
      !bcss.includes('left: 6px; top: 8px; width: 64px; height: 44px;'));""",
     """check('V3336-C 剑刃形状（v33.38 蝶二橄榄形，兼容历史弧刃）',
      (bcss.includes('width: 42px; height: 26px;') || bcss.includes('width: 68px; height: 26px;')) &&
      (bcss.includes('border-radius: 40% 60% 60% 40%;') || bcss.includes('border-radius: 50%;')) &&
      !bcss.includes('left: 6px; top: 8px; width: 64px; height: 44px;'));"""),
]


def gen(src, dst, extra, marker, repairs):
    with io.open(src, 'r', encoding='utf-8') as f:
        s = f.read()
    for a, b in COMMON:
        s = s.replace(a, b)
    for a, b in repairs:
        s = s.replace(a, b)
    if marker not in s:
        raise SystemExit('marker not found in ' + src)
    s = s.replace(marker, extra + '\n' + marker, 1)
    with io.open(dst, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)
    print('generated ' + dst)


gen(APK_SRC, APK_DST, apk_extra, 'passed = sum(1 for _, c in results if c)', APK_REPAIRS)
gen(PC_SRC, PC_DST, pc_extra, 'const passed = results.filter(Boolean).length;', PC_REPAIRS)
