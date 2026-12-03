# -*- coding: utf-8 -*-
"""从 v33.39 产物验证脚本生成 v33.40 版本（逐刀百分比伤害 / 0.5s斩击+演出锁 / 三叉戟上限5）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3339.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3340.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3339.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3340.js')

COMMON = [
    ('mc-card-battle-v1.3.151', 'mc-card-battle-v1.3.152'),
    ('js/game.js?v=143', 'js/game.js?v=144'),
    ('game.js?v=143', 'game.js?v=144'),
    ('js/local-server.js?v=129', 'js/local-server.js?v=130'),
    ('local-server.js?v=129', 'local-server.js?v=130'),
    ('board.css?v=89', 'board.css?v=90'),
    ('33.39.0', '33.40.0'),
    ('outputs' + os.sep + 'v33.39', 'outputs' + os.sep + 'v33.40'),
]

apk_extra = r'''
# --- v33.40 逐刀百分比伤害 / 0.5s斩击演出锁 / 三叉戟上限5 ---
check('V3340-A 大招逐刀按当前血量重算伤害',
      'function applyCharaSlashLineDamage(room, state, attacker, geom, opts)' in ls and
      'var curLost = Math.max(0, (t.maxHp || t.hp) - t.hp);' in ls and
      'function scheduleCharaSlash(state, fn, delay)' in ls and
      'function flushCharaGenocideSlashes(room, state)' in ls)
check('V3340-B 斩击0.5s从无到有变粗 + 大招演出锁',
      'animation: charaRedBlackSlash .3s ease-out forwards;' in bcss and
      '.chara-random-slash.redblack.spin1 { animation-duration: .5s; }' in bcss and
      'function charaUltPresentationBlocks(state, player)' in ls and
      "case 'chara_ult_presentation':" in gj)
check('V3340-C 溺尸王场上三叉戟最多5把',
      'var MAX_FIELD_TRIDENTS = 5;' in ls and
      'const lrTridentStays = lrHadTrident || lrCountBefore < MAX_FIELD_TRIDENTS;' in ls and
      'parked: lrTridentStays, fieldTridents: countFieldTridents(state)' in ls)
'''

pc_extra = r'''
// --- v33.40 逐刀百分比伤害 / 0.5s斩击演出锁 / 三叉戟上限5 ---
check('V3340-A 大招逐刀按当前血量重算伤害',
      ls.includes('function applyCharaSlashLineDamage(room, state, attacker, geom, opts)') &&
      ls.includes('var curLost = Math.max(0, (t.maxHp || t.hp) - t.hp);') &&
      ls.includes('function scheduleCharaSlash(state, fn, delay)') &&
      ls.includes('function flushCharaGenocideSlashes(room, state)'));
check('V3340-B 斩击0.5s从无到有变粗 + 大招演出锁',
      bcss.includes('animation: charaRedBlackSlash .3s ease-out forwards;') &&
      bcss.includes('.chara-random-slash.redblack.spin1 { animation-duration: .5s; }') &&
      ls.includes('function charaUltPresentationBlocks(state, player)') &&
      gm.includes("case 'chara_ult_presentation':"));
check('V3340-C 溺尸王场上三叉戟最多5把',
      ls.includes('var MAX_FIELD_TRIDENTS = 5;') &&
      ls.includes('const lrTridentStays = lrHadTrident || lrCountBefore < MAX_FIELD_TRIDENTS;') &&
      ls.includes('parked: lrTridentStays, fieldTridents: countFieldTridents(state)'));
'''

# 继承 v33.39 的剑刃形状兼容修复 + v33.40 斩击时长修复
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
    ("'animation: charaRedBlackSlash .6s' in bcss", "'animation: charaRedBlackSlash .3s' in bcss"),
    ('"source: \'spin1\', skillId: \'chara_spin_red\', delay: 500, life: 1000" in ls',
     '"source: \'spin1\', skillId: \'chara_spin_red\', delay: 500, life: 500" in ls'),
    ("'animation-duration: 1s' in bcss",
     "'.chara-random-slash.redblack.spin1 { animation-duration: .5s; }' in bcss"),
    ('"if (d.source === \'spin1\') cleanupMs = 1160 + (delay || 0);" in gj',
     '"if (d.source === \'spin1\') cleanupMs = 760 + (delay || 0);" in gj'),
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
    ("bcss.includes('animation: charaRedBlackSlash .6s')", "bcss.includes('animation: charaRedBlackSlash .3s')"),
    ('ls.includes("source: \'spin1\', skillId: \'chara_spin_red\', delay: 500, life: 1000")',
     'ls.includes("source: \'spin1\', skillId: \'chara_spin_red\', delay: 500, life: 500")'),
    ("bcss.includes('animation-duration: 1s')",
     "bcss.includes('.chara-random-slash.redblack.spin1 { animation-duration: .5s; }')"),
    ('gm.includes("if (d.source === \'spin1\') cleanupMs = 1160 + (delay || 0);")',
     'gm.includes("if (d.source === \'spin1\') cleanupMs = 760 + (delay || 0);")'),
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
