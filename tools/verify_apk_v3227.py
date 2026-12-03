# -*- coding: utf-8 -*-
"""v32.27 视觉体验优化 APK 内容验证
覆盖：版本号 / 天候氛围层 / 雷击闪电柱 / 粒子 / 祭坛脉冲波纹 / 打击感 / 死亡溶解 /
      血条平滑与低血脉冲 / UI 质感 + v32.26 回归
"""
import zipfile, re, sys, os

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'
if not os.path.exists(APK):
    APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.27.apk'

results = []
def report(name, ok, detail=''):
    results.append(ok)
    print(('PASS' if ok else 'FAIL') + ' | ' + name + ((' | ' + detail) if detail else ''))

z = zipfile.ZipFile(APK)
P = 'assets/public/'
def rd(p):
    return z.read(P + p).decode('utf-8', 'ignore')

idx = rd('index.html')
sw = rd('sw.js')
ls = rd('js/local-server.js')
gs = rd('js/game.js')
bc = rd('css/board.css')
m2 = rd('css/mobile-v2.css')

def B(x):
    return bool(x)

# ============ 版本 ============
report('V01 版本号 index (game?v=48 / board.css?v=40 / mobile-v2.css?v=18)',
       'js/game.js?v=48' in idx and 'css/board.css?v=40' in idx and 'css/mobile-v2.css?v=18' in idx)
report('V02 Service Worker v1.3.36', "CACHE_NAME = 'mc-card-battle-v1.3.36'" in sw)

# ============ 天候氛围层 ============
report('V03 氛围层函数 ensureWeatherAmbient/syncWeatherAmbient',
       'function ensureWeatherAmbient()' in gs and 'function syncWeatherAmbient(weather)' in gs)
report('V04 renderWeatherBanner 两处接入 syncWeatherAmbient',
       "syncWeatherAmbient(null);" in gs and B(re.search(r"banner\.setAttribute\('data-weather', w\.id \|\| 'clear'\);\s*syncWeatherAmbient\(w\);", gs)))
report('V05 雷雨氛围：雨幕 + 闪电定时器',
       B(re.search(r'id === \'storm\'[\s\S]{0,400}setInterval', gs))
       and '#weather-ambient[data-weather="storm"]::before' in bc
       and '@keyframes ambientRain' in bc and '@keyframes ambientLightning' in bc)
report('V06 酷暑/寒潮/浓雾氛围 CSS',
       all(k in bc for k in ['[data-weather="heat"]', '@keyframes ambientHeat',
                             '[data-weather="cold"]', '@keyframes ambientSnow',
                             '[data-weather="fog"]', '@keyframes ambientFogDrift']))
report('V07 氛围层 clear 时隐藏',
       B(re.search(r'#weather-ambient\[data-weather="clear"\],\s*#weather-ambient\[data-weather=""\]\s*\{ opacity: 0; \}', bc)))

# ============ 事件粒子 ============
report('V08 雷击闪电柱：spawnStormStrikeFx + weather_strike 接入 + CSS',
       'function spawnStormStrikeFx(targetId)' in gs
       and B(re.search(r"case 'weather_strike':[\s\S]{0,400}spawnStormStrikeFx\(d\.targetId\);[\s\S]{0,120}shakeBoard\('heavy'\)", gs))
       and '.storm-bolt' in bc and '@keyframes stormBoltFlash' in bc)
report('V09 通用粒子 spawnBurstAt + 三变体',
       'function spawnBurstAt(' in gs and ".vfx-spark" in bc and ".vfx-ember" in bc and ".vfx-steam" in bc
       and '@keyframes vfxParticleFly' in bc)
report('V10 地形改造粒子：spark/steam 分支',
       B(re.search(r"d\.terrain === 'lava'[\s\S]{0,300}spawnTerrainParticles\(d\.x, d\.y, 'spark'\)", gs))
       and "spawnTerrainParticles(d.x, d.y, 'steam');" in gs)
report('V11 祭坛：占领脉冲 + 增益金波纹 + owned 光环',
       B(re.search(r"case 'altar_captured':[\s\S]{0,600}altar-pulse", gs))
       and B(re.search(r"case 'altar_buff':[\s\S]{0,400}spawnAltarBuffFx\(d\.playerId\);", gs))
       and '.altar-buff-ring' in bc and '.board-cell.altar.altar-owned::before' in bc)

# ============ 打击感 ============
report('V12 震屏强度分级 heavy',
       'function shakeBoard(intensity)' in gs and B(re.search(r"intensity === 'heavy' \? \[[\s\S]{0,120}\[9, 6\]", gs)))
report('V13 暴击/重击 hit-crit + heavy 震屏',
       "(d.isCritical || (d.damage || 0) >= 15) ? 'hit-crit' : 'hit-flash'" in gs
       and "shakeBoard((d.isCritical || (d.damage || 0) >= 15) ? 'heavy' : 'normal')" in gs
       and '.piece.hit-crit .piece-body' in bc and '@keyframes hitCritFlash' in bc)
report('V14 大招统一 heavy 震屏', "if (isUltimate) shakeBoard('heavy');" in gs)

# ============ 棋盘/棋子 ============
report('V15 死亡溶解演出 piece-die-out',
       B(re.search(r'piece-die-out[\s\S]{0,120}setTimeout\(\(\) => el\.remove\(\), 650\)', gs))
       and '.piece.piece-die-out' in bc and '@keyframes pieceDieOut' in bc)
report('V16 血条平滑 + 低血红脉冲',
       B(re.search(r"hpBar\.classList\.toggle\('hp-low', st\.alive && \(st\.hp \/ st\.maxHp\) < 0\.3\)", gs))
       and '.piece-hp-fill { transition: width 0.3s ease; }' in bc
       and '.piece-hp-bar.hp-low .piece-hp-fill' in bc and '@keyframes hpLowPulse' in bc)

# ============ UI 质感 ============
report('V17 UI 质感：面板辉光/手牌浮起/按钮按压',
       'panelCurrentGlow' in m2 and '.card:hover' in m2 and '.skill-btn:active' in m2
       and B(re.search(r'\.mc-btn \{[\s\S]{0,200}box-shadow: inset 0 1px 0', m2)))

# ============ v32.26 回归 ============
report('V18 回归：WEATHER_TYPES 5 种 + CYCLE=3',
       all(("id: '%s', name:" % k) in ls for k in ['clear', 'storm', 'fog', 'heat', 'cold'])
       and 'const WEATHER_CYCLE = 3;' in ls)
report('V19 回归：祭坛 ALTAR + ALTAR_BUFF + 占领',
       "ALTAR: { id: 'altar'" in ls and 'const ALTAR_BUFF = { draw: 1, shield: 4, heal: 2 };' in ls
       and 'function updateAltarOccupation' in ls)
report('V20 回归：AI_DIFFICULTY 三档 + findWeatherAwareMove',
       'skillMissRate' in ls and 'function findWeatherAwareMove' in ls)
report('V21 回归：地形改造三入口',
       "reason: 'water_bucket'" in ls and "reason: 'lava_bucket'" in ls and "reason: 'fire_arrow'" in ls)
report('V22 回归：8 角色平衡数值',
       B(re.search(r"'evoker': \{[\s\S]{0,300}hp: 36", ls))
       and B(re.search(r"'wither': \{[\s\S]{0,300}hp: 45", ls))
       and B(re.search(r"'sha': \{[\s\S]{0,300}hp: 22", ls)))
report('V23 回归：天候横幅 + 难度选择 DOM',
       'id="weather-banner"' in idx and 'id="ai-difficulty-row"' in idx)
report('V24 回归：金锭 20 张 + 时停 2 大回合',
       'i < 20' in ls and '持续2个大回合' in ls)
report('V25 贴图/视频资源已打包',
       P + 'images/baizhou.jpg' in z.namelist()
       and z.read(P + 'images/baizhou.jpg')[:3] == b'\xff\xd8\xff')

n = len(results)
print('===== APK VERIFY: %d/%d PASS =====' % (sum(results), n))
sys.exit(0 if all(results) else 1)
