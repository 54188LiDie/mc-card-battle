/**
 * v32.49 专项测试：属性侵凌计数系统 / 焚烬延迟回位 / 余火4回合 / 月牙特效 / 血量x1.5
 * 纯 Node eval local-server.js（同 test_v3242 模式）
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : ''));
}

const serverSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/battle-v3.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');

// ============ S 系列：静态 ============
report('S1 版本号 bump（local-server?v=75 / game?v=86 / battle-v3.css?v=14 / sw 1.3.25x）',
  htmlSrc.includes('local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('battle-v3.css?v=52') && swSrc.includes('1.3.260'));

report('S2 属性侵凌系统四元素阈值（3/6）',
  serverSrc.includes('v32.49 属性侵凌') && serverSrc.includes('_elemStrikeTurn') &&
  serverSrc.includes('target.elemStrike') &&
  serverSrc.includes("event: 'elem_strike'") &&
  !serverSrc.includes('累计受到5次'));

report('S3 焚烬延迟回位：施放标记 + 回合结束闪回',
  serverSrc.includes('player._ashReturnTo = abFrom;') &&
  serverSrc.includes('v32.49 罪烨·焚烬延迟回位') &&
  serverSrc.includes('焚烬结束后闪回原位'));

report('S4 余火4大回合（潜能满级5）',
  serverSrc.includes("const egTurns = potMax(player) ? 5 : 4;") &&
  serverSrc.includes("duration: egTurns, source: 'ember_ghost'") &&
  serverSrc.includes("个大回合：受击位移1格/受伤-75%/受伤+5火盾"));

report('S5 血量x1.5（HP_BALANCE_MULT + 模板两分支 + 商店20条）',
  serverSrc.includes('const HP_BALANCE_MULT = 1.5;') &&
  /Math\.round\(def\.hp \* \(def\.id === 'chara'(\s*\|\|\s*def\.id === '[^']+')*( \|\| def\.id === 'time_traveler')?( \|\| def\.id === '[a-z_0-9]+')* \? 1 : HP_BALANCE_MULT\)\)/.test(serverSrc) &&
  (serverSrc.match(/Math\.round\(steveDef\.hp \* HP_BALANCE_MULT\)/g) || []).length === 1 &&
  serverSrc.includes("class: '战士', hp: 68") && serverSrc.includes("class: '战士', hp: 75"));

report('S6 前端：月牙特效函数+case接入+CSS+elem_strike跳字',
  gameSrc.includes('function createCrescentFlame') &&
  gameSrc.includes("createCrescentFlame(d.playerId, d.dirX, d.dirY)") &&
  gameSrc.includes("case 'elem_strike':") &&
  cssSrc.includes('.crescent-flame-fx') && cssSrc.includes('@keyframes crescentFlame'));

// ============ U 系列：运行时 ============
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(serverSrc);
const T = window.LocalGameServer._test;

function mkRoom() {
  const room = { id: 'r1', mode: '1v1', players: [{ name: 'A', characterId: 'zui_ye' }, { name: 'B', characterId: 'steve' }], ready: {}, spectators: [] };
  const state = T.createGameState(room); room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 1; foe.id = 2;
  me.characterId = 'zui_ye'; me.character = T.createCharacterTemplate('zui_ye');
  foe.characterId = 'steve'; foe.character = T.createCharacterTemplate('steve');
  return { room, state, me, foe };
}
function resetFoe(foe, st) {
  foe.hp = foe.maxHp; foe.effects = []; foe.armor = 0; foe.shield = 0;
  foe.conductive = 0; foe.elemStrike = null; foe._elemStrikeTurn = -1;
  foe.elemHitCounters = {}; foe._elemHitThisTurn = {}; foe._elemBurstTurn = -1;
  foe.damageAmp = 0; foe.slowUntil = undefined;
  if (st.board) st.board.forEach(row => row.forEach(c => { if (c) { c.effect = null; c.burning = 0; } }));
}
const countFx = (p, t) => (p.effects || []).filter(e => e.type === t).length;

// U1 血量x1.5
{
  const tpl = T.createCharacterTemplate('steve');
  const tpl2 = T.createCharacterTemplate('creeper');
  report('U1 血量x1.5：steve 45→68 / creeper 20→30',
    tpl.hp === 68 && tpl.maxHp === 68 && tpl2.hp === 30, { steve: tpl.hp, creeper: tpl2.hp });
}

// U2 火3次→燃烧
{
  const { room, state, me, foe } = mkRoom();
  state.currentPlayerIndex = 0;
  for (let i = 0; i < 3; i++) T.applyDamage(foe, 3, state, me, { element: 'fire' });
  report('U2 火3次→附加燃烧3回合', countFx(foe, 'burn') >= 1 && foe.alive,
    { burns: countFx(foe, 'burn'), strike: foe.elemStrike && foe.elemStrike.fire });
}

// U3 火6次→爆炸10灼热伤 + 计数清零
{
  const { room, state, me, foe } = mkRoom();
  state.currentPlayerIndex = 0;
  for (let i = 0; i < 6; i++) T.applyDamage(foe, 3, state, me, { element: 'fire' });
  // 3+3+3+3+3 = 15 扣血，第6次触发爆炸10（合计 hp 68-15-10=43；爆炸伤害本身也是fire但noBurst不再计数）
  report('U3 火6次→灼热爆炸10伤+计数清零', foe.elemStrike.fire === 0 && foe.hp <= foe.maxHp - 25,
    { hp: foe.hp, maxHp: foe.maxHp, strike: foe.elemStrike.fire });
}

// U4 冰3次→减速
{
  const { room, state, me, foe } = mkRoom();
  state.currentPlayerIndex = 0;
  for (let i = 0; i < 3; i++) T.applyDamage(foe, 2, state, me, { element: 'ice' });
  const slowed = countFx(foe, 'move_restricted') > 0;
  report('U4 冰3次→减速', slowed, { fx: (foe.effects || []).map(e => e.type) });
}

// U5 冰6次→冰冻
{
  const { room, state, me, foe } = mkRoom();
  state.currentPlayerIndex = 0;
  for (let i = 0; i < 6; i++) T.applyDamage(foe, 2, state, me, { element: 'ice' });
  report('U5 冰6次→冰冻1回合', countFx(foe, 'frozen') === 1 && foe.elemStrike.ice === 0,
    { frozen: countFx(foe, 'frozen'), strike: foe.elemStrike.ice });
}

// U6 自然3次→侵蚀1层(护甲-1)
{
  const { room, state, me, foe } = mkRoom();
  state.currentPlayerIndex = 0;
  foe.armor = 3;
  for (let i = 0; i < 3; i++) T.applyDamage(foe, 2, state, me, { element: 'nature' });
  report('U6 自然3次→侵蚀1层（corrosion+1）', countFx(foe, 'corrosion') === 1,
    { corrosion: countFx(foe, 'corrosion') });
}

// U7 自然6次→中毒5回合
{
  const { room, state, me, foe } = mkRoom();
  state.currentPlayerIndex = 0;
  for (let i = 0; i < 6; i++) T.applyDamage(foe, 2, state, me, { element: 'nature' });
  const poison = (foe.effects || []).find(e => e.type === 'poison');
  report('U7 自然6次→中毒5回合+计数清零', poison && poison.duration === 5 && foe.elemStrike.nature === 0,
    { poison: poison && poison.duration, strike: foe.elemStrike.nature });
}

// U8 电磁3次→导电+1
{
  const { room, state, me, foe } = mkRoom();
  state.currentPlayerIndex = 0;
  for (let i = 0; i < 3; i++) T.applyDamage(foe, 2, state, me, { element: 'lightning' });
  report('U8 电磁3次→导电+1层', (foe.conductive || 0) >= 1, { conductive: foe.conductive });
}

// U9 电磁6次→超载10电磁伤
{
  const { room, state, me, foe } = mkRoom();
  state.currentPlayerIndex = 0;
  for (let i = 0; i < 6; i++) T.applyDamage(foe, 2, state, me, { element: 'lightning' });
  report('U9 电磁6次→超载10伤+计数清零', foe.elemStrike.lightning === 0 && foe.hp <= foe.maxHp - 22,
    { hp: foe.hp, strike: foe.elemStrike.lightning });
}

// U10 小回合变更重置计数（攻击者用非罪烨，避免烬痕被动附加燃烧干扰）
{
  const { room, state, me, foe } = mkRoom();
  state.currentPlayerIndex = 0;
  const plainAttacker = { id: 99, name: '素体' };
  for (let i = 0; i < 2; i++) T.applyDamage(foe, 2, state, plainAttacker, { element: 'fire' });
  state.turn = (state.turn || 0) + 1; // 模拟下一小回合
  for (let i = 0; i < 2; i++) T.applyDamage(foe, 2, state, plainAttacker, { element: 'fire' });
  report('U10 小回合变更→计数重置（未达3不触发燃烧）',
    foe.elemStrike.fire === 2 && countFx(foe, 'burn') === 0,
    { strike: foe.elemStrike.fire, burns: countFx(foe, 'burn') });
}

// U11 焚烬延迟回位：施放后停留目标前，handleEndTurn 后回原位
{
  const { room, state, me, foe } = mkRoom();
  state.board = state.board && state.board.length === 8 ? state.board : null;
  me.position = { x: 4, y: 4 }; foe.position = { x: 6, y: 4 };
  state.currentPlayerIndex = 0;
  me.skillCooldowns = { ash_burn: 0 };
  if (!T.handleEndTurn) { report('U11 焚烬延迟回位', false, 'no handleEndTurn hook'); }
  else {
    T.handleUseSkill(room, me, { skillId: 'ash_burn', targetX: 6, targetY: 4 });
    const afterCast = { x: me.position.x, y: me.position.y };
    const hasPending = !!me._ashReturnTo;
    T.handleEndTurn(room, me);
    const afterEnd = { x: me.position.x, y: me.position.y };
    report('U11 焚烬：施放后位移到目标前，回合结束闪回(4,4)',
      hasPending && (afterCast.x !== 4 || afterCast.y !== 4) && afterEnd.x === 4 && afterEnd.y === 4,
      { afterCast, afterEnd, hasPending });
  }
}

// U12 余火4大回合
{
  const { room, state, me, foe } = mkRoom();
  state.currentPlayerIndex = 0;
  me.skillCooldowns = { ember_ghost: 0 };
  T.handleUseSkill(room, me, { skillId: 'ember_ghost' });
  const ph = (me.effects || []).find(e => e.type === 'zuiye_phantom');
  report('U12 余火虚影持续4大回合', ph && ph.duration === 4, { dur: ph && ph.duration });
}

const pass = results.filter(r => r.ok).length;
console.log('\n========== v32.49 专项: ' + pass + '/' + results.length + ' ==========');
process.exit(pass === results.length ? 0 : 1);
