// v33.00 运行时测试：直接调用 createGameState 构造 5v5 房间，验证10人/队伍/站位/自制站位
// 用法: node tools/test_v3300_5v5_runtime.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

// 加载 local-server（模拟浏览器 window）
global.window = global;
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const vm = require('vm');
const src = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
vm.runInThisContext(src, { filename: 'local-server.js' });
const GS = (window.LocalGameServer && window.LocalGameServer._test) || null;
if (!GS || typeof GS.createGameState !== 'function') {
  console.log('FAIL 无法加载 createGameState 测试钩子');
  process.exit(1);
}

function mkPlayer(i, isAI) {
  return {
    id: isAI ? 9000 + i : 'me', name: isAI ? ('AI' + i) : '玩家',
    isAI: !!isAI, character: { id: 'steve', name: '史蒂夫', attack: 3, hp: 45, maxHp: 45 },
    ws: null
  };
}

// 构造 5v5：1真人 + 9 AI
const players = [mkPlayer(0, false)];
for (let i = 1; i <= 9; i++) players.push(mkPlayer(i, true));
const room = {
  id: 1, mode: '5v5', mapId: 'random',
  players, state: null, isAI: true,
  // 自定义站位：team0 前5位指定下方2行
  teamSpawnPos: [{x:0,y:7},{x:2,y:7},{x:4,y:7},{x:6,y:7},{x:3,y:6}]
};
const state = GS.createGameState(room);
const ps = state.players || [];

report('R1 玩家总数=10', ps.length === 10, { got: ps.length });
report('R2 team0 有5人', ps.filter(p => p.team === 0).length === 5, { got: ps.filter(p => p.team === 0).length });
report('R3 team1 有5人', ps.filter(p => p.team === 1).length === 5, { got: ps.filter(p => p.team === 1).length });
report('R4 前5人team0/后5人team1',
  ps.slice(0,5).every(p => p.team === 0) && ps.slice(5).every(p => p.team === 1),
  { teams: ps.map(p => p.team) });
report('R5 全员有合法出生点',
  ps.every(p => p.position && Number.isInteger(p.position.x) && Number.isInteger(p.position.y)),
  { pos: ps.map(p => p.position) });
report('R6 team0 出生在下方(y>=6)',
  ps.filter(p => p.team === 0).every(p => p.position.y >= 6),
  { ys: ps.filter(p => p.team === 0).map(p => p.position.y) });
report('R7 team1 出生在上方(y<=1)',
  ps.filter(p => p.team === 1).every(p => p.position.y <= 1),
  { ys: ps.filter(p => p.team === 1).map(p => p.position.y) });
report('R8 自定义站位生效（首位玩家x=0,y=7）',
  ps[0].position.x === 0 && ps[0].position.y === 7,
  { got: ps[0].position });
report('R9 出生点无重叠',
  (function(){ const set = new Set(ps.map(p => p.position.x+','+p.position.y)); return set.size === ps.length; })(),
  { });
report('R10 state.mode=5v5', state.mode === '5v5', { got: state.mode });

console.log('----');
console.log(`v33.00-5v5-RUNTIME TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
