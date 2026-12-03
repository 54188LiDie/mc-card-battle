# -*- coding: utf-8 -*-
"""v32.97 APK 产物验证：5 把新 6★武器（裁决/远古法典/守城重弓/绿宝石法球/复苏之杖）"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.97.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

ls = read('js/local-server.js')
pv = read('js/pve.js')
idx = read('index.html')
sw = read('sw.js')

results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS' if cond else 'FAIL') + ' | ' + name)

# --- 版本号 ---
check('版本 SW v1.3.108', 'mc-card-battle-v1.3.108' in sw)
check('版本 local-server?v=97 / pve.js?v=23',
      'js/local-server.js?v=97' in idx and 'js/pve.js?v=23' in idx)

# --- 5 把新武器定义 + 入池 ---
defs = ['w6_judgment','w6_ancient_codex','w6_fortress_bow','w6_emerald_orb','w6_revival_staff']
pids = ['judgment','ancient_codex','fortress_bow','emerald_orb','revival_staff']
check('DEF-A 5 把新武器定义存在',
      all(("%s: { id: '%s'" % (d, d)) in pv for d in defs))
check('DEF-B 5 个 passive.id 正确',
      all(("passive: { id: '%s'" % p) in pv for p in pids))
check('DEF-C 5 把已入 WEAPON_POOL[6]',
      all(("'%s'" % d) in pv for d in defs))
check('DEF-D 祈愿说明含 v32.97 新武器', 'v32.97 新增 6★神兵' in pv)

# --- 裁决 ---
check('JUDGMENT 技能吸血30% + 技能伤害20% + 回血抑制debuff',
      'tpl.skillLifesteal = 0.30' in ls and 'tpl.skillDamageMult *= 1.20' in ls and
      "type: 'v297_heal_reduce', duration: 2, pct: 0.30" in ls and '【裁决·技能吸血】' in ls)

# --- 远古法典 ---
check('CODEX 技能伤害50% + 每10点叠4%上限10层',
      'tpl.skillDamageMult *= 1.50' in ls and 'sdm *= 1 + Math.min(10, attacker.codexStacks) * 0.04' in ls and
      'while (player.codexDamagePool >= 10 && (player.codexStacks || 0) < 10)' in ls)

# --- 守城重弓 ---
check('BOW +15攻 + 攻距+2 + 无视75%护甲',
      'stats: { atk: 15 }' in pv and
      "if (tpl.wpnPassive === 'fortress_bow') tpl.attackRange = (tpl.attackRange || 1) + 2;" in ls and
      'atkOpts.armorPiercePct = 0.75' in ls and 'opts.armorPiercePct) effArmor' in ls)

# --- 绿宝石法球 ---
check('ORB +50%生命 + 治疗护盾效率+40%',
      'stats: { hpPct: 0.50 }' in pv and 'if (wpnStats.hpPct)' in ls and
      'amt = Math.round(amt * 1.4)' in ls and 'return Math.round(rawShield * 1.4);' in ls)

# --- 复苏之杖 ---
check('REVIVAL +3攻 + 治疗额外10%上限',
      'stats: { atk: 3 }' in pv and "Math.round((target.maxHp || 0) * 0.10)" in ls and
      "wpnPassive !== 'revival_staff'" in ls)

# --- 字段下发 / 运行时 ---
check('RUNTIME 新字段初始化 + 快照下发',
      'skillLifesteal: charData.skillLifesteal || 0' in ls and
      'codexStacks: gp.codexStacks || 0' in ls and 'skillLifesteal: gp.skillLifesteal || 0' in ls)

# --- 防回退（v32.96 关键功能仍在） ---
check('REG-A v32.96 站位/卸下/地图仍在',
      'const normalizeSpawnPos' in ls and 'equipWeapon(cid, null);' in pv and 'mapId: st.map' in pv)
check('REG-B v32.96 特效清理/阎魔刀连招仍在',
      'function parkLater(el, ms)' in read('js/game.js') and
      'YAMATO_SPECIAL_IDS.includes(skillId)' in ls)

passed = sum(1 for _, c in results if c)
print('----')
print('APK v32.97 TOTAL %d | PASS %d | FAIL %d' % (len(results), passed, len(results)-passed))
sys.exit(0 if passed == len(results) else 1)
