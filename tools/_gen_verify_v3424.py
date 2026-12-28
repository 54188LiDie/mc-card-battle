# -*- coding: utf-8 -*-
"""从 v34.21 验包脚本派生 v34.24 验包脚本：版本串替换 + v34.22~v34.24 新断言。"""
import io, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = io.open(os.path.join(ROOT, 'tools', 'verify_apk_v3421.py'), encoding='utf-8').read()

repls = [
    ('v34.21 APK 产物验证：时钟放大 / 火电磁点亮视野 / 全量防回退',
     'v34.24 APK 产物验证：本地延迟归零 / 特效层视角对齐 / 时间嵌合 / 俯视3D特效 / 地块修复 / 全量防回退'),
    (r"D:/破晓之战S7执行者/outputs/v34.21/破晓之战S7执行者-v34.21.0.apk",
     r"D:/破晓之战S7执行者/outputs/v34.24/破晓之战S7执行者-v34.24.0.apk"),
    ("check('VER SW v1.3.235', 'mc-card-battle-v1.3.235' in sw)",
     "check('VER SW v1.3.238', 'mc-card-battle-v1.3.238' in sw)"),
    ("check('VER game?v=212', 'js/game.js?v=212' in idx)",
     "check('VER game?v=214 / role3d?v=1', 'js/game.js?v=214' in idx and 'js/role3d.js?v=1' in idx)"),
    ("check('VER local-server?v=189 / battle-v3?v=46', 'js/local-server.js?v=189' in idx and 'css/battle-v3.css?v=46' in idx)",
     "check('VER local-server?v=191 / battle-v3?v=47', 'js/local-server.js?v=191' in idx and 'css/battle-v3.css?v=47' in idx)"),
    ("check('VER board?v=114 style?v=25 audio?v=31 daily?v=5',\n      'css/board.css?v=114' in idx and 'css/style.css?v=25' in idx and",
     "check('VER board?v=115 style?v=26 audio?v=31 daily?v=5',\n      'css/board.css?v=115' in idx and 'css/style.css?v=26' in idx and"),
    ("check('VER 页脚 v34.21', 'v34.21 · 点击检查更新' in idx)",
     "check('VER 页脚 v34.24', 'v34.24 · 点击检查更新' in idx)"),
    ("check('V3400-1 fx-engine.js?v=8 版本串（产物索引）',\n      'js/fx-engine.js?v=8' in idx)",
     "check('V3400-1 fx-engine.js?v=9 版本串（产物索引）',\n      'js/fx-engine.js?v=9' in idx)"),
    ("print('APK v34.21 TOTAL", "print('APK v34.24 TOTAL"),
]
for a, b in repls:
    if a not in src:
        raise SystemExit('MISSING REPLACEMENT: ' + a[:120])
    src = src.replace(a, b)

extra = r'''
# --- v34.22：地狱空间回合制修 bug + 恐惧魔王死亡弹反专属特效 ---
check('V3422-1 地狱 overlay 置顶全屏 + 退出/重建复位事件绑定',
      'z-index: 9500;' in scss and
      '#game-screen.in-hell-duel .battle-bottom' in scss and
      '_hellUiBound = false;' in gj and
      'state._hellTimerPaused = true;' in ls and
      'if (state.hellDuel && state.hellDuel.active) return;' in ls)
check('V3422-2 恐惧魔王死亡弹反专属演出（暗影爆环 + 双发错峰黑激光）',
      'function playDreadParryFx(d)' in gj and
      "'dread_parry_success'" in gj and
      "'dread_laser'" in gj and
      'dread-parry-origin-fx' in gj and
      '.dread-laser-fx' in scss and
      'event: \'dread_parry_success\', playerId: player.id, targetId: attackerId' in ls)

# --- v34.23：特效层视角对齐 / 时间界面嵌合 / 俯视3D特效 / 左侧黑色地块修复 ---
check('V3423-1 特效层随视角同步（三层+Canvas粒子，平移缩放零偏移）',
      'function syncFxLayersToCamera()' in gj and
      'function scheduleFxCameraSync(ms)' in gj and
      'window.syncFxLayersToCamera = syncFxLayersToCamera;' in gj and
      'syncCamera: syncCamera' in read('js/fx-engine.js'))
check('V3423-2 时间界面与血条左部嵌合（圆盘压入且留内边距）',
      'padding-left: calc(var(--dn-size) - 12px);' in vcss and
      'max-width: calc(100% - var(--dn-size) + 12px);' in vcss and
      '#game-screen .battle-top-left #self-slot { max-width: calc(100% - 98px); }' in vcss)
check('V3423-3 角色俯视 3D 特效（正圆厚度光环 + 菱形棱晶核 + 贴地晶体）',
      'js/role3d.js?v=1' in idx and
      'global.Role3DFX = {' in read('js/role3d.js') and
      'window.Role3DFX[_kind]' in gj and
      '俯视立体圆环' in bcss and
      '@keyframes r3dCorePulse' in bcss and
      '@keyframes r3dRingSpin' in bcss and
      'rotateX(66deg)' not in bcss)
check('V3423-4 左侧黑色无效地块修复（区域标记限 village 模式且不覆盖地形）',
      "_isVillageMode && cx <= 1" in gj and
      "c.classList.toggle('village-zone-atk', _isVillageMode && cx <= 1);" in gj and
      'box-shadow: inset 0 0 0 2px rgba(90, 140, 220, 0.35);' in bcss and
      'background-image: linear-gradient(rgba(90, 140, 220, 0.12)' not in bcss)

# --- v34.24：本地模拟网络延迟归零 ---
check('V3424-1 本地模拟网络延迟全部归零（发包/回包/欢迎）',
      'v34.24 本地延迟优化：取消 10ms 模拟网络延迟' in ls and
      'v34.24 本地延迟优化：5ms 模拟回包延迟 → 0ms（异步保序）' in ls and
      'v34.24 本地延迟优化：20ms 欢迎延迟 → 0ms（异步保序）' in ls and
      not re.search(r'\}, (10|5|20)\);', ls))
check('V3424-2 保留 setTimeout(...,0) 异步调度防同步重入',
      'setTimeout(() => {' in ls and
      'setTimeout(function() {' in ls and
      'if (ws.onmessage)' in ls)
'''

target = "passed = sum(1 for _, c in results if c)"
if target not in src:
    raise SystemExit('MISSING FOOTER')
src = src.replace(target, extra + '\n' + target)
out = os.path.join(ROOT, 'tools', 'verify_apk_v3424.py')
io.open(out, 'w', encoding='utf-8').write(src)
print('written', out)
