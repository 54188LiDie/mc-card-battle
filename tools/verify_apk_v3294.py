# -*- coding: utf-8 -*-
"""v32.94 APK 产物验证：6★武器/防具词条 + 阎魔刀技能槽/技力/连招"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.94.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
pv = read('js/pve.js')
idx = read('index.html')
sw = read('sw.js')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本 SW缓存 v1.3.105', 'mc-card-battle-v1.3.105' in sw)
check('版本 local-server.js?v=94 / game.js?v=108 / pve.js?v=20 / pve.css?v=20',
      'js/local-server.js?v=94' in idx and 'js/game.js?v=108' in idx and
      'js/pve.js?v=20' in idx and 'css/pve.css?v=20' in idx)

# --- 4 把新武器 + 5 件新防具 ---
check('WPN-A 寰宇支配之剑（+20攻+10%暴 / 大招后3次必暴击）',
      'w6_universe: { id: \'w6_universe\'' in pv and 'stats: { atk: 20, crit: 0.10 }' in pv and
      'player.ultCritAttacksLeft = 3;' in ls and 'if (player.equipCrit) attackCritRate += player.equipCrit;' in ls)
check('WPN-B 炼狱弑神刀（技能火属性 + 5%已损血 + 燃烧×2）',
      'w6_inferno: { id: \'w6_inferno\'' in pv and
      'attacker.character.wpnPassive === \'inferno_blade\'' in ls and
      'damage += Math.floor(infernoLost * 0.05);' in ls)
check('WPN-C 血影刀双形态（镰刀范围流血 / 大招切太刀）',
      'w6_blood_shadow: { id: \'w6_blood_shadow\'' in pv and
      "tpl.bloodShadowForm = 'scythe'" in ls and 'player.bloodShadowForm = toTachi' in ls)
check('GEAR-A 5 件新 6★防具 + 护甲池',
      "g_swift_boots: { id: 'g_swift_boots'" in pv and "g_aurora: { id: 'g_aurora'" in pv and
      "g_thunder_flame: { id: 'g_thunder_flame'" in pv and "g_nightwatch: { id: 'g_nightwatch'" in pv and
      "g_lava: { id: 'g_lava'" in pv and
      "'g_swift_boots', 'g_aurora', 'g_thunder_flame', 'g_nightwatch', 'g_lava'" in pv)
check('GEAR-B 防具词条战斗接入（极光/雷炎/守夜/疾影/熔岩）',
      "target.character.gearPassive === 'aurora_armor'" in ls and
      "attacker.character.gearPassive === 'thunder_flame_armor'" in ls and
      'target.reviveLeft > 0' in ls and "gp.gearPassive === 'swift_boots'" in ls and
      "gp.gearPassive === 'lava_armor'" in ls)

# --- 阎魔刀技能槽 + 技力 + 连招 ---
check('YAMATO-A 装备数值注入 + 技能栏（斩/刺/挑）',
      'const wpnStats = (wpn && wpn.stats) || null;' in ls and
      'if (wpnStats.atkPct) tpl.attack' in ls and
      "id: 'yamato_slash'" in ls and "id: 'yamato_thrust'" in ls and "id: 'yamato_lift'" in ls)
check('YAMATO-B 8 技能 case 齐全',
      all(ls.count("case '%s':" % k) == 1 for k in
          ['yamato_slash', 'yamato_thrust', 'yamato_lift', 'void_blade', 'samidare',
           'phantom_blade', 'dimensional_slash', 'dimensional_slash_max']))
check('YAMATO-C 技力 + 连招状态机（记录/门控/双快照）',
      'function yamatoRecordCombo(player, skillId)' in ls and
      'function yamatoRecordMove(player)' in ls and
      'function yamatoRecordAttack(player)' in ls and
      ls.count('techniquePower: gp.techniquePower || 0') >= 2)
check('YAMATO-D 前端：技能名/图标/VFX/选目标/演出/状态栏',
      "'yamato_slash': '斩'" in gm and 'yamato_slash: \'slash\'' in gm and
      "skillId === 'yamato_thrust'" in gm and "case 'yamato_void_blade':" in gm and
      "'技力' + (p.techniquePower || 0)" in gm)

# --- 防回退 ---
check('R1 v32.93 咆哮 + 独立武器池仍在',
      'function tickRoar(room, state)' in ls and 'function rollWeapon()' in pv)
check('R2 v32.92 303/史蒂夫仍在',
      'function detonate303Stacks(target, state, p303, type)' in ls and
      'const dmg = applyDamage(enemy, 6, state, player);' in ls)
check('R3 v32.90 击杀字幕 + v32.89 增量快照',
      'id="kill-subtitle"' in idx and 'function buildStatePatch(room, next, boardChanged)' in ls)
check('R4 v32.88 兑换码 / 队友托管',
      "'李蝶100米': { pulls: 100" in pv and 'function handlePveSetAllyAuto' in ls)

print('----')
total = len(results); passed = sum(1 for _, c, _ in results if c)
print('APK v32.94 TOTAL %d | PASS %d | FAIL %d' % (total, passed, total - passed))
sys.exit(0 if passed == total else 1)
