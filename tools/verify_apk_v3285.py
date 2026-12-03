# -*- coding: utf-8 -*-
"""v32.85 APK 验证：蝶二大招CD1 + 刀锋30伤 + 流血附加20%易伤"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.85.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本 SW缓存 v1.3.94', 'mc-card-battle-v1.3.94' in sw)
check('版本 local-server.js?v=87', 'js/local-server.js?v=87' in idx)
check('版本 game.js?v=98', 'js/game.js?v=98' in idx)
check('版本 board.css?v=61 保留', 'css/board.css?v=61' in idx)

# --- v32.85 三项调整 ---
check('B1 大招魂影双生 cd:1', re.search(r"id: 'shadow_twin', name: '魂影双生', cd: 1,", ls) is not None)
check('B2 大招描述改为冷却1回合', '冷却1回合。被动：普攻每命中3次' in ls and '无冷却。被动：普攻每命中3次' not in ls)
check('B3 刀锋剑气伤害30（tickBladeWaves）', 'applyDamage(hit, 30, state, owner)' in ls and 'applyDamage(hit, 15, state, owner)' not in ls)
check('B4 刀锋描述30伤害', '对该方向上宽3格内的所有目标造成30伤害' in ls)
check('B5 前端刀锋提示30伤害', '对该方向宽3格内所有目标造成30伤害' in gm)
check('B6 流血附加20%易伤（source lidie2_bleed）',
      "type: 'vulnerable', duration: dur, ampPct: 0.2, label: '流血易伤', source: 'lidie2_bleed'" in ls)
check('B7 易伤重复施加不叠加（刷新时长）', 'existingVuln.duration = Math.max(existingVuln.duration || 0, dur)' in ls)
check('B8 流血日志提示附带易伤', '流血层数无上限，附带20%易伤' in ls)
check('B9 技能描述同步（一闪/突刺 20%易伤）', ls.count('附带20%易伤') >= 3)

# --- v32.84 保留校验 ---
check('C1 被动随机减CD仍在', 'function lidie2RandomCdReduce(player, room, state)' in ls)
check('C2 剑气附魔仍在', 'player.lidie2BladeAura = true' in ls and 'applyDamage(target, 7, state, player, { noFloat: true })' in ls)
check('C3 轻量广播仍在', 'function broadcastFx(room, event)' in ls and "'fx_event'" in gm)
check('C4 一闪虚影/斩杀高亮仍在', 'createL2ShadowPhantom(d.from.x, d.from.y)' in gm and "btn.classList.add('l2-exec-ready')" in gm)

print('----')
total = len(results); passed = sum(1 for _, c, _ in results if c)
print('APK v32.85 TOTAL %d | PASS %d | FAIL %d' % (total, passed, total - passed))
sys.exit(0 if passed == total else 1)
