// v33.12 专项验证：
// 1) 燃烧/持续伤害致命时击杀归属施加者(srcId)，而非当前回合行动者
// 2) 燃烧伤害随施加者攻击力成长（武器/星级/锻造 attack + 等级倍率 pveAtkMul + 力量药水）
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

// ---------- 静态源码断言 ----------
const serverSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
report('S1 新增 dotSourceOf 施加者解析函数', /function dotSourceOf\(state, effect\)/.test(serverSrc));
report('S2 新增 dotAttackMultiplier 攻击加成函数', /function dotAttackMultiplier\(source\)/.test(serverSrc));
report('S3 攻击加成含 pveAtkMul 等级倍率', /source\.pveAtkMul.*mul \*= source\.pveAtkMul/.test(serverSrc));
report('S4 攻击加成含力量药水 potionAtkBuff', /source\.potionAtkBuff.*mul \*= \(source\.potionAtkBuff\.mult \|\| 2\.5\)/.test(serverSrc));
report('S5 攻击加成含攻击力超基准线性项', /atk > DOT_ATK_BASE.*mul \*= \(1 \+ \(atk - DOT_ATK_BASE\) \* DOT_ATK_FACTOR\)/.test(serverSrc));
report('S6 DoT tick 使用 dotSourceOf 解析施加者', /const dotSrc = dotSourceOf\(state, e\)/.test(serverSrc));
report('S7 DoT tick 使用 dotAttackMultiplier 加成伤害', /const atkMul = dotAttackMultiplier\(dotSrc\)/.test(serverSrc));
report('S8 击杀归属：致命时优先 dotKiller(施加者)', /const dotKiller = dotSrc \|\| state\.players\[state\.currentPlayerIndex\]/.test(serverSrc));
report('S9 checkDeath 传入 dotKiller', /checkDeath\(room, state, p, dotKiller\)/.test(serverSrc));
report('S10 测试钩子导出新函数', /dotAttackMultiplier: dotAttackMultiplier/.test(serverSrc) && /dotSourceOf: dotSourceOf/.test(serverSrc));

// ---------- 运行时环境 ----------
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
// 固定随机数，避免 flake
let _seed = 20261122;
Math.random = () => { _seed |= 0; _seed = (_seed + 0x6D2B79F5) | 0; let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
eval(serverSrc);
const T = window.LocalGameServer._test;

// ---------- 运行时：dotAttackMultiplier 攻击加成 ----------
report('R1 基准攻击(5)无加成 → ×1', T.dotAttackMultiplier({ attack: 5 }) === 1,
  T.dotAttackMultiplier({ attack: 5 }));
report('R2 攻击15 → ×2（超出10点 ×0.1）', Math.abs(T.dotAttackMultiplier({ attack: 15 }) - 2) < 1e-9,
  T.dotAttackMultiplier({ attack: 15 }));
report('R3 攻击25 → ×3', Math.abs(T.dotAttackMultiplier({ attack: 25 }) - 3) < 1e-9,
  T.dotAttackMultiplier({ attack: 25 }));
report('R4 等级倍率 pveAtkMul=2 生效', Math.abs(T.dotAttackMultiplier({ attack: 5, pveAtkMul: 2 }) - 2) < 1e-9,
  T.dotAttackMultiplier({ attack: 5, pveAtkMul: 2 }));
report('R5 攻击加成与等级倍率相乘', Math.abs(T.dotAttackMultiplier({ attack: 15, pveAtkMul: 2 }) - 4) < 1e-9,
  T.dotAttackMultiplier({ attack: 15, pveAtkMul: 2 }));
report('R6 力量药水 mult=2.5 生效', Math.abs(T.dotAttackMultiplier({ attack: 5, potionAtkBuff: { turns: 1, mult: 2.5 } }) - 2.5) < 1e-9,
  T.dotAttackMultiplier({ attack: 5, potionAtkBuff: { turns: 1, mult: 2.5 } }));
report('R7 力量药水过期(turns=0)不生效', T.dotAttackMultiplier({ attack: 5, potionAtkBuff: { turns: 0, mult: 2.5 } }) === 1,
  T.dotAttackMultiplier({ attack: 5, potionAtkBuff: { turns: 0, mult: 2.5 } }));
report('R8 三者叠加：攻击15×等级2×药水2.5 = ×10', Math.abs(T.dotAttackMultiplier({ attack: 15, pveAtkMul: 2, potionAtkBuff: { turns: 2, mult: 2.5 } }) - 10) < 1e-9,
  T.dotAttackMultiplier({ attack: 15, pveAtkMul: 2, potionAtkBuff: { turns: 2, mult: 2.5 } }));
report('R9 无来源 → ×1', T.dotAttackMultiplier(null) === 1 && T.dotAttackMultiplier(undefined) === 1);

// ---------- 运行时：dotSourceOf 施加者解析 ----------
const fakeState = { players: [{ id: 'p1', name: '玩家' }, { id: 'p2', name: '队友' }] };
report('R10 srcId 匹配到施加者', T.dotSourceOf(fakeState, { srcId: 'p1' }).name === '玩家');
report('R11 srcId 数字与字符串兼容', T.dotSourceOf({ players: [{ id: 88, name: 'N' }] }, { srcId: '88' }).name === 'N');
report('R12 无 srcId → null（地形火）', T.dotSourceOf(fakeState, {}) === null);
report('R13 srcId 不存在 → null', T.dotSourceOf(fakeState, { srcId: 'ghost' }) === null);

// ---------- 运行时端到端：燃烧致命击杀归属施加者 ----------
// 构造 PVE room：两名玩家 A/B + 一只低血怪物
function mkRoom() {
  const players = [
    { id: 'allyA', name: '附加燃烧者A', isAI: false, character: T.buildPveAllyCharacter({ id: 'steve', star: 4, level: 1 }) },
    { id: 'allyB', name: '当前行动者B', isAI: false, character: T.buildPveAllyCharacter({ id: 'alex', star: 4, level: 1 }) },
    { id: 90001, name: '低血怪物', isAI: true, character: T.buildPveMonsterCharacter('zombie') }
  ];
  return {
    id: 9012, mode: 'pve', players, ready: {}, spectators: [],
    pve: { stageId: 't', allyCount: 2, enemyCount: 1 }
  };
}
const room = mkRoom();
const state = T.createGameState(room);
room.state = state;
const A = state.players.find(p => p.id === 'allyA');
const B = state.players.find(p => p.id === 'allyB');
const mob = state.players.find(p => p.isAI);
const aKills0 = A.kills, bKills0 = B.kills;

// 让当前回合行动者是 B（不是施加者 A），验证击杀不会记给 B
state.currentPlayerIndex = state.players.indexOf(B);
// 给怪物挂一个致命燃烧，srcId 指向 A
mob.hp = 1;
mob.alive = true;
mob.effects = [{ type: 'burn', damage: 999, duration: 2, srcId: A.id }];
// v33.95：PVE 下持续效果只在被作用者自己的回合结算（每大回合只减1次）。
// 因此燃烧必须在怪物自己的回合结束时结算——把 currentPlayerIndex 指向怪物并让怪物 endTurn，
// 仍验证击杀归属给施加者 A（dotSourceOf 用 srcId），而非当前行动者。
state.currentPlayerIndex = state.players.indexOf(mob);
T.handleEndTurn(room, mob);

report('E1 燃烧致命后怪物死亡', mob.alive === false, { hp: mob.hp, alive: mob.alive });
report('E2 击杀记给施加者A（kills+1）', A.kills === aKills0 + 1, { before: aKills0, after: A.kills });
report('E3 击杀不记给当前行动者B', B.kills === bKills0, { before: bKills0, after: B.kills });

console.log('----');
console.log(`TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
