# -*- coding: utf-8 -*-
"""从 v33.30 产物验证脚本生成 v33.31 版本（含本轮性能优化/特效修复断言）"""
import io, os

ROOT = os.path.dirname(os.path.abspath(__file__))

APK_SRC = os.path.join(ROOT, 'verify_apk_v3330.py')
APK_DST = os.path.join(ROOT, 'verify_apk_v3331.py')
PC_SRC = os.path.join(ROOT, 'verify_pc_asar_v3330.js')
PC_DST = os.path.join(ROOT, 'verify_pc_asar_v3331.js')

COMMON = [
    ('v33.30', 'v33.31'),
    ('33.30.0', '33.31.0'),
    ('mc-card-battle-v1.3.142', 'mc-card-battle-v1.3.143'),
    ('js/game.js?v=134', 'js/game.js?v=135'),
    ('js/local-server.js?v=120', 'js/local-server.js?v=121'),
    ('css/board.css?v=80', 'css/board.css?v=81'),
    ('game.js?v=134', 'game.js?v=135'),
    ('local-server.js?v=120', 'local-server.js?v=121'),
    ('board.css?v=80', 'board.css?v=81'),
    ('js/story-cg.js?v=1', 'js/story-cg.js?v=2'),
]

apk_extra = r'''
# --- v33.31 性能优化 / A营心流斩击 / 特效方向缩放修复 ---
check('V3331-CG1 双rAF句柄+统一dispose',
      'rafFx: null' in cg and 'rafUi: null' in cg and 'function stopLoops()' in cg and
      'function startLoops()' in cg and 'C.dispose = function ()' in cg and
      'C.dispose();' in cg)
check('V3331-CG2 粒子颜色前缀预生成去GC',
      '_colorPrefix' in cg and 'cp: _colorPrefix[c]' in cg and 'p.cp + al' in cg and
      '.toFixed(2)' not in cg)
check('V3331-FX1 对象池spawn真正复用',
      'function spawn() {' in fxe and 'var p = take() || {};' in fxe and
      fxe.count('var p = spawn();') + fxe.count('var bp = spawn();') >= 6)
check('V3331-FX2 粒子缩放上限2.5对齐zoom',
      'Math.min(2.5, s || 1)' in fxe)
check('V3331-G1 LoadingScreen重连 generation 令牌',
      '_tickGen' in gj and '_boundTick' in gj and 'const gen = ++this._tickGen' in gj and
      'gen !== this._tickGen' in gj and '_lastWidth' in gj)
check('V3331-G2 渲染热路径O(n)查表',
      '_effectTypeSet' in gj and '_playerById' in gj and '_EMPTY_EFFECT_SET' in gj and
      gj.count('players.find(me => me.id === State.game.myId)') <= 2)
_g3 = gj[gj.find('function clearAllFxTimers'):]
_g3 = _g3[:_g3.find('\nfunction ')] if _g3 else ''
check('V3331-G3 雷雨timer与闪避提示清理内聚',
      '_stormLightningTimer' in _g3 and 'hideDodgePrompt();' in gj)
check('V3331-S1 广播只序列化一次 + timer跟踪',
      'function sendRaw(ws, msg)' in ls and 'function trackTimer(state, fn, ms)' in ls and
      'clearTrackedTimers(state)' in ls and 'sendRaw(p.ws, msg)' in ls)
check('V3331-S2 房间延迟回收 + FakeWebSocket清理player',
      'lobby.rooms.delete(room.id)' in ls and 'lobby.players.delete(key)' in ls)
check('V3331-A1 A营心流普攻视频移除改斩击',
      "playUltimateVideo('videos/flow_attack.mp4'" not in gj and
      'function playFlowAttackSlash(attackerId, targetId, isCritical)' in gj and
      'playFlowAttackSlash(d.attackerId, d.targetId' in gj)
check('V3331-Z1 屏幕空间长度特效不二次缩放',
      '#effects-layer > .attack-beam' in bcss and 'scale: var(--fxm, 1);' in bcss and
      '#effects-layer > .chara-random-slash' in bcss and '#effects-layer > .sans-gb-beam' in bcss)
check('V3331-Z2 大招回中同步fxz + Sans副骷髅缩放类名',
      'syncFxScaleToZoom();' in gj and 'gb-sub' in gj and '--gb-scale' in bcss)
'''

pc_extra = r'''
// --- v33.31 性能优化 / A营心流斩击 / 特效方向缩放修复 ---
check('V3331-CG1 双rAF句柄+统一dispose',
      cg.includes('rafFx: null') && cg.includes('rafUi: null') &&
      cg.includes('function stopLoops()') && cg.includes('function startLoops()') &&
      cg.includes('C.dispose = function ()') && cg.includes('C.dispose();'));
check('V3331-CG2 粒子颜色前缀预生成去GC',
      cg.includes('_colorPrefix') && cg.includes('cp: _colorPrefix[c]') &&
      cg.includes('p.cp + al') && !cg.includes('.toFixed(2)'));
check('V3331-FX1 对象池spawn真正复用',
      fxe.includes('function spawn() {') && fxe.includes('var p = take() || {};') &&
      (fxe.match(/var p = spawn\(\);/g) || []).length + (fxe.match(/var bp = spawn\(\);/g) || []).length >= 6);
check('V3331-FX2 粒子缩放上限2.5对齐zoom', fxe.includes('Math.min(2.5, s || 1)'));
check('V3331-G1 LoadingScreen重连 generation 令牌',
      gm.includes('_tickGen') && gm.includes('_boundTick') &&
      gm.includes('const gen = ++this._tickGen') && gm.includes('gen !== this._tickGen') &&
      gm.includes('_lastWidth'));
check('V3331-G2 渲染热路径O(n)查表',
      gm.includes('_effectTypeSet') && gm.includes('_playerById') &&
      gm.includes('_EMPTY_EFFECT_SET') &&
      (gm.match(/players\.find\(me => me\.id === State\.game\.myId\)/g) || []).length <= 2);
const _g3i = gm.indexOf('function clearAllFxTimers');
const _g3b = _g3i < 0 ? '' : gm.slice(_g3i, gm.indexOf('\nfunction ', _g3i + 1));
check('V3331-G3 雷雨timer与闪避提示清理内聚',
      _g3b.includes('_stormLightningTimer') && gm.includes('hideDodgePrompt();'));
check('V3331-S1 广播只序列化一次 + timer跟踪',
      ls.includes('function sendRaw(ws, msg)') && ls.includes('function trackTimer(state, fn, ms)') &&
      ls.includes('clearTrackedTimers(state)') && ls.includes('sendRaw(p.ws, msg)'));
check('V3331-S2 房间延迟回收 + FakeWebSocket清理player',
      ls.includes('lobby.rooms.delete(room.id)') && ls.includes('lobby.players.delete(key)'));
check('V3331-A1 A营心流普攻视频移除改斩击',
      !gm.includes("playUltimateVideo('videos/flow_attack.mp4'") &&
      gm.includes('function playFlowAttackSlash(attackerId, targetId, isCritical)') &&
      gm.includes('playFlowAttackSlash(d.attackerId, d.targetId'));
check('V3331-Z1 屏幕空间长度特效不二次缩放',
      bcss.includes('#effects-layer > .attack-beam') && bcss.includes('scale: var(--fxm, 1);') &&
      bcss.includes('#effects-layer > .chara-random-slash') && bcss.includes('#effects-layer > .sans-gb-beam'));
check('V3331-Z2 大招回中同步fxz + Sans副骷髅缩放类名',
      gm.includes('syncFxScaleToZoom();') && gm.includes('gb-sub') && bcss.includes('--gb-scale'));
'''


def gen(src, dst, extra, marker, tail_from, tail_to):
    with io.open(src, 'r', encoding='utf-8') as f:
        s = f.read()
    for a, b in COMMON:
        s = s.replace(a, b)
    # 历史断言引用的是源码中的 v33.30 注释，不能跟着版本一起改
    s = s.replace('// v33.31 不叠层', '// v33.30 不叠层')
    s = s.replace('// v33.31 被动消耗', '// v33.30 被动消耗')
    if marker not in s:
        raise SystemExit('marker not found in ' + src)
    s = s.replace(marker, extra + '\n' + marker, 1)
    if tail_from not in s:
        raise SystemExit('tail marker not found in ' + src)
    s = s.replace(tail_from, tail_to, 1)
    with io.open(dst, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)
    print('generated ' + dst)


gen(APK_SRC, APK_DST, apk_extra,
    'passed = sum(1 for _, c in results if c)',
    "print('APK v33.31 TOTAL %d | PASS %d | FAIL %d'",
    "print('APK v33.31 TOTAL %d | PASS %d | FAIL %d'")

gen(PC_SRC, PC_DST, pc_extra,
    'const passed = results.filter(Boolean).length;',
    '`PC v33.31 TOTAL ${results.length} | PASS ${passed} | FAIL ${results.length - passed}`',
    '`PC v33.31 TOTAL ${results.length} | PASS ${passed} | FAIL ${results.length - passed}`')
