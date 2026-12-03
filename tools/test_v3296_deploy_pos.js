// v32.96 专项测试：自定义开局站位（下方2行限制 / 服务端校验 / 覆盖玩家本人 / 联机按id关联）
// 用法: node tools/test_v3296_deploy_pos.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

/* ==================== 静态 ==================== */
report('S1 服务端：下方2行校验 y < deployRows - 2',
  lsSrc.includes('if (y < deployRows - 2) return null;') && lsSrc.includes('normalizeSpawnPos'), {});
report('S2 服务端：AI/PVE/BOSS room 携带 spawnPos',
  (lsSrc.match(/spawnPos: data\.spawnPos \|\| null/g) || []).length >= 3, {});
report('S3 服务端：联机按 playerId 关联 playerSpawnPos',
  lsSrc.includes('room.playerSpawnPos = psp') && lsSrc.includes('room.playerSpawnPos = pspF') &&
  lsSrc.includes('if (room.playerSpawnPos && room.playerSpawnPos[p.id]) return room.playerSpawnPos[p.id];'), {});
// v33.44 排位赛：队列项新增 queueType，spawnPos 仍随队列项携带
report('S4 服务端：队列项携带 spawnPos + queueType',
  /spawnPos: data\.spawnPos \|\| null, queueType \}\);/.test(lsSrc), {});
report('S5 前端：部署面板仅 y>=6 可选',
  gjSrc.includes('var can = y >= 6;') && gjSrc.includes('window.selectDeployCell'), {});
report('S6 前端：三条发送链路带 spawnPos',
  (gjSrc.match(/spawnPos: State\.deployPos \|\| null/g) || []).length >= 3, {});
report('S7 HTML：部署入口 + 面板',
  htmlSrc.includes('id="deploy-modal"') && htmlSrc.includes('id="deploy-grid"') &&
  htmlSrc.includes('id="deploy-entry-btn"'), {});
report('S8 PVE：队伍页站位入口', pveSrc.includes('openDeployPanel()'), {});

/* ==================== 运行时 ==================== */
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
(function () {
  let s = 20261101 >>> 0;
  Math.random = function () {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
eval(lsSrc);
eval(fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8'));
const T = window.LocalGameServer._test;

function mkRoom(opts) {
  opts = opts || {};
  const mk = (e) => T.buildPveAllyCharacter(e);
  const room = {
    id: 'rD', mode: opts.mode || '1v1', mapId: 'random',
    players: [
      { id: 'pMe', name: '我', character: mk({ id: 'steve', star: 3, level: 1 }), isAI: false },
      { id: 'pAi', name: '敌', character: mk({ id: 'alex', star: 3, level: 1 }), isAI: true }
    ],
    ready: {}, spectators: []
  };
  if (opts.spawnPos) room.spawnPos = opts.spawnPos;
  if (opts.playerSpawnPos) room.playerSpawnPos = opts.playerSpawnPos;
  // 注入全平原棋盘，覆盖地形随机性，让站位断言确定
  const board = [];
  for (let y = 0; y < 8; y++) {
    const row = [];
    for (let x = 0; x < 8; x++) row.push({ id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y });
    board.push(row);
  }
  room.board = board;
  return room;
}

/* ---------- U1 合法站位（下方2行）生效 ---------- */
{
  const room = mkRoom({ spawnPos: { x: 5, y: 7 } });
  const state = T.createGameState(room);
  const me = state.players.find(p => p.id === 'pMe');
  report('U1 合法站位 (5,7) 生效', me.position.x === 5 && me.position.y === 7, { pos: me.position });
}
/* ---------- U2 y=6 也可 ---------- */
{
  const room = mkRoom({ spawnPos: { x: 4, y: 6 } });
  const state = T.createGameState(room);
  const me = state.players.find(p => p.id === 'pMe');
  report('U2 合法站位 (4,6) 生效', me.position.x === 4 && me.position.y === 6, { pos: me.position });
}
/* ---------- U3 上方区域被拒 → 回退默认 (0,7) ---------- */
{
  const room = mkRoom({ spawnPos: { x: 3, y: 2 } });
  const state = T.createGameState(room);
  const me = state.players.find(p => p.id === 'pMe');
  report('U3 上方站位 (3,2) 被拒，回退默认底行', me.position.y === 7, { pos: me.position });
}
/* ---------- U4 越界被拒 ---------- */
{
  const room = mkRoom({ spawnPos: { x: 99, y: 7 } });
  const state = T.createGameState(room);
  const me = state.players.find(p => p.id === 'pMe');
  report('U4 越界站位被拒，回退默认', me.position.x === 0 && me.position.y === 7, { pos: me.position });
}
/* ---------- U5 非法类型被拒 ---------- */
{
  const room = mkRoom({ spawnPos: { x: '5', y: 7 } });
  const state = T.createGameState(room);
  const me = state.players.find(p => p.id === 'pMe');
  report('U5 非整数坐标被拒，回退默认', me.position.x === 0 && me.position.y === 7, { pos: me.position });
}
/* ---------- U6 联机按 playerId 关联（非首位玩家也能生效） ---------- */
{
  const room = mkRoom({ playerSpawnPos: { pMe: { x: 6, y: 6 } } });
  const state = T.createGameState(room);
  const me = state.players.find(p => p.id === 'pMe');
  const ai = state.players.find(p => p.id === 'pAi');
  report('U6 联机 playerSpawnPos 按 id 覆盖本人', me.position.x === 6 && me.position.y === 6, { pos: me.position });
  report('U7 敌方位置未被玩家站位影响', ai.position.x === 7 && ai.position.y === 0, { pos: ai.position });
}
/* ---------- U8 不可通行地形被拒 ---------- */
{
  const room = mkRoom({ spawnPos: { x: 2, y: 7 } });
  room.board[7][2] = { ...room.board[7][2], id: 'mountain', passable: false };
  const state = T.createGameState(room);
  const me = state.players.find(p => p.id === 'pMe');
  report('U8 不可通行地形被拒，回退默认底行', me.position.x === 0 && me.position.y === 7, { pos: me.position });
}

console.log('----');
console.log(`v32.96 DEPLOY TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
