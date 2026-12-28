/* v33.95 专项：PVE 所有怪物回合合并算 1 个小回合
 * 需求：pve 中持续性技能的持续时间每大回合只减少 1 次，不随场上怪物数量重复递减；
 *       PVP 行为保持不变（每个单位回合结束都遍历全员递减）。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');

/* ===== 静态接线 ===== */
report('S1 PVE 专属 effect 目标门控落地',
  ls.includes("var _v94EffectTargets = (room && room.mode === 'pve')") &&
  ls.includes('? state.players.filter(function (q) { return q === player; })') &&
  ls.includes(': state.players;'));
report('S2 门控只作用于 PVE，PVP 走原全员遍历',
  ls.includes("room && room.mode === 'pve'") &&
  ls.includes('if (!_v94EffectTargets.length) _v94EffectTargets = state.players;'));
report('S3 门控位于持续效果处理之前',
  ls.indexOf('var _v94EffectTargets') < ls.indexOf('// 处理持续效果') &&
  ls.indexOf('// 处理持续效果') < ls.indexOf('_v94EffectTargets.forEach(p => {'));

/* ===== 运行时 ===== */
// 隔离计时器：handleEndTurn 内部会 setTimeout 排下一回合计时，no-op 掉避免进程挂起
const realSetTimeout = global.setTimeout;
global.setTimeout = function () { return 0; };
global.clearTimeout = function () {};
global.window = global; global.self = global;
global.localStorage = { getItem: () => null, setItem: () => {}, remove: () => {} };
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer && window.LocalGameServer._test;

const def = T.CHARACTER_DEFINITIONS.alex;
function mk(id, team, isAI) {
  return {
    id: id, name: id, characterId: 'alex', character: def, alive: true,
    hp: 40, maxHp: 40, armor: 0, attack: 3, team: team, isAI: !!isAI,
    skillCooldowns: {}, effects: [], position: { x: 1, y: 1 },
    damageDealt: 0, level: 1, hand: [], deck: [], discardPile: [], gold: 0,
    ws: { send() {} }
  };
}
function build(mode) {
  const p = mk('me', 0, false), m1 = mk('m1', 1, true), m2 = mk('m2', 1, true), m3 = mk('m3', 1, true);
  const board = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ passable: true })));
  const st = {
    started: true, mode: mode, board, players: [p, m1, m2, m3], summons: [], log: [],
    turn: 1, turnProgress: 1, currentPlayerIndex: 0, currentPlayerId: 'me',
    actionUsed: {}, pendingSansMiss: null
  };
  const room = { id: 'r', mode: mode, players: [p, m1, m2, m3], state: st, spectators: [] };
  // 每个单位挂一个 duration=4 的纯计时效果（vulnerable 非 time_stop，走标准 duration--）
  [p, m1, m2, m3].forEach(u => u.effects.push({ type: 'vulnerable', ampPct: 0.1, duration: 4, label: '测试易伤' }));
  return { room, st, units: [p, m1, m2, m3] };
}
function durOf(u) { const e = u.effects.find(x => x.label === '测试易伤'); return e ? e.duration : 0; }

/* --- ①PVE：一整大回合（4单位各 endTurn）后每个效果只减 1 --- */
{
  const { room, st, units } = build('pve');
  for (let i = 0; i < 4; i++) {
    st.currentPlayerIndex = i; st.currentPlayerId = units[i].id;
    T.handleEndTurn(room, units[i]);
  }
  const ds = units.map(durOf);
  report('R1 PVE 一整轮持续效果只减1（4→3）', ds.every(d => d === 3), { durations: ds });
}
/* --- ②PVE：连续 3 大回合后 duration 4→1（每大回合减1，共3次）--- */
{
  const { room, st, units } = build('pve');
  for (let round = 0; round < 3; round++) {
    for (let i = 0; i < 4; i++) {
      st.currentPlayerIndex = i; st.currentPlayerId = units[i].id;
      T.handleEndTurn(room, units[i]);
    }
  }
  const ds = units.map(durOf);
  report('R2 PVE 连续3大回合 duration 4→1', ds.every(d => d === 1), { durations: ds });
}
/* --- ③PVP：一整轮后每个效果被减 4 次（原行为，归零消失）--- */
{
  const { room, st, units } = build('rank');
  for (let i = 0; i < 4; i++) {
    st.currentPlayerIndex = i; st.currentPlayerId = units[i].id;
    T.handleEndTurn(room, units[i]);
  }
  const ds = units.map(durOf);
  report('R3 PVP 一整轮每效果减4次（4→0）', ds.every(d => d === 0), { durations: ds });
}

global.setTimeout = realSetTimeout;
console.log('\n===== v33.95 PVE回合专项: ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
