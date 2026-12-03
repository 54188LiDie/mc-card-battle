// v32.27 PC 版 asar 内容校验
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
const fBoardCss = findFile(/\/www\/css\/board\.css$/);
const fM2Css = findFile(/\/www\/css\/mobile-v2\.css$/);

const lsrc = fLocal ? read(fLocal) : null;
const gsrc = fGame ? read(fGame) : null;
const isrc = fIndex ? read(fIndex) : null;
const swsrc = fSw ? read(fSw) : null;
const bcsrc = fBoardCss ? read(fBoardCss) : null;
const m2src = fM2Css ? read(fM2Css) : null;

check('local-server.js 可读', !!lsrc);
check('game.js 可读', !!gsrc);
check('index.html 可读', !!isrc);
check('sw.js 可读', !!swsrc);
check('board.css 可读', !!bcsrc);
check('mobile-v2.css 可读', !!m2src);

// v32.27 特征（game.js）
check('氛围层 ensureWeatherAmbient/syncWeatherAmbient', gsrc.includes('function ensureWeatherAmbient()') && gsrc.includes('function syncWeatherAmbient(weather)'));
check('雷雨闪电定时器', /id === 'storm'[\s\S]{0,400}setInterval/.test(gsrc));
check('雷击闪电柱 spawnStormStrikeFx + heavy 震屏', gsrc.includes('function spawnStormStrikeFx(targetId)') && /case 'weather_strike':[\s\S]{0,400}shakeBoard\('heavy'\)/.test(gsrc));
check('粒子 spawnBurstAt + 祭坛波纹 + 地形粒子', gsrc.includes('function spawnBurstAt(') && gsrc.includes('function spawnAltarBuffFx(playerId)') && gsrc.includes('function spawnTerrainParticles('));
check('震屏强度分级 + 大招 heavy', gsrc.includes('function shakeBoard(intensity)') && gsrc.includes("if (isUltimate) shakeBoard('heavy');"));
check('死亡溶解 piece-die-out', /piece-die-out[\s\S]{0,120}setTimeout\(\(\) => el\.remove\(\), 650\)/.test(gsrc));
check('低血脉冲 hp-low', /hpBar\.classList\.toggle\('hp-low', st\.alive && \(st\.hp \/ st\.maxHp\) < 0\.3\)/.test(gsrc));

// v32.27 特征（CSS）
check('氛围层 CSS 四种天气', bcsrc.includes('[data-weather="storm"]') && bcsrc.includes('[data-weather="heat"]') && bcsrc.includes('[data-weather="cold"]') && bcsrc.includes('[data-weather="fog"]'));
check('闪电柱/粒子/溶解 CSS', bcsrc.includes('.storm-bolt') && bcsrc.includes('.vfx-particle') && bcsrc.includes('.piece.piece-die-out'));
check('UI 质感（面板辉光/手牌浮起）', m2src.includes('panelCurrentGlow') && m2src.includes('.card:hover'));

// 版本
check('index.html 引用 local-server?v=46', isrc.includes('js/local-server.js?v=46'));
check('index.html 引用 game.js?v=48', isrc.includes('js/game.js?v=48'));
check('index.html 引用 board.css?v=40', isrc.includes('css/board.css?v=40'));
check('index.html 引用 mobile-v2.css?v=18', isrc.includes('css/mobile-v2.css?v=18'));
check('sw CACHE_NAME v1.3.36', swsrc.includes('mc-card-battle-v1.3.36'));

// 与源码一致性抽查
const fs = require('fs');
const ROOT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www';
const pairs = [
  ['js/local-server.js', fLocal],
  ['js/game.js', fGame],
  ['index.html', fIndex],
  ['sw.js', fSw],
  ['css/board.css', fBoardCss],
  ['css/mobile-v2.css', fM2Css],
];
for (const [p, asarPath] of pairs) {
  const disk = fs.readFileSync(path.join(ROOT, p), 'utf8');
  const inAsar = asarPath ? read(asarPath) : null;
  const same = inAsar !== null && disk.replace(/\r\n/g, '\n') === inAsar.replace(/\r\n/g, '\n');
  check(`asar 与源码一致: ${p}`, same);
}

console.log(`\n==== ${pass} PASS / ${fail} FAIL ====`);
process.exit(fail === 0 ? 0 : 1);
