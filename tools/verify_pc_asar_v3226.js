// v32.26 PC 版 asar 内容校验
const path = require('path');
const asar = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/@electron/asar');

const ASAR = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/desktop-app/dist/win-unpacked/resources/app.asar';

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name}${extra ? '  -> ' + extra : ''}`); }
}
function read(p) {
  try { return asar.extractFile(ASAR, p).toString('utf8'); }
  catch (e) { return null; }
}

const files = asar.listPackage(ASAR);
function findFile(re) {
  const hit = files.find(f => re.test(f.replace(/\\/g, '/')));
  if (!hit) return null;
  return hit.replace(/^[\\/]+/, '');
}
const fLocal = findFile(/\/www\/js\/local-server\.js$/);
const fGame = findFile(/\/www\/js\/game\.js$/);
const fIndex = findFile(/\/www\/index\.html$/);
const fSw = findFile(/\/www\/sw\.js$/);
check('asar 包含 www/js/local-server.js', !!fLocal, fLocal);
check('asar 包含 www/js/game.js', !!fGame, fGame);

const lsrc = fLocal ? read(fLocal) : null;
const gsrc = fGame ? read(fGame) : null;
const isrc = fIndex ? read(fIndex) : null;
const swsrc = fSw ? read(fSw) : null;

check('local-server.js 可读', !!lsrc);
check('game.js 可读', !!gsrc);
check('index.html 可读', !!isrc);
check('sw.js 可读', !!swsrc);

// v32.26 特征
check('WEATHER_TYPES 5 种', ['clear','storm','fog','heat','cold'].every(k => lsrc.includes(`id: '${k}', name:`)));
check('WEATHER_CYCLE = 3', lsrc.includes('const WEATHER_CYCLE = 3;'));
check('refreshWeather / tickWeatherAtTurnStart', lsrc.includes('function refreshWeather') && lsrc.includes('function tickWeatherAtTurnStart'));
check('祭坛 ALTAR + ALTAR_BUFF', lsrc.includes("ALTAR: { id: 'altar'") && lsrc.includes('const ALTAR_BUFF = { draw: 1, shield: 4, heal: 2 };'));
check('updateAltarOccupation', lsrc.includes('function updateAltarOccupation'));
check('森林掩护 / 高地视野', lsrc.includes('v32.26 森林掩护') && lsrc.includes('function isPlayerOnHighland'));
check('地形改造（水桶浇岩浆 / 煮沸水域）', lsrc.includes("reason: 'water_bucket'") && lsrc.includes("reason: 'lava_bucket'") && lsrc.includes("reason: 'fire_arrow'"));
check('AI_DIFFICULTY 三档 + skillMissRate', lsrc.includes("easy:   { id: 'easy',") && lsrc.includes('skillMissRate'));
check('aiAtkRangeNow / findWeatherAwareMove', lsrc.includes('const aiAtkRangeNow = effectiveAttackRange(state, aiPlayer);') && lsrc.includes('function findWeatherAwareMove'));

// 前端
check('renderWeatherBanner / renderAltarCells / applyTerrainChange',
  gsrc.includes('function renderWeatherBanner(') && gsrc.includes('function renderAltarCells(') && gsrc.includes('function applyTerrainChange('));
check('难度选择 selectDifficulty + localStorage', gsrc.includes('window.selectDifficulty') && gsrc.includes('mc_ai_difficulty'));
check('index.html 天候横幅 + 难度行', isrc.includes('id="weather-banner"') && isrc.includes('id="ai-difficulty-row"'));
check('index.html 引用 local-server?v=46', isrc.includes('js/local-server.js?v=46'));
check('index.html 引用 game.js?v=47', isrc.includes('js/game.js?v=47'));
check('sw CACHE_NAME v1.3.35', swsrc.includes('mc-card-battle-v1.3.35'));

// 与源码一致性抽查
const fs = require('fs');
const ROOT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www';
const pairs = [
  ['js/local-server.js', fLocal],
  ['js/game.js', fGame],
  ['index.html', fIndex],
  ['sw.js', fSw],
];
for (const [p, asarPath] of pairs) {
  const disk = fs.readFileSync(path.join(ROOT, p), 'utf8');
  const inAsar = asarPath ? read(asarPath) : null;
  const same = inAsar !== null && disk.replace(/\r\n/g, '\n') === inAsar.replace(/\r\n/g, '\n');
  check(`asar 与源码一致: ${p}`, same);
}

console.log(`\n==== ${pass} PASS / ${fail} FAIL ====`);
process.exit(fail === 0 ? 0 : 1);
