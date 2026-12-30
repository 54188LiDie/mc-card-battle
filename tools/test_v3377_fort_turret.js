/* v33.77 专项：铁壁提督关炮台机制（靠近玩家/2格占领/每回合炮击/耐久可击毁）
   + 地图块方方正正 + 大地图框架优化（格子 DOM 缓存）。 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8').replace(/^\uFEFF/, '');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 版本 ============ */
report('VER v33.77 全端版本一致',
  sw.includes('mc-card-battle-v1.3.251') &&
  idx.includes('js/game.js?v=225') && idx.includes('js/local-server.js?v=196') &&
  idx.includes('css/board.css?v=118') &&
  idx.includes('v1.0 · 点击检查更新') && /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode 100/.test(gradle) && /versionName "(34\.3[0-9]|1\.0)"|versionName "1\.0"/.test(gradle));

/* ============ ① 炮台靠近玩家 + 2格占领 ============ */
report('S1 炮台位置前移到靠近玩家出生行（y=h-3）',
  ls.includes('var fortTurretY = Math.max(2, h - 3);') &&
  ls.includes("set(cx - 3, fortTurretY, 'mountain', 'turret')") &&
  ls.includes("set(cx,     fortTurretY, 'mountain', 'turret')") &&
  ls.includes("set(cx + 3, fortTurretY, 'mountain', 'turret')"));
report('S2 站炮台周围2格内即可占领（切比雪夫半径）',
  ls.includes('var captureRadius = cfg.captureRadius || 2;') &&
  ls.includes('Math.max(Math.abs(p.position.x - t.x), Math.abs(p.position.y - t.y)) <= captureRadius') &&
  ls.includes("event: 'fort_turret_captured'") &&
  pv.includes('captureRadius: 2'));
report('S3 占领后同步 capturedTurretCount 供胜负判定',
  ls.includes('ib.capturedTurretCount = turrets.filter(function (t) { return t.alive && t.owner === 0; }).length;'));

/* ============ ② 占领后每回合炮击 + 炮台耐久 ============ */
report('S4 占领炮台每回合炮击最近敌人（随难度放大）',
  ls.includes('var dmg = Math.max(1, Math.round((cfg.turretDamage || 90) * atkScale));') &&
  ls.includes("source: '占领炮台'") &&
  ls.includes('checkDeath(room, state, victim, null);') &&
  ls.includes("event: 'fort_turret_fire'") &&
  pv.includes('turretDamage: 90'));
report('S5 炮台有血量且随难度增加（hpMul）',
  ls.includes('function buildFortTurrets(room, board)') &&
  ls.includes('var hpMul = (room && room.pve && room.pve.mobScale && room.pve.mobScale.hpMul) || 1;') &&
  ls.includes('var baseHp = cfg.turretHp || 300;') &&
  ls.includes('Math.round(baseHp * hpMul)') &&
  ls.includes('turrets: (room.pve.island.kind === \'fort\') ? buildFortTurrets(room, board) : []'));
report('S6 工程兵/齐射扣炮台耐久，归零才摧毁',
  ls.includes('function damageFortTurret(room, state, ib, t, dmg, label)') &&
  ls.includes("event: 'fort_turret_damaged'") &&
  ls.includes("'turret_broken'") &&
  pv.includes('sabotageDamage: 130') && pv.includes('volleyEvery: 2'));
report('S7 炮台实体状态下发前端 + 钩子导出',
  ls.includes('turrets: (state.islandBattle.turrets || []).map(') &&
  ls.includes('buildFortTurrets: buildFortTurrets,') && ls.includes('damageFortTurret: damageFortTurret,'));

/* ============ ③ 地图方方正正 + 大地图优化 ============ */
report('C1 大地图块边缘去掉圆角（方方正正）',
  bcss.includes('#game-board.large-grid {') &&
  /#game-board\.large-grid \{[\s\S]{0,320}border-radius: 0;/.test(bcss) &&
  /#game-board\.large-grid \.board-cell \{[\s\S]{0,200}border-radius: 0;[\s\S]{0,120}box-shadow: none;/.test(bcss) &&
  /\.move-range,[\s\S]{0,120}border-radius: 0;/.test(bcss));
report('C2 炮台耐久条 / 占领态样式',
  bcss.includes('.board-cell[data-turret-hp]::before') &&
  bcss.includes('--turret-hp') && bcss.includes('.im-turret.turret-owned::after') &&
  bcss.includes('.im-turret.turret-destroyed::after'));
report('C3 大地图框架优化：缓存格子 DOM，免逐格 querySelector',
  gj.includes('var _cellElCache = [];') &&
  gj.includes('_cellElCache[y][x] = cellEl;') &&
  gj.includes('var el = (_cellElCache[y] && _cellElCache[y][x])') &&
  gj.includes('islandBattle: 1, // v33.77 炮台耐久/占领态变化需刷新格子') &&
  gj.includes('if (d.islandBattle !== undefined) State.game.islandBattle = d.islandBattle;'));
report('C4 炮台占领/齐射/耐久前端事件演出',
  gj.includes("case 'fort_turret_captured':") &&
  gj.includes("case 'fort_turret_fire':") &&
  gj.includes("case 'fort_turret_damaged':"));

/* ============ 运行时 ============ */
global.window = global; global.self = global;
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
eval(fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8'));
const T = window.LocalGameServer && window.LocalGameServer._test;

if (T && typeof T.applyIslandTerrain === 'function') {
  // R1 炮垒地形：三座炮台在 y=h-3（靠近我方底行）
  (function () {
    var board = [];
    for (var y = 0; y < 12; y++) { board[y] = []; for (var x = 0; x < 12; x++) board[y][x] = { id: 'plain', passable: true }; }
    T.applyIslandTerrain(board, 'fort', 12, 12);
    var ts = [];
    board.forEach(function (row, y) { row.forEach(function (c, x) { if (c.mech === 'turret') ts.push({ x: x, y: y }); }); });
    var allNearBottom = ts.length === 3 && ts.every(function (t) { return t.y === 9; });
    report('R1 炮台三座位于 y=9（玩家出生 y=11，距离2格）', allNearBottom, ts);
  })();
  // R2 炮台实体 HP 随难度倍率
  (function () {
    var board = [];
    for (var y = 0; y < 12; y++) { board[y] = []; for (var x = 0; x < 12; x++) board[y][x] = { id: 'plain', passable: true }; }
    T.applyIslandTerrain(board, 'fort', 12, 12);
    var r1 = { pve: { island: { kind: 'fort', turretHp: 300 }, mobScale: { hpMul: 1 } } };
    var r3 = { pve: { island: { kind: 'fort', turretHp: 300 }, mobScale: { hpMul: 3 } } };
    var a = T.buildFortTurrets(r1, board), b = T.buildFortTurrets(r3, board);
    report('R2 炮台耐久随难度提升（300→900）',
      a.length === 3 && b.length === 3 && a[0].hp === 300 && b[0].hp === 900 &&
      b[0].maxHp === 900 && a[0].alive === true, { normal: a[0].hp, hard: b[0].hp });
  })();
  // R3 炮台受伤 / 归零摧毁 / 占领计数
  (function () {
    var t = { id: 'ft', x: 3, y: 9, hp: 900, maxHp: 900, owner: 0, alive: true };
    var ib = { turrets: [t], capturedTurretCount: 1 };
    var state = { board: [], players: [], mode: 'pve', islandBattle: ib, log: [] };
    state.board[9] = []; state.board[9][3] = { id: 'mountain', mech: 'turret' };
    var room = { state: state, players: [], _ssCache: null };
    T.damageFortTurret(room, state, ib, t, 130, '工程兵');
    var afterHit = t.hp === 770 && t.alive === true;
    T.damageFortTurret(room, state, ib, t, 800, '工程兵');
    var afterKill = t.hp === 0 && t.alive === false && t.owner === null &&
                    state.board[9][3].mech === 'turret_broken' && ib.capturedTurretCount === 0;
    report('R3 炮台耐久扣减→归零摧毁→占领数归零', afterHit && afterKill,
      { afterHit: afterHit, afterKill: afterKill });
  })();
  report('R4 炮台机制钩子已导出',
    typeof T.buildFortTurrets === 'function' && typeof T.damageFortTurret === 'function');
} else {
  report('R0 local-server 测试钩子不可用', false, { hasT: !!T });
}

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
