# -*- coding: utf-8 -*-
"""v32.93 APK 产物验证：PVE 独立武器池 + 装备成长/词条 + 末影龙咆哮"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.93.0.apk'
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
check('版本 SW缓存 v1.3.104', 'mc-card-battle-v1.3.104' in sw)
check('版本 local-server.js?v=93 / game.js?v=107 / pve.js?v=19 / pve.css?v=19',
      'js/local-server.js?v=93' in idx and 'js/game.js?v=107' in idx and
      'js/pve.js?v=19' in idx and 'css/pve.css?v=19' in idx)

# --- PVE 独立武器池 ---
check('GACHA-A 独立武器池逻辑 + 独立保底 + 免费券隔离',
      'function rollWeapon()' in pv and "var isWeapon = kind === 'weapon';" in pv and
      'weaponPity: { p10: 0, p67: 0, p91: 0 }' in pv and
      'var useFree = !isSource && !isWeapon &&' in pv)
check('GACHA-B 抽卡页入口 + 前端按钮 + 样式',
      'pve-weapon-box' in pv and 'onclick="PVE.pullWeapon(10)"' in pv and
      '.pve-btn-weapon' in read('css/pve.css'))

# --- 装备成长 / 新装备 ---
check('GEAR-A 装备成长公式 2%/级 + 每5级3甲',
      'return { hpPct: (lv - 1) * 0.02, armor: Math.floor((lv - 1) / 5) * 3 };' in pv)
check('GEAR-B 夜铠 / 昭阳 6★装备 + 词条 + 护甲池',
      "g_night_veil: { id: 'g_night_veil', name: '夜铠', star: 6" in pv and
      "g_zhaoyang: { id: 'g_zhaoyang', name: '昭阳', star: 6" in pv and
      "6: ['g_night_veil', 'g_zhaoyang']" in pv)
check('GEAR-C 词条接入战斗（载荷 → 模板 → 闪避暴击 / 普攻护盾）',
      'gear: (r.gear && GEAR_DEFS[r.gear] && GEAR_DEFS[r.gear].passive)' in pv and
      'tpl.gearPassive = (gearInfo && gearInfo.passive) || null;' in ls and
      ("p.nightVeilCritNext = true;" in ls and "player.nightVeilCritNext" in ls) and
      'const zyShield = 5 + Math.floor((player.maxHp || 0) * 0.05);' in ls)

# --- 末影龙咆哮 ---
check('ROAR-A 大招定义改名 + 震慑/15伤/40%龙息文案',
      "ultimate: { id: 'roar', name: '咆哮', cd: 9," in ls and
      '每次伤害有40%几率发射一发龙息' in ls)
check('ROAR-B 服务端施放 / tick / 减伤 / 状态到期 / 广播',
      "case 'roar': {" in ls and 'function tickRoar(room, state)' in ls and
      "attacker.effects.some(e => e.type === 'roar_intimidate')" in ls and
      "event: 'roar_breath'" in ls and "if (e.type === 'roar_intimidate') {" in ls)
check('ROAR-C 前端一键释放 + 演出事件',
      "'roar':            { type: 'self', range: 4" in gm and
      "case 'roar_cast':" in gm and "case 'roar_breath':" in gm and
      "'roar': '咆哮'" in gm)

# --- 防回退 ---
check('R1 v32.92 303/史蒂夫仍在',
      'function detonate303Stacks(target, state, p303, type)' in ls and
      'const dmg = applyDamage(enemy, 6, state, player);' in ls)
check('R2 v32.91 特效缩小 + 朝向修复',
      ':root { --fxm: .72; }' in read('css/board.css') and
      gm.count("setProperty('--fxang', angle + 'deg')") == 6)
check('R3 v32.90 击杀字幕 + v32.89 增量快照',
      'id="kill-subtitle"' in idx and 'function isPlayerKill(d)' in gm and
      'function buildStatePatch(room, next, boardChanged)' in ls)
check('R4 v32.88 兑换码 / 队友托管',
      "'李蝶100米': { pulls: 100" in pv and 'function handlePveSetAllyAuto' in ls)

print('----')
total = len(results); passed = sum(1 for _, c, _ in results if c)
print('APK v32.93 TOTAL %d | PASS %d | FAIL %d' % (total, passed, total - passed))
sys.exit(0 if passed == total else 1)
