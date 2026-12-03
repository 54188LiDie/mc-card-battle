# -*- coding: utf-8 -*-
"""v32.96 APK 产物验证：自定义站位 + 卸下武器 + 主题地图 + 特效清理 + 阎魔刀连招解锁"""
import zipfile

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6-v32.96.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
pv = read('js/pve.js')
idx = read('index.html')
sw = read('sw.js')
bcss = read('css/board.css')
pcss = read('css/pve.css')
vcss = read('css/battle-v3.css')

results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS' if cond else 'FAIL') + ' | ' + name)

# --- 版本号 ---
check('版本 SW v1.3.107', 'mc-card-battle-v1.3.107' in sw)
check('版本 local-server?v=96 / game?v=110 / pve.js?v=22 / pve.css?v=22 / board?v=65 / battle-v3?v=20',
      all(x in idx for x in ['js/local-server.js?v=96','js/game.js?v=110','js/pve.js?v=22',
                             'css/pve.css?v=22','css/board.css?v=65','css/battle-v3.css?v=20']))

# --- 自定义站位 ---
check('DEPLOY-A 服务端下方2行校验 + 覆盖玩家本人',
      'if (y < deployRows - 2) return null;' in ls and 'const normalizeSpawnPos' in ls and
      'getSpawnRawFor' in ls and 'room.spawnPos' in ls)
check('DEPLOY-B 联机按 playerId 关联站位',
      'room.playerSpawnPos = psp' in ls and 'room.playerSpawnPos = pspF' in ls)
check('DEPLOY-C 前端部署面板仅下方2行 + 三链路透传',
      'var can = y >= 6;' in gm and 'window.selectDeployCell' in gm and
      gm.count('spawnPos: State.deployPos || null') >= 3)
check('DEPLOY-D 部署面板 DOM + CSS',
      'id="deploy-modal"' in idx and 'id="deploy-grid"' in idx and 'deploy-entry-btn' in idx and
      '.deploy-grid {' in vcss and '.pve-deploy-btn' in pcss)

# --- 卸下武器 ---
check('UNEQUIP 再次点击卸下武器/护甲 + 文案',
      'equipWeapon(cid, null);' in pv and 'equipGear(cid, null);' in pv and
      's.roster[cid].weapon === instId' in pv and '点击卸下' in pv)

# --- 主题地图 ---
check('MAP-A 5个主题地图定义 + 27关全部带 map',
      all(("  '%s': {" % m) in ls for m in ['mine','deep','nether','end','ancient']) and
      pv.count("map: '") >= 27)
check('MAP-B payload 透传 mapId + game.js 使用 cfg.mapId',
      "mapId: st.map || 'random'" in pv and "mapId: cfg.mapId || 'random'" in gm)

# --- 特效清理 / 帧率 ---
check('FX-A parkLater 统一回收 + 幂等 + clearAllFxTimers',
      'function parkLater(el, ms)' in gm and "el.dataset.fxPool !== '0') return;" in gm and
      'function clearAllFxTimers()' in gm and '_spriteTimers.push(timer)' in gm)
check('FX-B onGameOver/onGameStart 清场（雷雨/字幕/特效）',
      'syncWeatherAmbient(null)' in gm and 'hideKillSubtitle()' in gm and
      gm.count('clearAllFxTimers()') >= 2)
check('FX-C 粒子预算48 + 移除无效 will-change',
      gm.count('if (_particleBudget >= 48) return;') == 2 and 'will-change: background-position' not in bcss)

# --- 阎魔刀连招解锁 ---
check('YAMATO-A 基础3技能常驻 + 衍生技按 comboReady 下发',
      'return YAMATO_BASE_ABILITIES.concat(YAMATO_SPECIAL_ABILITIES.filter(a => ready[a.id]));' in ls)
check('YAMATO-B 衍生招式连招门控 + 未解锁提示',
      'YAMATO_SPECIAL_IDS.includes(skillId)' in ls and '尚未解锁，请先打出对应连招' in ls)
check('YAMATO-C 普攻不再自动爆发次元斩 + 衍生技不污染连招序列',
      'yr.dimensional_slash && target && target.alive' not in ls and
      "if (skillId !== 'attack' && YAMATO_SPECIAL_IDS.includes(skillId)) return;" in ls)
check('YAMATO-D 前端角标按 id 映射 + 未解锁拦截',
      'const yamatoKeyById = {' in gm and 'yamatoKeyById[ability.id]' in gm and
      'const YAMATO_DERIVED_LOCAL' in gm)
check('YAMATO-E 快捷键映射 + 每回合限一次仍在',
      "Digit1: 'yamato_slash'" in ls and "KeyI: 'dimensional_slash_max'" in ls and
      'yamatoUsedThisTurn' in ls)

# --- 防回退 ---
check('R1 v32.94 装备词条仍在', 'function tickEquipTurnStart(room, state, player)' in ls and 'stats: { atk: 20, crit: 0.10 }' in pv)
check('R2 v32.93 咆哮/独立武器池仍在', 'function tickRoar(room, state)' in ls and 'function rollWeapon()' in pv)
check('R3 v32.89 增量快照仍在', 'function buildStatePatch(room, next, boardChanged)' in ls)

passed = sum(1 for _, c in results if c)
print('----')
print('APK v32.96 TOTAL %d | PASS %d | FAIL %d' % (len(results), passed, len(results)-passed))
import sys
sys.exit(0 if passed == len(results) else 1)
