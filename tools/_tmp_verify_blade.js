const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
global.localStorage = { getItem: () => null, setItem: () => {}, remove: () => {} };
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8'));
const T = global.LocalGameServer._test;
const defs = global.LocalGameServer._test.CHARACTER_DEFINITIONS || (global.CHARACTER_DEFINITIONS || {});
const def = defs.chara;
function mkPlayer(id, x, y, team) {
  return { id, name: id, characterId: 'chara', character: def, alive: true,
    hp: 45, maxHp: 45, armor: 0, attack: 5, team: team || 0,
    skillCooldowns: {}, effects: [], position: { x, y },
    damageDealt: 0, isAI: false, level: 1, hand: [], deck: [], discardPile: [], gold: 0 };
}
function makeRoom() {
  const board = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ passable: true })));
  const chara = mkPlayer('c1', 1, 1, 0);
  const foe = mkPlayer('f1', 3, 1, 1); // 敌人放在障碍后方
  // (2,1) 设为不可通行地形（山脉），挡在两者之间
  board[1][2] = { passable: false, type: 'mountain' };
  const st = { started: true, board, players: [chara, foe], summons: [], log: [],
    turn: 1, turnProgress: 4, currentPlayerIndex: 0, currentPlayerId: chara.id,
    actionUsed: {}, pendingSansMiss: null };
  const room = { id: 'r_obstacle', players: [chara, foe], state: st };
  return { room, chara, foe };
}
{
  const { room, chara, foe } = makeRoom();
  const hpBefore = foe.hp;
  T.handleUseSkill(room, chara, { skillId: 'chara_true_blade', targetX: 6, targetY: 1, stage: 2 });
  console.log('结果:', JSON.stringify({
    foeHpBefore: hpBefore, foeHpAfter: foe.hp, dmg: hpBefore - foe.hp,
    charaPos: chara.position, stage: chara.charaBladeStage,
    redMark: T.charaMarkCount(foe, 'red')
  }));
  const ok = (hpBefore - foe.hp === 8) && chara.position.x === 2 && chara.position.y === 1;
  console.log(ok ? 'PASS 二段穿过障碍格命中后方敌人并停在障碍格' : 'FAIL');
}
