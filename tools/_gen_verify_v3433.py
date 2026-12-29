# -*- coding: utf-8 -*-
"""从 v34.28 验包脚本派生 v34.33 验包脚本：版本串替换 + v34.29~v34.33 新断言。"""
import io, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = io.open(os.path.join(ROOT, 'tools', 'verify_apk_v3428.py'), encoding='utf-8').read()

repls = [
    ('"""v34.28 APK 产物验证：视野优化 / 金坷垃 / 提示时机 / 饰品双槽 / 湮灭之息黑雾 / 全量防回退"""',
     '"""v34.33 APK 产物验证：UI边缘嵌合 / 水墨视野 / 发牌特效 / 5v5三图与群山之间 / 职业与心流强化 / 增量热更新 / 全量防回退"""'),
    (r"D:/破晓之战S7执行者/outputs/v34.28/破晓之战S7执行者-v34.28.0.apk",
     r"D:/破晓之战S7执行者/outputs/v34.33/破晓之战S7执行者-v34.33.0.apk"),
    ("check('VER SW v1.3.242', 'mc-card-battle-v1.3.242' in sw)",
     "check('VER SW v1.3.247', 'mc-card-battle-v1.3.247' in sw)"),
    ("check('VER game?v=218 / role3d?v=1', 'js/game.js?v=218' in idx and 'js/role3d.js?v=1' in idx)",
     "check('VER game?v=222 / role3d?v=1', 'js/game.js?v=222' in idx and 'js/role3d.js?v=1' in idx)"),
    ("check('VER local-server?v=193 / battle-v3?v=47', 'js/local-server.js?v=193' in idx and 'css/battle-v3.css?v=47' in idx)",
     "check('VER local-server?v=194 / battle-v3?v=50', 'js/local-server.js?v=194' in idx and 'css/battle-v3.css?v=50' in idx)"),
    ("check('VER pve?v=60 / pve.css?v=41', 'js/pve.js?v=60' in idx and 'css/pve.css?v=41' in idx)",
     "check('VER pve?v=60 / pve.css?v=43', 'js/pve.js?v=60' in idx and 'css/pve.css?v=43' in idx)"),
    ("check('VER 页脚 v34.28', 'v34.28 · 点击检查更新' in idx)",
     "check('VER 页脚 v34.33', 'v34.33 · 点击检查更新' in idx)"),
    ("print('APK v34.28 TOTAL", "print('APK v34.33 TOTAL"),
]
for a, b in repls:
    if a not in src:
        raise SystemExit('MISSING REPLACEMENT: ' + a[:120])
    src = src.replace(a, b)

extra = r'''
# --- v34.29：局内 UI 边缘嵌合 + BOSS 血条避让 ---
check('V3429-1 棋盘与 HUD/BOSS 尺寸测量及安全变量',
      'function getChromeDims()' in gj and
      "--board-w" in gj and "'--hud-top-h'" in gj and "'--boss-h'" in gj and
      'window.__syncBossLayout' in gj and '#rotate-hint' in vcss)

# --- v34.30：水墨视野暗化修复 + 右栏锚定 ---
check('V3430-1 水墨棋盘视野暗化与柔化边缘',
      '.inkbreak-board .board-cell.vision-dark,' in bcss and
      "'--board-shift-x'" in gj and 'var(--board-shift-x' in vcss)

# --- v34.31：发牌特效 + 特效坐标基线修正 ---
check('V3431-1 开局/抽卡错峰发牌动画',
      "cardEl.classList.add('card-dealing')" in gj and
      "cardEl.style.setProperty('--deal-i', String(_dealIdx))" in gj and
      "handArea.classList.toggle('dealing-opening', _isOpeningDeal)" in gj and
      "handArea.classList.add('dealing-flash')" in gj and
      'window.__lastDealAnimation' in gj and
      '#game-screen .hand-area .card.card-dealing' in vcss and
      'dealing-flash::after' in vcss)
check('V3431-2 棋盘 rect 缓存失效与特效相机基线',
      'function invalidateBoardLayout()' in gj and '_fxCamState' in gj and
      "'--board-shift-x'" in gj)

# --- v34.32：5v5 三张固定图 / 群山之间 / 职业与心流强化 ---
check('V3432-1 三张 10x10 5v5 固定团战图 + 群山之间',
      "'brawl_ocean_temple': {" in ls and "'brawl_nether_lava': {" in ls and
      "'brawl_fog_swamp': {" in ls and "'mountain_valley': {" in ls and
      "const BRAWL_5V5_MAP_IDS = ['brawl_ocean_temple', 'brawl_nether_lava', 'brawl_fog_swamp'];" in ls and
      "id: 'mountain_valley', name: '群山之间'" in ls and
      "altarMech: 'brawl_altar'" in ls)
check('V3432-2 5v5 地图选择与 brawlMapId 全链路透传',
      'id="brawl-map-select"' in idx and
      "data-brawlmap=\"brawl_ocean_temple\"" in idx and
      "window.selectBrawlMap = function(mapId, el)" in gj and
      'brawlMapId: isBrawl && brawlMode === \'5v5\'' in ls and
      'function brawlSafeSpawn(' in ls)
check('V3432-3 射手普攻+60% / 坦克护甲+10%生命+20%',
      'const ARCHER_BASIC_ATK_MULT = 1.6;' in ls and
      'const TANK_ARMOR_MULT = 1.1;' in ls and
      'const TANK_HP_MULT = 1.2;' in ls and
      'const tankHp = (v) => isTank ? Math.round(v * TANK_HP_MULT) : v;' in ls and
      'const atk = isArcher ? Math.round(def.attack * ARCHER_BASIC_ATK_MULT) : def.attack;' in ls)
check('V3432-4 A营心流移动/攻击+1、控制时长减半',
      'function flowControlStep(player, effect)' in ls and
      'e.duration--; if (flowControlStep(p, e) > 1) e.duration--;' in ls and
      'function getEffectiveMoveRange' in ls and
      'function effectiveAttackRange' in ls)

# --- v34.33：增量热更新（资源对比只下差异）+ 发现更新自动下载 ---
check('V3433-1 前端资源清单拉取与原生桥封装',
      'var HOT_MANIFEST_URLS = DL_MIRRORS.map(function (m) { return (m || \'\') + HOT_RAW + \'hotupdate/manifest.json\'; });' in gj and
      'function hotSupported()' in gj and 'function hotNative(op, arg)' in gj and
      'window.DesktopUpdate[op === \'rev\' ? \'hotNativeRev\' : \'hotAppliedVersion\']' in gj and
      'id="update-diff"' in idx)
check('V3433-2 对比清单版本/原生修订、仅下载差异、失败回退整包',
      'function tryHotUpdate(latest, ver, rel)' in gj and
      'function startHotDownload()' in gj and
      'function presentFullUpdate(latest, ver, rel, reason)' in gj and
      'if (verNum(man.version) !== verNum(latest)) return presentFullUpdate(latest, ver, rel,' in gj and
      'if ((parseInt(man.native, 10) || 0) > (rev || 0)) return presentFullUpdate(latest, ver, rel,' in gj and
      'hotNative(\'compare\', files).then(function (r)' in gj and
      '增量更新失败（' in gj and '涉及安装包本体' in gj)
check('V3433-3 发现更新即自动开始下载（无需点击）',
      'tryHotUpdate(latest, ver, rel);' in gj and
      'startHotDownload()' in gj and
      'startDownloadAttempt()' in gj)

# --- v34.33 APK 原生层：UpdateBridge + WebView 补丁拦截 ---
dex = b''.join(z.read(n) for n in NAMES if n.startswith('classes') and n.endswith('.dex'))
man = z.read('AndroidManifest.xml')
check('V3433-4 原生热更新桥与资源拦截器已编入 dex',
      b'Lcom/mccardbattle/app/UpdateBridge;' in dex and
      b'BridgeWebViewClient' in dex and b'shouldInterceptRequest' in dex and
      b'getNativeRev' in dex and b'getAppliedVersion' in dex and
      b'fetchText' in dex and b'compare' in dex and b'reloadApp' in dex and
      b'NATIVE_REV' in dex and b'hotupdate' in dex)
check('V3433-5 APK 清单版本名 34.33',
      '34.33'.encode('utf-16le') in man and
      'versionName'.encode('utf-16le') in man and
      'versionCode'.encode('utf-16le') in man)
'''
marker = '\npassed = sum('
assert marker in src
src = src.replace(marker, extra + marker, 1)
io.open(os.path.join(ROOT, 'tools', 'verify_apk_v3433.py'), 'w', encoding='utf-8').write(src)
print('generated tools/verify_apk_v3433.py')
