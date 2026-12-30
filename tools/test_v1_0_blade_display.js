/* v1.0 专项：死灵骑士亡灵之刃地图显示 + 一技能范围 3 格
 * 用法: node tools/test_v1_0_blade_display.js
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

const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');

/* ===== S. 静态：地图显示数据链路 ===== */
report('S1 服务端广播含 undeadBlades（开局与状态快照）',
  (ls.match(/undeadBlades: room\.state\.undeadBlades \|\| \{\}/g) || []).length >= 1 &&
  ls.includes('undeadBlades: state.undeadBlades || {},'),
  {});

report('S2 前端开局快照接收 + 增量快照接收 undeadBlades',
  gm.includes('undeadBlades: data.undeadBlades || {}') &&
  gm.includes('if (d.undeadBlades !== undefined) State.game.undeadBlades = d.undeadBlades;'),
  {});

report('S3 增量渲染触发与事件驱动键均已接入',
  gm.includes('d.undeadBlades !== undefined) && State.cellSize') &&
  /groundTraps: 1, undeadBlades: 1/.test(gm),
  {});

report('S4 renderGroundTraps 合并亡灵之刃并渲染独立图标',
  gm.includes("Object.keys(State.game.undeadBlades || {}).forEach(bk =>") &&
  gm.includes("traps[bk] = { kind: 'undead_blade'") &&
  gm.includes("ground-trap-undead-blade") &&
  gm.includes("🗡️") &&
  bcss.includes('.ground-trap-undead-blade') &&
  bcss.includes('@keyframes necroBladePulse') &&
  bcss.includes('div[id^="trap-"]'),
  {});

/* ===== S. 静态：3 格范围 ===== */
report('S5 服务端技能描述 / 判定 / 错误提示改 3 格',
  ls.includes("description: '向3格内地块投出亡灵之刃") &&
  /if \(nbDist < 1 \|\| nbDist > 3\)/.test(ls) &&
  ls.includes("message: '亡灵之刃只能投向3格内地块'") &&
  ls.includes("message: '请选择3格内的投刃地块'"),
  {});

report('S6 AI 射程表 / AI 决策 / 前端提示 / 高亮 / 自动索敌均 3 格',
  ls.includes("'nk_death_blade': 3, 'nk_phantom_charge': 3") &&
  /nearestDist >= 1 && nearestDist <= 3/.test(ls) &&
  gm.includes('点击周围3格内地块投刃') &&
  gm.includes('点击周围3格内地块：投刃标记') &&
  gm.includes("skillId === 'nk_death_blade' ? 3 :") &&
  gm.includes('nk_death_blade: 3, him_thunder_fall: 1'),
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
    id: 'rb_' + Math.random().toString(36).slice(2), mode: 'pve',
    players: [
      { name: '我', characterId: 'necro_knight', character: mk('necro_knight') },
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
  foe.position = { x: 5, y: 2 };       // 距 3
  ally.position = { x: 1, y: 2 };
  state.players[3].position = { x: 7, y: 6 };
  state.players[4].position = { x: 7, y: 7 };
  state.players.forEach(p => {
    p.hp = 500; p.maxHp = 500; p.shield = 0; p.armor = 0; p.effects = [];
    p.pveAllyDodgeRate = 0; p.pveCardDmgDouble = false; p.__noSkillCrit = true;
    p.damageAmp = 0; p.skillDamageMult = 1; p.pveAtkMul = 1;
  });
  me.skillCooldowns = {};
  state.currentPlayerId = me.id; state.currentPlayerIndex = 0;
  state.weather = null;
  state.actionUsed = { move: false, attack: false, card: false, charge: false };
  return { room, state, me, foe, ally };
}

{
  const c = mkDuel();
  const hp0 = c.foe.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'nk_death_blade', targetX: 5, targetY: 2 });
  const b = c.state.undeadBlades['5,2'];
  report('U1 距 3 投刃命中：造成 7 伤、地块标记含 ownerId/坐标、CD2',
    hp0 - c.foe.hp === 7 && !!b && b.ownerId === c.me.id && b.x === 5 && b.y === 2 &&
    c.me.skillCooldowns.nk_death_blade === 2,
    { dmg: hp0 - c.foe.hp, b, cd: c.me.skillCooldowns.nk_death_blade });
}

{
  const c = mkDuel();
  const hp0 = c.foe.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'nk_death_blade', targetX: 6, targetY: 2 });
  report('U2 距 4 投刃被拒：无伤、无标记、不进 CD',
    hp0 === c.foe.hp && !(c.state.undeadBlades || {})['6,2'] &&
    !c.me.skillCooldowns.nk_death_blade,
    { dmg: hp0 - c.foe.hp, blades: Object.keys(c.state.undeadBlades || {}), cd: c.me.skillCooldowns.nk_death_blade });
}

{
  const c = mkDuel();
  T.nkPlaceBlade(c.room, c.state, c.me, 4, 2, 7, 0);
  // 复现前端 renderGroundTraps 的合并逻辑
  const traps = Object.assign({}, c.state.groundTraps || {});
  Object.keys(c.state.undeadBlades || {}).forEach(bk => {
    if (!traps[bk]) {
      const bp = bk.split(',').map(Number);
      traps[bk] = { kind: 'undead_blade', x: bp[0], y: bp[1], ownerId: c.state.undeadBlades[bk].ownerId };
    }
  });
  report('U3 前端合并逻辑可在地图上生成可见的 undead_blade 陷阱格',
    !!traps['4,2'] && traps['4,2'].kind === 'undead_blade' &&
    traps['4,2'].x === 4 && traps['4,2'].y === 2 && traps['4,2'].ownerId === c.me.id,
    traps['4,2']);
}

console.log('\n==== v1.0 亡灵之刃显示 + 3格范围专项 ' + pass + '/' + (pass + fail) + ' PASS ====');
if (fail) process.exit(1);
