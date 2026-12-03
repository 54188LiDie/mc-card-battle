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

// v32.29 AI 移动修复
check('getEffectiveMoveRange（减速1格）', /function getEffectiveMoveRange\(state, player\)[\s\S]{0,400}move_restricted[\s\S]{0,60}return 1;/.test(lsrc));
check('AI 寻路统一用有效移动范围', /function findBestMove\(board, aiPlayer, enemy, state\)[\s\S]{0,200}getEffectiveMoveRange/.test(lsrc) && lsrc.includes('const maxIdx = Math.min(path.length - 1, Math.max(1, moveRange));'));
check('tryAIMove 兜底 + aiMoveLockedReason', lsrc.includes('function tryAIMove(room, aiPlayer, target)') && /function aiMoveLockedReason\(aiPlayer\)[\s\S]{0,400}move_ban/.test(lsrc));
check('handleMove 拒绝返回 false（>=12）+ 预算 4200', (lsrc.match(/return rejectMove\(/g) || []).length >= 12 && lsrc.includes('const aiTimeTight = aiElapsed > 4200;'));
check('前端移动高亮同口径', gsrc.includes("const hasSlow = (myPlayer.effects || []).some(e => e && e.type === 'move_restricted');") && gsrc.includes('const range = hasSlow ? 1 : (myPlayer.moveRange || 2);'));
check('刹·觉醒冷却1回合', lsrc.includes("ultimate: { id: 'awaken', name: '觉醒', cd: 1,") && lsrc.includes("target.skillCooldowns['awaken'] = 1; // v32.29：觉醒冷却1回合") && lsrc.includes('const awakenOnCooldown = !!(target.skillCooldowns'));
check('执行之龙加强', /'execution_dragon': \{[^}]*hp: 340, maxHp: 340, attack: 8/.test(lsrc) && lsrc.includes('phaseStats = { hp: 460, attack: 19, armor: 16,') && lsrc.includes('const dcDamage = kbMoved === 0 ? 24 : 12;') && /hp: 35,\r?\n\s+maxHp: 35,/.test(lsrc));

// 版本
check('index.html 引用 local-server?v=49', isrc.includes('js/local-server.js?v=49'));
check('index.html 引用 game.js?v=51', isrc.includes('js/game.js?v=51'));
check('index.html 引用 board.css?v=42', isrc.includes('css/board.css?v=42'));
check('index.html 引用 mobile-v2.css?v=18', isrc.includes('css/mobile-v2.css?v=18'));
check('sw CACHE_NAME v1.3.39', swsrc.includes('mc-card-battle-v1.3.39'));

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

// ===== v32.30 地形与技能属性联动 =====
{
  const ls = lsrc || '';
  const gs = gsrc || '';
  const bc = bcsrc || '';
  check('新地形类型 冰山/毒雾（v32.30）', ls.includes("ICE: { id: 'ice', name: '冰山', passable: false") && ls.includes("POISON: { id: 'poison', name: '毒雾'"));
  check('terrainHit 中央调度 + 七类转换（v32.30）', ls.includes('function terrainHit(room, state, x, y, element, attacker, sourceName)') && ls.includes("cell.id === 'forest'") && ls.includes("cell.id === 'ice'"));
  check('燃烧地块/进入点燃/毒雾真伤/迷雾驱散（v32.30）', ls.includes('applyTerrainBurn(unit, 3, state)') && ls.includes('applyCellEntryEffects(room, state, player)') && ls.includes('state.board[y][x].burning = 7;') && ls.includes('cell.fogDispel = 2;'));
  check('岩浆+水→平原+黑曜石、山脉4击、水域2火/1冰（v32.30）', ls.includes('拾得一张【黑曜石】') && ls.includes('cell.terrainHits >= 4') && ls.includes('cell.fireHits >= 2') && ls.includes("setTerrain(TERRAIN_TYPES.ICE, 'water_frozen'"));
  check('祭坛限定觉醒之战 + 每回合+1金锭（v32.30）', ls.includes('generateBoard(8, mapId, isEvolution)') && ls.includes('player.gold = (player.gold || 0) + altarGold;'));
  check('冰雹每大回合削甲1（v32.30）', /p\.armor = Math\.max\(0, \(p\.armor \|\| 0\) - 1\)/.test(ls) && ls.includes("name: '冰雹'") && !/cold_chill', duration: 1, coldArmor: 2/.test(ls));
  check('前端地形状态渲染 + 新地形样式（v32.30）', gs.includes('function renderTerrainStates()') && gs.includes("case 'terrain_strike':") && bc.includes('.board-cell.ice') && bc.includes('.burning-cell'));
}

console.log(`\n==== ${pass} PASS / ${fail} FAIL ====`);
process.exit(fail === 0 ? 0 : 1);
