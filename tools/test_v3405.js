/* v34.05 专项：PVE 卡牌伤害翻倍 + PVE 我方角色 10% 概率闪避攻击
 * 用法: node tools/test_v3405.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');

/* ===== A. 静态断言 ===== */
report('A1 卡牌伤害翻倍在公共倍率函数消费标记',
  /function cardDamageAtkMul\(player\)/.test(ls) &&
  /if \(player && player\.pveCardDmgDouble\) mul \*= 2;/.test(ls));
report('A2 10% 闪避块在 applyDamage 被动闪避段消费标记',
  /\(target\.pveAllyDodgeRate \|\| 0\) > 0/.test(ls) &&
  /Math\.random\(\) < target\.pveAllyDodgeRate/.test(ls) &&
  /dodged: true, pveAllyDodge: true/.test(ls) &&
  /!opts\.noPveAllyDodge && opts\.skillId !== 'dot_tick' && opts\.skillId !== 'burn'/.test(ls));
report('A3 标记仅注入 PVE team0 角色（player 顶层，变身不清除）',
  /pveCardDmgDouble: !!\(isPve && teamOf === 0\)/.test(ls) &&
  /pveAllyDodgeRate: \(isPve && teamOf === 0\) \? 0\.10 : 0/.test(ls));

/* ===== B. 运行时环境 ===== */
const store = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem(k, v) { store[k] = String(v); },
  removeItem(k) { delete store[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer._test;

function mkDuel(charId) {
  const entry = { id: charId, star: 6, potential: 0, level: 1 };
  const mk = () => T.buildPveAllyCharacter(entry);
  const room = {
    id: 'r05', mode: 'pve',
    players: [
      { name: '我', characterId: charId, character: mk() },
      { name: '敌', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, level: 1 }) }
    ],
    ready: {}, spectators: [], pve: { stageId: 't', allyCount: 1 }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 'p0'; foe.id = 'p1';   // 必须不同 id，否则 isSameTeam 因 id===id 判为同队
  state.board = state.board.map(row => row.map(c => ({ id: 'plain', name: '平原', passable: true, x: c.x, y: c.y })));
  me.position = { x: 1, y: 1 }; foe.position = { x: 2, y: 1 };
  foe.hp = 500; foe.maxHp = 500; foe.shield = 0; foe.armor = 0; foe.effects = [];
  me.hp = 500; me.maxHp = 500; me.shield = 0; me.armor = 0; me.effects = [];
  return { room, state, me, foe };
}

/* B1: createGameState 标记注入（team0 有、team1 无） */
{
  const c = mkDuel('steve');
  report('B1 PVE team0 角色带 pveCardDmgDouble/pveAllyDodgeRate=0.10，team1 怪物无',
    c.me.pveCardDmgDouble === true &&
    Math.abs(c.me.pveAllyDodgeRate - 0.10) < 1e-9 &&
    !c.foe.pveCardDmgDouble && (c.foe.pveAllyDodgeRate || 0) === 0,
    { meDouble: c.me.pveCardDmgDouble, meDodge: c.me.pveAllyDodgeRate,
      foeDouble: c.foe.pveCardDmgDouble, foeDodge: c.foe.pveAllyDodgeRate });
}

/* B2: 卡牌伤害翻倍 — 同一角色有/无标记的 scaleCardDamage 对比 */
{
  const c = mkDuel('steve');
  const base = 20;
  const withMark = T.scaleCardDamage(base, c.me);                 // 带标记 → 翻倍
  const savedMark = c.me.pveCardDmgDouble;
  c.me.pveCardDmgDouble = false;
  const noMark = T.scaleCardDamage(base, c.me);                   // 无标记 → 原值
  c.me.pveCardDmgDouble = savedMark;
  report('B2 卡牌伤害翻倍：有标记=无标记×2（20→40）',
    noMark === 20 && withMark === 40,
    { noMark, withMark });
}

/* B3: 怪物(team1)卡牌伤害不翻倍 — 移除标记后 scaleCardDamage 走原值 */
{
  const c = mkDuel('steve');
  const foeCardDmg = T.scaleCardDamage(20, c.foe);
  report('B3 PVE 怪物无标记卡牌伤害不翻倍（20）',
    foeCardDmg === 20, { foeCardDmg });
}

/* B4: 10% 闪避触发（Math.random 锁定在闪避区间）— 我方角色被怪物攻击 */
{
  const c = mkDuel('steve');
  const origRandom = Math.random;
  Math.random = () => 0.05;  // < 0.10 触发闪避
  const before = c.me.hp;
  let r;
  try {
    r = T.applyDamage(c.me, 20, c.state, c.foe, { room: c.room, noSkillCrit: true });
  } finally { Math.random = origRandom; }
  const dealt = before - c.me.hp;
  report('B4 PVE 我方角色 10% 闪避触发：伤害归零，dodged=true',
    dealt === 0 && r && r.dodged === true && r.pveAllyDodge === true,
    { dealt, dodged: r && r.dodged, pveAllyDodge: r && r.pveAllyDodge });
}

/* B5: 10% 闪避未触发（Math.random 锁定在非闪避区间） */
{
  const c = mkDuel('steve');
  const origRandom = Math.random;
  Math.random = () => 0.99;  // > 0.10 不闪避
  const before = c.me.hp;
  let r;
  try {
    r = T.applyDamage(c.me, 20, c.state, c.foe, { room: c.room, noSkillCrit: true });
  } finally { Math.random = origRandom; }
  const dealt = before - c.me.hp;
  report('B5 闪避判定未命中：伤害正常结算',
    dealt > 0 && !(r && r.dodged), { dealt, dodged: r && r.dodged });
}

/* B6: 怪物(team1)不受闪避 — 即使 Math.random 在闪避区间 */
{
  const c = mkDuel('steve');
  const origRandom = Math.random;
  Math.random = () => 0.05;
  const before = c.foe.hp;
  let r;
  try {
    r = T.applyDamage(c.foe, 20, c.state, c.me, { room: c.room, noSkillCrit: true });
  } finally { Math.random = origRandom; }
  const dealt = before - c.foe.hp;
  report('B6 怪物无标记不受 10% 闪避：伤害正常结算',
    dealt > 0 && !(r && r.dodged), { dealt, dodged: r && r.dodged });
}

/* B7: DOT/燃烧不吃闪避 */
{
  const c = mkDuel('steve');
  const origRandom = Math.random;
  Math.random = () => 0.05;
  const before = c.me.hp;
  let r;
  try {
    r = T.applyDamage(c.me, 20, c.state, c.foe, { room: c.room, skillId: 'dot_tick', noSkillCrit: true });
  } finally { Math.random = origRandom; }
  const dealt = before - c.me.hp;
  report('B7 DOT 伤害不吃 10% 闪避',
    dealt > 0 && !(r && r.dodged), { dealt, dodged: r && r.dodged });
}

/* B8: 友伤不吃闪避（attacker 与 target 同队） */
{
  const c = mkDuel('steve');
  const ally = c.me;                       // team0
  const attacker = T.buildPveAllyCharacter({ id: 'alex', star: 3, level: 1 });
  attacker.id = 'ally1'; attacker.team = ally.team; attacker.position = { x: 3, y: 1 };
  c.state.players.push(attacker);
  const origRandom = Math.random;
  Math.random = () => 0.05;
  const before = ally.hp;
  let r;
  try {
    r = T.applyDamage(ally, 20, c.state, attacker, { room: c.room, noSkillCrit: true });
  } finally { Math.random = origRandom; }
  const dealt = before - ally.hp;
  // 同队伤害被"全模式无友伤"规则归零；关键是闪避块未触发（不会标记 pveAllyDodge）
  report('B8 同队友伤不吃 10% 闪避（无友伤归零，闪避标记未触发）',
    !(r && r.pveAllyDodge) && !(r && r.dodged), { dealt, dodged: r && r.dodged, pveAllyDodge: r && r.pveAllyDodge });
}

/* B9: noPveAllyDodge 钩子可关闭闪避 */
{
  const c = mkDuel('steve');
  const origRandom = Math.random;
  Math.random = () => 0.05;
  const before = c.me.hp;
  let r;
  try {
    r = T.applyDamage(c.me, 20, c.state, c.foe, { room: c.room, noPveAllyDodge: true, noSkillCrit: true });
  } finally { Math.random = origRandom; }
  const dealt = before - c.me.hp;
  report('B9 noPveAllyDodge 钩子关闭闪避：伤害正常结算',
    dealt > 0 && !(r && r.dodged), { dealt, dodged: r && r.dodged });
}

console.log('\n==== RESULT ' + pass + '/' + (pass + fail) + ' PASS, ' + fail + ' FAIL ====');
if (fail > 0) process.exitCode = 1;
