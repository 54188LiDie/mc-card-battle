# -*- coding: utf-8 -*-
"""从 v33.35 产物验证脚本生成 v33.36 版本（Chara 斩击偏移修复 / 剑气弧度调小）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3335.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3336.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3335.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3336.js')

COMMON = [
    ('v33.35', 'v33.36'),
    ('33.35.0', '33.36.0'),
    ('v1.3.147', 'v1.3.148'),
    ('mc-card-battle-v1.3.147', 'mc-card-battle-v1.3.148'),
    ('js/game.js?v=139', 'js/game.js?v=140'),
    ('game.js?v=139', 'game.js?v=140'),
    ('js/local-server.js?v=125', 'js/local-server.js?v=126'),
    ('local-server.js?v=125', 'local-server.js?v=126'),
    ('board.css?v=85', 'board.css?v=86'),
]

apk_extra = r'''
# --- v33.36 斩击偏移修复 / 剑气弧度 ---
check('V3336-A 服务端下发原始angle/span + 前端按原始角度重建斩击',
      'angle: ang, span: len * 2,' in ls and
      "var slashAng = (typeof d.angle === 'number')" in gj and
      '? d.span * cellPx : (Math.hypot(sb.x - sa.x, sb.y - sa.y) || 160);' in gj and
      'var ctr = (d.targetId && l2PieceCenter(d.targetId)) ||' in gj)
check('V3336-B 大招相机保护覆盖12道斩击(4.4s) + 暗幕1.5s收起',
      "State._camInteractUntil = 0;\n    }, 4400);" in gj and
      "if (cine) { cine.classList.remove('active'); cine.classList.remove('ult-cine-flash'); }" in gj and
      'var batchDelay = sBatch * 300;' in ls)
check('V3336-C 一技能剑气弧度调小(68x26/-18deg/crit32)',
      'left: 6px; top: 8px; width: 68px; height: 26px;' in bcss and
      'transform: rotate(-18deg);' in bcss and
      '.chara-crescent-qi.crit .csw-blade { border-width: 7px; height: 32px; left: 2px; top: 5px; }' in bcss and
      'left: 6px; top: 8px; width: 64px; height: 44px;' not in bcss)
check('V3336-D 屠刀6星+血崩(25%技能伤/9%已损/20%自愈/5%上限)',
      "w6_butcher: { id: 'w6_butcher', name: '屠刀', star: 6" in pv and
      "'w8_crown_shard', 'w6_butcher']" in pv and
      "tpl.wpnPassive === 'butcher_blood') tpl.skillDamageMult *= 1.25" in ls and
      'const extra = Math.round(lost * 0.09);' in ls and
      'Math.round((player.maxHp || 0) * 0.20)' in ls and
      'const hpCapGain = Math.round(skillDmgSum97 * 0.05);' in ls)
'''

pc_extra = r'''
// --- v33.36 斩击偏移修复 / 剑气弧度 ---
check('V3336-A 服务端下发原始angle/span + 前端按原始角度重建斩击',
      ls.includes('angle: ang, span: len * 2,') &&
      gm.includes("var slashAng = (typeof d.angle === 'number')") &&
      gm.includes('? d.span * cellPx : (Math.hypot(sb.x - sa.x, sb.y - sa.y) || 160);') &&
      gm.includes('var ctr = (d.targetId && l2PieceCenter(d.targetId)) ||'));
check('V3336-B 大招相机保护覆盖12道斩击(4.4s) + 暗幕1.5s收起',
      gm.includes("State._camInteractUntil = 0;\n    }, 4400);") &&
      gm.includes("if (cine) { cine.classList.remove('active'); cine.classList.remove('ult-cine-flash'); }") &&
      ls.includes('var batchDelay = sBatch * 300;'));
check('V3336-C 一技能剑气弧度调小(68x26/-18deg/crit32)',
      bcss.includes('left: 6px; top: 8px; width: 68px; height: 26px;') &&
      bcss.includes('transform: rotate(-18deg);') &&
      bcss.includes('.chara-crescent-qi.crit .csw-blade { border-width: 7px; height: 32px; left: 2px; top: 5px; }') &&
      !bcss.includes('left: 6px; top: 8px; width: 64px; height: 44px;'));
check('V3336-D 屠刀6星+血崩(25%技能伤/9%已损/20%自愈/5%上限)',
      pv.includes("w6_butcher: { id: 'w6_butcher', name: '屠刀', star: 6") &&
      pv.includes("'w8_crown_shard', 'w6_butcher']") &&
      ls.includes("tpl.wpnPassive === 'butcher_blood') tpl.skillDamageMult *= 1.25") &&
      ls.includes('const extra = Math.round(lost * 0.09);') &&
      ls.includes('Math.round((player.maxHp || 0) * 0.20)') &&
      ls.includes('const hpCapGain = Math.round(skillDmgSum97 * 0.05);'));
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
