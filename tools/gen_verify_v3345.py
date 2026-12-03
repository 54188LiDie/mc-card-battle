# -*- coding: utf-8 -*-
"""从 v33.44 产物验证脚本生成 v33.45（S7更名 + 逐段斩击 + 皮肤修复 + 排位加分 + 守卫强化）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APK_SRC = os.path.join(ROOT, 'verify_apk_v3344.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3345.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3344.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3345.js')

COMMON = [
    ('mc-card-battle-v1.3.156', 'mc-card-battle-v1.3.157'),
    ('js/game.js?v=148', 'js/game.js?v=149'),
    ('game.js?v=148', 'game.js?v=149'),
    ('js/local-server.js?v=134', 'js/local-server.js?v=135'),
    ('local-server.js?v=134', 'local-server.js?v=135'),
    ('js/pve.js?v=35', 'js/pve.js?v=36'),
    ('pve.js?v=35', 'pve.js?v=36'),
    ('css/board.css?v=92', 'css/board.css?v=93'),
    ('board.css?v=92', 'board.css?v=93'),
    ('33.44.0', '33.45.0'),
    ('v33.44', 'v33.45'),
]

apk_extra = r'''
# --- v33.45 S7执行者 / 逐段斩击 / 皮肤 / 排位 / 守卫 ---
check('V3345-A Chara 12道逐段斩击300ms',
      'var slashBatchPlan = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]' in ls and
      'var batchDelay = sBatch * 300' in ls and
      'var CHARA_GENOCIDE_VISUAL_MS = 300' in ls and
      'animation: charaRedBlackSlash .3s ease-out forwards;' in bcss)
check('V3345-B 皮肤可卸下 + 任意角色死亡触发死亡特效',
      'if (data.unequip === true || data.skinId === null' in ls and
      "send(ws, 'skin_unequipped'" in ls and
      'window.unequipSkin = function(id)' in gj and
      'var deathSkin = (isKillSkin ? myKillSkin : null) || d.victimSkinId' in gj and
      'ownedSkins: player.ownedSkins.slice()' in ls)
check('V3345-C 排位结算以服务端 queueType 为准',
      'queueType: room.queueType || \'casual\'' in ls and
      'var settledQueueType = data.queueType || State.pvpQueueType || \'casual\'' in gj)
check('V3345-D 第三幕守卫强化与国王召唤',
      'hp: 460, attack: 54, attackRange: 2, moveRange: 2, armor: 28' in ls and
      'id: \'royal_guard_call\'' in ls and
      'if (!base && mobDef) {' in ls and
      'caster._pveLastSummonKey === summonKey' in ls and
      'hp: 460, atk: 54, range: 2, armor: 28' in pv)
check('V3345-E 手机震动与剧情称谓',
      'function vibrateDevice(pattern)' in gj and
      "msg.data.event === 'steve_ult_cast'" in gj and
      'vibrateDevice(18)' in gj and
      '蝶四（李蝶四号分身）' in pv and 'blood（刺客blood）' in pv)
check('V3345-F 对局加载遮罩不会被预热进度卡住',
      'if (!S.done && !L.completing) L.target = Math.min(86, 12 + S.progress * 0.84);' in read('js/battle-preload.js'))
'''

pc_extra = r'''
// --- v33.45 S7执行者 / 逐段斩击 / 皮肤 / 排位 / 守卫 ---
const bp = read('www/js/battle-preload.js');
check('V3345-A Chara 12道逐段斩击300ms',
      ls.includes('var slashBatchPlan = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]') &&
      ls.includes('var batchDelay = sBatch * 300') &&
      ls.includes('var CHARA_GENOCIDE_VISUAL_MS = 300') &&
      bcss.includes('animation: charaRedBlackSlash .3s ease-out forwards;'));
check('V3345-B 皮肤可卸下 + 任意角色死亡触发死亡特效',
      ls.includes("if (data.unequip === true || data.skinId === null") &&
      ls.includes("send(ws, 'skin_unequipped'") &&
      gm.includes('window.unequipSkin = function(id)') &&
      gm.includes('var deathSkin = (isKillSkin ? myKillSkin : null) || d.victimSkinId') &&
      ls.includes('ownedSkins: player.ownedSkins.slice()'));
check('V3345-C 排位结算以服务端 queueType 为准',
      ls.includes("queueType: room.queueType || 'casual'") &&
      gm.includes("var settledQueueType = data.queueType || State.pvpQueueType || 'casual'"));
check('V3345-D 第三幕守卫强化与国王召唤',
      ls.includes('hp: 460, attack: 54, attackRange: 2, moveRange: 2, armor: 28') &&
      ls.includes("id: 'royal_guard_call'") &&
      ls.includes('if (!base && mobDef) {') &&
      ls.includes('caster._pveLastSummonKey === summonKey') &&
      pv.includes('hp: 460, atk: 54, range: 2, armor: 28'));
check('V3345-E 手机震动与剧情称谓',
      gm.includes('function vibrateDevice(pattern)') &&
      gm.includes("msg.data.event === 'steve_ult_cast'") &&
      gm.includes('vibrateDevice(18)') &&
      pv.includes('蝶四（李蝶四号分身）') && pv.includes('blood（刺客blood）'));
check('V3345-F 对局加载遮罩不会被预热进度卡住',
      bp.includes('if (!S.done && !L.completing) L.target = Math.min(86, 12 + S.progress * 0.84);'));
'''

def gen(src, dst, extra, marker):
    with io.open(src, 'r', encoding='utf-8-sig') as f:
        s = f.read()
    for a, b in COMMON:
        s = s.replace(a, b)
    s = apply_repairs(s)
    if marker not in s:
        raise SystemExit('marker not found in ' + src)
    s = s.replace(marker, extra + '\n' + marker, 1)
    with io.open(dst, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)
    print('generated ' + dst)

REPAIRS = [
    ("'var deathSkin = d.victimSkinId || casterSkinOf(d.victimId);' in gj",
     "'var deathSkin = (isKillSkin ? myKillSkin : null) || d.victimSkinId || casterSkinOf(d.victimId);' in gj"),
    ("gm.includes('var deathSkin = d.victimSkinId || casterSkinOf(d.victimId);')",
     "gm.includes('var deathSkin = (isKillSkin ? myKillSkin : null) || d.victimSkinId || casterSkinOf(d.victimId);')"),
    # electron-builder 打包时会剥掉 build 字段，productName 不写入 asar 内 package.json
    ("pkg.productName === '破晓之战S7执行者'",
     "(pkg.productName === '破晓之战S7执行者' || (pkg.description || '').includes('破晓之战S7执行者'))"),
]

def apply_repairs(s):
    for a, b in REPAIRS:
        s = s.replace(a, b)
    return s

gen(APK_SRC, APK_DST, apk_extra, 'passed = sum(1 for _, c in results if c)')
gen(PC_SRC, PC_DST, pc_extra, 'const passed = results.filter(Boolean).length;')
