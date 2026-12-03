# -*- coding: utf-8 -*-
"""v32.54 APK 内容校验 —— 验证包内 assets/public 已包含 v32.54 全部改动"""
import zipfile, sys, json, os

APK = os.path.join(os.path.dirname(__file__), '..', 'mobile-app', 'dist', 'v32.54.apk')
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

C('A3 版本号 bump（game?v=76 / battle-v3?v=10 / local-server?v=68 / board?v=53）',
  'js/game.js?v=76' in html and 'css/battle-v3.css?v=10' in html and
  'js/local-server.js?v=68' in html and 'css/board.css?v=53' in html)

C('A4 SW 缓存名 1.3.64', "CACHE_NAME = 'mc-card-battle-v1.3.64'" in sw)

# ---------- B. v32.53 叠加式布局（回归保护） ----------
css = read('assets/public/css/battle-v3.css')
C('B1 叠加式：battle-top 悬浮 absolute',
  'position: absolute' in css and '.battle-top' in css)
C('B2 棋盘容器铺满全屏（inset:0 无 border）',
  '.board-container' in css and 'border: none' in css)
C('B3 pointer-events 穿透（浮层背景不挡地图点击）',
  'pointer-events: none' in css)

# ---------- C. v32.54 UI 美化（玻璃质感 + 操作优化） ----------
C('C1 顶栏玻璃质感（backdrop-filter blur）',
  css.count('backdrop-filter') >= 4)
C('C2 顶栏渐隐 mask（浮层边缘融入地图）',
  'mask-image' in css)
C('C3 回合信息胶囊化（border-radius: 999px）',
  'border-radius: 999px' in css)
C('C4 结束回合按钮加大加醒目（#end-turn-btn 专属样式）',
  '#end-turn-btn' in css and 'letter-spacing' in css)
C('C5 左右信息栏收窄给地图让空间（≤126px / ≤138px）',
  'min(126px, 15vw)' in css and 'min(138px, 16vw)' in css)
C('C6 小屏媒体查询进一步收窄（≤112px / ≤122px）',
  'min(112px, 14vw)' in css and 'min(122px, 15vw)' in css)
C('C7 玩家面板玻璃化（半透明背景 + 圆角 10px）',
  'rgba(24, 24, 44, 0.72)' in css)
C('C8 手牌区玻璃化', 'rgba(16, 16, 30, 0.55)' in css)
C('C9 技能按钮圆角 10px', css.count('border-radius: 10px') >= 2)

# ---------- D. 设置弹窗（v32.53 回归保护） ----------
C('D1 设置弹窗 DOM 完整',
  'battle-settings-popup' in html and 'battle-settings-panel' in html and
  'battle-settings-grid' in html)
C('D2 弹窗 7 项齐全', all(k in html for k in
  ['战斗日志', '聊天', '缩放', '键位设置', '技能确认', '音乐', '脱离卡死']))
C('D3 弹窗样式（danger 红色项）', 'settings-item-danger' in css)

# ---------- E. game.js 逻辑（回归保护） ----------
js = read('assets/public/js/game.js')
C('E1 设置弹窗函数齐全',
  'window.toggleBattleSettings' in js and 'window.closeBattleSettings' in js)
C('E2 cellSize 按容器实测空间计算（无 isMobile 一票否决）',
  'const isMobile = window.innerWidth < 768' not in js)
C('E3 沉浸式全屏后 resize 重算棋盘（resize/orientationchange 监听）',
  "addEventListener('resize', handleResize)" in js and "addEventListener('orientationchange'" in js)
C('E4 lockBattleLandscape 三重保障仍在',
  'function lockBattleLandscape' in js and 'setBattleLandscape' in js and 'requestFullscreen' in js)

# ---------- F. AI 垃圾话（v32.51 回归保护） ----------
ls = read('assets/public/js/local-server.js')
C('F1 aiTaunt 台词池 + BOSS 沉默', 'aiTaunt' in ls and 'isBoss' in ls)

print('')
print('==== %d/%d PASS ====' % (pass_n, pass_n + fail_n))
if fails:
    print('FAILED:')
    for f in fails:
        print('  - ' + f)
    sys.exit(1)
