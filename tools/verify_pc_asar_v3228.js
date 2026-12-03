// v32.28 PC 版 asar 内容校验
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

// v32.28 特征（local-server.js）
const NEW_CARDS = ['mending', 'protection_book', 'sharpness_book', 'shulker_shell', 'guardian_eye',
  'nether_star', 'snowball', 'thunder_cloud', 'campfire', 'bottle_of_enchanting', 'stonecutter', 'brewing_stand'];
check('12张新卡全部进入 CARD_TEMPLATES', NEW_CARDS.every(c => new RegExp("\\{ id: '" + c + "'").test(lsrc)));
check('12个手写分支全部存在', NEW_CARDS.every(c => lsrc.includes("card.id === '" + c + "'")));
check('雪球/切石机在通用damage分支之前', lsrc.indexOf("card.id === 'snowball'") < lsrc.indexOf("card.type === 'damage'") && lsrc.indexOf("card.id === 'stonecutter'") < lsrc.indexOf("card.type === 'damage'"));
check('可闪名单 snowball/stonecutter', lsrc.includes("'snowball', 'stonecutter']"));
check('效果tick：守卫之眼/雷云/下界之星/保护/修补', ["e.type === 'guardian_mark'", "e.type === 'thunder_cloud'", "e.type === 'nether_star'", "e.type === 'protection'", "e.type === 'mending'"].every(k => lsrc.includes(k)));
check('天候联动判定用 weather.id', lsrc.includes("state.weather && state.weather.id === 'cold'") && lsrc.includes("state.weather && state.weather.id === 'storm'"));
check('营火tick + campfire_burn 广播', /trap\.kind === 'campfire'[\s\S]{0,900}type: 'burn'/.test(lsrc) && lsrc.includes("event: 'campfire_burn'"));
check('applyDamage 保护固定减伤', /e\.type === 'protection'[\s\S]{0,300}hpDamage = Math\.max\(1, hpDamage - 2\)/.test(lsrc));
check('handleAttack 锋利/修补挂钩', /e\.type === 'sharpness'[\s\S]{0,400}sharp\.stacks--/.test(lsrc) && /e\.type === 'mending'[\s\S]{0,300}mendHeal/.test(lsrc));
check('isControlImmune 纳入下界之星', lsrc.includes("e.type === 'control_immune' || e.type === 'nether_star'"));
check('getHandLimit + 无固定7上限', lsrc.includes('function getHandLimit(p)') && !/7 - \w+\.hand\.length/.test(lsrc));
check('AI selfBuffTypes 收录', /'mending', 'protection_book', 'sharpness_book', 'shulker_shell', 'nether_star', 'brewing_stand', 'campfire', 'bottle_of_enchanting'/.test(lsrc));
check('广播白名单 handLimitBonus', lsrc.includes('handLimitBonus: gp.handLimitBonus || 0,'));

// v32.28 特征（game.js / CSS）
check('12卡图标', NEW_CARDS.every(c => gsrc.includes("'" + c + "': '")));
check('6状态chip + 负面清单', ["'guardian_mark':", "'thunder_cloud':", "'nether_star':", "'mending':", "'protection':", "'sharpness':"].every(k => gsrc.includes(k)) && gsrc.includes("'guardian_mark','thunder_cloud']"));
check('营火渲染 + 自助卡直用', /trap\.kind === 'campfire'[\s\S]{0,300}🔥/.test(gsrc) && gsrc.includes("card.id === 'bottle_of_enchanting' || card.id === 'brewing_stand'"));
check('营火 CSS', bcsrc.includes('.ground-trap-campfire') && bcsrc.includes('@keyframes campfireFlicker'));

// v32.27 回归特征
check('氛围层/闪电/粒子（v32.27 回归）', gsrc.includes('function ensureWeatherAmbient()') && gsrc.includes('function spawnStormStrikeFx(targetId)') && gsrc.includes('function spawnBurstAt('));
check('震屏分级 + 大招 heavy（v32.27 回归）', gsrc.includes('function shakeBoard(intensity)') && gsrc.includes("if (isUltimate) shakeBoard('heavy');"));
check('UI 质感（v32.27 回归）', m2src.includes('panelCurrentGlow') && m2src.includes('.card:hover'));

// 版本
check('index.html 引用 local-server?v=47', isrc.includes('js/local-server.js?v=47'));
check('index.html 引用 game.js?v=49', isrc.includes('js/game.js?v=49'));
check('index.html 引用 board.css?v=41', isrc.includes('css/board.css?v=41'));
check('index.html 引用 mobile-v2.css?v=18', isrc.includes('css/mobile-v2.css?v=18'));
check('sw CACHE_NAME v1.3.37', swsrc.includes('mc-card-battle-v1.3.37'));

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
