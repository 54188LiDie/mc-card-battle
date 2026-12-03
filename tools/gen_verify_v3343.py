# -*- coding: utf-8 -*-
"""从 v33.42 产物验证脚本生成 v33.43 版本（斩击分批/红幕时序 + 坦克PVE血量翻倍）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3342.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3343.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3342.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3343.js')

COMMON = [
    ('mc-card-battle-v1.3.154', 'mc-card-battle-v1.3.155'),
    ('js/game.js?v=146', 'js/game.js?v=147'),
    ('game.js?v=146', 'game.js?v=147'),
    ('js/local-server.js?v=132', 'js/local-server.js?v=133'),
    ('local-server.js?v=132', 'local-server.js?v=133'),
    ('board.css?v=91', 'board.css?v=92'),
    ('33.42.0', '33.43.0'),
    ('outputs' + os.sep + 'v33.42', 'outputs' + os.sep + 'v33.43'),
]

apk_extra = r'''
# --- v33.43 斩击分批/红幕时序 + 坦克PVE血量翻倍 ---
check('V3343-A 斩击220ms错峰分批 + 红幕4.5s等斩击放完',
      'var CHARA_GENOCIDE_INBATCH_MS = 220;' in ls and
      'var CHARA_GENOCIDE_OVERLAY_MS = 4500;' in ls and
      'var slashDelay = batchDelay + (sInBatch > 0 ? CHARA_GENOCIDE_INBATCH_MS : 0);' in ls and
      'animation: charaUltRed 4.5s ease-out forwards;' in bcss)
check('V3343-B 坦克职业PVE血量翻倍',
      "if (tpl.class && tpl.class.indexOf('坦克') >= 0)" in ls and
      'tpl.hp = Math.round(tpl.hp * 2);' in ls)
'''

pc_extra = r'''
// --- v33.43 斩击分批/红幕时序 + 坦克PVE血量翻倍 ---
check('V3343-A 斩击220ms错峰分批 + 红幕4.5s等斩击放完',
      ls.includes('var CHARA_GENOCIDE_INBATCH_MS = 220;') &&
      ls.includes('var CHARA_GENOCIDE_OVERLAY_MS = 4500;') &&
      ls.includes('var slashDelay = batchDelay + (sInBatch > 0 ? CHARA_GENOCIDE_INBATCH_MS : 0);') &&
      bcss.includes('animation: charaUltRed 4.5s ease-out forwards;'));
check('V3343-B 坦克职业PVE血量翻倍',
      ls.includes("if (tpl.class && tpl.class.indexOf('坦克') >= 0)") &&
      ls.includes('tpl.hp = Math.round(tpl.hp * 2);'));
'''


REPAIRS = [
    # shieldByLevel 改用局部变量 amt 承载 TV 满潜 +10%，旧断言需兼容
    ("'Math.round(rawShield * who.pveHealMul)' in ls",
     "('Math.round(rawShield * who.pveHealMul)' in ls or 'Math.round(amt * who.pveHealMul)' in ls)"),
    ("ls.includes('Math.round(rawShield * who.pveHealMul)')",
     "(ls.includes('Math.round(rawShield * who.pveHealMul)') || ls.includes('Math.round(amt * who.pveHealMul)'))"),
]


def gen(src, dst, extra, marker):
    with io.open(src, 'r', encoding='utf-8') as f:
        s = f.read()
    for a, b in COMMON:
        s = s.replace(a, b)
    for a, b in REPAIRS:
        s = s.replace(a, b)
    if marker not in s:
        raise SystemExit('marker not found in ' + src)
    s = s.replace(marker, extra + '\n' + marker, 1)
    with io.open(dst, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)
    print('generated ' + dst)


gen(APK_SRC, APK_DST, apk_extra, 'passed = sum(1 for _, c in results if c)')
gen(PC_SRC, PC_DST, pc_extra, 'const passed = results.filter(Boolean).length;')
