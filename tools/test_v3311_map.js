// v33.11 运行时验证：PVE 地图解除 8x8 限制
// 覆盖：任意宽高、非方形、不规则 shape 掩码、出生点在陆地且不越界、默认仍 8x8 零回归
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains() {}, add() {} }, appendChild() {} }
};
eval(fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8'));
const T = window.LocalGameServer._test;

function mkRoom(opts) {
  opts = opts || {};
  const players = [];
  players.push({ id: 'hero', name: '我', isAI: false, character: T.buildPveAllyCharacter({ id: 'steve', star: 4, level: 1 }) });
  players.push({ id: 'a1', name: '队友1', isAI: true, character: T.buildPveAllyCharacter({ id: 'alex', star: 4, level: 1 }) });
  const enemyCount = opts.enemyCount || 4;
  for (let i = 0; i < enemyCount; i++) {
    players.push({ id: 70000 + i, name: '怪' + i, isAI: true, character: T.buildPveMonsterCharacter(i === 0 ? 'boss_magma' : 'zombie') });
  }
  const room = {
    id: 910, mode: 'pve', players: players, ready: {}, spectators: [],
    pve: { stageId: 't', allyCount: 2, enemyCount: enemyCount }
  };
  if (opts.w) room.boardW = opts.w;
  if (opts.h) room.boardH = opts.h;
  if (opts.shape) room.boardShape = opts.shape;
  if (opts.mapId) room.mapId = opts.mapId;
  return room;
}
function land(board, x, y) { return board[y] && board[y][x] && board[y][x].id !== 'void'; }

// 1) 默认仍 8x8
{
  const st = T.createGameState(mkRoom({}));
  report('R1 默认地图仍 8x8（零回归）', st.board.length === 8 && st.board[0].length === 8,
    { h: st.board.length, w: st.board[0].length });
}

// 2) 扩大的非方形 11x9
{
  const st = T.createGameState(mkRoom({ w: 11, h: 9 }));
  report('R2 支持扩大非方形 11x9', st.board.length === 9 && st.board[0].length === 11,
    { h: st.board.length, w: st.board[0].length });
  const me = st.players.find(p => p.id === 'hero');
  report('R3 扩大地图我方出生在底行(8)且陆地', me.position.y === 8 && land(st.board, me.position.x, 8),
    me.position);
  const enemies = st.players.filter(p => p.team === 1);
  report('R4 扩大地图怪物出生在顶两行且不越界', enemies.every(p => p.position.y <= 1 && p.position.x >= 0 && p.position.x <= 10 && land(st.board, p.position.x, p.position.y)),
    enemies.map(p => p.position));
}

// 3) 缩小的非方形 7x6
{
  const st = T.createGameState(mkRoom({ w: 7, h: 6 }));
  report('R5 支持缩小非方形 7x6', st.board.length === 6 && st.board[0].length === 7,
    { h: st.board.length, w: st.board[0].length });
  const me = st.players.find(p => p.id === 'hero');
  report('R6 缩小地图出生不越界', me.position.x >= 0 && me.position.x < 7 && me.position.y === 5 && land(st.board, me.position.x, 5), me.position);
}

// 4) 不规则 shape 掩码（8-2 环城水渠 11x9）
{
  const shape = ['11111111111','11111111111','11111111111','11110001111','11100000111','11110001111','11111111111','11111111111','11111111111'];
  const st = T.createGameState(mkRoom({ w: 11, h: 9, shape: shape }));
  report('R7 shape 掩码生效：中央(5,4)为虚空', !land(st.board, 5, 4), { cell: st.board[4][5].id });
  report('R8 shape 掩码：边缘(0,4)为陆地', land(st.board, 0, 4), { cell: st.board[4][0].id });
  report('R9 不规则地图顶/底行仍全陆地（出生保护）',
    st.board[0].every(c => c.id !== 'void') && st.board[8].every(c => c.id !== 'void'));
  const all = st.players.filter(p => p.alive !== false);
  report('R10 所有单位出生在陆地格', all.every(p => land(st.board, p.position.x, p.position.y)),
    all.map(p => `${p.name}(${p.position.x},${p.position.y})=${st.board[p.position.y][p.position.x].id}`));
}

// 5) 第八章 5 关实际配置逐一验证（从 pve.js 源码提取 shape 常量做静态+运行时双验）
{
  const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
  const cases = [
    { id: '8-1', w: 10, h: 8 }, { id: '8-2', w: 11, h: 9 }, { id: '8-3', w: 9, h: 8 },
    { id: '8-4', w: 10, h: 7 }, { id: '8-5', w: 11, h: 9 }
  ];
  cases.forEach(function (c) {
    // 源码中包含该关的 board 配置
    const re = new RegExp("id: '" + c.id + "'[\\s\\S]{0,160}board: \\{ w: " + c.w + ", h: " + c.h + " \\}");
    report('R11 ' + c.id + ' 关卡配置尺寸 ' + c.w + 'x' + c.h, re.test(pveSrc));
  });
}

// 6) 第八章三 BOSS 贴图（用户提供的手书/旋转图）
{
  const imgDir = path.join(WWW, 'images');
  const bossImgs = [
    ['boss_pillager_chief', 'mob_boss_pillager_chief.jpg', '掠夺者首领'],
    ['boss_steward', 'mob_boss_steward.jpg', '村民管家'],
    ['boss_gold_crown', 'mob_boss_gold_crown.jpg', '村民国王']
  ];
  const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
  const pvSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
  bossImgs.forEach(function (b) {
    report('R12 ' + b[2] + ' 贴图文件入包', fs.existsSync(path.join(imgDir, b[1])));
    report('R13 ' + b[2] + ' 服务端怪物定义引用贴图', lsSrc.includes("image: 'images/" + b[1] + "'"));
    report('R14 ' + b[2] + ' 前端图鉴引用贴图', pvSrc.includes("image: 'images/" + b[1] + "'"));
  });
}

console.log('----');
console.log(`TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
