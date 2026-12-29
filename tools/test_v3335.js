/**
 * v33.35 专项测试
 *   A) Chara 旋刀一段红刀斩击：12+40%已损血量；延迟0.5s、出现后1s、每道音效
 *   B) Chara 大招开启冻结时间：停倒计时、敌方回合跳过、落斩后解除
 *   C) 蝶二：v33.75 刀锋剑气9点；一闪两次完整普攻（可暴击/强普剑气）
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

const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const srv = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER local-server.js?v=195', idx.includes('js/local-server.js?v=195'));
report('VER js/game.js?v=224', idx.includes('js/game.js?v=224'));
report('VER board.css?v=118', idx.includes('css/board.css?v=118'));
report('VER sw 1.3.250', sw.includes('mc-card-battle-v1.3.250'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ============ A. Chara 旋刀一段斩击 ============ */
report('A1 斩击伤害 12+40%已损血量',
  srv.includes('var bsLostHp = Math.max(0, (t.maxHp || t.hp) - t.hp);') &&
  srv.includes('var slashDmg = 12 + Math.round(bsLostHp * 0.4);'));
report('A2 斩击事件下发 life=500（v33.40 统一 0.5s）',
  srv.includes("source: 'spin1', skillId: 'chara_spin_red', delay: 500, life: 500") &&
  srv.includes('life: opts.life || 0,'));
report('A3 前端 spin1 同样 0.5 秒演出（延迟 0.5 秒不变）',
  css.includes('.chara-random-slash.redblack.spin1 { animation-duration: .5s; }') &&
  gm.includes("d.source === 'spin1' ? ' spin1' : ''") &&
  gm.includes('if (d.source === \'spin1\') cleanupMs = 760 + (delay || 0);') &&
  gm.includes('var cleanupMs = 480 + (delay || 0);'));
report('A4 大招每道斩击按 seq 轮换音效',
  gm.includes("var slashSfx = d.source === 'genocide'") &&
  gm.includes("['slash1', 'slash2', 'slash3'][Math.abs(d.seq || 0) % 3]") &&
  gm.includes('setTimeout(function () { try { AudioSystem.play(slashSfx); } catch (e) {} }, d.delay || 0);'));
report('A5 二技能挥刀/投刀也有斩击音效',
  gm.includes("d.event === 'chara_spin_burst' || d.event === 'chara_spin_throw'") &&
  gm.includes("AudioSystem.play('slash1')"));
report('A6 不再使用无效 slash 音效兜底',
  !gm.includes("AudioSystem.play(d.event === 'chara_ult_fire' ? 'explosionBig' : 'slash')"));

/* ============ B. Chara 大招冻结 ============ */
report('B1 冻结辅助函数存在且暴露测试钩子',
  /function isCharaUltFreezeActive\(state\)/.test(srv) &&
  /function charaUltFreezeBlocksPlayer\(state, player\)/.test(srv) &&
  /function clearCharaUltFreeze\(room, state\)/.test(srv) &&
  srv.includes('charaUltFreezeBlocksPlayer: charaUltFreezeBlocksPlayer,'));
report('B2 大招开启时写入冻结并停表',
  srv.includes('state.charaUltFreeze = { ownerId: player.id, startedAt: Date.now() };') &&
  srv.includes("if (state.turnTimer) { clearTimeout(state.turnTimer); state.turnTimer = null; }") &&
  srv.includes("event: 'chara_ult_freeze', frozen: true, ownerId: player.id"));
report('B3 斩击落下时解除冻结',
  srv.includes('state.pendingCharaGenocide = null;') &&
  srv.includes('clearCharaUltFreeze(room, state);') &&
  srv.includes("event: 'chara_ult_freeze', frozen: false"));
report('B4 敌方回合自动跳过且不行动',
  /if \(state\.charaUltFreeze && charaUltFreezeBlocksPlayer\(state, nextPlayer\)\)/.test(srv) &&
  srv.includes("event: 'chara_ult_freeze_skip', playerId: nextPlayer.id") &&
  /trackTimer\(state, \(\) => \{[\s\S]{0,240}handleEndTurn\(room, nextPlayer\);[\s\S]{0,40}\}, 650\);/.test(srv));
report('B5 倒计时代理与 AI/普攻/技能均拦截冻结',
  srv.includes('if (isCharaUltFreezeActive(state)) {') &&
  /if \(state\.charaUltFreeze && charaUltFreezeBlocksPlayer\(state, player\)\) \{[\s\S]{0,140}时间冻结中/.test(srv) &&
  /if \(state\.charaUltFreeze && charaUltFreezeBlocksPlayer\(state, current\)\) return;/.test(srv) &&
  /if \(state && state\.charaUltFreeze && charaUltFreezeBlocksPlayer\(state, aiPlayer\)\) return false;/.test(srv));
report('B6 前端收到冻结/跳过提示',
  gm.includes("case 'chara_ult_freeze':") &&
  gm.includes("case 'chara_ult_freeze_skip':") &&
  gm.includes('时间冻结，敌方回合被跳过'));

/* ============ C. 蝶二改动 ============ */
report('C1 v33.75 刀锋剑气伤害 9（含定义/提示/注释）',
  srv.includes('damage: 9, // v33.75 三技能刀锋伤害 18 → 9') &&
  srv.includes('Math.max(1, Number(w.damage) || 9)') &&
  srv.includes('对该方向上宽3格内的所有目标造成9伤害') &&
  gm.includes('对该方向宽3格内所有目标造成9伤害'));
report('C2 一闪改为两次完整普攻结算',
  srv.includes('if (player.characterId === \'lidie2\') player.lidie2BladeAura = true;') &&
  srv.includes('player.__skillDamageActive = false; // 普攻语义，避免技能伤害倍率二次放大') &&
  srv.includes('const bsRes = resolveAttackDamage(room, state, player, bsTarget) || {};') &&
  /for \(let bsI = 0; bsI < 2; bsI\+\+\) \{[\s\S]{0,260}resolveAttackDamage\(room, state, player, bsTarget\)/.test(srv) &&
  !srv.includes('applyDamage(bsTarget, player.attack, state, player, { noWpnSkillAmp: true })'));
report('C3 resolveAttackDamage 返回结算结果',
  srv.includes('damage: dmgResult.damage, totalDamage: finalDamage, parried: wasParried,') &&
  srv.includes('domainBlocked: !!damageResult.domainBlocked,'));
report('C4 前端提示同步',
  gm.includes('造成两次完整普攻，可暴击/强普剑气') &&
  gm.includes('对该方向宽3格内所有目标造成9伤害'));

/* ================= 运行时 ================= */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
(function () {
  let s = 20261101 >>> 0;
  Math.random = function () {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
eval(srv);
const T = window.LocalGameServer._test;

function plainBoard(state) {
  for (let y = 0; y < state.board.length; y++) {
    for (let x = 0; x < state.board[y].length; x++) {
      state.board[y][x] = { id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y };
    }
  }
}
function mkFight(charId) {
  const room = {
    id: 'rv335', mode: 'pve',
    players: [
      { name: '我', characterId: charId, character: T.buildPveAllyCharacter({ id: charId, star: 3, potential: 0, level: 1 }) },
      { name: '友', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }) },
      { name: '敌', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }) }
    ],
    ready: {}, spectators: [], pve: { stageId: 't' }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], ally = state.players[1], foe = state.players[2];
  me.id = 'p0'; ally.id = 'p1'; foe.id = 'p2';
  me.team = 0; ally.team = 0; foe.team = 1;
  me.isAI = false; ally.isAI = true; foe.isAI = true;
  room.players.forEach((p, i) => { p.id = state.players[i].id; });
  plainBoard(state);
  me.hp = me.maxHp; ally.hp = ally.maxHp; foe.hp = foe.maxHp;
  state.currentPlayerIndex = 0;
  state.currentPlayerId = me.id;
  return { room, state, me, ally, foe };
}

/* R1：红刀斩击 = 6基础伤害 + (12+40%已损血量) */
{
  const { room, me, foe } = mkFight('chara');
  me.position = { x: 1, y: 2 }; foe.position = { x: 2, y: 2 };
  foe.armor = 0; foe.maxHp = 200; foe.hp = 190; foe.charaRedMarks = 1;
  const before = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'chara_spin_blade', stage: 1 });
  const lost = before - foe.hp;
  // v33.95：旋刀一段基础 6→7（190→183 已损17），红刀斩击 12+round(17*0.4)=19，总伤 7+19=26
  report('R1 红刀斩击公式：基础7 + (12+40%×17)=26 总伤（v33.95）', lost === 26, { before, after: foe.hp, lost });
}

/* R2：大招冻结与解除 */
{
  const { room, state, me, foe } = mkFight('chara');
  me.position = { x: 1, y: 2 }; foe.position = { x: 2, y: 2 }; foe.armor = 0;
  T.handleUseSkill(room, me, { skillId: 'chara_genocide', targetX: 2, targetY: 2 });
  // v33.52：大招不再冻结时间/跳过敌方回合——施放后不产生冻结状态
  const noFreeze = !state.charaUltFreeze && state.turnTimerPaused !== true;
  state.turnProgress = (state.turnProgress || 0) + 1;
  T.processPendingCharaGenocide(room, state);
  T.flushCharaGenocideSlashes(room, state);
  // 落斩后目标被定身（pve_root），但回合照常推进
  const rooted = (foe.effects || []).some(e => e && e.type === 'pve_root');
  report('R2 v33.52 大招不冻结时间，命中目标改为定身',
    noFreeze && rooted,
    { noFreeze, rooted });
}

/* R3：蝶二刀锋剑气实际伤害 9（v33.75） */
{
  const { room, state, me, foe } = mkFight('lidie2');
  me.position = { x: 0, y: 2 }; foe.position = { x: 3, y: 2 }; foe.armor = 0;
  const before = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'blade_edge', targetX: 1, targetY: 2 });
  T.tickBladeWaves(room, state);
  report('R3 刀锋剑气命中造成9点伤害', foe.hp === before - 9, { before, after: foe.hp });
}

/* R4：一闪触发完整普攻与强普剑气 */
{
  const { room, me, foe } = mkFight('lidie2');
  me.position = { x: 0, y: 2 }; foe.position = { x: 2, y: 2 }; foe.armor = 0;
  const before = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'blink_strike', targetId: foe.id });
  report('R4 一闪两次完整普攻并触发强普剑气',
    foe.hp < before && me.lidie2BladeAura === true && me.skillCooldowns.blink_strike === 3,
    { before, after: foe.hp, aura: me.lidie2BladeAura, cd: me.skillCooldowns.blink_strike });
}

console.log('\n=== 结果 ===');
console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
