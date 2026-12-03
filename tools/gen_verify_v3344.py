# -*- coding: utf-8 -*-
"""从 v33.43 产物验证脚本生成 v33.44（第三幕白银之城 + 地狱怪物强化）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3343.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3344.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3343.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3344.js')

COMMON = [
    ('mc-card-battle-v1.3.155', 'mc-card-battle-v1.3.156'),
    ('js/game.js?v=147', 'js/game.js?v=148'),
    ('game.js?v=147', 'game.js?v=148'),
    ('js/local-server.js?v=133', 'js/local-server.js?v=134'),
    ('local-server.js?v=133', 'local-server.js?v=134'),
    ('js/pve.js?v=34', 'js/pve.js?v=35'),
    ('pve.js?v=34', 'pve.js?v=35'),
    ('pve.css?v=29', 'pve.css?v=31'),
    ('33.43.0', '33.44.0'),
    ('outputs' + os.sep + 'v33.43', 'outputs' + os.sep + 'v33.44'),
]

apk_extra = r'''
# --- v33.44 第三幕白银之城 + 地狱怪物强化 ---
check('V3344-A 第三幕/第十二章/五关',
      "{ id: 3, name: '白银之城'" in pv and
      "{ id: 12, name: '白银之城'" in pv and
      all(("id: '12-%d'" % n) in pv for n in (1, 2, 3, 4, 5)))
check('V3344-B 三张贴图与救援CG入包',
      all(('assets/public/images/%s' % n) in NAMES
          for n in ('banana_cat_gos.jpg', 'mob_king_guard.jpg', 'mob_boss_silver_ii.jpg', 'cg12/rescue.jpg')))
check('V3344-C 盾阵120甲/流血/燃烧/潜行守卫',
      'shieldAura: { radius: 1, armor: 120 }' in ls and
      'attackBleed: { stacks: 1, duration: 3 }' in ls and
      'attackBurn: { damage: 4, duration: 2 }' in ls and
      'patrolVision: 2' in ls and 'function pvePatrolGuardDetect' in ls)
check('V3344-D 分支解锁与地狱强化',
      "if (stageId === '12-2') return !!(s.failedStages && s.failedStages['12-1'])" in pv and
      'var HELL_BASE = 5.00, HELL_PER_LEVEL = 0.05, HELL_MAX = 8.00, HELL_BOSS_HP_FLOOR = 10000;' in pv and
      'const PVE_HELL = { base: 5.00, perLevel: 0.05, max: 8.00, bossHpFloor: 10000 };' in ls and
      'Math.round(hpDmg * 0.12)' in ls)
'''

pc_extra = r'''
// --- v33.44 第三幕白银之城 + 地狱怪物强化 ---
check('V3344-A 第三幕/第十二章/五关',
      pv.includes("{ id: 3, name: '白银之城'") &&
      pv.includes("{ id: 12, name: '白银之城'") &&
      [1, 2, 3, 4, 5].every(function (n) { return pv.includes("id: '12-" + n + "'"); }));
check('V3344-B 三张贴图与救援CG入包',
      ['banana_cat_gos.jpg', 'mob_king_guard.jpg', 'mob_boss_silver_ii.jpg']
        .every(function (n) { return exists('www/images/' + n); }) &&
      exists('www/images/cg12/rescue.jpg'));
check('V3344-C 盾阵120甲/流血/燃烧/潜行守卫',
      ls.includes('shieldAura: { radius: 1, armor: 120 }') &&
      ls.includes('attackBleed: { stacks: 1, duration: 3 }') &&
      ls.includes('attackBurn: { damage: 4, duration: 2 }') &&
      ls.includes('patrolVision: 2') && ls.includes('function pvePatrolGuardDetect'));
check('V3344-D 分支解锁与地狱强化',
      pv.includes("if (stageId === '12-2') return !!(s.failedStages && s.failedStages['12-1'])") &&
      pv.includes('var HELL_BASE = 5.00, HELL_PER_LEVEL = 0.05, HELL_MAX = 8.00, HELL_BOSS_HP_FLOOR = 10000;') &&
      ls.includes('const PVE_HELL = { base: 5.00, perLevel: 0.05, max: 8.00, bossHpFloor: 10000 };') &&
      ls.includes('Math.round(hpDmg * 0.12)'));
'''

REPAIRS = [
    # 旧断言写死第二幕 CG 数量 / 幕数，此处仅保留兼容（不改动历史语义）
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
