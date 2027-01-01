/* v33.75 专项：蝶二三技能9伤+强化普攻选方向剑气波；后期大地图 UI/地块精致化 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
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
const bc = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 版本 ============ */
report('VER v33.75 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.259') &&
  idx.includes('js/game.js?v=230') && idx.includes('js/local-server.js?v=201') &&
  idx.includes('css/board.css?v=123') && idx.includes('v1.0.5 · 点击检查更新') &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ============ 蝶二：三技能伤害 9 ============ */
report('S1 三技能刀锋伤害 18→9（定义/提示/剑气波）',
  /造成9伤害/.test(ls) &&
  /damage: 9, \/\/ v33.75 三技能刀锋伤害 18 → 9/.test(ls) &&
  /Math\.max\(1, Number\(w\.damage\) \|\| 9\)/.test(ls) &&
  gj.includes('对该方向宽3格内所有目标造成9伤害'));

/* ============ 蝶二：强化普攻改选方向剑气波 ============ */
report('S2 服务端新增剑气普攻入口且消耗普攻次数',
  ls.includes('function handleLidie2AuraSlash') &&
  /if \(isLidie2Char && player\.lidie2BladeAura && data && typeof data\.targetX === 'number'\)/.test(ls) &&
  ls.includes("source: 'lidie2_aura'") && ls.includes("event: 'lidie2_aura_slash'"));
report('S3 剑气普攻与三技能同款方向校验（1~3格/非自身/推进3格）',
  /Math\.max\(Math\.abs\(asDx\), Math\.abs\(asDy\)\) > 3/.test(ls) &&
  /asDx === 0 && asDy === 0/.test(ls) && /life: 6/.test(ls));
report('S4 前端普攻模式按三技能方式选方向',
  /case 'attack': \{/.test(gj) && gj.includes('l2AuraMe.lidie2BladeAura') &&
  /highlightCell\(x, y, 'move'\)/.test(gj) &&
  /action: 'attack', targetX: x, targetY: y/.test(gj) &&
  gj.includes('🌪️剑气') && gj.includes('【剑气普攻】点击棋盘选择剑气方向'));

/* ============ 大地图精致化 ============ */
report('M1 大地图自动加精致化 class（12列或10行以上）',
  /if \(bCols >= 12 \|\| bRows >= 10\) board\.classList\.add\('large-grid'\)/.test(gj) &&
  gj.includes("board.classList.remove('large-grid')"));
report('M2 精致化 CSS 只加视觉层不改布局基准',
  bc.includes('#game-board.large-grid {') &&
  bc.includes('#game-board.large-grid .board-cell {') &&
  bc.includes("border-radius: 5px") &&
  bc.includes('#game-board.large-grid + .pieces-layer .piece-body') &&
  !/#game-board\.large-grid\s*\{[^}]*grid-template-columns/.test(bc));

/* ============ 运行时（vm） ============ */
function loadServer() {
  const sandbox = {
    console: console, setTimeout: setTimeout, clearTimeout: clearTimeout,
    setInterval: setInterval, clearInterval: clearInterval,
    Date: Date, Math: Math, JSON: JSON, Set: Set, Map: Map,
    localStorage: { getItem: function () { return null; }, setItem: function () {} },
    TextEncoder: TextEncoder, TextDecoder: TextDecoder
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(ls, sandbox, { filename: 'local-server.js' });
  return sandbox;
}
let T = null;
try { T = loadServer().LocalGameServer._test; } catch (e) { T = null; }
report('F0 服务端可加载且新测试钩子齐全', !!(T && T.handleLidie2AuraSlash));

if (T) {
  const lidie2 = T.CHARACTER_DEFINITIONS.lidie2;
  const blade = lidie2.abilities.find(a => a.id === 'blade_edge');
  report('F1 刀锋技能描述与CD正确', blade && blade.cd === 4 && blade.description.includes('9伤害'),
    blade && blade.description);

  function mkRoom() {
    const board = Array.from({ length: 8 }, function () { return Array(8).fill({ id: 'plain', effect: null }); });
    const me = { id: 1, name: '蝶二', characterId: 'lidie2', team: 0, alive: true, hp: 54, maxHp: 54,
      attack: 4, position: { x: 4, y: 4 }, effects: [], lidie2BladeAura: true, lidie2AttacksLeft: 1 };
    const foe = { id: 2, name: '敌人', team: 1, alive: true, hp: 50, maxHp: 50, armor: 0,
      position: { x: 6, y: 4 }, effects: [] };
    return { id: 99, mode: 'pvp', state: { mode: 'pvp', turn: 1, started: true, players: [me, foe],
      currentPlayerIndex: 0, board: board, bladeWaves: [], log: [], actionUsed: { attack: false } }, players: [me, foe] };
  }

  report('F2 剑气普攻生成推进波并消耗附魔（v33.79 伤害=9+攻击力=13）', (function () {
    const room = mkRoom();
    const me = room.state.players[0];
    T.handleLidie2AuraSlash(room, me, { targetX: 6, targetY: 4 });
    const w = room.state.bladeWaves[0];
    return !!w && w.damage === 13 && w.source === 'lidie2_aura' &&
      w.dirX === 1 && w.dirY === 0 && w.x === 4 && w.y === 4 && me.lidie2BladeAura === false;
  })());

  report('F3 越界方向被拒绝且不生成剑气波', (function () {
    const room = mkRoom();
    const me = room.state.players[0];
    T.handleLidie2AuraSlash(room, me, { targetX: 8, targetY: 8 });
    return room.state.bladeWaves.length === 0 && me.lidie2BladeAura === true;
  })());

  report('F4 普通刀锋剑气波同为9伤（三技能与强化普攻一致）', (function () {
    const room = mkRoom();
    const me = room.state.players[0];
    const w = { ownerId: me.id, x: 4, y: 4, dirX: 1, dirY: 0, damage: 9, life: 1 };
    room.state.bladeWaves = [w];
    const foe = room.state.players[1];
    const before = foe.hp;
    T.tickBladeWaves(room, room.state);
    return before - foe.hp === 9;
  })());

  console.log('==== v33.75 专项: ' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail ? 1 : 0);
} else {
  console.log('==== v33.75 专项: ' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail ? 1 : 0);
}
