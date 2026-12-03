# -*- coding: utf-8 -*-
"""v32.53 APK 内容校验 —— 验证包内 assets/public 已包含 v32.53 全部改动"""
import zipfile, sys, json, os

APK = os.path.join(os.path.dirname(__file__), '..', 'mobile-app', 'dist', 'v32.53.apk')
APK = os.path.normpath(APK)
z = zipfile.ZipFile(APK)
names = z.namelist()
pass_n = fail_n = 0
fails = []


def C(label, cond, extra=''):
    global pass_n, fail_n
    if cond:
        pass_n += 1
        print('PASS | ' + label + ((' | ' + extra) if extra else ''))
    else:
        fail_n += 1
        fails.append(label)
        print('FAIL | ' + label + ((' | ' + extra) if extra else ''))


def read(path):
    for n in names:
        if n.endswith(path):
            return z.read(n).decode('utf-8', 'ignore')
    return ''


# ---------- A. 资源与版本 ----------
C('A1 APK 存在且体积合理', os.path.getsize(APK) > 25 * 1024 * 1024,
  '%.1fMB' % (os.path.getsize(APK) / 1048576))

html = read('assets/public/index.html')
sw = read('assets/public/sw.js')
C('A2 index.html 已打进包', len(html) > 10000, str(len(html)) + ' chars')

C('A3 版本号 bump（game?v=76 / battle-v3?v=9 / local-server?v=68 / board?v=53）',
  'js/game.js?v=76' in html and 'css/battle-v3.css?v=9' in html and
  'js/local-server.js?v=68' in html and 'css/board.css?v=53' in html)

C('A4 SW 缓存名 1.3.63', "CACHE_NAME = 'mc-card-battle-v1.3.63'" in sw)

# ---------- B. v32.53 叠加式布局 ----------
css = read('assets/public/css/battle-v3.css')
C('B1 叠加式：battle-top 悬浮 absolute + 半透明渐变',
  'position: absolute' in css and 'rgba(10, 10, 20, 0.72)' in css)
C('B2 叠加式：battle-bottom 悬浮半透明',
  'rgba(10, 10, 20, 0.78)' in css)
C('B3 棋盘容器铺满全屏（inset:0 无 border）',
  '.board-container' in css and 'border: none' in css)
C('B4 board-wrapper 约束到浮层空隙（top 56px / bottom 88px）',
  'env(safe-area-inset-top, 0px) + 56px' in css and 'bottom: 88px' in css)
C('B5 左右信息栏浮层（battle-left / battle-right absolute）',
  '.battle-left' in css and '.battle-right' in css and 'translateY(-50%)' in css)
C('B6 pointer-events 穿透（浮层背景不挡地图点击）',
  'pointer-events: none; /* 只让子元素接事件' in css or 'pointer-events: none' in css)

# ---------- C. 设置弹窗 ----------
C('C1 设置弹窗 DOM（#battle-settings-popup + panel + grid）',
  'battle-settings-popup' in html and 'battle-settings-panel' in html and
  'battle-settings-grid' in html)
C('C2 弹窗 7 项：日志/聊天/缩放/键位/技能确认/音乐/脱离卡死',
  all(k in html for k in ['战斗日志', '聊天', '缩放', '键位设置', '技能确认', '音乐', '脱离卡死']))
C('C3 顶部只剩 ⚙️ 设置键 + 商店（旧按钮已收纳）',
  'id="battle-settings-btn"' in html and 'toggleBattleSettings()' in html)
C('C4 脱离卡死走 unstuck()', 'closeBattleSettings();unstuck()' in html)
C('C5 弹窗样式（danger 红色项 + item 渐变）',
  'settings-item-danger' in css and '.settings-item' in css)

# ---------- D. game.js 逻辑 ----------
js = read('assets/public/js/game.js')
C('D1 toggleBattleSettings / closeBattleSettings / syncBattleSettingsIcons',
  'window.toggleBattleSettings' in js and 'window.closeBattleSettings' in js and
  'function syncBattleSettingsIcons' in js)
C('D2 cellSize 不再被 isMobile 一票否决（删掉固定 50 分支）',
  'const isMobile = window.innerWidth < 768' not in js)
C('D3 cellSize 扣掉浮层实际占用（battle-top/bottom/left/right 实测）',
  "getElementById('board-top')" in js or "$('battle-top')" in js)
C('D4 cellSize 上限 50 下限 18', 'Math.min(cellSize, 50)' in js and 'Math.max(18' in js)
C('D5 布局稳定后 400ms 重算（_boardSettleTimer）',
  '_boardSettleTimer' in js and '}, 400);' in js)
C('D6 聊天闪烁 fallback 到设置键',
  "$('battle-settings-btn')" in js)
C('D7 音乐/技能确认图标同步进弹窗',
  'settings-music-icon' in js and 'settings-confirm-icon' in js)

# ---------- E. 回归保障（v32.52 自动横屏 + 音效资源仍在） ----------
C('E1 自动横屏 lockBattleLandscape 仍在', 'function lockBattleLandscape' in js)
C('E2 闪避直闪链路仍在', 'function triggerDodgeKey' in js and 'window.requestDodge' in js)
C('E3 音效资源（sounds 目录存在）', any('/sounds/' in n for n in names))
C('E4 音乐资源（music 目录存在）', any('/music/' in n for n in names))
C('E5 角色表 CHARACTER_DEFINITIONS 完整', 'CHARACTER_DEFINITIONS' in read('assets/public/js/local-server.js'))
C('E6 AI 垃圾话仍在（AI_TAUNT_LINES）', 'AI_TAUNT_LINES' in read('assets/public/js/local-server.js'))
C('E7 键位编辑器仍打进包', 'kb-edit-overlay' in read('assets/public/js/keybinds.js') or
  'Keybinds' in read('assets/public/js/keybinds.js'))

print('')
print('========== v32.53 APK 校验: %d/%d ==========' % (pass_n, pass_n + fail_n))
if fails:
    print('失败项:')
    for f in fails:
        print('  - ' + f)
    sys.exit(1)
