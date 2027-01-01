/* v34.13 专项测试：死亡弹反双垂直发射点激光 / 恐惧之眼任意伤害叠层（含状态效果）
 * 用法: node tools/test_v3413.js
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
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

/* ===================== A. 静态断言 ===================== */
report('A1 死亡弹反：从垂直于目标方向的两个地块发射2发13灼热激光',
  /function dreadRayCells\(board, origin, target, extendDir\)/.test(ls) &&
  /var perpX = -stepY, perpY = stepX;/.test(ls) &&
  /parrier\.position\.x \+ perpX, y: parrier\.position\.y \+ perpY/.test(ls) &&
  /parrier\.position\.x - perpX, y: parrier\.position\.y - perpY/.test(ls) &&
  /origins\.forEach\(function \(origin, shot\)/.test(ls) &&
  /applyDamage\(t, 13, state, parrier, \{/.test(ls) &&
  /event: 'dread_laser', playerId: parrier\.id, shot: shot,\s*from: origin/.test(ls) &&
  /var a = l2CellCenterClamped\(d\.from\) \|\| pieceCenterInLayer\(d\.playerId\)/.test(gm));

report('A2 恐惧之眼：任意伤害叠层（含状态效果/地形，自动定位凝视者）',
  /var gazer = \(attacker && attacker\.characterId === 'dread_lord'\) \? attacker : null;/.test(ls) &&
  /p\.characterId === 'dread_lord' && p\.dreadFearTarget/.test(ls) &&
  /if \(!opts\.noDreadFear\) dreadAddFear\(_dlRoom, state, target, attacker\);/.test(ls) &&
  /var _fearRoom = room \|\| findPlayerRoom\(p\.id\);\s*dreadAddFear\(_fearRoom, state, p, dotSrc \|\| null\);/.test(ls) &&
  /var _terrainFearRoom = room \|\| findPlayerRoom\(player\.id\);\s*dreadAddFear\(_terrainFearRoom, state, player, null\);/.test(ls));

report('A3 版本串 bump v34.17（历史断言随版本前移）',
  /js\/local-server\.js\?v=18[7-9]|js\/local-server\.js\?v=1[89][0-9]|js\/local-server\.js\?v=2[0-9][0-9]/.test(html) &&
  /js\/game\.js\?v=20[89]|js\/game\.js\?v=2[1-9][0-9]/.test(html) &&
  /mc-card-battle-v1\.3\.(2[2-9]|3[0-9])/.test(sw) &&
  /v34\.1[7-9] · 点击检查更新|v34\.[2-9][0-9] · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /versionCode 341[7-9]|versionCode 34[2-9][0-9]|versionCode (10[0-9])/.test(fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8')));

/* ===================== B. 运行时环境 ===================== */
const store = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem(k, v) { store[k] = String(v); },
  removeItem(k) { delete store[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer._test;

function mkDuel() {
  const mk = (id) => T.buildPveAllyCharacter({ id: id, star: 6, level: 1 });
  const room = {
    id: 'r13_' + Math.random().toString(36).slice(2), mode: 'pve',
    players: [
      { name: '恐惧魔王', characterId: 'dread_lord', character: mk('dread_lord') },
      { name: '敌', characterId: 'alex', character: mk('alex') },
      { name: '身后', characterId: 'alex', character: mk('alex') },
      { name: '友军', characterId: 'alex', character: mk('alex') }
    ],
    ready: {}, spectators: [], pve: { stageId: 't', allyCount: 1 }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1], behind = state.players[2], ally = state.players[3];
  me.id = 'p0'; foe.id = 'p1'; behind.id = 'p2'; ally.id = 'p3';
  state.board = state.board.map(row => row.map(c => ({ id: 'plain', name: '平原', passable: true, x: c.x, y: c.y })));
  me.position = { x: 1, y: 1 }; foe.position = { x: 3, y: 1 }; behind.position = { x: 6, y: 1 }; ally.position = { x: 4, y: 1 };
  [me, foe, behind, ally].forEach(function (p) {
    p.hp = 500; p.maxHp = 500; p.shield = 0; p.armor = 0; p.effects = [];
    p.pveAllyDodgeRate = 0; p.pveCardDmgDouble = false; p.__noSkillCrit = true;
    p.damageAmp = 0; p.skillDamageMult = 1; p.pveAtkMul = 1; p.fireResist = false;
    p.skillCooldowns = {};
  });
  state.currentPlayerId = me.id;
  return { room: room, state: state, me: me, foe: foe, behind: behind, ally: ally };
}

report('B0 测试钩子可用', !!(T && T.dreadRayCells && T.dreadParryCounter && T.dreadAddFear &&
  T.resolveSansMissSuccess && T.applyDamage && T.handleEndTurn && T.handleUseSkill));

/* B1 两条垂直发射点射线：均经过攻击者并沿路径延伸 */
{
  const c = mkDuel();
  const r1 = T.dreadRayCells(c.state.board, { x: 1, y: 0 }, c.foe.position, { x: 1, y: 0 });
  const r2 = T.dreadRayCells(c.state.board, { x: 1, y: 2 }, c.foe.position, { x: 1, y: 0 });
  const contains = (arr, p) => arr.some(q => q.x === p.x && q.y === p.y);
  report('B1 两侧发射点射线经过攻击者并贯穿身后地块',
    r1.length > 3 && r2.length > 3 &&
    contains(r1, c.foe.position) && contains(r2, c.foe.position) &&
    contains(r1, c.behind.position) && contains(r2, c.behind.position),
    { r1, r2 });
}

/* B2 弹反成功：攻击者受两次13灼热，激光路径上所有敌人受击，友军不受伤 */
{
  const c = mkDuel();
  // 友军与恐惧魔王同队（PVE team0）；攻击者/身后为敌方
  c.ally.team = c.me.team;
  const hpF = c.foe.hp, hpB = c.behind.hp, hpA = c.ally.hp;
  T.resolveSansMissSuccess(c.room, c.state, c.me, c.foe.id);
  const log = (c.state.log || []).map(x => (typeof x === 'string' ? x : (x.message || ''))).join(' | ');
  report('B2 弹反双发13灼热命中攻击者与路径敌人，不伤友军',
    hpF - c.foe.hp === 26 && hpB - c.behind.hp === 26 && c.ally.hp === hpA &&
    /从两侧垂直地块/.test(log),
    { foeDmg: hpF - c.foe.hp, behindDmg: hpB - c.behind.hp, allyDmg: hpA - c.ally.hp });
}

/* B3 凝视期间：非恐惧魔王来源伤害也叠恐惧 */
{
  const c = mkDuel();
  T.handleUseSkill(c.room, c.me, { skillId: 'dread_eye', targetId: c.foe.id });
  c.behind.team = 2; // 独立敌对阵营，模拟非恐惧魔王来源的真实伤害
  T.applyDamage(c.foe, 5, c.state, c.behind, { room: c.room, noSkillCrit: true });
  report('B3 非恐惧魔王攻击者造成伤害同样叠1层恐惧',
    c.foe.dreadFearStacks === 1 && c.me.dreadFearStacks === 1,
    { foe: c.foe.dreadFearStacks, me: c.me.dreadFearStacks });
}

/* B4 凝视期间：无攻击者来源伤害（烟雾/无主直扣）也叠恐惧 */
{
  const c = mkDuel();
  T.handleUseSkill(c.room, c.me, { skillId: 'dread_eye', targetId: c.foe.id });
  T.applyDamage(c.foe, 5, c.state, null, { room: c.room, noSkillCrit: true });
  report('B4 无攻击者来源伤害同样叠1层恐惧',
    c.foe.dreadFearStacks === 1, { stacks: c.foe.dreadFearStacks });
}

/* B5 状态效果伤害（燃烧/中毒/持续伤害）叠恐惧，5层触发地狱且不误判主战场死亡 */
{
  const c = mkDuel();
  T.handleUseSkill(c.room, c.me, { skillId: 'dread_eye', targetId: c.foe.id });
  c.foe.hp = 5;
  c.foe.effects.push(
    { type: 'burn', damage: 1, duration: 1, srcId: c.behind.id },
    { type: 'poison', damage: 1, duration: 1, srcId: c.behind.id },
    { type: 'dot', damage: 1, duration: 1, srcId: c.behind.id },
    { type: 'burn', damage: 1, duration: 1, srcId: c.behind.id },
    { type: 'poison', damage: 1, duration: 1, srcId: c.behind.id }
  );
  T.handleEndTurn(c.room, c.foe);
  report('B5 燃烧/中毒/持续伤害各叠1层恐惧，满5层入地狱且不在主战场判死',
    !!(c.state.hellDuel && c.state.hellDuel.active) &&
    c.state.hellDuel.board.length === 6 &&
    c.foe.alive !== false &&
    c.foe.dreadFearStacks === 0,
    { hell: !!(c.state.hellDuel && c.state.hellDuel.active), foeAlive: c.foe.alive,
      foeHp: c.foe.hp, stacks: c.foe.dreadFearStacks });
}

/* B6 地形燃烧伤害同样叠恐惧 */
{
  const c = mkDuel();
  T.handleUseSkill(c.room, c.me, { skillId: 'dread_eye', targetId: c.foe.id });
  c.state.board[1][3] = { id: 'lava', name: '岩浆', passable: true, effect: { type: 'burn', damage: 2 }, x: 3, y: 1 };
  c.foe.position = { x: 4, y: 1 };
  T.handleMove(c.room, c.foe, { target: { x: 3, y: 1 } });
  report('B6 走入岩浆地形受伤叠加恐惧层数',
    c.foe.dreadFearStacks === 1, { stacks: c.foe.dreadFearStacks, pos: c.foe.position });
}

console.log('\n===== v34.13 专项：' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
