# -*- coding: utf-8 -*-
"""v32.95 APK 产物验证：阎魔刀替换技能组 + 固定快捷键 + 每回合限一次 + 防具改名 + 技力显示"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.95.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
pv = read('js/pve.js')
idx = read('index.html')
sw = read('sw.js')
css = read('css/battle-v3.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本 SW缓存 v1.3.106', 'mc-card-battle-v1.3.106' in sw)
check('版本 local-server.js?v=95 / game.js?v=109 / pve.js?v=21 / pve.css?v=21',
      'js/local-server.js?v=95' in idx and 'js/game.js?v=109' in idx and
      'js/pve.js?v=21' in idx and 'css/pve.css?v=21' in idx)

# --- 阎魔刀替换技能组 ---
check('YAMATO-A 固定8技能组常量 + 快捷键映射',
      'const YAMATO_ALL_ABILITIES = [...YAMATO_BASE_ABILITIES, ...YAMATO_SPECIAL_ABILITIES];' in ls and
      'const YAMATO_ALL_IDS = YAMATO_ALL_ABILITIES.map(a => a.id);' in ls and
      "Digit1: 'yamato_slash', Digit2: 'yamato_lift', Digit3: 'yamato_thrust'" in ls and
      "KeyR: 'void_blade', KeyT: 'samidare', KeyY: 'phantom_blade'" in ls)
check('YAMATO-B 技能组替换：返回8技能 + 原大招禁用 + 原技能拦截',
      'return YAMATO_ALL_ABILITIES;' in ls and
      "if (gp.character.wpnPassive === 'yamato') return null;" in ls and
      '阎魔刀已替换原有技能，该技能无法使用' in ls)
check('YAMATO-C 每回合各限1次：初始化/校验/标记/重置/双快照',
      "yamatoUsedThisTurn: charData.wpnPassive === 'yamato' ? {} : null" in ls and
      'if (player.yamatoUsedThisTurn[skillId]) {' in ls and
      'player.yamatoUsedThisTurn[skillId] = true;' in ls and
      ls.count('yamatoUsedThisTurn: gp.yamatoUsedThisTurn || null') >= 2)
check('YAMATO-D 技能顺序 斩/挑/刺 + CD归零 + 移除连招门控',
      ls.index("id: 'yamato_slash'") < ls.index("id: 'yamato_lift'") < ls.index("id: 'yamato_thrust'") and
      'YAMATO_ALL_IDS.includes(skillId)) cd = 0;' in ls and
      '特殊技尚未解锁：请先达成对应连招' not in ls)
check('YAMATO-E 前端快捷键/角标/置灰',
      "var ymap = {" in gm and "const yamatoKeys = ['1', '2', '3', 'R', 'T', 'Y', 'U', 'I'];" in gm and
      'yamatoKeys[_skillIdx]' in gm and '本回合已使用过' in gm and
      gm.index('var isYamato = abilities.some') < gm.index("if (code === 'KeyR')"))

# --- 技力显示 ---
check('TP 技力层数徽章（右侧栏 DOM + CSS + 实时刷新）',
      'class="yamato-tp-badge"' in gm and 'yamato-tp-num' in gm and
      '#ult-slot .yamato-tp-num' in gm and '.yamato-tp-badge' in css)

# --- 防具改名 ---
check('RENAME 雷炎 / 崅炎重铠',
      "g_thunder_flame: { id: 'g_thunder_flame', name: '雷炎'" in pv and
      "g_lava: { id: 'g_lava', name: '崅炎重铠'" in pv and
      "name: '雷炎铠'" not in pv and "name: '熔岩重铠'" not in pv)

# --- 防回退 ---
check('R1 v32.94 新装备词条仍在',
      'stats: { atk: 20, crit: 0.10 }' in pv and 'function tickEquipTurnStart(room, state, player)' in ls)
check('R2 v32.93 咆哮 + 独立武器池仍在',
      'function tickRoar(room, state)' in ls and 'function rollWeapon()' in pv)
check('R3 v32.92 303/史蒂夫仍在',
      'function detonate303Stacks(target, state, p303, type)' in ls and
      'const dmg = applyDamage(enemy, 6, state, player);' in ls)
check('R4 v32.89 增量快照仍在', 'function buildStatePatch(room, next, boardChanged)' in ls)

print('----')
total = len(results); passed = sum(1 for _, c, _ in results if c)
print('APK v32.95 TOTAL %d | PASS %d | FAIL %d' % (total, passed, total - passed))
sys.exit(0 if passed == total else 1)
