# -*- coding: utf-8 -*-
"""v32.88 APK 验证：100 抽兑换码（李蝶100米）+ 免费共鸣次数 + 上线送 100 经验 + 队友托管开关"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.88.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
pv = read('js/pve.js')
sw = read('sw.js')
idx = read('index.html')
pc = read('css/pve.css')
bt = read('css/battle-v3.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本 SW缓存 v1.3.99', 'mc-card-battle-v1.3.99' in sw)
check('版本 local-server.js?v=89', 'js/local-server.js?v=89' in idx)
check('版本 game.js?v=102', 'js/game.js?v=102' in idx)
check('版本 pve.js?v=18', 'js/pve.js?v=18' in idx)
check('版本 pve.css?v=18', 'css/pve.css?v=18' in idx)
check('版本 battle-v3.css?v=18', 'css/battle-v3.css?v=18' in idx)

# --- 大招防遮挡（v32.89） ---
check('D1 右栏改为顶/底栏之间带状布局（不再垂直居中穿越底栏）',
      'bottom: calc(96px + env(safe-area-inset-bottom, 0px));' in bt and
      'transform: none;' in bt)
check('D2 JS 按底栏实际高度动态对齐右栏底部',
      'function syncUltSlotSafeArea()' in gm and 'syncUltSlotSafeArea();' in gm)

# --- 100 抽兑换码 + 免费共鸣 ---
check('A1 兑换码「李蝶100米」= 100 次免费共鸣',
      "'李蝶100米': { pulls: 100, label: '李蝶100米 · 100 连共鸣' }" in pv)
check('A2 存档字段 freePulls / welcomeExp / exp=100',
      'freePulls: 0,' in pv and 'welcomeExp: true,' in pv and 'exp: 100,' in pv)
check('A3 pull 优先消耗免费次数，不足时回落扣宝石',
      "var useFree = !isSource && (typeof s.freePulls === 'number' ? s.freePulls : 0) >= n;" in pv and
      's.freePulls -= n;' in pv and 'freeUsed: useFree ? n : 0' in pv)
check('A4 兑换发放免费次数 + 奖励弹窗条目',
      's.freePulls += pulls;' in pv and '<span>免费共鸣</span>' in pv)
check('A5 抽卡页免费次数横幅 + 金色券图标样式',
      'class="pve-free-box"' in pv and 'pve-gacha-free' in pv and
      '.pve-free-box' in pc and '.ico-pull' in pc)

# --- 上线送 100 经验 ---
check('B1 老存档一次性补发 100 经验（判断在 base 补键前）',
      'if (!d.welcomeExp) {' in pv and 'legacyExpGrant' in pv and
      pv.index('if (!d.welcomeExp) {') < pv.index('for (var k in base) if (!(k in d)) d[k] = base[k];'))
check('B2 补发后立即落盘（防重复发放）',
      'if (legacyExpGrant) { try { save(); } catch (e3) {} }' in pv)
check('B3 上线好礼弹窗提示 100 经验', '100 经验' in pv)

# --- 队友托管开关 ---
check('C1 服务端 autoAlly / humanUnitId 初始化',
      'autoAlly: cfg.autoAlly !== false,' in ls and 'humanUnitId: player.id,' in ls)
check('C2 开关处理 + 消息路由',
      'function handlePveSetAllyAuto(ws, player, data)' in ls and "case 'pve_set_ally_auto':" in ls)
check('C3 队友 AI 回合被拦下交给玩家',
      'if (shouldManualControlAlly(room, current)) {' in ls and 'enterManualAllyTurn(room, current);' in ls)
check('C4 队友回合结束收回控制权',
      'if (room.mode === \'pve\' && room.pve && player && player._manualAlly) {' in ls and
      'exitManualAllyTurn(room, player);' in ls)
check('C5 广播 pveAllyAuto（game_start + game_update）',
      ls.count('pveAllyAuto: (room.mode === \'pve\' && room.pve) ? (room.pve.autoAlly !== false) : null') >= 2)
check('C6 前端顶栏开关按钮 + 切换函数',
      'id="btn-ally-auto"' in idx and 'onclick="toggleAllyAuto()"' in idx and
      'window.toggleAllyAuto = function ()' in gm and "send('pve_set_ally_auto', { auto: next });" in gm)
check('C7 前端事件处理 + 倒计时对齐真人 30s',
      "case 'pve_ally_manual':" in gm and "case 'pve_ally_auto':" in gm and
      'try { startTurnTimer(); } catch (e) {}' in gm)
check('C8 PVE 存档记住托管偏好并在出战携带',
      'allyAuto: true,' in pv and 'autoAlly: s.allyAuto !== false' in pv and
      'autoAlly: cfg.autoAlly !== false' in gm)

print('----')
total = len(results); passed = sum(1 for _, c, _ in results if c)
print('APK v32.88 TOTAL %d | PASS %d | FAIL %d' % (total, passed, total - passed))
sys.exit(0 if passed == total else 1)
