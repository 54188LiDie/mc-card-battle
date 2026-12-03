# -*- coding: utf-8 -*-
"""v32.90 APK 产物验证：击杀字幕 / 非己方血条可见 / 特效尺寸跟随缩放 / 苍杀暴击率 2%"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.90.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
pv = read('js/pve.js')
sw = read('sw.js')
idx = read('index.html')
bd = read('css/board.css')
bt = read('css/battle-v3.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本 SW缓存 v1.3.101', 'mc-card-battle-v1.3.101' in sw)
check('版本 local-server.js?v=91 / game.js?v=104',
      'js/local-server.js?v=91' in idx and 'js/game.js?v=104' in idx)
check('版本 board.css?v=63 / battle-v3.css?v=19 / style.css?v=7',
      'css/board.css?v=63' in idx and 'css/battle-v3.css?v=19' in idx and 'css/style.css?v=7' in idx)
check('版本 pve.js?v=18 / pve.css?v=18',
      'js/pve.js?v=18' in idx and 'css/pve.css?v=18' in idx)

# --- 击杀字幕 ---
check('K1 战斗页新增击杀字幕 DOM（容器 + 目标名占位）',
      'id="kill-subtitle"' in idx and 'id="kill-subtitle-name"' in idx)
check('K2 字幕样式与动画（默认隐藏 / .show 播放 / 不拦截点击）',
      '.kill-subtitle.show {' in bd and '@keyframes killSubtitleFade' in bd and
      '@keyframes killSubtitlePop' in bd and 'pointer-events: none;' in bd)
check('K3 仅 killerId === myId 时显示；队友/敌人/无击杀者不显示',
      'function isPlayerKill(d)' in gm and 'String(d.killerId) === String(g.myId)' in gm and
      'if (!isPlayerKill(d)) return false;' in gm)
check('K4 kill_feedback 与 summon_killed 均接入字幕，击杀跳字也限玩家',
      gm.count('showKillSubtitle(d);') == 2 and
      "if (isPlayerKill(d)) showSkillFloatText(d.victimId, '💀击杀!'" in gm and
      "case 'kill_feedback':" in gm and "case 'summon_killed':" in gm)
check('K5 服务端两个击杀事件都带目标名与击杀者',
      "event: 'kill_feedback'" in ls and 'killerId: killer ? killer.id : null' in ls and
      'summonType: target.type,\n        victimName: target.name,' in ls)

# --- 非己方血条可见 ---
check('B1 左栏改为顶/底栏之间带状布局并动态对齐底栏',
      'bottom: 96px;' in bt and 'transform: none;' in bt and
      'left.style.bottom !== val' in gm and 'var bh = getChromeDims().bh;' in gm)
check('B2 小屏非己方血条加宽加高、数值加粗',
      'width: min(136px, 16vw)' in bt and 'height: 12px; border-color' in bt and
      'font-size: 9px; font-weight: 700' in bt)

# --- 特效尺寸跟随缩放 ---
check('F1 --fxz 变量 + CSS 独立 scale 属性（不覆盖 transform 动画）',
      '#board-container { --fxz: 1; }' in bd and 'scale: var(--fxz, 1);' in bd and
      '#effects-layer > *, #float-text-layer > *,' in bd)
check('F2 applyZoom 同步写缩放系数且有写缓存',
      "bc.style.setProperty('--fxz', fz)" in gm and 'if (fz !== _lastFxZoom)' in gm)
check('F3 五处按格子定位技能特效改用 fxCellCenter（含缩放/平移）',
      'function fxCellCenter(x, y)' in gm and gm.count('var _fc = fxCellCenter(x, y);') == 5 and
      'var cx = x * (cellSize + 1) + cellSize / 2;' not in gm)

# --- 苍杀：暴击率每层 2%，暴伤仍 1% ---
check('C1 暴击率 +2%/层（20 层 = +40%）',
      'attackCritRate += cangshaStacks * 0.02;' in ls and
      'attackCritRate += cangshaStacks * 0.01;' not in ls)
check('C2 暴击伤害仍为 +1%/层，叠层上限 20 未变',
      '(wpnPassiveId === \'cangsha_crit\') ? cangshaStacks * 0.01 : 0' in ls and
      'Math.min(20, player.cangshaStacks || 0)' in ls)
check('C3 武器描述与叠层日志同步为新数值',
      '每次普攻使暴击率+2%、暴击伤害+1%' in pv and
      '暴击率 +${player.cangshaStacks * 2}%' in ls)

# --- 防回退：前几版关键能力仍在 ---
check('R1 v32.89 增量快照 + 对象池',
      'function buildStatePatch(room, next, boardChanged)' in ls and
      'function fxTake(layer)' in gm and 'window.__fxPoolStats = function ()' in gm)
check('R2 v32.88 100 抽兑换码 + 上线送 100 经验',
      "'李蝶100米': { pulls: 100" in pv and 'welcomeExp' in pv and 'exp: 100,' in pv)
check('R3 v32.88 队友托管开关 + 大招防遮挡',
      'function handlePveSetAllyAuto' in ls and 'id="btn-ally-auto"' in idx and
      'bottom: calc(96px + env(safe-area-inset-bottom, 0px));' in bt)
check('R4 v32.87 四把新武器与装备升级/卖出',
      'w6_cangsha' in pv and 'w6_heavenfall' in pv and 'function levelUpGear' in pv)

print('----')
total = len(results); passed = sum(1 for _, c, _ in results if c)
print('APK v32.90 TOTAL %d | PASS %d | FAIL %d' % (total, passed, total - passed))
sys.exit(0 if passed == total else 1)
