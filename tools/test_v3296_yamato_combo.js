// v32.96 专项测试：阎魔刀衍生招式连招解锁（默认仅斩/挑/刺，连招达成后解锁对应招式）
// 用法: node tools/test_v3296_yamato_combo.js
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

/* ==================== 静态：门控与解锁下发 ==================== */
report('S1 服务端：formAbilitiesForPlayer 按 comboReady 下发衍生技',
  lsSrc.includes('return YAMATO_BASE_ABILITIES.concat(YAMATO_SPECIAL_ABILITIES.filter(a => ready[a.id]));'), {});
report('S2 服务端：衍生技释放前检查 yamatoComboReady',
  /YAMATO_SPECIAL_IDS\.includes\(skillId\)/.test(lsSrc) &&
  lsSrc.includes('player.yamatoComboReady && player.yamatoComboReady[skillId]') &&
  lsSrc.includes('尚未解锁，请先打出对应连招'), {});
report('S3 服务端：普攻移除了次元斩自动爆发（仅保留连招记录）',
  !lsSrc.includes('yr.dimensional_slash && target && target.alive') &&
  lsSrc.includes('yamatoRecordAttack(player);'), {});
report('S4 前端：角标按技能 id 固定映射（动态解锁不错位）',
  gjSrc.includes('const yamatoKeyById = {') && gjSrc.includes('yamatoKeyById[ability.id]'), {});
report('S5 前端：衍生技未解锁前置拦截',
  gjSrc.includes("const YAMATO_DERIVED_LOCAL = ['void_blade', 'samidare', 'phantom_blade', 'dimensional_slash', 'dimensional_slash_max'];") &&
  gjSrc.includes('尚未解锁，请先打出对应连招'), {});
report('S6 连招条件写入技能描述',
  lsSrc.includes('严格连贯') &&
  lsSrc.includes('连续用尽【斩】【挑】【刺】'), {});

/* ==================== 运行时环境 ==================== */
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global; global.self = global;
const _sent = [];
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

function plainBoard(state) {
  for (let y = 0; y < state.board.length; y++)
    for (let x = 0; x < state.board[y].length; x++)
      state.board[y][x] = { id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y };
}
function mkDuel() {
  const mk = (e) => T.buildPveAllyCharacter(e);
  const room = {
    id: 'r96', mode: 'pve',
    players: [
      { name: '我', characterId: 'steve', character: mk({ id: 'steve', star: 6, level: 1,
        wpn: { passive: 'yamato', defId: 'w6_yamato', stats: { atkPct: 0.20 }, suitMatch: false } }) },
      { name: '敌', characterId: 'steve', character: mk({ id: 'steve', star: 3, level: 1 }) }
    ],
    ready: {}, spectators: [], pve: { stageId: 't' }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 'p0'; foe.id = 'p1';
  me.team = 0; foe.team = 1;
  me.isAI = false; foe.isAI = true;
  room.players.forEach((p, i) => { p.id = state.players[i].id; });
  plainBoard(state);
  me.position = { x: 2, y: 2 }; foe.position = { x: 3, y: 2 };
  me.hp = me.maxHp; foe.hp = foe.maxHp;
  me.armor = 0; foe.armor = 0;
  state.currentPlayerIndex = 0; state.currentPlayerId = me.id;
  state.actionUsed = { move: false, attack: false, card: false, charge: false };
  me.skillCooldowns = {};
  me.yamatoUsedThisTurn = {};
  me.yamatoComboReady = {};
  return { room, state, me, foe };
}

/* ---------- U1 默认只有 3 个基础技能 ---------- */
{
  const { me } = mkDuel();
  const ids = T.formAbilitiesForPlayer(me).map(a => a.id);
  report('U1 未连招：技能栏仅斩/挑/刺 3 技能',
    ids.length === 3 && ids.join(',') === 'yamato_slash,yamato_lift,yamato_thrust', { ids });
}

/* ---------- U2 未解锁时释放衍生技被拒（血量不变） ---------- */
{
  const { room, me, foe } = mkDuel();
  const hp0 = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'void_blade', targetId: foe.id });
  report('U2 未连招释放【虚无刀界】被拒（敌人血量不变）', foe.hp === hp0, { hp0, hpNow: foe.hp });
}

/* ---------- U3 连招达成后技能栏出现衍生技 + 可释放 ---------- */
{
  const { room, me, foe } = mkDuel();
  // 虚无刀界连招：移动后 挑→刺
  T.yamatoRecordMove(me);
  T.yamatoRecordCombo(me, 'yamato_lift');
  T.yamatoRecordCombo(me, 'yamato_thrust');
  const ids = T.formAbilitiesForPlayer(me).map(a => a.id);
  report('U3 连招后技能栏出现【虚无刀界】', ids.includes('void_blade'), { ids, ready: me.yamatoComboReady });
  const hp0 = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'void_blade', targetId: foe.id });
  report('U4 连招后【虚无刀界】可释放（敌人掉血）', foe.hp < hp0, { hp0, hpNow: foe.hp });
  report('U5 释放后连招就绪清零', me.yamatoComboReady.void_blade === false, { ready: me.yamatoComboReady });
}

/* ---------- U6 次元斩连招：斩/刺/挑后解锁并可主动释放 ---------- */
{
  const { room, me, foe } = mkDuel();
  T.yamatoRecordCombo(me, 'yamato_slash');
  T.yamatoRecordCombo(me, 'yamato_thrust');
  T.yamatoRecordCombo(me, 'yamato_lift');
  report('U6 一回合用尽斩/刺/挑 → 次元斩解锁', !!me.yamatoComboReady.dimensional_slash, { ready: me.yamatoComboReady });
  const ids = T.formAbilitiesForPlayer(me).map(a => a.id);
  report('U7 技能栏出现【次元斩】', ids.includes('dimensional_slash'), { ids });
  const tp0 = me.techniquePower || 0, hp0 = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'dimensional_slash', targetId: foe.id });
  report('U8 主动释放【次元斩】：敌人掉血且回复技力', foe.hp < hp0 && (me.techniquePower || 0) > tp0,
    { hp0, hpNow: foe.hp, tp0, tpNow: me.techniquePower });
}

/* ---------- U9 普攻不再自动爆发次元斩 ---------- */
{
  const { room, me, foe } = mkDuel();
  T.yamatoRecordCombo(me, 'yamato_slash');
  T.yamatoRecordCombo(me, 'yamato_thrust');
  T.yamatoRecordCombo(me, 'yamato_lift'); // 次元斩已就绪
  report('U9a 次元斩已就绪', !!me.yamatoComboReady.dimensional_slash);
  const hp0 = foe.hp;
  T.handleAttack(room, me, foe); // 普攻
  report('U9b 普攻只记录连招、不自动爆发次元斩（就绪未被消耗）',
    me.yamatoComboReady.dimensional_slash === true, { ready: me.yamatoComboReady, hp0, hpNow: foe.hp });
}

console.log('----');
console.log(`v32.96 TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
