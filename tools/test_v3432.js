/* v34.32 专项：5v5 固定三图 + 群山之间 + 射手/坦克数值平衡 + A营心流强化 + 乱斗出生点安全
 * 用法: node tools/test_v3432.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ===== A. 版本串 ===== */
report('A1 版本串 bump v34.32',
  /js\/local-server\.js\?v=(195|19[6-9]|2[0-9][0-9])/.test(html) &&
  /js\/game\.js\?v=(221|222|223|22[4-9]|2[3-9][0-9])/.test(html) &&
  /mc-card-battle-v1\.3\.24(6|7|8|9)|mc-card-battle-v1\.3\.2[5-9][0-9]/.test(sw) &&
  /v(34\.(3[2-9])|1\.0(?:\.\d+)?) · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ===== B. 5v5 固定三图 ===== */
const L = require(path.join(WWW, 'js', 'local-server.js'));
const T = L.LocalGameServer._test;
report('B0 服务端可加载且测试钩子齐全', !!(T && T.generateBoard && T.MAP_DEFINITIONS && T.BRAWL_5V5_MAP_IDS &&
  T.brawlSafeSpawn && T.brawlSpawnPositions && T.createGameState && T.isFlowActive && T.createCharacterTemplate));

const DEFS = L.CHARACTER_DEFINITIONS;
const IDS = T.BRAWL_5V5_MAP_IDS;
const terrainOf = b => b.map(r => r.map(c => c.id));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const count = (b, id) => b.flat().filter(c => c.id === id).length;
function reachable(board) {
  const h = board.length, w = board[0].length, total = board.flat().filter(c => c.passable).length;
  const start = board.flat().find(c => c.passable);
  const seen = new Set([start.x + ',' + start.y]), q = [start];
  while (q.length) {
    const c = q.shift();
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
      const n = board[c.y + dy] && board[c.y + dy][c.x + dx];
      if (n && n.passable && !seen.has(n.x + ',' + n.y)) { seen.add(n.x + ',' + n.y); q.push(n); }
    });
  }
  return seen.size === total;
}
function rotSym(board) {
  const h = board.length, w = board[0].length;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (board[y][x].id !== board[h - 1 - y][w - 1 - x].id) return false;
  }
  return true;
}
function spawnSafe(board, pts) {
  return pts.every(p => { const c = board[p.y] && board[p.y][p.x]; return c && c.passable && !c.effect; }) &&
    new Set(pts.map(p => p.x + ',' + p.y)).size === pts.length;
}
const SPEC = {
  brawl_ocean_temple: { water: 16, sand: 14, mountain: 12, kinds: 5 },
  brawl_nether_lava: { lava: 28, mountain: 8, sand: 14, kinds: 5 },
  brawl_fog_swamp: { fog: 8, poison: 6, mountain: 16, forest: 4, kinds: 6 }
};
const boards = {};
IDS.forEach(id => { boards[id] = T.generateBoard(10, id, false, { w: 10, h: 10 }); });

report('B1 三张固定 10x10 地图注册且任意对局地块位置完全一致',
  IDS.length === 3 && IDS.every(id => {
    const b = boards[id], def = T.MAP_DEFINITIONS[id];
    return !!def && def.fixedRows.length === 10 && def.fixedRows[0].length === 10 &&
      b.length === 10 && b[0].length === 10 &&
      [0, 1, 2, 3].every(() => same(terrainOf(b), terrainOf(T.generateBoard(10, id, false, { w: 10, h: 10 }))));
  }));

report('B2 三图地形多样且战术主题地块数量达标', IDS.every(id => {
  const b = boards[id], s = SPEC[id];
  return Object.keys(s).filter(k => k !== 'kinds').every(k => count(b, k) >= s[k]) &&
    new Set(b.flat().map(c => c.id)).size >= s.kinds;
}));

report('B3 三图 180° 旋转对称（双方地形对等）', IDS.every(id => rotSym(boards[id])));

report('B4 三图全部可通行格互相连通（无孤立区域）', IDS.every(id => reachable(boards[id])));

report('B5 三图各 6 座祭坛且带 brawl_altar 机制保护', IDS.every(id => {
  const b = boards[id];
  return (b._altars || []).length === 6 && b.flat().filter(c => c.mech === 'brawl_altar').length === 6 &&
    b.filter(r => r.some(c => c.mech === 'brawl_altar')).length >= 4;
}));

const pts5 = T.brawlSpawnPositions('5v5', 10, 10, 10);
report('B6 5v5 出生位：下 5 上 5、全部安全、互不重叠、上方为下方旋转位',
  pts5.length === 10 && pts5.slice(0, 5).every(p => p.y === 9) && pts5.slice(5).every(p => p.y === 0) &&
  IDS.every(id => spawnSafe(boards[id], pts5)) &&
  pts5.slice(0, 5).every((p, i) => { const q = pts5[5 + i]; return q.x === 9 - p.x; }) &&
  new Set(pts5.slice(0, 5).map(p => p.x)).size === 5);

report('B7 其余乱斗规模出生位不变', same(T.brawlSpawnPositions('1v1', 12, 12, 2), [{ x: 6, y: 11 }, { x: 6, y: 0 }]) &&
  same(T.brawlSpawnPositions('ffa8', 12, 12, 8), [{ x: 0, y: 11 }, { x: 11, y: 0 }, { x: 0, y: 0 }, { x: 11, y: 11 }, { x: 5, y: 11 }, { x: 11, y: 5 }, { x: 5, y: 0 }, { x: 0, y: 5 }]));

/* ===== C. 建房集成 + 出生点安全吸附 ===== */
function mkRoom(mode, brawlMode, brawlMapId, n) {
  return { id: 1, mode: mode, brawlMode: brawlMode, brawlMapId: brawlMapId || null, mapId: 'ancient_city',
    players: Array.from({ length: n }, function (_, i) {
      return { id: i + 1, name: 'P' + i, character: i % 2 ? 'alex' : 'steve', isAI: i > 0, ws: null };
    }) };
}
const st5 = T.createGameState(mkRoom('brawl', '5v5', 'brawl_fog_swamp', 10));
const humans5 = st5.players.filter(p => p.team !== 99);
report('C1 5v5 团战建房：10x10 所选固定地图 + 地图 id + 6 祭坛 + 双方各 5 人安全出生',
  st5.board.length === 10 && st5.board[0].length === 10 && st5.brawlMapId === 'brawl_fog_swamp' &&
  same(terrainOf(st5.board), terrainOf(boards.brawl_fog_swamp)) &&
  (st5.altars || []).length === 6 &&
  humans5.length === 10 && spawnSafe(st5.board, humans5.map(p => p.position)) &&
  humans5.filter(p => p.team === 0).length === 5 && humans5.filter(p => p.team === 1).length === 5 &&
  humans5.filter(p => p.team === 0).every(p => p.position.y === 9) && humans5.filter(p => p.team === 1).every(p => p.position.y === 0));

const st1 = T.createGameState(mkRoom('brawl', '1v1', null, 2));
report('C2 其余乱斗子模式仍为 12x12 古城九祭坛', st1.board.length === 12 && st1.board[0].length === 12 &&
  (st1.altars || []).length === 9 && st1.brawlMapId === null);

let hazard = 0, snapped = 0;
const SAMPLE = [[6, 11], [6, 0], [0, 11], [11, 0], [0, 0], [11, 11], [5, 11], [11, 5], [5, 0], [0, 5]];
for (let i = 0; i < 200; i++) {
  const b = T.generateBoard(12, 'ancient_city', false, { w: 12, h: 12 });
  const used = [];
  SAMPLE.forEach(function (s) {
    const p = T.brawlSafeSpawn(b, { x: s[0], y: s[1] }, used);
    used.push(p);
    if (p.x !== s[0] || p.y !== s[1]) snapped++;
    const c = b[p.y][p.x];
    if (!c.passable || c.effect || used.slice(0, -1).some(q => q.x === p.x && q.y === p.y)) hazard++;
  });
}
report('C3 古城随机地形 200 局：出生点 0 次落在山脉/水域/岩浆，且互不重叠', hazard === 0 && snapped > 0, { hazard: hazard, snapped: snapped });

report('C4 出生点安全时原样返回；山区就近吸附到同排最近的安全格', (function () {
  const row = ['plain', 'mountain', 'mountain', 'lava', 'plain', 'water', 'plain'].map((id, x) => ({
    id: id, x: x, y: 0, passable: id !== 'mountain', effect: id === 'lava' || id === 'water' ? { type: 'x' } : null
  }));
  const b = [row];
  const a = T.brawlSafeSpawn(b, { x: 0, y: 0 }, []);
  const c = T.brawlSafeSpawn(b, { x: 1, y: 0 }, [a]);
  return a.x === 0 && c.x === 4;
})());

report('C5 建房流程接入乱斗出生点吸附', /else if \(isBrawl\) \{[\s\S]{0,200}pos = brawlSafeSpawn\(board, positions\[i\], brawlUsedSpawn\);/.test(ls));

/* ===== D. PVP 新地图：群山之间 ===== */
const mv = T.generateBoard(8, 'mountain_valley', false, { w: 8, h: 8 });
function mountainStats(board) {
  const ms = board.flat().filter(c => c.id === 'mountain');
  const has = (x, y) => !!(board[y] && board[y][x] && board[y][x].id === 'mountain');
  let edges = 0, iso = 0;
  ms.forEach(c => { const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => has(c.x + dx, c.y + dy)).length; edges += n; if (!n) iso++; });
  return { n: ms.length, edges: edges / 2, iso: iso };
}
const mstat = mountainStats(mv);
report('D1 群山之间：8x8 固定布局、多山脉 + 草地、任意对局一致',
  mv.length === 8 && mv[0].length === 8 && mstat.n >= 20 && mstat.iso === 0 && mstat.edges >= mstat.n * 0.8 &&
  count(mv, 'plain') >= 30 && same(terrainOf(mv), terrainOf(T.generateBoard(8, 'mountain_valley', false, { w: 8, h: 8 }))));

report('D2 群山之间：四角与各模式出生位可通行、全图连通', reachable(mv) &&
  [[0, 7], [7, 0], [0, 0], [7, 7], [1, 7], [6, 0], [2, 7], [4, 7], [6, 7], [3, 6], [4, 1], [1, 0]]
    .every(([x, y]) => mv[y][x].passable));

report('D3 群山之间上下对称（先后手地形对等）', (function () {
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (mv[y][x].id !== mv[7 - y][x].id) return false;
  return true;
})());

report('D4 前端地图选择页加入群山之间，5v5 进入三选一固定地图页',
  /data-map="mountain_valley" onclick="selectMap\('mountain_valley', this\)"/.test(html) &&
  /id="brawl-map-select"/.test(html) &&
  ['brawl_ocean_temple', 'brawl_nether_lava', 'brawl_fog_swamp'].every(id => new RegExp('onclick="selectBrawlMap\\(\'' + id + "', this\\)\"").test(html)) &&
  /window\.selectBrawlMap = function\(mapId, el\)/.test(gm) &&
  /State\.brawlMode === '5v5'[\s\S]{0,120}showScreen\('brawl-map-select'\)/.test(gm) &&
  (gm.match(/brawlMapId: State\.selectedMode === 'brawl' && State\.brawlMode === '5v5'/g) || []).length >= 2 &&
  /brawlMapId: data\.brawlMapId \|\| null, \/\/ v34\.32/.test(gm));

report('D5 联机匹配按 5v5 固定地图分队列', /const qKey = queueType \+ ':' \+ modeKey \+ \(brawlMapId \? ':' \+ brawlMapId : ''\);/.test(ls) &&
  /generateBoard\(10, brawl5MapId, false, \{ w: 10, h: 10 \}\)/.test(ls));

/* ===== E. 射手 / 坦克 数值平衡 ===== */
const tplOf = id => T.createCharacterTemplate(id);
const archers = Object.keys(DEFS).filter(k => (DEFS[k].class || '').indexOf('射手') >= 0);
const tanks = Object.keys(DEFS).filter(k => (DEFS[k].class || '').indexOf('坦克') >= 0);
const others = Object.keys(DEFS).filter(k => archers.indexOf(k) < 0 && tanks.indexOf(k) < 0);
report('E1 射手普攻基础伤害 +60%（attack / chargedAttack）', archers.length >= 6 && archers.every(k => {
  const d = DEFS[k], t = tplOf(k);
  return t.attack === Math.round(d.attack * 1.6) &&
    t.chargedAttack === Math.max(Math.round(d.attack * 1.6), Math.round((d.chargedAttack || d.attack) * 1.6));
}), { archers: archers.length });

report('E2 坦克护甲 +10%、生命 +20%', tanks.length >= 3 && tanks.every(k => {
  const d = DEFS[k], t = tplOf(k);
  // v1.0.2 新增坦克/新角色走全局血量例外（×1），其余坦克按 ×1.5；再套坦克 ×1.2
  const noGlobal = ['tv_yi', 'puffer_joe', 'pillager_king'].indexOf(k) >= 0;
  return t.armor === Math.round((d.armor || 0) * 1.1) &&
    t.hp === Math.round(Math.round(d.hp * (noGlobal ? 1 : 1.5)) * 1.2) && t.maxHp === t.hp;
}), { tanks: tanks.length });

report('E3 其他职业数值不变（攻击 = 定义值，生命 = 定义值×1.5 或特例原值）', others.every(k => {
  const d = DEFS[k], t = tplOf(k);
  const noGlobal = /def\.id === 'chara'[\s\S]{0,1400}def\.id === '[a-z_0-9]+'( \|\| def\.id === '[a-z_0-9]+')* \? 1 : HP_BALANCE_MULT/.test(ls) && ['chara', 'tv_yi', 'banana_cat', 'puffer_joe', 'mustard', 'snake_him', 'ssr', 'lidie3', 'lidie1', 'null_lord', 'dread_lord', 'time_traveler', 'drowned_king_wargod', 'necro_knight', 'him_anim', 'herobrine_blood', 'pillager_king', 'vivian'].indexOf(k) >= 0;
  const okv = t.attack === d.attack && t.hp === Math.round(d.hp * (noGlobal ? 1 : 1.5)) && t.armor === (d.armor || 0);
  if (!okv) console.log('  [E3 mismatch]', k, 'atk', t.attack, 'vs', d.attack, '| hp', t.hp, 'vs', Math.round(d.hp * (noGlobal ? 1 : 1.5)), '| armor', t.armor, 'vs', (d.armor || 0), '| noGlobal', noGlobal);
  return okv;
}));

report('E4 平衡常量作用于共用角色模板（PVP/PVE 小队同源）', /const ARCHER_BASIC_ATK_MULT = 1\.6;/.test(ls) &&
  /const TANK_ARMOR_MULT = 1\.1;/.test(ls) && /const TANK_HP_MULT = 1\.2;/.test(ls) &&
  /function buildPveAllyCharacter\(entry\) \{[\s\S]{0,160}const tpl = createCharacterTemplate\(charId\);/.test(ls));

/* ===== F. A营【心流】强化 ===== */
report('F1 心流期间移动距离 +1（减速时 1+1）',
  T.getEffectiveMoveRange({}, { moveRange: 2, characterId: 'a_camp', flowStateActive: 2, effects: [] }) === 3 &&
  T.getEffectiveMoveRange({}, { moveRange: 2, characterId: 'a_camp', flowStateActive: 0, effects: [] }) === 2 &&
  T.getEffectiveMoveRange({}, { moveRange: 2, characterId: 'a_camp', flowStateActive: 1, effects: [{ type: 'move_restricted' }] }) === 2 &&
  T.getEffectiveMoveRange({}, { moveRange: 2, characterId: 'steve', effects: [{ type: 'move_restricted' }] }) === 1 &&
  T.getEffectiveMoveRange({}, { moveRange: 2, characterId: 'steve', flowStateActive: 3, effects: [] }) === 2);

report('F2 心流期间攻击距离 +1',
  T.effectiveAttackRange(null, { attackRange: 2, characterId: 'a_camp', flowStateActive: 1 }) === 3 &&
  T.effectiveAttackRange(null, { attackRange: 2, characterId: 'a_camp' }) === 2 &&
  T.effectiveAttackRange(null, { attackRange: 2, characterId: 'steve', flowStateActive: 3 }) === 2);

report('F3 心流期间控制类效果时长减半（2 倍步长倒计时），非控制效果不变',
  ['stun', 'frozen', 'move_restricted', 'disable_attack', 'disable_skill', 'root'].every(t => T.flowControlStep({ characterId: 'a_camp', flowStateActive: 1 }, { type: t }) === 2) &&
  T.flowControlStep({ characterId: 'a_camp', flowStateActive: 1 }, { type: 'burn' }) === 1 &&
  T.flowControlStep({ characterId: 'steve', flowStateActive: 1 }, { type: 'stun' }) === 1 &&
  T.flowControlStep({ characterId: 'a_camp', flowStateActive: 0 }, { type: 'stun' }) === 1 &&
  (ls.match(/e\.duration--; if \(flowControlStep\(p, e\) > 1\) e\.duration--;/g) || []).length >= 40 && !/e\.duration -= flowControlStep/.test(ls));

report('F4 心流期间 1 回合硬控 50% 概率提前挣脱', /isFlowActive\(nextPlayer\) && \(nextPlayer\.effects \|\| \[\]\)\.some\(e => e && \(e\.type === 'stun' \|\| e\.type === 'frozen'\)\) && Math\.random\(\) < 0\.5/.test(ls));

report('F5 技能描述与前端范围高亮同步心流加成', /id: 'heart_flow', name: '心流'[^}]*移动与攻击距离各\+1，受到的控制时长减少50%/.test(ls) &&
  (gm.match(/flowStateActive \|\| 0\) > 0\) \? 1 : 0/g) || []).length >= 3 &&
  /const range = \(myPlayer\.attackRange \|\| 1\) \+ \(\(myPlayer\.characterId === 'a_camp' && \(myPlayer\.flowStateActive \|\| 0\) > 0\) \? 1 : 0\);/.test(gm));

console.log('\n==== v34.32 5v5固定地图+群山之间+职业平衡+心流专项：' + pass + '/' + (pass + fail) + ' ====');
process.exit(fail ? 1 : 0);
