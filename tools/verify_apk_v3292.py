# -*- coding: utf-8 -*-
"""v32.92 APK 产物验证：实体303强化 + 史蒂夫加强"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.92.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
idx = read('index.html')
sw = read('sw.js')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本 SW缓存 v1.3.103', 'mc-card-battle-v1.3.103' in sw)
check('版本 local-server.js?v=92 / game.js?v=106',
      'js/local-server.js?v=92' in idx and 'js/game.js?v=106' in idx)

# --- v32.92 实体303强化 ---
check('303-A 被动引爆函数 + 3层阈值 + 10+已损10%真伤 + 各附1层',
      'function detonate303Stacks(target, state, p303, type)' in ls and
      'if (cnt < 3) return null;' in ls and
      '10 + Math.floor(lostHp * 0.1)' in ls and
      'applyBleed(target, 1, state, p303, bonusDur);' in ls and
      'applyCorrosion(target, 1, state, p303, bonusDur);' in ls)
check('303-B 血镰刷新CD（每回合限1次）',
      'if (bsCorrosionHit && !player.skillFlags.bsCdRefresh)' in ls and
      "player.skillCooldowns['blood_scythe'] = 0;" in ls)
check('303-C 瞬身刀代码空间内伤害翻倍',
      'const fbDmg = fbInCodeSpace ? 20 : 10;' in ls and
      'applyDamage(t, fbDmg, state, player)' in ls)
check('303-D 代码空间 CD5 + 攻击距离+1 + 负面+1',
      "id: 'code_space', name: '代码空间', cd: 5," in ls and
      'const csRange = p303InCodeSpace(player, state) ? 1 : 0;' in ls and
      'return p303InCodeSpace(player, state) ? (baseDur + 1) : baseDur;' in ls)
check('303-E 虚化清负面 + 已损20%护盾',
      'const shiftShield = Math.floor(shiftLostHp * 0.2);' in ls and
      'cleansed: shiftRemoved, shield: shiftShield' in ls)
check('303-F 回刀刷新移动',
      'if (state.actionUsed) state.actionUsed.move = false;' in ls)

# --- v32.92 史蒂夫加强 ---
check('STEVE-A 矿车方向位移+牵引每格6伤',
      '矿车改为向一个方向位移最多4格，并牵引沿途目标' in ls and
      'for (let step = 1; step <= 4; step++)' in ls and
      'const dmg = applyDamage(enemy, 6, state, player);' in ls)
check('STEVE-B 末影珍珠范围普攻+50%',
      'player.pearlAoeAttack = true;' in ls and
      'if (player.pearlAoeAttack) pearlAoeDmg = baseDamage;' in ls and
      "event: 'pearl_aoe_attack'" in ls)
check('STEVE-C 门板2格8伤AOE',
      'const doorResult = applyDamage(t, 8, state, player);' in ls and
      'doorAoe: true' in ls)

# --- 前端同步 ---
check('FE 前端技能文案 + 高亮方向选择',
      "'minecart':        { type: 'position', range: 4" in gm and
      "else if (skillId === 'minecart') hintText = '🚋【矿车】" in gm and
      "if (skillId === 'minecart') {\n      // v32.92 矿车：高亮上下左右相邻格" in gm)

# --- 防回退：前几版关键能力仍在 ---
check('R1 v32.91 手机特效缩小 + 朝向修复',
      ':root { --fxm: .72; }' in read('css/board.css') and
      ':root { --fxang: 0deg; }' in read('css/board.css') and
      gm.count("setProperty('--fxang', angle + 'deg')") == 6)
check('R2 v32.90 击杀字幕 + 特效缩放',
      'id="kill-subtitle"' in idx and 'function isPlayerKill(d)' in gm and
      'function fxCellCenter(x, y)' in gm)
check('R3 v32.89 增量快照 + 对象池',
      'function buildStatePatch(room, next, boardChanged)' in ls and
      'function fxTake(layer)' in gm)
check('R4 v32.88 兑换码 / 队友托管',
      "'李蝶100米': { pulls: 100" in read('js/pve.js') and
      'function handlePveSetAllyAuto' in ls)

print('----')
total = len(results); passed = sum(1 for _, c, _ in results if c)
print('APK v32.92 TOTAL %d | PASS %d | FAIL %d' % (total, passed, total - passed))
sys.exit(0 if passed == total else 1)
