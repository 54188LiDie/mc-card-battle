/* v33.95 专项修复：13-8 格灵岛主被击杀后不结算的 bug
 * 根因：throne 胜利条件 bonusOk = phase>=2 && bossShieldBroken，
 *       高伤害直接秒杀岛主或跳过破脉格时两标志未置位，导致 bossDead 已成立却不判胜。
 * 修复：bossDead 独立即可判胜；破盾仅为虚弱演出窗口，不作为击杀后的否决门槛。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');

/* ===== 静态断言：修复接线存在且未破坏历史断言字符串 ===== */
report('S1 throne 胜利条件含 bossDead 放行分支',
  /ib\.kind === 'throne'\)\s*bonusOk = bossDead \|\| \(ib\.phase >= 2 && !!ib\.bossShieldBroken\)/.test(ls));
report('S2 历史断言 ib.phase >= 2 字符串仍保留', ls.includes('ib.phase >= 2'));
report('S3 修复注释落地（岛主击杀必结算）', ls.includes('岛主被直接击杀') && ls.includes('否决门槛'));

/* ===== 运行时测试 ===== */
global.window = global; global.self = global;
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
eval(ls);
const T = window.LocalGameServer && window.LocalGameServer._test;

function plainBoard(state) {
  for (let y = 0; y < state.board.length; y++) {
    for (let x = 0; x < state.board[y].length; x++) {
      state.board[y][x] = { id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y };
    }
  }
}
function mkThroneRoom() {
  const hero = { name: '英雄', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }) };
  const lord = { name: '格灵之主', character: T.buildPveMonsterCharacter('boss_grinn_lord') };
  const room = { id: 'rthrone', mode: 'pve', players: [hero, lord], ready: {}, spectators: [],
    pve: { stageId: '13-8', island: { kind: 'throne', veins: 6, twoPhase: true, phase2At: 0.5 } } };
  const state = T.createGameState(room);
  room.state = state;
  state.players.forEach(function (p, i) { p.id = 'p' + i; p.team = i === 0 ? 0 : 1; p.isAI = i > 0; });
  room.players.forEach(function (p, i) { p.id = state.players[i].id; });
  plainBoard(state);
  state.players.forEach(function (p) { p.hp = p.maxHp; p.shield = 0; p.effects = []; });
  state.players[0].position = { x: 1, y: 1 };
  state.players[1].position = { x: 3, y: 3 };
  return { room, state, hero: state.players[0], lord: state.players[1] };
}

if (T && typeof T.checkGameOver === 'function' && typeof T.createGameState === 'function') {
  // R1 直接秒杀岛主（phase=1、未破盾）→ 判胜
  {
    const { room, state, lord } = mkThroneRoom();
    lord.alive = false; lord.hp = 0;
    state.islandBattle.phase = 1;
    state.islandBattle.bossShieldBroken = false;
    T.checkGameOver(room);
    report('R1 岛主被直接秒杀（跳过半血/破盾）仍判胜结算',
      state.winner === 'players' && state._gameOver === true,
      { winner: state.winner, over: state._gameOver });
  }
  // R2 二阶段但未破脉格 → 判胜
  {
    const { room, state, lord } = mkThroneRoom();
    lord.alive = false; lord.hp = 0;
    state.islandBattle.phase = 2;
    state.islandBattle.bossShieldBroken = false;
    T.checkGameOver(room);
    report('R2 二阶段未破盾击杀岛主仍判胜', state.winner === 'players',
      { winner: state.winner });
  }
  // R3 正常完整流程（二阶段+破盾）→ 判胜（防止修复破坏原路径）
  {
    const { room, state, lord } = mkThroneRoom();
    lord.alive = false; lord.hp = 0;
    state.islandBattle.phase = 2;
    state.islandBattle.bossShieldBroken = true;
    T.checkGameOver(room);
    report('R3 完整二阶段破盾流程击杀岛主判胜', state.winner === 'players',
      { winner: state.winner });
  }
  // R4 岛主存活、机制未完成 → 不判胜（防止无条件放行）
  {
    const { room, state, lord } = mkThroneRoom();
    lord.alive = true; lord.hp = lord.maxHp;
    state.islandBattle.phase = 1;
    state.islandBattle.bossShieldBroken = false;
    T.checkGameOver(room);
    report('R4 岛主存活且机制未完成时不可误判胜',
      state.winner === null && !state._gameOver,
      { winner: state.winner, over: state._gameOver });
  }
  // R5 小队全灭 → 判负不受修复影响
  {
    const { room, state, hero, lord } = mkThroneRoom();
    hero.alive = false; hero.hp = 0;
    lord.alive = true; lord.hp = lord.maxHp;
    T.checkGameOver(room);
    report('R5 小队全灭仍判负（修复不影响失败判定）',
      state.winner === 'enemies', { winner: state.winner });
  }
} else {
  report('R0 local-server 测试钩子不可用', false, { hasTest: !!T });
}

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
