# -*- coding: utf-8 -*-
"""从 v33.41 产物验证脚本生成 v33.42 版本（TV抱摔霸体/控免 + 三项满潜强化）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3341.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3342.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3341.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3342.js')

COMMON = [
    ('mc-card-battle-v1.3.153', 'mc-card-battle-v1.3.154'),
    ('js/game.js?v=145', 'js/game.js?v=146'),
    ('game.js?v=145', 'game.js?v=146'),
    ('js/local-server.js?v=131', 'js/local-server.js?v=132'),
    ('local-server.js?v=131', 'local-server.js?v=132'),
    ('33.41.0', '33.42.0'),
    ('outputs' + os.sep + 'v33.41', 'outputs' + os.sep + 'v33.42'),
]

apk_extra = r'''
# --- v33.42 TV抱摔15伤害/霸体/控免 + 满潜强化 ---
check('V3342-A 抱摔15伤害+霸体3回合 + 强化一次性免控',
      "type: 'tvPoise', duration: 3, source: 'tv_suplex'" in ls and
      "type: 'tvControlWard', charges: 1, source: 'tv_empower'" in ls and
      "applyDamage(t, 15, state, player, { skillId: 'tv_suplex' })" in ls and
      "e.type === 'control_immune' || e.type === 'nether_star' || e.type === 'tvPoise'" in ls)
check('V3342-B 满潜：Sans额外炮 / Chara吸血CD / TV距离护盾',
      'function sansPotentialExtraBlaster(room, state, player)' in ls and
      "if (charId === 'chara') tpl.lifesteal = (tpl.lifesteal || 0) + 0.20" in ls and
      "if (player.characterId === 'chara' && potMax(player) && cd > 1) cd = cd - 1;" in ls and
      'const tvGrabReach = 4 + (potMax(player) ? 1 : 0);' in ls and
      "who.characterId === 'tv_yi' && potMax(who)) amt = Math.round(amt * 1.1)" in ls)
check('V3342-C 前端状态栏/选点提示/满潜高亮',
      "'tvPoise':" in gj and "'tvControlWard':" in gj and
      '落点周围2格敌人各受15伤害+30%易伤+击晕' in gj and
      'const tvPotBonus =' in gj)
'''

pc_extra = r'''
// --- v33.42 TV抱摔15伤害/霸体/控免 + 满潜强化 ---
check('V3342-A 抱摔15伤害+霸体3回合 + 强化一次性免控',
      ls.includes("type: 'tvPoise', duration: 3, source: 'tv_suplex'") &&
      ls.includes("type: 'tvControlWard', charges: 1, source: 'tv_empower'") &&
      ls.includes("applyDamage(t, 15, state, player, { skillId: 'tv_suplex' })") &&
      ls.includes("e.type === 'control_immune' || e.type === 'nether_star' || e.type === 'tvPoise'"));
check('V3342-B 满潜：Sans额外炮 / Chara吸血CD / TV距离护盾',
      ls.includes('function sansPotentialExtraBlaster(room, state, player)') &&
      ls.includes("if (charId === 'chara') tpl.lifesteal = (tpl.lifesteal || 0) + 0.20") &&
      ls.includes("if (player.characterId === 'chara' && potMax(player) && cd > 1) cd = cd - 1;") &&
      ls.includes('const tvGrabReach = 4 + (potMax(player) ? 1 : 0);') &&
      ls.includes("who.characterId === 'tv_yi' && potMax(who)) amt = Math.round(amt * 1.1)"));
check('V3342-C 前端状态栏/选点提示/满潜高亮',
      gm.includes("'tvPoise':") && gm.includes("'tvControlWard':") &&
      gm.includes('落点周围2格敌人各受15伤害+30%易伤+击晕') &&
      gm.includes('const tvPotBonus ='));
'''


def gen(src, dst, extra, marker):
    with io.open(src, 'r', encoding='utf-8') as f:
        s = f.read()
    for a, b in COMMON:
        s = s.replace(a, b)
    if 'import zipfile, sys' in s and 'import zipfile, sys, re' not in s:
        s = s.replace('import zipfile, sys', 'import zipfile, sys, re', 1)
    if marker not in s:
        raise SystemExit('marker not found in ' + src)
    s = s.replace(marker, extra + '\n' + marker, 1)
    with io.open(dst, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)
    print('generated ' + dst)


gen(APK_SRC, APK_DST, apk_extra, 'passed = sum(1 for _, c in results if c)')
gen(PC_SRC, PC_DST, pc_extra, 'const passed = results.filter(Boolean).length;')
