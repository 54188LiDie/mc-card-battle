# -*- coding: utf-8 -*-
"""从 v33.40 产物验证脚本生成 v33.41 版本（新角色 TV-壹 + 拳击音效）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3340.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3341.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3340.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3341.js')

COMMON = [
    ('mc-card-battle-v1.3.152', 'mc-card-battle-v1.3.153'),
    ('js/game.js?v=144', 'js/game.js?v=145'),
    ('game.js?v=144', 'game.js?v=145'),
    ('js/local-server.js?v=130', 'js/local-server.js?v=131'),
    ('local-server.js?v=130', 'local-server.js?v=131'),
    ('board.css?v=90', 'board.css?v=91'),
    ('33.40.0', '33.41.0'),
    ('outputs' + os.sep + 'v33.40', 'outputs' + os.sep + 'v33.41'),
]

apk_extra = r'''
# --- v33.41 新角色 TV-壹 ---
check('V3341-A TV-壹定义/注册/血量特例/贴图',
      "'tv_yi': { id: 'tv_yi', name: 'TV-壹'" in ls and
      "def.id === 'chara' || def.id === 'tv_yi' ? 1 : HP_BALANCE_MULT" in ls and
      "id: 'tv_yi', name: 'TV-壹', rarity: 'epic', icon: '🥊', price: 250" in ls and
      'assets/public/images/tv_yi.jpg' in NAMES and 'assets/public/sounds/punch.wav' in NAMES)
check('V3341-B 四技能：强化/吸掌/蓄意轰拳/抱摔',
      all(("case '" + s + "':") in ls for s in ['tv_empower', 'tv_grab', 'tv_charged_fist', 'tv_suplex']) and
      'const hitTimes = Math.max(1, player.tvHitsTakenLastTurn || 0);' in ls and
      "type: 'vulnerable', duration: 2, ampPct: 0.3, source: 'tv_suplex'" in ls and
      "type: 'tvGuard', duration: 5" in ls)
check('V3341-C 前端白名单/拳击音效/拳风CSS',
      "'tv_charged_fist': '蓄意轰拳'" in gj and
      "case 'tv_charged_fist': AudioSystem.play('punch')" in gj and
      "_tvPuncher = !!(State.game && State.game.players" in gj and
      "punch: 'sounds/punch.wav'" in audio and
      '.skill-beam.punch {' in bcss)
'''

pc_extra = r'''
// --- v33.41 新角色 TV-壹 ---
check('V3341-A TV-壹定义/注册/血量特例/贴图',
      ls.includes("'tv_yi': { id: 'tv_yi', name: 'TV-壹'") &&
      ls.includes("def.id === 'chara' || def.id === 'tv_yi' ? 1 : HP_BALANCE_MULT") &&
      ls.includes("id: 'tv_yi', name: 'TV-壹', rarity: 'epic', icon: '🥊', price: 250") &&
      exists('www/images/tv_yi.jpg') && exists('www/sounds/punch.wav'));
check('V3341-B 四技能：强化/吸掌/蓄意轰拳/抱摔',
      ['tv_empower', 'tv_grab', 'tv_charged_fist', 'tv_suplex'].every(s => ls.includes("case '" + s + "':")) &&
      ls.includes('const hitTimes = Math.max(1, player.tvHitsTakenLastTurn || 0);') &&
      ls.includes("type: 'vulnerable', duration: 2, ampPct: 0.3, source: 'tv_suplex'") &&
      ls.includes("type: 'tvGuard', duration: 5"));
check('V3341-C 前端白名单/拳击音效/拳风CSS',
      gm.includes("'tv_charged_fist': '蓄意轰拳'") &&
      gm.includes("case 'tv_charged_fist': AudioSystem.play('punch')") &&
      gm.includes("_tvPuncher = !!(State.game && State.game.players") &&
      audio.includes("punch: 'sounds/punch.wav'") &&
      bcss.includes('.skill-beam.punch {'));
'''


REPAIRS = [
    # Chara 仍是历史角色，但 AI 池末尾新增 TV-壹；血量特例表达式扩展为白名单
    ('"\'villager_king\', \'sans\', \'chara\']" in ls',
     're.search(r"\'villager_king\', \'sans\', \'chara\'(\, \'tv_yi\')?\]", ls) is not None'),
    ('"def.id === \'chara\' ? 1 : HP_BALANCE_MULT" in ls',
     're.search(r"def\.id === \'chara\'(\s*\|\|\s*def\.id === \'[^\']+\')* \? 1 : HP_BALANCE_MULT", ls) is not None'),
    ('ls.includes("\'villager_king\', \'sans\', \'chara\']")',
     '/\'villager_king\', \'sans\', \'chara\'(, \'tv_yi\')?\]/.test(ls)'),
    ('ls.includes("def.id === \'chara\' ? 1 : HP_BALANCE_MULT")',
     '/def\.id === \'chara\'(\s*\|\|\s*def\.id === \'[^\']+\')* \? 1 : HP_BALANCE_MULT/.test(ls)'),
]


def gen(src, dst, extra, marker):
    with io.open(src, 'r', encoding='utf-8') as f:
        s = f.read()
    for a, b in COMMON:
        s = s.replace(a, b)
    for a, b in REPAIRS:
        s = s.replace(a, b)
    if 'import zipfile, sys' in s:
        s = s.replace('import zipfile, sys', 'import zipfile, sys, re', 1)
    if marker not in s:
        raise SystemExit('marker not found in ' + src)
    s = s.replace(marker, extra + '\n' + marker, 1)
    with io.open(dst, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)
    print('generated ' + dst)


gen(APK_SRC, APK_DST, apk_extra, 'passed = sum(1 for _, c in results if c)')
gen(PC_SRC, PC_DST, pc_extra, 'const passed = results.filter(Boolean).length;')
