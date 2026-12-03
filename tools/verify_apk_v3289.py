# -*- coding: utf-8 -*-
"""v32.89 APK 产物验证：手机端基础计算架构优化（增量快照 / 按需执行 / 对象池 / 减少分配）"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.89.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
pv = read('js/pve.js')
sw = read('sw.js')
idx = read('index.html')
st = read('css/style.css')
bt = read('css/battle-v3.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本 SW缓存 v1.3.100', 'mc-card-battle-v1.3.100' in sw)
check('版本 local-server.js?v=90', 'js/local-server.js?v=90' in idx)
check('版本 game.js?v=103', 'js/game.js?v=103' in idx)
check('版本 style.css?v=7', 'css/style.css?v=7' in idx)
check('版本 pve.js?v=18 / pve.css?v=18 / battle-v3.css?v=18',
      'js/pve.js?v=18' in idx and 'css/pve.css?v=18' in idx and 'css/battle-v3.css?v=18' in idx)

# --- 增量快照 ---
check('N1 服务端字段级 + 玩家级差分',
      'function buildStatePatch(room, next, boardChanged)' in ls and
      'patch.playersPartial = true' in ls and 'function _snapSig(v)' in ls)
check('N2 广播只下发 patch，私有字段按连接 diff',
      'data: Object.assign({}, event, patch, priv)' in ls and 'p.ws.__ss' in ls)
check('N3 game_start 重置基线缓存', 'room._ssCache = null;' in ls and 'p.ws.__ss = null' in ls)
check('N4 前端 players 补丁按 id 合并', 'if (d.playersPartial) {' in gm and 'State.game.players[_idx] = _np' in gm)

# --- 事件驱动 / 布局缓存 ---
check('U1 浮层尺寸 ResizeObserver 缓存，热路径零 rect 读',
      'function getChromeDims()' in gm and 'new ResizeObserver(' in gm and 'const dims = getChromeDims();' in gm)
check('U2 大招安全区复用缓存 + 幂等写',
      'var bh = getChromeDims().bh;' in gm and 'if (right.style.bottom !== val)' in gm)
check('U3 隐藏态切断加载层无限动画（无 :has 反噬）',
      '.loading-overlay.hidden *' in st and '.loading-overlay.splash-hidden *' in st and
      "loading.classList.add('splash-hidden')" in gm and
      'body:has(.splash-overlay:not(.force-hidden)) #loading-screen *' not in st)
check('U4 纯特效事件跳过全量渲染',
      'var UI_RENDER_KEYS = {' in gm and 'var UI_FORCE_RENDER_EVENTS = {' in gm and
      'if (_needUI) scheduleUIRender();' in gm)
check('U5 回合计时器幂等 + 500ms 轮询，日志只在变化时滚动',
      'if (txt !== _lastTimerText)' in gm and 'if (added || removed) content.scrollTop' in gm and
      '}, 500); // v32.89' in gm)
check('U6 远距离装饰粒子休眠',
      'var FX_FAR_DIST = 9;' in gm and 'function fxFarPenalty(x, y, targetId)' in gm and
      'fxFarPenalty(x, y, null)' in gm and 'fxFarPenalty(undefined, undefined, targetId)' in gm)

# --- 对象池 ---
check('P1 DOM 对象池：新建/回收/裁剪/清空 + 可观测钩子',
      'function fxTake(layer)' in gm and 'function fxPark(el)' in gm and
      'function fxTrimLayer(layer, max)' in gm and 'function fxClearPools()' in gm and
      'window.__fxPoolStats = function ()' in gm and 'FX_POOL_MAX = 120' in gm)
check('P2 跳字/粒子/光束/爆点已接入池（>=20 处）',
      gm.count('fxTake(') >= 20 and gm.count('fxPark(') >= 20 and
      "fxTake($('float-text-layer'))" in gm and 'fxClearPools();' in gm,
      'take=%d park=%d' % (gm.count('fxTake('), gm.count('fxPark(')))

# --- 减少内存分配 ---
check('M1 棋盘签名数值哈希（零字符串累加）',
      'var h = 2166136261;' in ls and 'Math.imul(h, 16777619)' in ls and 'sig += (c.passable' not in ls)
check('M2 渲染集合双缓冲复用（无每帧 new Set）',
      'function pickFxBuf(cur, a, b)' in gm and gm.count('const activeIds = pickFxBuf(') == 4 and
      'const activeIds = new Set();' not in gm)

# --- 防回退：v32.88 关键能力仍在 ---
check('R1 100 抽兑换码 + 上线送 100 经验',
      "'李蝶100米': { pulls: 100" in pv and 'welcomeExp' in pv and 'exp: 100,' in pv)
check('R2 队友托管开关',
      'function handlePveSetAllyAuto' in ls and 'id="btn-ally-auto"' in idx)
check('R3 大招防遮挡布局',
      'bottom: calc(96px + env(safe-area-inset-bottom, 0px));' in bt and 'function syncUltSlotSafeArea()' in gm)

print('----')
total = len(results); passed = sum(1 for _, c, _ in results if c)
print('APK v32.89 TOTAL %d | PASS %d | FAIL %d' % (total, passed, total - passed))
sys.exit(0 if passed == total else 1)
