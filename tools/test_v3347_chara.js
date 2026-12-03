/**
 * v33.47 Chara 伤害调整专项：
 *  1. 旋刀2段命中红刀拉回伤害 = 5 × 拉回格子数
 *  2. 真刀1段命中白刀追斩伤害 = 8
 *  3. 分裂小剑气伤害 = 5
 *  4. 大招每道剑气伤害 = 6 + 15% 已损血量
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const srv = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + JSON.stringify(detail) : '')); }
}

/* ---------- 静态源码断言 ---------- */
report('C1 旋刀拉回伤害改为 5×格子数',
  srv.includes('var dmg = 5 * moved; // v33.47') &&
  srv.includes('按拉回格子数×5造成伤害') &&
  !srv.includes('var dmg = Math.max(2, 2 * moved);'));

report('C2 真刀1段命中白刀追斩 3→8',
  srv.includes("charaHit(room, state, player, t, 8, { skillId: 'chara_true_blade_white' }); // v33.47：一段白刀 3→8"));

report('C3 分裂小剑气伤害 3→5',
  srv.includes("charaHit(room, state, attacker, t, 5, { skillId: 'chara_split_qi' }); // v33.47") &&
  srv.includes('每发5伤害（v33.47）'));

report('C4 大招每道伤害 2→6 + 15%已损（预告值与 damageFn 两处）',
  srv.includes('var dmg = 6 + Math.round(lost * 0.15); // v33.47') &&
  srv.includes('return 6 + Math.round(curLost * 0.15); // v33.47') &&
  !srv.includes('var dmg = 2 + Math.round(lost * 0.15);'));

report('C5 角色/商店描述文案同步',
  srv.includes('12段(6+15%已损)斩击') &&
  srv.includes('按格数×5伤害') &&
  srv.includes('击退+8伤+分裂3发5伤小剑气'));

/* ---------- 运行时拉回伤害验证 ---------- */
let window = {};
const origRandom = Math.random;
let s = 20261101;
Math.random = function () {
  s |= 0; s = (s + 0x6D2B79F5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
try {
  eval(srv);
  const T = window.LocalGameServer._test;
  function plainBoard(state) {
    for (let y = 0; y < state.board.length; y++)
      for (let x = 0; x < state.board[y].length; x++)
        state.board[y][x] = { id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y };
  }
  const room = {
    id: 'rv347', mode: 'pve',
    players: [
      { name: '我', characterId: 'chara', character: T.buildPveAllyCharacter({ id: 'chara', star: 3, potential: 0, level: 1 }) },
      { name: '敌', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }) }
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
  me.hp = me.maxHp; foe.hp = foe.maxHp; foe.armor = 0;
  me.position = { x: 1, y: 3 };
  foe.position = { x: 5, y: 3 };
  // 拉回目标到身前 (2,3)，移动 3 格 → 伤害 15
  state.pendingCharaPulls = [{ ownerId: me.id, targetId: foe.id, chargeTurn: 0 }];
  state.turnProgress = 1;
  const hpBefore = foe.hp;
  const done = T.processCharaPulls(room, state);
  const dmgDealt = hpBefore - foe.hp;
  const moved = Math.abs(foe.position.x - 2) + Math.abs(foe.position.y - 3);
  report('C6 运行时拉回伤害 = 5×格子数',
    done === 1 && moved === 0 && dmgDealt === 15,
    { done, dmgDealt, pos: foe.position, expected: 15 });
} catch (e) {
  report('C6 运行时拉回伤害 = 5×格子数', false, { error: String(e) });
} finally {
  Math.random = origRandom;
}

console.log('\nRESULT ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
