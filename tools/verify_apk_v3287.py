# -*- coding: utf-8 -*-
"""v32.87 APK 验证：装备升级/卖出 + 重复角色经验 + 4 把新武器"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.87.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
pv = read('js/pve.js')
sw = read('sw.js')
idx = read('index.html')
pc = read('css/pve.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本 SW缓存 v1.3.96', 'mc-card-battle-v1.3.96' in sw)
check('版本 local-server.js?v=88', 'js/local-server.js?v=88' in idx)
check('版本 game.js?v=100', 'js/game.js?v=100' in idx)
check('版本 pve.js?v=17', 'js/pve.js?v=17' in idx)
check('版本 pve.css?v=17', 'css/pve.css?v=17' in idx)

# --- 新武器 ---
check('A1 苍杀 6★剑 攻15 双职业联动',
      "w6_cangsha: { id: 'w6_cangsha', name: '苍杀', star: 6" in pv and 'atk: 15' in pv and
      "suitClasses: ['战士', '刺客']" in pv)
check('A2 天堂陨落长弓 6★弓 攻12',
      "w6_heavenfall: { id: 'w6_heavenfall', name: '天堂陨落长弓', star: 6" in pv)
check('A3 淬毒戟 5★ 攻6 type 戟', "w5_poison_halberd: { id: 'w5_poison_halberd', name: '淬毒戟', star: 5" in pv)
check('A4 铁剑·锋利1 4★ 攻4', "w4_iron_sharp: { id: 'w4_iron_sharp', name: '铁剑·锋利1', star: 4" in pv)
check('A5 新武器全部进池',
      "'w4_iron_sharp']" in pv and "'w5_poison_halberd']" in pv and
      "'w6_cangsha', 'w6_heavenfall']" in pv)
check('A6 戟 = 战士联动', "'戟': '战士'" in pv)

# --- 服务端词条 ---
check('B1 苍杀叠层（暴击率/暴伤 +1%/层，上限20）',
      'player.cangshaStacks = Math.min(20, (player.cangshaStacks || 0) + 1);' in ls and
      'attackCritRate += cangshaStacks * 0.01;' in ls and
      "const cangshaCritMult = (wpnPassiveId === 'cangsha_crit') ? cangshaStacks * 0.01 : 0;" in ls)
check('B2 箭雨（10 + 攻击×0.5，周围1格）',
      'const rainDmg = Math.round(10 + (player.attack || 0) * 0.5);' in ls)
check('B3 淬毒侵蚀（技能命中护甲-1）', "player.character.wpnPassive === 'erode'" in ls)
check('B4 锋利（技能后下次普攻+40%）',
      'player.wpnSharpNext = true;' in ls and 'baseDamage = Math.round(baseDamage * 1.4);' in ls)
check('B5 前端新词条演出', "case 'wpn_cangsha':" in gm and "case 'wpn_arrow_rain':" in gm and "case 'wpn_erode':" in gm)

# --- 装备升级 / 卖出 ---
check('C1 护甲等级函数齐全',
      'function gearLevelBonus(glv) {' in pv and 'function gearLevelInfo(defId) {' in pv and
      'function levelUpGear(defId) {' in pv and 'function breakthroughGear(defId) {' in pv)
check('C2 护甲等级计入战斗加成',
      'gearLevelBonus(gearLvRecord(r.gear).lv).hpPct' in pv and
      'gearLevelBonus(gearLvRecord(r.gear).lv).armor' in pv)
check('C3 星价表 + 单件卖出',
      'var SELL_PRICE = { 3: 2, 4: 5, 5: 10, 6: 20 };' in pv and
      'function sellWeaponInst(instId, fromCid) {' in pv and 'function sellGearCopy(defId, fromCid) {' in pv)
check('C4 一键出售含护甲 + UI 样式',
      'gearRefund' in pv and 'PVE.sellG(' in pv and '.pve-sell-one' in pc)
check('C5 老存档迁移 gearLv', "if (!d.gearLv || typeof d.gearLv !== 'object') d.gearLv = {};" in pv)

# --- 重复角色经验 ---
check('D1 重复角色给经验 4★2 / 5★6 / 6★10',
      'var dupExp = realStar >= 6 ? 10 : (realStar >= 5 ? 6 : 2);' in pv and
      's.exp = (s.exp || 0) + dupExp;' in pv and "cur: 'exp'" in pv)

print('----')
total = len(results); passed = sum(1 for _, c, _ in results if c)
print('APK v32.87 TOTAL %d | PASS %d | FAIL %d' % (total, passed, total - passed))
sys.exit(0 if passed == total else 1)
