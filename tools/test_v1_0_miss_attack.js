/**
 * test_v1_0_miss_attack.js —— v1.0.2 修复专项：技能/卡牌伤害被 MISS/格挡/弹反闪避后，
 * 不应错误消耗普攻行动（亡灵之刃命中 MISS 系角色后普攻按钮置灰 bug）。
 * 用法: node tools/test_v1_0_miss_attack.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const WWW = path.join(__dirname, '..', 'mobile-app', 'www');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

// ===== S1 静态：resolveSansMissSuccess 带 source 门控 =====
report('S1 resolveSansMissSuccess 增加 source 参数', /function resolveSansMissSuccess\(room, state, player, attackerId, source\)/.test(ls));
report('S2 普攻来源才消耗 attack', /if \(!source \|\| source === 'attack'\) state\.actionUsed\.attack = true;/.test(ls));
report('S3 AI MISS 透传 opts.source', /resolveSansMissSuccess\(room, state, target, attacker \? attacker\.id : null, opts && opts\.source\)/.test(ls));
report('S4 真人 MISS 响应透传 pd.source', /resolveSansMissSuccess\(room, state, player, pd\.attackerId, pd\.source\)/.test(ls));
report('S5 技能/卡牌伤害 source 标注保留', /source: opts\.skillId \|\| opts\.cardId \|\| 'skill'/.test(ls));
report('S6 版本串已 bump（sw 1.3.258 / local-server v200）',
  fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8').includes('mc-card-battle-v1.3.258') &&
  fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').includes('js/local-server.js?v=201'));

// ===== 运行时用例 =====
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer._test;
const ERRLOG = [];
let rng = 0.99;
const _origRandom = Math.random;
Math.random = function () { return rng; };

function mkDuel(foeCharId) {
  const mk = (id) => T.buildPveAllyCharacter({ id: id, star: 6, level: 1 });
  const room = {
    id: 'rp_' + Math.random().toString(36).slice(2), mode: 'pve',
    players: [
      { name: '死灵', characterId: 'necro_knight', character: mk('necro_knight') },
      { name: '敌', characterId: foeCharId || 'alex', character: mk(foeCharId || 'alex') }
    ],
    ready: {}, spectators: [], pve: { stageId: 't', allyCount: 1 }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 'p0'; foe.id = 'p1';
  const ws = { readyState: 1, send: function () {}, onmessage: function (ev) { try { const m = JSON.parse(ev.data); if (m.type === 'error') ERRLOG.push(m.data && m.data.message); } catch (e) {} } };
  room.players[0].id = 'p0'; room.players[1].id = 'p1';
  room.players[0].ws = ws; room.players[1].ws = ws;
  me.team = 0; foe.team = 1;
  state.board = state.board.map(row => row.map(c => ({ id: 'plain', name: '平原', passable: true, x: c.x, y: c.y })));
  me.position = { x: 2, y: 2 };
  foe.position = { x: 5, y: 2 };
  [me, foe].forEach(p => { p.alive = true; p.hp = 500; p.maxHp = 500; p.shield = 0; p.armor = 0; p.effects = []; p.pveAllyDodgeRate = 0; p.__noSkillCrit = true; p.damageAmp = 0; p.skillDamageMult = 1; p.pveAtkMul = 1; });
  me.skillCooldowns = {};
  state.currentPlayerId = me.id; state.currentPlayerIndex = 0;
  state.weather = null;
  state.actionUsed = { move: false, attack: false, card: false, charge: false };
  window.LocalGameServer._lobby.rooms.set(room.id, room);
  me.ws = ws; foe.ws = ws;
  return { room, state, me, foe, ws };
}
async function wait(ms) { return new Promise(r => setTimeout(r, ms || 60)); }

async function main() {
  // U1 技能伤害（亡灵之刃）被 AI MISS 闪避 → attack 仍 false
  {
    const c = mkDuel('sans');
    c.foe.isAI = true;
    rng = 0.01; // < 0.45 → AI MISS 成功
    T.handleUseSkill(c.room, c.me, { skillId: 'nk_death_blade', targetX: 5, targetY: 2 });
    await wait();
    report('U1 技能伤害被AI MISS闪避 → attack 仍为 false', c.state.actionUsed.attack === false, { AU: c.state.actionUsed });
    rng = 0.99;
  }
  // U2 普攻被 AI MISS 闪避 → attack 被消耗（原行为保留）
  {
    const c = mkDuel('sans');
    c.foe.isAI = true;
    c.foe.position = { x: 3, y: 2 };
    rng = 0.01;
    T.handleGameAction(c.ws, c.me, { action: 'attack', targetId: c.foe.id });
    await wait();
    report('U2 普攻被AI MISS闪避 → attack 被消耗（原行为）', c.state.actionUsed.attack === true, { AU: c.state.actionUsed });
    rng = 0.99;
  }
  // U3 技能命中未触发 MISS → 正常结算、attack 仍 false
  {
    const c = mkDuel('sans');
    c.foe.isAI = true;
    rng = 0.99;
    const hpBefore = c.foe.hp;
    T.handleUseSkill(c.room, c.me, { skillId: 'nk_death_blade', targetX: 5, targetY: 2 });
    await wait();
    report('U3 技能命中未MISS → attack 仍 false 且伤害生效', c.state.actionUsed.attack === false && c.foe.hp < hpBefore, { AU: c.state.actionUsed, foeHp: c.foe.hp });
  }
  // U4 技能伤害被真人格挡（handleSansMissResponse）→ attack 仍 false
  {
    const c = mkDuel('lidie1');
    c.foe.isAI = false;
    rng = 0.99;
    T.handleUseSkill(c.room, c.me, { skillId: 'nk_death_blade', targetX: 5, targetY: 2 });
    await wait();
    if (c.state.pendingSansMiss) {
      T.handleSansMissResponse(c.ws, c.foe, { ok: true });
      await wait();
    }
    report('U4 真人格挡/MISS技能伤害 → attack 仍 false', c.state.actionUsed.attack === false, { AU: c.state.actionUsed });
  }
  // U5 普攻被真人 MISS → attack 被消耗（原行为保留）
  {
    const c = mkDuel('sans');
    c.foe.isAI = false;
    c.foe.position = { x: 3, y: 2 };
    rng = 0.99;
    T.handleGameAction(c.ws, c.me, { action: 'attack', targetId: c.foe.id });
    await wait();
    if (c.state.pendingSansMiss) {
      T.handleSansMissResponse(c.ws, c.foe, { ok: true });
      await wait();
      report('U5 普攻被真人MISS → attack 被消耗（原行为）', c.state.actionUsed.attack === true, { AU: c.state.actionUsed });
    } else {
      report('U5 普攻被真人MISS → attack 被消耗（原行为）', c.state.actionUsed.attack === true, { note: '窗口未挂起则普攻直接结算也应消耗' });
    }
  }
  // U6 放完亡灵之刃（无 MISS）→ 普攻与移动都可用
  {
    const c = mkDuel('alex');
    c.foe.isAI = true;
    c.foe.position = { x: 3, y: 2 };
    rng = 0.99;
    T.handleUseSkill(c.room, c.me, { skillId: 'nk_death_blade', targetX: 3, targetY: 2 });
    await wait();
    ERRLOG.length = 0;
    T.handleGameAction(c.ws, c.me, { action: 'attack', targetId: c.foe.id });
    await wait();
    const atkOk = c.foe.hp < 500;
    ERRLOG.length = 0;
    T.handleGameAction(c.ws, c.me, { action: 'move', target: { x: 2, y: 3 } });
    await wait();
    const moved = c.me.position.x === 2 && c.me.position.y === 3;
    report('U6 放完亡灵之刃 → move/attack 都可用', moved && atkOk, { moved, atkOk, err: ERRLOG.slice(0, 2) });
  }
  Math.random = _origRandom;
  const total = pass + fail;
  console.log('\n================ ' + pass + '/' + total + ' ================');
  process.exit(fail === 0 ? 0 : 1);
}
main().catch(e => { console.error('FATAL', e); Math.random = _origRandom; process.exit(1); });
