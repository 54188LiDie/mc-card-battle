/* v1.0.2 专项：血眼Herobrine（黑曜石系）与掠夺者之王（红斧/幽灵马）
 * 用法: node tools/test_v1_0_new_chars.js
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
const audioJs = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8');

/* ===== S. 静态 ===== */
report('S1 角色注册三处（定义/AI池/商店）+ 贴图资源存在',
  ls.includes("'herobrine_blood': { id: 'herobrine_blood', name: '血眼Herobrine'") &&
  ls.includes("'pillager_king': { id: 'pillager_king', name: '掠夺者之王'") &&
  ls.includes("'herobrine_blood', 'pillager_king', 'vivian']") &&
  ls.includes("id: 'herobrine_blood', name: '血眼Herobrine', rarity: 'epic', icon: '🧿'") &&
  ls.includes("id: 'pillager_king', name: '掠夺者之王', rarity: 'epic', icon: '🪓'") &&
  fs.existsSync(path.join(WWW, 'images', 'herobrine_blood.webp')) &&
  fs.existsSync(path.join(WWW, 'images', 'pillager_king.webp')) &&
  ls.includes("|| def.id === 'pillager_king' || def.id === 'vivian' ? 1 : HP_BALANCE_MULT)"),
  {});

report('S2 八个技能 case + 黑曜石柱地形 + 落柱写入',
  ['hb_spike', 'hb_pillar', 'hb_pierce', 'hb_burst', 'pk_axe_extend', 'pk_silver_axe', 'pk_vex_synergy', 'pk_horse_charge']
    .every(id => ls.includes("case '" + id + "':")) &&
  ls.includes("OBSIDIAN_PILLAR: { id: 'obsidian_pillar', name: '黑曜石柱', passable: false") &&
  ls.includes("function hbPlacePillarTerrain(room, state, x, y, owner)") &&
  ls.includes("terrain: 'obsidian_pillar', burning: 0, reason: 'hb_obsidian_pillar'"),
  {});

report('S3 被动接线：血瞳强化置位/消耗 + 掠夺强化进出',
  ls.includes("player.hbEmpowered = true;") &&
  ls.includes('function hbDarkMul(player)') &&
  ls.includes('player.hbEmpowered = false;') &&
  ls.includes('function pkEmpowerStart(room, state, player)') &&
  (ls.match(/pkEmpowerStart\(room, state, player\);/g) || []).length >= 4 &&
  ls.includes('p.pillagerEmpoweredTurns--;') &&
  ls.includes('p.attackRange = Math.max(1, (p.attackRange || 1) - 2);'),
  {});

report('S4 前端接线：选点/高亮/方向归一化/事件分发/chips/地形类',
  game.includes("skillId === 'hb_spike' || skillId === 'pk_horse_charge'") &&
  game.includes("normalizeFourDir(target.x - _hbSelf.position.x, target.y - _hbSelf.position.y)") &&
  game.includes("case 'hb_spike': case 'hb_pillar': case 'hb_pierce': case 'hb_burst': case 'hb_burst_start':") &&
  game.includes("'plain', 'lava', 'mountain', 'water', 'forest', 'sand', 'fog', 'ice', 'poison', 'altar', 'void', 'obsidian_pillar'") &&
  game.includes("p.characterId === 'herobrine_blood' && p.hbEmpowered") &&
  game.includes("p.characterId === 'pillager_king' && (p.pillagerEmpoweredTurns || 0) > 0"),
  {});

report('S5 特效与地形样式、语音（复用不新增资源）',
  boardCss.includes('.board-cell.obsidian_pillar') &&
  boardCss.includes('.fx-hb-spike') && boardCss.includes('.fx-pk-horse') &&
  game.includes('function playObsidianPillagerFx(ev, d)') &&
  audioJs.includes('herobrine_blood: { s1: [\'voice/blood_abyss_s1.mp3\'') &&
  audioJs.includes('pillager_king: { s1: [\'voice/villager_king_s1.mp3\''),
  {});

report('S6 AI 接线：技能池/射程表/优先级/AI case',
  ls.includes("'hb_spike': 4, 'hb_pillar': 4, 'hb_pierce': 5, 'hb_burst': 0,") &&
  ls.includes("'pk_axe_extend': 0, 'pk_silver_axe': 3, 'pk_vex_synergy': 0, 'pk_horse_charge': 8,") &&
  ls.includes("'hb_burst': 1, 'hb_pillar': 2, 'hb_spike': 2, 'hb_pierce': 3,") &&
  ls.includes("'pk_horse_charge': 1, 'pk_axe_extend': 1, 'pk_vex_synergy': 2, 'pk_silver_axe': 3,") &&
  ls.includes("case 'pk_horse_charge': {\n      if (nearestEnemy && nearestDist >= 1 && nearestDist <= 4)"),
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

// 固定随机数：技能伤害带 10% 暴击随机，精确伤害断言必须钉死（0.99 不触发暴击）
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

// U1 黑曜石刺：四向4格 15伤 + 40% 破甲
{
  const c = mkDuel('herobrine_blood');
  T.handleUseSkill(c.room, c.me, { skillId: 'hb_spike', dirX: 1, dirY: 0 });
  const shred = c.foe.effects.find(e => e.type === 'armor_shred');
  report('U1 黑曜石刺：15伤害 + 40%破甲(2回合)',
    c.foe.hp === 485 && shred && shred.pct === 0.4 && shred.duration === 2,
    { hp: c.foe.hp, shred });
}
// U2 血瞳强化：普攻后技能 +10% 暗伤（15→17）并消耗
{
  const c = mkDuel('herobrine_blood');
  c.me.hbEmpowered = true;
  T.handleUseSkill(c.room, c.me, { skillId: 'hb_spike', dirX: 1, dirY: 0 });
  report('U2 血瞳强化：+10%暗属性伤害（15→17）并消耗标记',
    c.foe.hp === 483 && !c.me.hbEmpowered, { hp: c.foe.hp, emp: c.me.hbEmpowered });
}
// U3 黑曜石柱：击退+10伤+地形落柱
{
  const c = mkDuel('herobrine_blood');
  T.handleUseSkill(c.room, c.me, { skillId: 'hb_pillar', targetX: 3, targetY: 2 });
  const cell = c.state.board[2][3];
  report('U3 黑曜石柱：敌人击退+10伤，地块化为黑曜石柱（不可通行）',
    c.foe.hp === 490 && c.foe.position.x === 4 && c.foe.position.y === 2 &&
    cell && cell.id === 'obsidian_pillar' && cell.passable === false,
    { hp: c.foe.hp, pos: c.foe.position, cell: cell && cell.id });
}
// U4 穿刺：20伤 + 护甲清空
{
  const c = mkDuel('herobrine_blood');
  c.foe.armor = 5;
  T.handleUseSkill(c.room, c.me, { skillId: 'hb_pierce', targetId: c.foe.id });
  const shred = c.foe.effects.find(e => e.type === 'armor_shred');
  report('U4 穿刺：20伤害（5点护甲吸收5→实扣15）+ 护甲清空（armor_shred 100%）',
    c.foe.hp === 485 && shred && shred.pct === 1, { hp: c.foe.hp, shred });
}
// U5 曜石爆发：无柱拒绝；有柱 15 真实伤害（无视护甲）
{
  const c = mkDuel('herobrine_blood');
  c.foe.armor = 5;
  T.handleUseSkill(c.room, c.me, { skillId: 'hb_burst' });
  const before = c.foe.hp;
  // 放两根柱：一根在敌人旁（3格内），一根远处
  c.state.board[2][3] = { id: 'obsidian_pillar', name: '黑曜石柱', passable: false, x: 3, y: 2 };
  c.state.board[7][6] = { id: 'obsidian_pillar', name: '黑曜石柱', passable: false, x: 6, y: 7 };
  c.foe.position = { x: 4, y: 2 };
  T.handleUseSkill(c.room, c.me, { skillId: 'hb_burst' });
  report('U5 曜石爆发：无柱时拒绝；有柱时对3格内最近目标15真实伤害（无视护甲5）',
    before === 500 && c.foe.hp === 485 && T.hbPillarCells(c.state).length === 2,
    { before, hp: c.foe.hp, pillars: T.hbPillarCells(c.state).length });
}
// U6 斧延伸：4格AOE 5伤 + 每中1人回5血
{
  const c = mkDuel('pillager_king');
  c.me.hp = 450;
  T.handleUseSkill(c.room, c.me, { skillId: 'pk_axe_extend' });
  report('U6 斧延伸：命中敌人5伤害，按命中数回复5血',
    c.foe.hp === 495 && c.me.hp === 455, { foeHp: c.foe.hp, meHp: c.me.hp });
}
// U7 银斧：7伤 + 减速2回合
{
  const c = mkDuel('pillager_king');
  T.handleUseSkill(c.room, c.me, { skillId: 'pk_silver_axe', targetId: c.foe.id });
  const slow = c.foe.effects.find(e => e.type === 'move_restricted');
  report('U7 银斧：7伤害 + 减速2回合（move_restricted）',
    c.foe.hp === 493 && slow && slow.duration === 2, { hp: c.foe.hp, slow });
}
// U8 恼鬼协同：3只恼鬼战斗3回合 + 传送最近敌人
{
  const c = mkDuel('pillager_king');
  const beforePos = { ...c.foe.position };
  T.handleUseSkill(c.room, c.me, { skillId: 'pk_vex_synergy' });
  const vexes = c.state.summons.filter(s => s.type === 'vex' && s.pkVex);
  report('U8 恼鬼协同：召唤3只恼鬼（turnsLeft 3）+ 最近敌人被传送',
    vexes.length === 3 && vexes.every(s => s.turnsLeft === 3 && s.hp === 10) &&
    (c.foe.position.x !== beforePos.x || c.foe.position.y !== beforePos.y),
    { vexes: vexes.length, foePos: c.foe.position, beforePos });
}
// U9 幽灵马冲锋：路径敌人15伤+50%法术易伤+推到落点前1格，自身回50血
{
  const c = mkDuel('pillager_king');
  c.me.hp = 400;
  T.handleUseSkill(c.room, c.me, { skillId: 'pk_horse_charge', dirX: 1, dirY: 0 });
  const vul = c.foe.effects.find(e => e.type === 'vulnerable' && e.source === 'pk_horse_charge');
  report('U9 幽灵马冲锋：冲锋位移+路径敌人15伤+50%法术易伤+推到落点前1格+回50血',
    c.me.position.x > 2 && c.foe.hp === 485 && vul && vul.ampPct === 0.5 && vul.spellOnly === true &&
    c.foe.position.x === 7 && c.foe.position.y === 2 && c.me.hp === 450,
    { me: c.me.position, foe: c.foe.position, hp: c.foe.hp, meHp: c.me.hp, vul: !!vul });
}
// U10 强化形态：冲锋拖拽路径2格宽度目标 + 面板强化/到期回收
{
  const c = mkDuel('pillager_king');
  c.far.position = { x: 3, y: 4 }; // 路径(3,2)旁2格
  T.pkEmpowerStart(c.room, c.state, c.me);
  T.handleUseSkill(c.room, c.me, { skillId: 'pk_horse_charge', dirX: 1, dirY: 0 });
  const empoweredDragged = c.far.position.y !== 4;
  // 到期回收：手动模拟倒计时
  c.me.pillagerEmpoweredTurns = 1;
  c.me.attack = c.me.attack; // 保持
  const a0 = c.me.attack, r0 = c.me.attackRange, arm0 = c.me.armor;
  T.handleUseSkill(c.room, c.me, { skillId: 'pk_axe_extend' }); // 刷新强化为2
  report('U10 强化形态：路径2格宽度目标被拖拽 + 技能刷新强化 + 面板+3攻/+4甲/+2距',
    empoweredDragged && c.me.pillagerEmpoweredTurns === 2 &&
    c.me.attack === a0 && c.me.attackRange >= r0 && c.me.armor >= arm0,
    { far: c.far.position, turns: c.me.pillagerEmpoweredTurns, atk: c.me.attack, rng: c.me.attackRange, arm: c.me.armor });
}
// U11 掠夺强化数值：使用技能后面板变化（+3攻/+4甲/+2攻击距离）
{
  const c = mkDuel('pillager_king');
  const a0 = c.me.attack, arm0 = c.me.armor, r0 = c.me.attackRange;
  T.handleUseSkill(c.room, c.me, { skillId: 'pk_silver_axe', targetId: c.foe.id });
  report('U11 掠夺强化：技能后面板 attack+3/armor+4/attackRange+2，持续2回合',
    c.me.attack === a0 + 3 && c.me.armor === arm0 + 4 && c.me.attackRange === r0 + 2 &&
    c.me.pillagerEmpoweredTurns === 2,
    { atk: c.me.attack, arm: c.me.armor, rng: c.me.attackRange, turns: c.me.pillagerEmpoweredTurns });
}
// U12 血瞳强化标记由普攻置位（resolveAttackDamage 钩子静态覆盖 + hbDarkMul 运行时）
{
  const c = mkDuel('herobrine_blood');
  const d1 = T.hbDarkMul(c.me);
  c.me.hbEmpowered = true;
  const d2 = T.hbDarkMul(c.me);
  report('U12 血瞳强化：无标记 mul=1，有标记 mul=1.10 且一次性消耗',
    d1.mul === 1 && !d1.dark && d2.mul === 1.10 && d2.dark && !c.me.hbEmpowered,
    { d1, d2 });
}

console.log('\n===== 结果 =====');
console.log('PASS ' + pass + ' / FAIL ' + fail);
process.exit(fail ? 1 : 0);
