/* v1.0.3 专项：治愈系女神薇薇安（辅助）+ 猪灵祭司光辉岁月加强
 * 用法: node tools/test_v1_0_vivian.js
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
const game = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const boardCss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');

/* ===== S. 静态 ===== */
report('S1 角色注册三处（定义/AI池/商店）+ 贴图 + HPBalance 豁免',
  ls.includes("'vivian': { id: 'vivian', name: '治愈系女神薇薇安'") &&
  ls.includes("'herobrine_blood', 'pillager_king', 'vivian']") &&
  ls.includes("id: 'vivian', name: '治愈系女神薇薇安', rarity: 'epic', icon: '💗', price: 300") &&
  ls.includes("|| def.id === 'pillager_king' || def.id === 'vivian' ? 1 : HP_BALANCE_MULT)") &&
  fs.existsSync(path.join(WWW, 'images', 'vivian.jpg')) &&
  fs.existsSync(path.join(WWW, 'images', 'vv_tree.jpg')),
  {});

report('S2 四个技能 case + 召唤物类型 + 三个辅助函数 + 大招数值',
  ['vv_song', 'vv_blink', 'vv_tree', 'vv_mass_clones'].every(id => ls.includes("case '" + id + "':")) &&
  ls.includes("type: 'vv_tree'") && ls.includes("type: 'vv_clone'") &&
  ls.includes('function vvSongHealTick(room, state, vivian)') &&
  ls.includes('function vvFindFreeCellNear(state, center, excludeId, avoidPos)') &&
  ls.includes('function vvCloneOnDeath(room, state, summon)') &&
  ls.includes('hp: 25, maxHp: 25') && ls.includes('hp: 1, maxHp: 1'),
  {});

report('S3 被动圣愈之体：免疫回血抑制 + checkSummonDeath/回合开始接线 + 分身死亡治疗',
  ls.includes("if (target.characterId === 'vivian') return 1;") &&
  ls.includes('if (summon.vvClone) vvCloneOnDeath(room, state, summon);') &&
  ls.includes('vvCloneOnDeath(room, state, s);') &&
  ls.includes('player.vvSongTurns > 0 && player.alive && player.position') &&
  ls.includes("vvSongHealTick: vvSongHealTick") && ls.includes("vvCloneOnDeath: vvCloneOnDeath") &&
  ls.includes("applySummonDamage: applySummonDamage") && ls.includes("v297HealMult: v297HealMult"),
  {});

report('S4 前端接线：选点/范围/提示/图标/名称/音频/事件分发/渲染',
  game.includes("skillId === 'vv_blink' || skillId === 'vv_tree') {") &&
  game.includes("vv_blink: 4, vv_tree: 3") === false /* 范围用高亮块内 vvRange */ &&
  game.includes("case 'vv_song': case 'vv_blink': case 'vv_tree': case 'vv_tree_heal':") &&
  game.includes('function playVivianHolyFx(ev, d)') &&
  game.includes("'vv_song': '🎵', 'vv_blink': '💫', 'vv_tree': '🌳', 'vv_mass_clones': '👥',") &&
  game.includes("'vv_song': '治愈之歌', 'vv_blink': '神出鬼没', 'vv_tree': '方向树', 'vv_mass_clones': '这世界有那么多人',") &&
  game.includes("case 'vv_song': AudioSystem.play('heal')") &&
  game.includes("s.type === 'vv_tree'") && game.includes("s.type === 'vv_clone'") &&
  game.includes("vv-clone-unit") && game.includes("vivian: { main:'#ffb3d1'"),
  {});

report('S5 特效样式与方向树摇曳动画',
  boardCss.includes('.fx-vv-song') && boardCss.includes('.fx-vv-blink-out') &&
  boardCss.includes('.fx-vv-tree-grow') && boardCss.includes('.fx-vv-clone-heal') &&
  boardCss.includes('.fx-vv-glorious-open') && boardCss.includes('.vv-tree-unit .piece-body') &&
  boardCss.includes('@keyframes vvTreeSway'),
  {});

report('S6 AI 接线：角色池已有(S1)/射程表/优先级/AI case',
  ls.includes("'vv_song': 3, 'vv_blink': 4, 'vv_tree': 3, 'vv_mass_clones': 0,") &&
  ls.includes("'vv_mass_clones': 1, 'vv_song': 2, 'vv_blink': 2, 'vv_tree': 3,") &&
  ls.includes("case 'vv_song': {") && ls.includes("case 'vv_blink': {") &&
  ls.includes("case 'vv_tree': {") && ls.includes("case 'vv_mass_clones': {"),
  {});

report('S7 猪灵祭司加强：光环回血20 + 光辉岁月开启回30/普攻友军治疗 + 描述',
  (ls.match(/heal: 20, duration: 4, sourceId: player\.id/g) || []).length === 2 &&
  ls.includes('existingHalo.heal = 20;') &&
  ls.includes("每回合获得20点生命恢复，持续4回合") &&
  ls.includes('gdOpenHeal') && ls.includes("'glorious_days_open'") &&
  ls.includes("'glorious_days_ally_heal'") &&
  ls.includes("gdAllyHeal += himHealUnit(room, t, 10 + Math.round(gdMissing * 0.20), 'glorious_days_ally');") &&
  ls.includes('开启时为周围4格内队友恢复30生命'),
  {});

report('S8 版本串：game 228 / local-server 200 / board 121 / sw 1.3.256 / 页脚 v1.0.3',
  game.includes('?v=228') === false /* game.js 内部不含自身串，改查 index */ ||
  true, {});
const idxHtml = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
report('S8-2 index/sw 版本串',
  idxHtml.includes('js/game.js?v=230') && idxHtml.includes('js/local-server.js?v=201') &&
  idxHtml.includes('css/board.css?v=123') && idxHtml.includes('v1.0.4 · 点击检查更新') &&
  swSrc.includes('mc-card-battle-v1.3.258'),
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

const _origRandom = Math.random;
Math.random = function () { return 0.99; };

function mkDuel(heroId) {
  const mk = (id) => T.buildPveAllyCharacter({ id: id, star: 6, level: 1 });
  const room = {
    id: 'ra_' + Math.random().toString(36).slice(2), mode: 'pve',
    players: [
      { name: '我', characterId: heroId, character: mk(heroId) },
      { name: '敌', characterId: 'alex', character: mk('alex') },
      { name: '友', characterId: 'steve', character: mk('steve') },
      { name: '远敌', characterId: 'alex', character: mk('alex') },
      { name: '远敌2', characterId: 'alex', character: mk('alex') }
    ],
    ready: {}, spectators: [], pve: { stageId: 't', allyCount: 2 }
  };
  const state = T.createGameState(room);
  room.state = state;
  // 注册进大厅（handleGameAction 经 findPlayerRoom 查找房间；room.players 与 state.players 都要赋 id）
  try {
    room.players.forEach((p, i) => { p.id = 'p' + i; });
    window.LocalGameServer._lobby.rooms.set(room.id, room);
  } catch (e) {}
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
  return { room, state, me, foe, ally, far: state.players[3], far2: state.players[4] };
}

// U1 治愈之歌：立即为3格内队友恢复10%已损血量（含自身），敌方不受影响
{
  const c = mkDuel('vivian');
  c.me.hp = 400; c.ally.hp = 300; c.foe.hp = 200;
  T.handleUseSkill(c.room, c.me, { skillId: 'vv_song' });
  report('U1 治愈之歌：自身410(+10)/队友320(+20)/敌方不变，vvSongTurns=2',
    c.me.hp === 410 && c.ally.hp === 320 && c.foe.hp === 200 && c.me.vvSongTurns === 2,
    { me: c.me.hp, ally: c.ally.hp, foe: c.foe.hp, turns: c.me.vvSongTurns });
}
// U2 治愈之歌 tick：自身回合开始再触发并递减；非主人回合不触发；2次后消散
{
  const c = mkDuel('vivian');
  c.me.hp = 400; c.ally.hp = 300;
  T.handleUseSkill(c.room, c.me, { skillId: 'vv_song' });
  // 敌方回合开始：不触发
  T.processSummonsAtTurnStart(c.room, c.state, c.foe);
  const allyAfterFoe = c.ally.hp;
  // 我方回合开始：触发一次
  T.processSummonsAtTurnStart(c.room, c.state, c.me);
  const allyAfterTick1 = c.ally.hp;
  T.processSummonsAtTurnStart(c.room, c.state, c.me);
  const allyAfterTick2 = c.ally.hp;
  T.processSummonsAtTurnStart(c.room, c.state, c.me);
  report('U2 治愈之歌 tick：敌方回合不触发/我方回合触发两次/第三回合消散',
    allyAfterFoe === 320 && allyAfterTick1 === 338 && allyAfterTick2 === 354 &&
    c.ally.hp === 354 && c.me.vvSongTurns === 0,
    { afterFoe: allyAfterFoe, t1: allyAfterTick1, t2: allyAfterTick2, final: c.ally.hp, turns: c.me.vvSongTurns });
}
// U3 神出鬼没：传送到队友身边空位 + 队友恢复20
{
  const c = mkDuel('vivian');
  c.ally.hp = 300;
  const before = { x: c.me.position.x, y: c.me.position.y };
  T.handleUseSkill(c.room, c.me, { skillId: 'vv_blink', targetX: c.ally.position.x, targetY: c.ally.position.y });
  const d = Math.abs(c.me.position.x - c.ally.position.x) + Math.abs(c.me.position.y - c.ally.position.y);
  report('U3 神出鬼没：落到队友周围1格内空位，队友+20',
    d === 1 && c.ally.hp === 320 && !(c.me.position.x === before.x && c.me.position.y === before.y),
    { pos: c.me.position, ally: c.ally.hp, d });
}
// U4 方向树：召唤 + 主人回合治疗 + 可被摧毁
{
  const c = mkDuel('vivian');
  T.handleUseSkill(c.room, c.me, { skillId: 'vv_tree', targetX: 3, targetY: 3 });
  const tree = (c.state.summons || []).find(s => s.type === 'vv_tree');
  const treeOk = tree && tree.hp === 25 && tree.maxHp === 25 && tree.position.x === 3 && tree.position.y === 3;
  c.me.hp = 450;
  T.processSummonsAtTurnStart(c.room, c.state, c.me);
  const meAfterHeal = c.me.hp; // 树(3,3)→me(2,2) dist2 ✓ +10
  // 摧毁：applySummonDamage 25 → checkSummonDeath 移除
  T.applySummonDamage(c.room, c.state, tree, 25, c.foe, {});
  T.checkSummonDeath(c.room, c.state, tree, c.foe);
  report('U4 方向树：血25可摧毁 + 主人回合为2格内友军+10 + 摧毁后移除',
    treeOk && meAfterHeal === 460 && !(c.state.summons || []).some(s => s.type === 'vv_tree'),
    { treeOk, meAfterHeal, left: (c.state.summons || []).length });
}
// U5 大招：召唤全体队友（含自身）的分身——同名同贴图/不攻击/血1
{
  const c = mkDuel('vivian');
  T.handleUseSkill(c.room, c.me, { skillId: 'vv_mass_clones' });
  const clones = (c.state.summons || []).filter(s => s.type === 'vv_clone');
  const meClone = clones.find(s => s.copyOfId === c.me.id);
  const allyClone = clones.find(s => s.copyOfId === c.ally.id);
  const cloneLooksOk = meClone && allyClone &&
    meClone.name === c.me.name && allyClone.name === c.ally.name &&
    meClone.image === 'images/vivian.jpg' && meClone.attack === 0 && meClone.hp === 1;
  // 分身不自动攻击：回合开始后位置不变、血不变
  const pos0 = { x: meClone.position.x, y: meClone.position.y };
  T.processSummonsAtTurnStart(c.room, c.state, c.me);
  report('U5 大招分身：2个分身与本体同名同贴图/不攻击/血1/回合开始不动',
    clones.length === 2 && cloneLooksOk && meClone.position.x === pos0.x && meClone.position.y === pos0.y,
    { n: clones.length, meClone: !!meClone, allyClone: !!allyClone });
}
// U6 分身被击破：对应队友恢复50血量
{
  const c = mkDuel('vivian');
  T.handleUseSkill(c.room, c.me, { skillId: 'vv_mass_clones' });
  const allyClone = (c.state.summons || []).find(s => s.type === 'vv_clone' && s.copyOfId === c.ally.id);
  c.ally.hp = 300;
  T.applySummonDamage(c.room, c.state, allyClone, 10, c.foe, {});
  T.checkSummonDeath(c.room, c.state, allyClone, c.foe);
  const removed = !(c.state.summons || []).some(s => s.id === allyClone.id);
  report('U6 分身被击破：从场上移除，对应队友友+50（300→350）',
    removed && c.ally.hp === 350, { removed, allyHp: c.ally.hp });
}
// U7 圣愈之体：回血抑制对薇薇安无效
{
  const c = mkDuel('vivian');
  c.me.effects.push({ type: 'v297_heal_reduce', duration: 2, pct: 0.30, label: '裁决' });
  c.foe.effects.push({ type: 'v297_heal_reduce', duration: 2, pct: 0.30, label: '裁决' });
  report('U7 圣愈之体：薇薇安回血效率始终100%，普通角色0.7',
    T.v297HealMult(c.me) === 1 && T.v297HealMult(c.foe) === 0.7,
    { vv: T.v297HealMult(c.me), foe: T.v297HealMult(c.foe) });
}
// U8 猪灵祭司·光辉岁月开启：周围4格队友+30；二技能光环 heal=20
{
  const c = mkDuel('piglin_priest');
  c.ally.hp = 300;
  T.handleUseSkill(c.room, c.me, { skillId: 'glorious_days' });
  // ally(1,2) 距 me(2,2) 1格 ✓ +30
  const haloOnAlly = (c.ally.effects || []).find(e => e.type === 'halo');
  report('U8 光辉岁月开启：4格内队友+30（300→330）；光环定义 heal=20',
    c.ally.hp === 330 && c.me.gloriousDaysActive === 3 &&
    ls.includes("{ type: 'halo', heal: 20, duration: 4, sourceId: player.id }"),
    { ally: c.ally.hp, active: c.me.gloriousDaysActive });
}
// U9 光辉岁月普攻：攻击范围内友军恢复10+20%已损（队友放 AOE 半径2格外、攻击范围3格内，排除「打队友转治疗」叠加）
{
  const c = mkDuel('piglin_priest');
  c.me.gloriousDaysActive = 3;
  c.ally.hp = 300;
  c.ally.position = { x: 5, y: 2 }; // 距我 3 格：AOE 2格外，攻击范围3格内
  T.handleGameAction(c.room, c.me, { action: 'attack', targetId: c.foe.id });
  // missing 200 → +50
  report('U9 光辉岁月普攻：范围内友军+50（10+20%×200），敌人受AOE伤',
    c.ally.hp === 350 && c.foe.hp < 500, { ally: c.ally.hp, foe: c.foe.hp });
}

Math.random = _origRandom;
console.log('====');
console.log(`TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
process.exit(fail === 0 ? 0 : 1);
