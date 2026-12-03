# -*- coding: utf-8 -*-
"""v32.86 APK 验证：剑气特效方向修复（--l2ang 变量旋转不被动画覆盖）"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.86.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')
bd = read('css/board.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本 SW缓存 v1.3.95', 'mc-card-battle-v1.3.95' in sw)
check('版本 local-server.js?v=87', 'js/local-server.js?v=87' in idx)
check('版本 game.js?v=99', 'js/game.js?v=99' in idx)
check('版本 board.css?v=62', 'css/board.css?v=62' in idx)

# --- v32.86 剑气特效方向修复 ---
check('A1 旋转角度走 --l2ang 变量', "el.style.setProperty('--l2ang', ang + 'deg')" in gm)
check('A2 关键帧 rotate+scaleX 组合（3帧）',
      bd.count('rotate(var(--l2ang, 0deg)) scaleX') >= 3)
check('A2a 0% 帧', 'rotate(var(--l2ang, 0deg)) scaleX(.4)' in bd)
check('A2b 30% 帧', 'rotate(var(--l2ang, 0deg)) scaleX(1.15)' in bd)
check('A2c 100% 帧', 'rotate(var(--l2ang, 0deg)) scaleX(1)' in bd)
check('A3 createL2BladeWave 仍按 atan2 计算角度', 'Math.atan2(dirY || 0, dirX || 0) * 180 / Math.PI' in gm)

# --- v32.85 保留校验 ---
check('B1 大招魂影双生 cd:1', re.search(r"id: 'shadow_twin', name: '魂影双生', cd: 1,", ls) is not None)
check('B2 刀锋剑气伤害30', 'applyDamage(hit, 30, state, owner)' in ls)
check('B3 流血附加20%易伤',
      "type: 'vulnerable', duration: dur, ampPct: 0.2, label: '流血易伤', source: 'lidie2_bleed'" in ls)

# --- v32.84 保留校验 ---
check('C1 被动随机减CD仍在', 'function lidie2RandomCdReduce(player, room, state)' in ls)
check('C2 剑气附魔仍在', 'player.lidie2BladeAura = true' in ls and 'applyDamage(target, 7, state, player, { noFloat: true })' in ls)
check('C3 轻量广播仍在', 'function broadcastFx(room, event)' in ls and "'fx_event'" in gm)
check('C4 一闪虚影/斩杀高亮仍在', 'createL2ShadowPhantom(d.from.x, d.from.y)' in gm and "btn.classList.add('l2-exec-ready')" in gm)

print('----')
total = len(results); passed = sum(1 for _, c, _ in results if c)
print('APK v32.86 TOTAL %d | PASS %d | FAIL %d' % (total, passed, total - passed))
sys.exit(0 if passed == total else 1)
