// v32.96 PC asar 验证：自定义站位 + 卸下武器 + 主题地图 + 特效清理 + 阎魔刀连招解锁
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3296-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(!!cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');

const gm = read('www/js/game.js');
const ls = read('www/js/local-server.js');
const pv = read('www/js/pve.js');
const idx = read('www/index.html');
const sw = read('www/sw.js');
const bcss = read('www/css/board.css');
const pcss = read('www/css/pve.css');
const vcss = read('www/css/battle-v3.css');
const pkg = JSON.parse(read('package.json'));

// --- 版本 ---
check('版本 package.json 32.96.0', pkg.version === '32.96.0');
check('版本 SW v1.3.107', sw.includes('mc-card-battle-v1.3.107'));
check('版本 local-server?v=96 / game?v=110 / pve.js?v=22 / pve.css?v=22',
  idx.includes('js/local-server.js?v=96') && idx.includes('js/game.js?v=112') &&
  idx.includes('js/pve.js?v=22') && idx.includes('css/pve.css?v=22'));

// --- 自定义站位 ---
check('DEPLOY-A 服务端下方2行校验 + 覆盖玩家本人',
  ls.includes('if (y < deployRows - 2) return null;') && ls.includes('const normalizeSpawnPos') &&
  ls.includes('getSpawnRawFor') && ls.includes('room.spawnPos'));
check('DEPLOY-B 联机按 playerId 关联站位',
  ls.includes('room.playerSpawnPos = psp') && ls.includes('room.playerSpawnPos = pspF'));
check('DEPLOY-C 前端部署面板仅下方2行 + 三链路透传',
  gm.includes('var can = y >= 6;') && gm.includes('window.selectDeployCell') &&
  (gm.match(/spawnPos: State\.deployPos \|\| null/g) || []).length >= 3);
check('DEPLOY-D 部署面板 DOM + CSS',
  idx.includes('id="deploy-modal"') && idx.includes('id="deploy-grid"') &&
  vcss.includes('.deploy-grid {') && pcss.includes('.pve-deploy-btn'));

// --- 卸下武器 ---
check('UNEQUIP 再次点击卸下武器/护甲 + 文案',
  pv.includes('equipWeapon(cid, null);') && pv.includes('equipGear(cid, null);') &&
  pv.includes('s.roster[cid].weapon === instId') && pv.includes('点击卸下'));

// --- 主题地图 ---
check('MAP-A 5个主题地图定义 + 27关全部带 map',
  ['mine','deep','nether','end','ancient'].every(m => ls.includes("  '" + m + "': {")) &&
  (pv.match(/map: '/g) || []).length >= 27);
check('MAP-B payload 透传 mapId + game.js 使用 cfg.mapId',
  pv.includes("mapId: st.map || 'random'") && gm.includes("mapId: cfg.mapId || 'random'"));

// --- 特效清理 / 帧率 ---
check('FX-A parkLater 统一回收 + 幂等 + clearAllFxTimers',
  gm.includes('function parkLater(el, ms)') && gm.includes("el.dataset.fxPool !== '0') return;") &&
  gm.includes('function clearAllFxTimers()') && gm.includes('_spriteTimers.push(timer)'));
check('FX-B onGameOver/onGameStart 清场',
  gm.includes('syncWeatherAmbient(null)') && gm.includes('hideKillSubtitle()') &&
  (gm.match(/clearAllFxTimers\(\)/g) || []).length >= 2);
check('FX-C 粒子预算48 + 移除无效 will-change',
  (gm.match(/if \(_particleBudget >= 48\) return;/g) || []).length === 2 && !bcss.includes('will-change: background-position'));

// --- 阎魔刀连招解锁 ---
check('YAMATO-A 基础3技能常驻 + 衍生技按 comboReady 下发',
  ls.includes('return YAMATO_BASE_ABILITIES.concat(YAMATO_SPECIAL_ABILITIES.filter(a => ready[a.id]));'));
check('YAMATO-B 衍生招式连招门控 + 未解锁提示',
  ls.includes('YAMATO_SPECIAL_IDS.includes(skillId)') && ls.includes('尚未解锁，请先打出对应连招'));
check('YAMATO-C 普攻不再自动爆发次元斩 + 衍生技不污染连招序列',
  !ls.includes('yr.dimensional_slash && target && target.alive') &&
  ls.includes("if (skillId !== 'attack' && YAMATO_SPECIAL_IDS.includes(skillId)) return;"));
check('YAMATO-D 前端角标按 id 映射 + 未解锁拦截',
  gm.includes('const yamatoKeyById = {') && gm.includes('yamatoKeyById[ability.id]') &&
  gm.includes('const YAMATO_DERIVED_LOCAL'));
check('YAMATO-E 快捷键映射 + 每回合限一次仍在',
  ls.includes("Digit1: 'yamato_slash'") && ls.includes("KeyI: 'dimensional_slash_max'") && ls.includes('yamatoUsedThisTurn'));

// --- 防回退 ---
check('R1 v32.94 装备词条仍在', ls.includes('function tickEquipTurnStart(room, state, player)') && pv.includes('stats: { atk: 20, crit: 0.10 }'));
check('R2 v32.93 咆哮/独立武器池仍在', ls.includes('function tickRoar(room, state)') && pv.includes('function rollWeapon()'));
check('R3 v32.89 增量快照仍在', ls.includes('function buildStatePatch(room, next, boardChanged)'));

const passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v32.96 TOTAL ${results.length} | PASS ${passed} | FAIL ${results.length - passed}`);
process.exit(passed === results.length ? 0 : 1);
