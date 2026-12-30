/* v1.0 专项：Him【不死军团】召唤 AI 控制的真实角色助战
 * 用法: node tools/test_v1_0_him_legion_ai.js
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

/* ===== S. 静态 ===== */
report('S1 召唤实现改为真实 AI 角色（加入 players / 轮转表 / 完整技能模板）',
  ls.includes('isAI: true, isLegionSummon: true, himSummon: true') &&
  ls.includes('state.players.push(unit);') &&
  ls.includes('const charData = createCharacterTemplate(id);') &&
  ls.includes('if (state._turnOrder.indexOf(newIdx) < 0) state._turnOrder.push(newIdx);') &&
  ls.includes('state._turnOrderBaseLen = state._turnOrder.length;') &&
  ls.includes('随机召唤1个AI控制的不死军团成员'),
  {});

report('S2 助战 2 回合生命周期：回合开始扣次 / 回合结束退场 / 阵亡清理',
  ls.includes('nextPlayer.isLegionSummon') &&
  ls.includes('despawnHimLegion(room, state, endingPlayer)') &&
  ls.includes('cleanupDeadLegions(room, state);') &&
  ls.includes('function despawnHimLegion(room, state, unit)') &&
  ls.includes('function cleanupDeadLegions(room, state)'),
  {});

report('S3 不死军团不被手动接管、不计入胜负存活人数',
  /if \(unit && unit\.isLegionSummon\) return false;/.test(ls) &&
  ls.includes('let alivePlayers = state.players.filter(p => p.alive && !p.isLegionSummon);') &&
  (ls.match(/!p\.isLegionSummon/g) || []).length >= 7,
  {});

report('S4 神之意志优先附身不死军团 AI 角色',
  ls.includes("p.isLegionSummon && p.legionOwnerId === him.id") &&
  ls.includes("legion.isLegionSummon ? 'legion' : 'summon'") &&
  ls.includes("hostType !== 'player' ? '其退场时Him将以20%血量复活' : ''"),
  {});

report('S5 不死军团四名候选与技能事件下发',
  /const HIM_LEGION_IDS = \['entity303', 'null_lord', 'dread_lord', 'necro_knight'\];/.test(ls) &&
  ls.includes("event: 'him_legion_spawn'") &&
  ls.includes("event: 'him_legion_despawn'") &&
  ls.includes('legionPlayerId: legion.id'),
  {});

/* ===== U. 运行时 ===== */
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
    id: 'ra_' + Math.random().toString(36).slice(2), mode: 'pve',
    players: [
      { name: '我', characterId: 'him_anim', character: mk('him_anim') },
      { name: '敌', characterId: 'alex', character: mk('alex') },
      { name: '友', characterId: 'steve', character: mk('steve') },
      { name: '远敌', characterId: 'alex', character: mk('alex') },
      { name: '远敌2', characterId: 'alex', character: mk('alex') }
    ],
    ready: {}, spectators: [], pve: { stageId: 't', allyCount: 2 }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1], ally = state.players[2];
  [me, foe, ally, state.players[3], state.players[4]].forEach((p, i) => { p.id = 'p' + i; });
  me.team = 0; ally.team = 0; foe.team = 1; state.players[3].team = 1; state.players[4].team = 1;
  state.board = state.board.map(row => row.map(c => ({ id: 'plain', name: '平原', passable: true, x: c.x, y: c.y })));
  me.position = { x: 2, y: 2 };
  foe.position = { x: 3, y: 2 };
  ally.position = { x: 1, y: 2 };
  state.players[3].position = { x: 7, y: 6 };
  state.players[4].position = { x: 7, y: 7 };
  state.players.forEach(p => {
    p.hp = 500; p.maxHp = 500; p.shield = 0; p.armor = 0; p.effects = [];
    p.pveAllyDodgeRate = 0; p.pveCardDmgDouble = false;
  });
  state.currentPlayerId = me.id; state.currentPlayerIndex = 0;
  state.weather = null; state.started = true;
  return { room, state, me, foe, ally };
}

{
  const c = mkDuel();
  const before = c.state.players.length;
  const unit = T.himSpawnLegion(c.room, c.state, c.me);
  const abilities = unit && unit.character && unit.character.abilities;
  report('U1 召唤结果：真实玩家单位 + 完整技能组 + 进入轮转表',
    !!unit && c.state.players.length === before + 1 &&
    c.state.players.includes(unit) && unit.isAI === true && unit.isLegionSummon === true &&
    unit.legionOwnerId === c.me.id && unit.team === c.me.team &&
    unit.legionTurnsLeft === 2 && T.HIM_LEGION_IDS.includes(unit.legionCharId) &&
    unit.characterId === unit.legionCharId &&
    Array.isArray(abilities) && abilities.length >= 3 && !!unit.character.ultimate &&
    c.state._turnOrder.includes(c.state.players.indexOf(unit)) &&
    c.state._turnOrderBaseLen === c.state._turnOrder.length,
    unit && { id: unit.id, char: unit.legionCharId, ab: abilities && abilities.length, order: c.state._turnOrder });
}

{
  const c = mkDuel();
  const unit = T.himSpawnLegion(c.room, c.state, c.me);
  const idx = c.state.players.indexOf(unit);
  c.state.currentPlayerIndex = idx;
  const ok = T.despawnHimLegion(c.room, c.state, unit);
  report('U2 退场：移除玩家与轮转表并修正当前行动者下标',
    ok && !c.state.players.includes(unit) && !c.state._turnOrder.includes(idx) &&
    c.state._turnOrderBaseLen === c.state._turnOrder.length &&
    c.state.currentPlayerIndex === idx - 1,
    { ok, idx, cur: c.state.currentPlayerIndex, order: c.state._turnOrder });
}

{
  const c = mkDuel();
  const unit = T.himSpawnLegion(c.room, c.state, c.me);
  unit.alive = false;
  const n0 = c.state.players.length;
  T.cleanupDeadLegions(c.room, c.state);
  report('U3 阵亡的不死军团角色会被自动清出战场',
    c.state.players.length === n0 - 1 && !c.state.players.includes(unit),
    { n0, now: c.state.players.length });
}

{
  const c = mkDuel();
  const unit = T.himSpawnLegion(c.room, c.state, c.me);
  const ok = T.himPossessOnDeath(c.room, c.state, c.me);
  report('U4 神之意志优先附身不死军团角色并标记 legion 宿主类型',
    ok && unit.himPossessed && c.state.himRevive && c.state.himRevive.hostType === 'legion' &&
    c.state.himRevive.hostId === unit.id,
    { ok, revive: c.state.himRevive });
}

{
  const c = mkDuel();
  const unit = T.himSpawnLegion(c.room, c.state, c.me);
  let threw = false;
  try {
    c.state.currentPlayerIndex = c.state.players.indexOf(unit);
    c.state.currentPlayerId = unit.id;
    c.state.aiTimedOut = false;
    T.aiTakeTurn(c.room, unit);
  } catch (e) { threw = true; }
  report('U5 不死军团角色可交由完整 AI 回合引擎驱动（无异常）', !threw, {});
}

console.log('\n==== v1.0 不死军团 AI 助战专项 ' + pass + '/' + (pass + fail) + ' PASS ====');
// U5 触发了 AI 回合的 setTimeout 决策链，测试结论已得出，显式结束避免计时器驻留
process.exit(fail ? 1 : 0);
