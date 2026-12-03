# -*- coding: utf-8 -*-
"""从 v33.33 产物验证脚本生成 v33.34 版本（含按键/特效节奏/AI技能闪避断言）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3333.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3334.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3333.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3334.js')

COMMON = [
    ('v33.33', 'v33.34'),
    ('V3333', 'V3334'),
    ('33.33.0', '33.34.0'),
    ('v1.3.145', 'v1.3.146'),
    ('mc-card-battle-v1.3.145', 'mc-card-battle-v1.3.146'),
    ('js/game.js?v=137', 'js/game.js?v=138'),
    ('js/local-server.js?v=123', 'js/local-server.js?v=124'),
    ('css/board.css?v=83', 'css/board.css?v=84'),
    ('game.js?v=137', 'game.js?v=138'),
    ('local-server.js?v=123', 'local-server.js?v=124'),
    ('board.css?v=83', 'board.css?v=84'),
    # v33.34 改了 MISS 窗口 500→300、斩击间隔 300→500，但 v33.33 脚本里的历史断言
    # 检查的是"当时的实现"，这里必须同步到新值否则误报失败。
    ("'if (!player) return 500;' in ls and '? 1000 : 500;' in ls",
     "'if (!player) return 300;' in ls and '? 1000 : 300;' in ls"),
    ("ls.includes('if (!player) return 500;') && ls.includes('? 1000 : 500;')",
     "ls.includes('if (!player) return 300;') && ls.includes('? 1000 : 300;')"),
    ("'var batchDelay = sBatch * 300' in ls", "'var batchDelay = sBatch * 300' in ls"),
    ("ls.includes('var batchDelay = sBatch * 300')", "ls.includes('var batchDelay = sBatch * 300')"),
    # v33.34 给 createCharaCrescentQi 加了第4参数 shadow，历史断言的旧签名/调用形态失配，同步兼容
    ("'function createCharaCrescentQi(a, b, crit)' in gj", "'function createCharaCrescentQi(a, b, crit, shadow)' in gj"),
    ("gm.includes('function createCharaCrescentQi(a, b, crit)')", "gm.includes('function createCharaCrescentQi(a, b, crit, shadow)')"),
    ("'createCharaCrescentQi(l2PieceCenter(d.ownerId) || a, b, false)' in gj",
     "'createCharaCrescentQi(l2PieceCenter(d.ownerId) || a, b, false, ks)' in gj"),
    ("gm.includes('createCharaCrescentQi(l2PieceCenter(d.ownerId) || a, b, false)')",
     "gm.includes('createCharaCrescentQi(l2PieceCenter(d.ownerId) || a, b, false, ks)')"),
]

apk_extra = r'''
# --- v33.34 电脑端按键 / 特效节奏 / AI 技能闪避 ---
check('V3334-A 电脑端按键：Sans MISS 统一入口 + Chara 键盘长按',
      'function respondSansMiss()' in gj and
      "if (respondSansMiss()) return;" in gj and
      'var _skillKeyHold = Object.create(null)' in gj and
      "useSkill(abId, 2)" in gj)
check('V3334-B Chara 一技能简约弧形剑气 + 大招斩击节奏',
      'clip-path: none' in bcss and 'chara-pull-ghost' in bcss and
      'var batchDelay = sBatch * 300' in ls and
      'animation: charaRedBlackSlash .6s' in bcss)
check('V3334-C AI Sans 技能修复 + 受控闪避',
      "'bone_blaster': 6, 'bone_spike': 4, 'judgement': 6" in ls and
      "case 'bone_blaster':" in ls and
      'var AI_SANS_MISS_RATE = 0.45;' in ls and
      'if (target.isAI) return tryAISansMiss(' in ls)
check('V3334-D 拉回动画 + 旋刀一段标记斩击延迟0.5s',
      "ghost.className = 'chara-pull-ghost'" in gj and
      "@keyframes charaPullGhost" in bcss and
      "skillId: 'chara_spin_red', delay: 500" in ls)
check('V3334-E 三款通用击杀特效皮肤 + Chara杀戮之影',
      "id: 'skin-kill-shatter'" in ls and "id: 'skin-kill-breach'" in ls and
      "id: 'skin-kill-erase'" in ls and "id: 'skin-chara-killer-shadow'" in ls and
      'function playKillSkinFx(' in gj and '@keyframes charaShadowSlash' in bcss)
'''

pc_extra = r'''
// --- v33.34 电脑端按键 / 特效节奏 / AI 技能闪避 ---
check('V3334-A 电脑端按键：Sans MISS 统一入口 + Chara 键盘长按',
      gm.includes('function respondSansMiss()') &&
      gm.includes('if (respondSansMiss()) return;') &&
      gm.includes('var _skillKeyHold = Object.create(null)') &&
      gm.includes('useSkill(abId, 2)'));
check('V3334-B Chara 一技能简约弧形剑气 + 大招斩击节奏',
      bcss.includes('clip-path: none') && bcss.includes('chara-pull-ghost') &&
      ls.includes('var batchDelay = sBatch * 300') &&
      bcss.includes('animation: charaRedBlackSlash .6s'));
check('V3334-C AI Sans 技能修复 + 受控闪避',
      ls.includes("'bone_blaster': 6, 'bone_spike': 4, 'judgement': 6") &&
      ls.includes("case 'bone_blaster':") &&
      ls.includes('var AI_SANS_MISS_RATE = 0.45;') &&
      ls.includes('if (target.isAI) return tryAISansMiss('));
check('V3334-D 拉回动画 + 旋刀一段标记斩击延迟0.5s',
      gm.includes("ghost.className = 'chara-pull-ghost'") &&
      bcss.includes('@keyframes charaPullGhost') &&
      ls.includes("skillId: 'chara_spin_red', delay: 500"));
check('V3334-E 三款通用击杀特效皮肤 + Chara杀戮之影',
      ls.includes("id: 'skin-kill-shatter'") && ls.includes("id: 'skin-kill-breach'") &&
      ls.includes("id: 'skin-kill-erase'") && ls.includes("id: 'skin-chara-killer-shadow'") &&
      gm.includes('function playKillSkinFx(') && bcss.includes('@keyframes charaShadowSlash'));
'''


def gen(src, dst, extra, marker):
    with io.open(src, 'r', encoding='utf-8') as f:
        s = f.read()
    for a, b in COMMON:
        s = s.replace(a, b)
    if marker not in s:
        raise SystemExit('marker not found in ' + src)
    s = s.replace(marker, extra + '\n' + marker, 1)
    with io.open(dst, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)
    print('generated ' + dst)


gen(APK_SRC, APK_DST, apk_extra, 'passed = sum(1 for _, c in results if c)')
gen(PC_SRC, PC_DST, pc_extra, 'const passed = results.filter(Boolean).length;')
