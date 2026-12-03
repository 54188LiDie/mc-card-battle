# -*- coding: utf-8 -*-
"""v32.91 APK 产物验证：手机特效/字幕缩小 + 技能/普攻/卡牌特效朝向修复"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.91.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
pv = read('js/pve.js')
sw = read('sw.js')
idx = read('index.html')
bd = read('css/board.css')
st = read('css/style.css')
bt = read('css/battle-v3.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本 SW缓存 v1.3.102', 'mc-card-battle-v1.3.102' in sw)
check('版本 local-server.js?v=91 / game.js?v=105',
      'js/local-server.js?v=91' in idx and 'js/game.js?v=105' in idx)
check('版本 board.css?v=64 / style.css?v=8 / battle-v3.css?v=19',
      'css/board.css?v=64' in idx and 'css/style.css?v=8' in idx and
      'css/battle-v3.css?v=19' in idx)
check('版本 pve.js?v=18 / pve.css?v=18',
      'js/pve.js?v=18' in idx and 'css/pve.css?v=18' in idx)

# --- v32.91 手机端缩小 ---
check('M1 --fxm 默认 1、触屏媒体查询降为 .72，条件与 mobile-v2.css 一致',
      ':root { --fxm: 1; }' in bd and ':root { --fxm: .72; }' in bd and
      '(min-width: 769px) and (any-pointer: coarse)' in bd)
check('M2 特效尺寸 = 棋盘缩放 × 设备倍率（独立 scale，不覆盖 transform 动画）',
      'scale: calc(var(--fxz, 1) * var(--fxm, 1));' in bd and
      'scale: var(--fxz, 1);' not in bd and
      "#board-container { --fxz: 1; }" in bd and
      "bc.style.setProperty('--fxz', fz)" in gm)
check('M3 手机端击杀字幕字号/字距/宽度收小，桌面端保持原尺寸',
      'font-size: clamp(15px, 3.2vh, 26px);' in bd and
      'font-size: clamp(10px, 1.5vh, 13px);' in bd and
      'max-width: 68vw;' in bd and
      'font-size: clamp(26px, 5.2vh, 48px);' in bd)

# --- v32.91 朝向修复 ---
check('D1 方向变量 --fxang + 四组关键帧都带 rotate(var(--fxang))',
      ':root { --fxang: 0deg; }' in bd and
      all(('rotate(var(--fxang, 0deg))' in bd[bd.index('@keyframes ' + k + ' {'):
           bd.index('@keyframes ' + k + ' {') + 400])
          for k in ('beamFlash', 'skillBeamFlash', 'ultimatePurpleBeam', 'slashAnim')) and
      'transform: scaleX(0);' not in bd)
check('D2 game.js 六处方向型特效写 --fxang，不再写内联 rotate',
      gm.count("setProperty('--fxang', angle + 'deg')") == 6 and
      "beam.style.transform = 'rotate(" not in gm and
      'slash.style.transform = ' not in gm)
check('D3 AI 卡牌线改独立关键帧，消除同名覆盖并支持朝向',
      '@keyframes aiCardBeamPulse' in st and '@keyframes beamFlash' not in st and
      'transform: rotate(var(--fxang, 0deg));' in st)
check('D4 玩家出牌补「出牌者 → 目标」方向连线',
      'showCardUseEffect(d.targetId || d.playerId, card, d.playerId)' in gm and
      "createAICardBeam(attackerId, targetId, '#ffd257')" in gm)
check('D5 光束目标端箭头 + 攻击线非对称渐变（方向可读）',
      '.attack-beam::after, .skill-beam::after {' in bd and
      'border-left: 8px solid' in bd and
      'rgba(255,102,0,0) 0%, #ff6600 30%' in bd)

# --- 防回退：前几版关键能力仍在 ---
check('R1 v32.90 击杀字幕仅玩家本人击杀显示',
      'id="kill-subtitle"' in idx and 'function isPlayerKill(d)' in gm and
      gm.count('showKillSubtitle(d);') == 2 and
      'summonType: target.type,\n        victimName: target.name,' in ls)
check('R2 v32.90 非己方血条可见 + 特效坐标换算',
      'bottom: 96px;' in bt and 'width: min(136px, 16vw)' in bt and
      'function fxCellCenter(x, y)' in gm and
      gm.count('var _fc = fxCellCenter(x, y);') == 5)
check('R3 v32.90 苍杀暴击率 +2%/层、暴伤 +1%/层',
      'attackCritRate += cangshaStacks * 0.02;' in ls and
      'attackCritRate += cangshaStacks * 0.01;' not in ls and
      '每次普攻使暴击率+2%、暴击伤害+1%' in pv)
check('R4 v32.89 增量快照 + 对象池',
      'function buildStatePatch(room, next, boardChanged)' in ls and
      'function fxTake(layer)' in gm and 'window.__fxPoolStats = function ()' in gm)
check('R5 v32.88 兑换码 / 上线经验 / 队友托管 / 大招防遮挡',
      "'李蝶100米': { pulls: 100" in pv and 'welcomeExp' in pv and
      'function handlePveSetAllyAuto' in ls and 'id="btn-ally-auto"' in idx)
check('R6 v32.87 四把新武器与装备升级',
      'w6_cangsha' in pv and 'w6_heavenfall' in pv and 'function levelUpGear' in pv)

print('----')
total = len(results); passed = sum(1 for _, c, _ in results if c)
print('APK v32.91 TOTAL %d | PASS %d | FAIL %d' % (total, passed, total - passed))
sys.exit(0 if passed == total else 1)
