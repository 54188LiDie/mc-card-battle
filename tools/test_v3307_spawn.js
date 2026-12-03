// v33.07 运行时验证：PVE 单人/多人小队时怪物出生点必须在顶排（y<=1），不占用队友底排
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

// 运行时环境
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8'));
const T = window.LocalGameServer._test;

// 构造 room：allyCount 个队友 + enemyCount 个怪物
function mkRoom(allyCount, enemyCount) {
  const players = [];
  for (let i = 0; i < allyCount; i++) {
    players.push({ id: 'ally' + i, name: '队友' + i, isAI: false, character: T.buildPveAllyCharacter({ id: 'steve', star: 4, level: 1 }) });
  }
  for (let i = 0; i < enemyCount; i++) {
    players.push({ id: 70000 + i, name: '怪' + i, isAI: true, character: T.buildPveMonsterCharacter(i === 0 ? 'boss_magma' : 'zombie') });
  }
  return {
    id: 900 + allyCount, mode: 'pve',
    players: players,
    ready: {}, spectators: [],
    pve: { stageId: 't', allyCount: allyCount, enemyCount: enemyCount }
  };
}

[1, 2, 3, 4].forEach(function (allyN) {
  const room = mkRoom(allyN, 8);
  const state = T.createGameState(room);
  const allies = state.players.filter(p => p.team === 0);
  const enemies = state.players.filter(p => p.team === 1);
  const enemyBottom = enemies.filter(p => p.position.y >= 6);
  const allyTop = allies.filter(p => p.position.y <= 1);
  report(`allyCount=${allyN}: 全部 ${enemies.length} 只怪物在顶排(y<=1)`,
    enemies.length === 8 && enemyBottom.length === 0,
    { enemyPos: enemies.map(p => `${p.name}(${p.position.x},${p.position.y})`) });
  report(`allyCount=${allyN}: 队友全部在底排(y>=6)`,
    allies.length === allyN && allyTop.length === 0,
    { allyPos: allies.map(p => `${p.name}(${p.position.x},${p.position.y})`) });
});

console.log('----');
console.log(`TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
