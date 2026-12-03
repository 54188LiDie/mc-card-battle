# -*- coding: utf-8 -*-
"""从 v33.34 产物验证脚本生成 v33.35 版本（斩击公式/大招冻结/蝶二数值）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3334.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3335.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3334.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3335.js')

COMMON = [
    ('v33.34', 'v33.35'),
    ('V3334', 'V3335'),
    ('33.34.0', '33.35.0'),
    ('v1.3.146', 'v1.3.147'),
    ('mc-card-battle-v1.3.146', 'mc-card-battle-v1.3.147'),
    ('js/game.js?v=138', 'js/game.js?v=139'),
    ('js/local-server.js?v=124', 'js/local-server.js?v=125'),
    ('css/board.css?v=84', 'css/board.css?v=85'),
    ('game.js?v=138', 'game.js?v=139'),
    ('local-server.js?v=123', 'local-server.js?v=125'),
    ('local-server.js?v=124', 'local-server.js?v=125'),
    ('board.css?v=83', 'board.css?v=85'),
    ('board.css?v=84', 'board.css?v=85'),
]

apk_extra = r'''
# --- v33.35 斩击公式 / 大招冻结 / 蝶二数值 ---
check('V3335-A Chara红刀斩击12+40%已损 + spin1特效1秒',
      'var slashDmg = 12 + Math.round(bsLostHp * 0.4);' in ls and
      "source: 'spin1', skillId: 'chara_spin_red', delay: 500, life: 1000" in ls and
      'animation-duration: 1s' in bcss and
      "if (d.source === 'spin1') cleanupMs = 1160 + (delay || 0);" in gj)
check('V3335-B 每道斩击音效 + 大招开启冻结时间',
      "['slash1', 'slash2', 'slash3'][Math.abs(d.seq || 0) % 3]" in gj and
      'state.charaUltFreeze = { ownerId: player.id, startedAt: Date.now() };' in ls and
      'function charaUltFreezeBlocksPlayer(state, player)' in ls and
      "event: 'chara_ult_freeze_skip'" in ls)
check('V3335-C 蝶二刀锋18伤 + 一闪两次完整普攻',
      'applyDamage(hit, 18, state, owner)' in ls and
      'const bsRes = resolveAttackDamage(room, state, player, bsTarget) || {};' in ls and
      "if (player.characterId === 'lidie2') player.lidie2BladeAura = true;" in ls and
      '造成18伤害' in gj)
'''

pc_extra = r'''
// --- v33.35 斩击公式 / 大招冻结 / 蝶二数值 ---
check('V3335-A Chara红刀斩击12+40%已损 + spin1特效1秒',
      ls.includes('var slashDmg = 12 + Math.round(bsLostHp * 0.4);') &&
      ls.includes("source: 'spin1', skillId: 'chara_spin_red', delay: 500, life: 1000") &&
      bcss.includes('animation-duration: 1s') &&
      gm.includes("if (d.source === 'spin1') cleanupMs = 1160 + (delay || 0);"));
check('V3335-B 每道斩击音效 + 大招开启冻结时间',
      gm.includes("['slash1', 'slash2', 'slash3'][Math.abs(d.seq || 0) % 3]") &&
      ls.includes('state.charaUltFreeze = { ownerId: player.id, startedAt: Date.now() };') &&
      ls.includes('function charaUltFreezeBlocksPlayer(state, player)') &&
      ls.includes("event: 'chara_ult_freeze_skip'"));
check('V3335-C 蝶二刀锋18伤 + 一闪两次完整普攻',
      ls.includes('applyDamage(hit, 18, state, owner)') &&
      ls.includes('const bsRes = resolveAttackDamage(room, state, player, bsTarget) || {};') &&
      ls.includes("if (player.characterId === 'lidie2') player.lidie2BladeAura = true;") &&
      gm.includes('造成18伤害'));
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
