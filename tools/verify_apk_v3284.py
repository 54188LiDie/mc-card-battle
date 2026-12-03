# -*- coding: utf-8 -*-
"""v32.84 APK 验证：李蝶二号分身被动重构（普攻随机减CD）+ 剑气附魔 + 轻量广播防卡顿 + 一闪原地虚影 + 大招斩杀高亮"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.84.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')
css = read('css/board.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本 SW缓存 v1.3.93', 'mc-card-battle-v1.3.93' in sw)
check('版本 local-server.js?v=86', 'js/local-server.js?v=86' in idx)
check('版本 game.js?v=97', 'js/game.js?v=97' in idx)
check('版本 board.css?v=61', 'css/board.css?v=61' in idx)
check('版本 style.css?v=6 保留', 'css/style.css?v=6' in idx)

# --- v32.84 被动重构：充能模型已移除 ---
check('B1 充能模型彻底移除', all(x not in ls for x in ['lidie2ChargeOf', 'lidie2UseCharge', 'lidie2TickCharges', 'LIDIE2_CHARGE_MAX', 'lidie2Charges']))
check('B2 新被动 lidie2RandomCdReduce 存在', 'function lidie2RandomCdReduce(player, room, state)' in ls)
check('B3 普攻挂钩：lidie2 命中后随机减CD', 'lidie2RandomCdReduce(player, room, state)' in ls and ls.count('lidie2RandomCdReduce(player, room, state)') >= 2)
check('B4 剑气附魔状态 lidie2BladeAura', 'lidie2BladeAura' in ls and 'player.lidie2BladeAura = true' in ls)
check('B5 普攻附带剑气伤害7', 'applyDamage(target, 7, state, player, { noFloat: true })' in ls)
check('B6 剑气附魔 fx 广播 lidie2_blade_aura', "'lidie2_blade_aura'" in ls)
check('B7 回合结束清除剑气附魔', 'if (player.lidie2BladeAura) player.lidie2BladeAura = false' in ls)

# --- 轻量广播防卡顿 ---
check('C1 broadcastFx 函数存在', 'function broadcastFx(room, event)' in ls)
check('C2 fx_event 消息通道', "'fx_event'" in ls and "'fx_event'" in gm)
check('C3 lidie2 子事件改走 broadcastFx（不触发全量快照）', ls.count('broadcastFx(room,') >= 8)
check('C4 前端 playLidie2Fx 轻量处理', 'function playLidie2Fx(d)' in gm)
check('C5 刀锋 tick 末尾补一次状态同步', 'lidie2_blade_tick' in ls and 'lidie2_blade_tick' in gm)

# --- 前端新演出 ---
check('D1 一闪原地暗影虚影', 'createL2ShadowPhantom(d.from.x, d.from.y)' in gm and 'function createL2ShadowPhantom(x, y)' in gm)
check('D2 虚影 CSS + keyframes', '.l2-shadow-phantom' in css and '@keyframes l2Phantom' in css)
check('D3 大招可斩杀高亮', "btn.classList.add('l2-exec-ready')" in gm and '.l2-exec-ready' in css and '@keyframes l2ExecPulse' in css)
check('D4 特效合成层 will-change', 'will-change: transform, opacity' in css)

# --- 保留校验：角色本体未回归 ---
check('E1 角色定义仍在', "'lidie2'" in ls and '李蝶二号分身' in ls)
check('E2 四技能 case 仍在', all(("case '%s': {" % s) in ls for s in ['blink_strike', 'dash_slash', 'blade_edge', 'shadow_twin']))
check('E3 贴图 lidie2.jpg 打包', 'assets/public/images/lidie2.jpg' in z.namelist())

print('----')
total = len(results); passed = sum(1 for _, c, _ in results if c)
print('APK v32.84 TOTAL %d | PASS %d | FAIL %d' % (total, passed, total - passed))
sys.exit(0 if passed == total else 1)
