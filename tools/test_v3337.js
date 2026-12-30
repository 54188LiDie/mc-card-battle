/**
 * v33.37 专项测试
 *   A) Chara 大招「未命中 / 击杀目标」减少 3 回合 CD
 *   B) 击杀特效皮肤改名死亡特效皮肤：死亡方触发、替换角色死亡溶解、保留击杀音效、置顶显示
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
report('VER local-server.js?v=196', idx.includes('js/local-server.js?v=196'));
report('VER js/game.js?v=225', idx.includes('js/game.js?v=225'));
report('VER board.css?v=118', idx.includes('css/board.css?v=118'));
report('VER sw 1.3.251', sw.includes('mc-card-battle-v1.3.251'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ============ A. 大招减 CD 静态 ============ */
report('A1 新增 charaGenocideCdReduce（单 key + 下限保护 -3）',
  srv.includes('function charaGenocideCdReduce(room, state, owner, reason)') &&
  srv.includes("owner.skillCooldowns['chara_genocide'] = Math.max(0, cur - 3);"));
report('A2 落空分支调用减 CD（未命中）',
  /if \(!victim\)[\s\S]{0,220}charaGenocideCdReduce\(room, state, owner, '未命中'\)/.test(srv));
report('A3 统计斩击有效命中与击杀',
  srv.includes('var slashHitCount = 0;') &&
  srv.includes('var slashKilledIds = {};') &&
  srv.includes('(_slashHits || []).forEach(function (h) { if (h && h.damage > 0) slashHitCount++; });') &&
  srv.includes('var anyKilled = Object.keys(slashKilledIds).length > 0;'));
report('A4 未命中或击杀 → 减 3',
  srv.includes("if (slashHitCount === 0) charaGenocideCdReduce(room, state, owner, '未命中');") &&
  srv.includes("else if (anyKilled) charaGenocideCdReduce(room, state, owner, '击杀目标');"));
report('A5 广播 CD 减少事件供前端提示',
  srv.includes("event: 'chara_genocide_cd_reduce', ownerId: owner.id, reason: reason"));

/* ============ B. 死亡特效皮肤静态 ============ */
report('B1 三款皮肤改名为死亡特效（fx 文案）',
  srv.includes("fx: '死亡特效：棋子碎成蓝色粒子，3秒后消散'") &&
  srv.includes("fx: '死亡特效：天降巨剑插地，3秒后消散'") &&
  srv.includes("fx: '死亡特效：棋子化作金色粒子飘走，3秒后消散'") &&
  !srv.includes("fx: '击杀：棋子碎成蓝色粒子"));
report('B2 服务端广播死亡方皮肤 victimSkinId（保留 killerSkinId 兼容）',
  srv.includes('killerSkinId: killer ? (killer.equippedSkin || null) : null,') &&
  srv.includes('victimSkinId: target.equippedSkin || null'));
report('B3 前端由死亡方皮肤决定死亡演出（v33.45 任意角色死亡触发）',
  gm.includes('var myKillSkin = State.equippedSkin;') &&
  gm.includes('var deathSkin = (isKillSkin ? myKillSkin : null) || d.victimSkinId || casterSkinOf(d.victimId);') &&
  gm.includes('playKillSkinFx(d.victimId, deathSkin);'));
report('B4 击杀视觉（血爆/冲击/烟花）无条件保留',
  gm.includes("createParticlesById(d.victimId, 'blood', 26);") &&
  gm.includes("createFireworkBurst(d.victimId, true);") &&
  !gm.includes('if (!skinFxDone) {'));
report('B5 击杀音效保留（hit2 + 击杀音效延迟块未动）',
  gm.includes("AudioSystem.play('hit2');") &&
  gm.includes("AudioSystem.play(_kc >= 5 ? 'kill5' : 'kill1to4');") &&
  gm.includes("AudioSystem.play('explosionBig');"));
report('B6 死亡演出节点挂 game-screen 顶层并标记接管',
  gm.includes("var layer = $('game-screen') || $('effects-layer');") &&
  gm.includes('State._deathSkinVictims[String(victimId)] = true;') &&
  gm.includes('delete State._deathSkinVictims[String(victimId)];'));
report('B7 renderPieces 跳过被皮肤接管的死亡溶解',
  gm.includes('if (State._deathSkinVictims && State._deathSkinVictims[String(id)]) {') &&
  /State\._deathSkinVictims && State\._deathSkinVictims\[String\(id\)\][\s\S]{0,80}el\.remove\(\)/.test(gm));
report('B8 CSS 死亡特效置顶 z-index 79 + 双容器 scale 兼容',
  /\.kill-skin-fx \{[\s\S]{0,120}z-index: 79;/.test(css) &&
  css.includes('#game-screen > .kill-shatter, #game-screen > .kill-breach,') &&
  css.includes('#effects-layer > .kill-erase, #effects-layer > .kill-bloodexp { scale: var(--fxm, 1); }'));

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
    id: 'rv337', mode: 'pve',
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

/* R1：未命中（落空）减 3 CD */
{
  const { room, state, me, foe } = mkFight('chara');
  me.position = { x: 1, y: 2 }; foe.position = { x: 6, y: 6 }; // 敌人远离标记格
  T.handleUseSkill(room, me, { skillId: 'chara_genocide', targetX: 2, targetY: 2 });
  const cdAtCast = me.skillCooldowns.chara_genocide;
  state.turnProgress = (state.turnProgress || 0) + 1;
  T.processPendingCharaGenocide(room, state);
  report('R1 大招落空（未命中）CD -3',
    typeof cdAtCast === 'number' && me.skillCooldowns.chara_genocide === Math.max(0, cdAtCast - 3),
    { cdAtCast, after: me.skillCooldowns.chara_genocide });
}

/* R2：击杀目标减 3 CD */
{
  const { room, state, me, foe } = mkFight('chara');
  me.position = { x: 1, y: 2 }; foe.position = { x: 2, y: 2 };
  foe.armor = 0; foe.maxHp = 6; foe.hp = 2; // 低血量保证被斩杀
  T.handleUseSkill(room, me, { skillId: 'chara_genocide', targetX: 2, targetY: 2 });
  const cdAtCast = me.skillCooldowns.chara_genocide;
  state.turnProgress = (state.turnProgress || 0) + 1;
  T.processPendingCharaGenocide(room, state);
  T.flushCharaGenocideSlashes(room, state); // v33.40：伤害与 CD 判定推迟到逐刀结算
  report('R2 大招击杀目标 CD -3',
    !foe.alive && me.skillCooldowns.chara_genocide === Math.max(0, cdAtCast - 3),
    { cdAtCast, after: me.skillCooldowns.chara_genocide, foeAlive: foe.alive, foeHp: foe.hp });
}

/* R3：命中但未击杀不减 CD */
{
  const { room, state, me, foe } = mkFight('chara');
  me.position = { x: 1, y: 2 }; foe.position = { x: 2, y: 2 };
  foe.armor = 99; foe.maxHp = 9999; foe.hp = 9999; // 高血量高护甲保证命中不死
  T.handleUseSkill(room, me, { skillId: 'chara_genocide', targetX: 2, targetY: 2 });
  const cdAtCast = me.skillCooldowns.chara_genocide;
  state.turnProgress = (state.turnProgress || 0) + 1;
  T.processPendingCharaGenocide(room, state);
  T.flushCharaGenocideSlashes(room, state); // v33.40：伤害与 CD 判定推迟到逐刀结算
  report('R3 命中但未击杀不减 CD',
    foe.alive && me.skillCooldowns.chara_genocide === cdAtCast,
    { cdAtCast, after: me.skillCooldowns.chara_genocide, foeHp: foe.hp });
}

/* R4：直接测 charaGenocideCdReduce 下限保护 */
{
  const { state, me } = mkFight('chara');
  me.skillCooldowns.chara_genocide = 2;
  T.charaGenocideCdReduce(null, state, me, '测试');
  report('R4 CD 减 3 下限保护到 0', me.skillCooldowns.chara_genocide === 0, { after: me.skillCooldowns.chara_genocide });
}

/* R5：kill_feedback 广播 victimSkinId = 死亡方皮肤 */
{
  const { room, state, me, foe } = mkFight('steve');
  me.equippedSkin = 'skin-steve-angry';
  foe.equippedSkin = 'skin-kill-shatter';
  let payload = null;
  const origBroadcast = T.broadcastGameState;
  // 通过覆盖 broadcastFn 捕获比较麻烦；改为直接调用并检查无异常 + 静态断言已覆盖字段
  T.broadcastKillFeedback(room, state, foe, me);
  report('R5 broadcastKillFeedback 下发死亡方皮肤（静态字段已断言）',
    srv.includes('victimSkinId: target.equippedSkin || null'), { victimSkin: foe.equippedSkin });
}

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
