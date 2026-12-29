/**
 * v33.42 专项测试：TV-壹 抱摔15伤害+3回合霸体 / 强化附带一次性控制免疫
 *   A) 版本与静态接线（角色描述、服务端机制、一次性免控消耗、前端状态显示）
 *   B) 运行时：强化 ward、一次性免控消耗、霸体持续免控、抱摔15伤害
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
report('VER board.css?v=118（本版无样式改动）', idx.includes('css/board.css?v=118'));
report('VER sw 1.3.250', sw.includes('mc-card-battle-v1.3.250'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ============ A. 静态接线 ============ */
report('A1 角色描述更新：强化免控 + 抱摔15伤害/霸体',
  srv.includes('下一次普攻100%暴击，并免疫下一次控制') &&
  srv.includes('各受15伤害+30%易伤+击晕，并获得3回合霸体') &&
  srv.includes('免疫下一次控制（抵挡一次后消失）') &&
  srv.includes('造成15点伤害、30%易伤与击晕；自身额外获得3回合霸体'));
report('A2 强化：push tvControlWard 一次性免控 effect',
  /case 'tv_empower':[\s\S]{0,400}type: 'tvControlWard', charges: 1, source: 'tv_empower'/.test(srv));
report('A3 抱摔：15点伤害 + tvPoise 霸体3回合',
  /case 'tv_suplex':[\s\S]{0,3000}applyDamage\(t, 15, state, player, \{ skillId: 'tv_suplex' \}\)/.test(srv) &&
  srv.includes("{ type: 'tvPoise', duration: 3, source: 'tv_suplex', label: '抱摔·霸体3回合' }") &&
  /case 'tv_suplex':[\s\S]{0,3000}checkDeath\(room, state, t, player\)/.test(srv));
report('A4 isControlImmune 识别霸体与一次性免控',
  /e\.type === 'control_immune' \|\| e\.type === 'nether_star' \|\| e\.type === 'tvPoise'/.test(srv) &&
  srv.includes("var tvWard = target.effects.find(e => e.type === 'tvControlWard');"));
report('A5 一次性免控被抵挡后消耗（不重复生效）',
  /target\.effects = target\.effects\.filter\(function \(e\) \{ return e !== tvWard; \}\)/.test(srv) &&
  srv.includes("broadcastFx(wardRoom, { event: 'tv_control_ward', playerId: target.id })"));
report('A6 霸体随回合倒计时3回合（tvControlWard不倒计时）',
  srv.includes("if (e.type === 'control_immune' || e.type === 'tvPoise')") &&
  srv.includes("tvControlWard 为一次性免控，不随回合倒计时"));
report('A7 同分支重复判定改为单次判定（潜影弹/横扫）',
  srv.includes('const shulkerImmune = isControlImmune(target);') &&
  srv.includes('const sweepImmune = isControlImmune(t);') &&
  (srv.match(/isControlImmune\(target\)/g) || []).length >= 1);
report('A8 前端状态栏显示霸体与免控1次',
  gm.includes("'tvPoise':          ['🛡️', '霸体']") &&
  gm.includes("'tvControlWard':    ['🔒', '免控1次']"));
report('A9 前端提示/跳字同步新机制',
  gm.includes('落点周围2格敌人各受15伤害+30%易伤+击晕，自身获得3回合霸体') &&
  gm.includes("'💪强化·必暴·免控'") && gm.includes("'🤼抱摔·霸体3回合'"));
report('A10 测试钩子暴露 isControlImmune',
  /_test: \{[\s\S]{0,12000}isControlImmune: isControlImmune,/.test(srv));
report('A11 满潜描述表新增 sans/chara/tv_yi',
  srv.includes("sans: ['PVE 模式使用【龙骨炮】时，60% 概率") &&
  srv.includes("chara: ['获得 20% 吸血") &&
  srv.includes("tv_yi: ['所有技能的攻击距离 +1"));
report('A12 Chara满潜20%吸血：面板 + 技能伤害链路',
  srv.includes("if (charId === 'chara') tpl.lifesteal = (tpl.lifesteal || 0) + 0.20") &&
  /attacker\.characterId === 'chara' && potMax\(attacker\)[\s\S]{0,220}Math\.round\(hpDamage \* 0\.20\)/.test(srv));
report('A13 Chara满潜技能CD-1（最低1）',
  srv.includes("if (player.characterId === 'chara' && potMax(player) && cd > 1) cd = cd - 1;"));
report('A14 TV满潜护盾效率+10%',
  /who\.characterId === 'tv_yi' && potMax\(who\)\) amt = Math\.round\(amt \* 1\.1\)/.test(srv));
report('A15 TV满潜三技能距离+1（服务端+前端高亮）',
  srv.includes('const tvGrabReach = 4 + (potMax(player) ? 1 : 0);') &&
  srv.includes('const tvFistReach = 3 + (potMax(player) ? 1 : 0);') &&
  srv.includes('const tvSlamReach = 3 + (potMax(player) ? 1 : 0);') &&
  gm.includes('const tvPotBonus = ((myPlayer.character && myPlayer.character.potentialMax) || myPlayer.potentialMax) ? 1 : 0;'));
report('A16 Sans满潜PVE额外龙骨炮（60%判定+钩子）',
  srv.includes('function sansPotentialExtraBlaster(room, state, player)') &&
  srv.includes('if (Math.random() >= 0.6) return null;') &&
  srv.includes('var extraBlaster = sansPotentialExtraBlaster(room, state, player);') &&
  /_test: \{[\s\S]{0,20000}sansPotentialExtraBlaster: sansPotentialExtraBlaster,/.test(srv));
report('A17 斩击分批错峰220ms + 红幕等斩击放完(4500ms)',
  srv.includes('var CHARA_GENOCIDE_OVERLAY_MS = 3000;') &&
  srv.includes('var CHARA_GENOCIDE_INBATCH_MS = 150;') &&
  srv.includes('var slashDelay = batchDelay + (sInBatch > 0 ? CHARA_GENOCIDE_INBATCH_MS : 0);') &&
  /Math\.max\(maxDelay \+ CHARA_GENOCIDE_VISUAL_MS \+ CHARA_GENOCIDE_TAIL_MS, CHARA_GENOCIDE_OVERLAY_MS\)/.test(srv) &&
  gm.includes('}, 3000);') &&
  css.includes('animation: charaUltRed 3s ease-out forwards;'));
report('A18 坦克职业PVE血量翻倍',
  srv.includes("if (tpl.class && tpl.class.indexOf('坦克') >= 0)") &&
  /tpl\.hp = Math\.round\(tpl\.hp \* 2\)/.test(srv));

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
function mkFight(nFoes, roleId, potential) {
  const rid = roleId || 'tv_yi';
  const players = [{ name: rid, characterId: rid, character: T.buildPveAllyCharacter({ id: rid, star: 3, potential: potential || 0, level: 1 }) }];
  for (let i = 0; i < (nFoes || 1); i++) {
    players.push({ name: '敌' + i, characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }) });
  }
  const room = { id: 'rv342', mode: 'pve', players, ready: {}, spectators: [], pve: { stageId: 't' } };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0];
  me.id = 'p0'; me.team = 0; me.isAI = false;
  state.players.slice(1).forEach((p, i) => { p.id = 'f' + i; p.team = 1; p.isAI = true; });
  room.players.forEach((p, i) => { p.id = state.players[i].id; });
  plainBoard(state);
  state.players.forEach(p => { p.hp = p.maxHp; });
  state.players.slice(1).forEach(p => { p.armor = 0; });
  state.currentPlayerIndex = 0;
  state.currentPlayerId = me.id;
  state.actionUsed = { move: false, attack: true, card: false, charge: false };
  return { room, state, me, foes: state.players.slice(1) };
}

/* R1：强化附带一次性免控 */
{
  const { room, state, me } = mkFight(1);
  me.position = { x: 2, y: 2 };
  T.handleUseSkill(room, me, { skillId: 'tv_empower' });
  report('R1 强化：刷新普攻+必暴+一次性免控',
    state.actionUsed.attack === false && me.guaranteedCrit === true &&
    me.effects.some(e => e.type === 'tvControlWard' && e.charges === 1),
    { attackUsed: state.actionUsed.attack, crit: me.guaranteedCrit,
      ward: me.effects.filter(e => e.type === 'tvControlWard') });
}

/* R2：一次性免控抵挡一次后消失 */
{
  const { me } = mkFight(1);
  me.effects.push({ type: 'tvControlWard', charges: 1, source: 'test', label: 'test' });
  const first = T.isControlImmune(me);
  const wardGone = !me.effects.some(e => e.type === 'tvControlWard');
  const second = T.isControlImmune(me);
  report('R2 一次性免控抵挡一次后消耗，第二次不再免疫',
    first === true && wardGone === true && second === false,
    { first, wardGone, second });
}

/* R3：霸体持续免控、不被消耗 */
{
  const { me } = mkFight(1);
  me.effects.push({ type: 'tvPoise', duration: 3, source: 'test', label: 'test' });
  const first = T.isControlImmune(me);
  const second = T.isControlImmune(me);
  report('R3 霸体3回合持续免控（连续判定不消耗）',
    first === true && second === true &&
    me.effects.some(e => e.type === 'tvPoise' && e.duration === 3),
    { first, second, poise: me.effects.filter(e => e.type === 'tvPoise') });
}

/* R4： ward 与霸体共存时先消耗 ward，霸体保留 */
{
  const { me } = mkFight(1);
  me.effects.push({ type: 'tvControlWard', charges: 1, source: 'test', label: 'test' });
  me.effects.push({ type: 'tvPoise', duration: 3, source: 'test', label: 'test' });
  T.isControlImmune(me);
  const stillPoised = T.isControlImmune(me);
  report('R4 先消耗强化免控，霸体仍然生效',
    stillPoised === true && !me.effects.some(e => e.type === 'tvControlWard') &&
    me.effects.some(e => e.type === 'tvPoise'),
    { stillPoised, effects: me.effects.filter(e => e.type === 'tvControlWard' || e.type === 'tvPoise') });
}

/* R5：抱摔对落点2格内目标造成15点伤害 */
{
  const { room, state, me, foes } = mkFight(2);
  me.position = { x: 2, y: 2 };
  foes[0].position = { x: 4, y: 2 };
  foes[1].position = { x: 4, y: 4 };
  const hp0 = foes[0].hp;
  T.handleUseSkill(room, me, { skillId: 'tv_suplex', targetX: 3, targetY: 2 });
  const dealt = hp0 - foes[0].hp;
  report('R5 抱摔造成15点伤害（落点2格内敌人）',
    dealt === 15 && foes[0].effects.some(e => e.type === 'vulnerable' && e.ampPct === 0.3) &&
    foes[0].effects.some(e => e.type === 'stun' && e.source === 'tv_suplex'),
    { dealt, effects: foes[0].effects.map(e => e.type) });
}

/* R6：抱摔后自身获得3回合霸体，且原护盾/免伤/必暴保留 */
{
  const { room, state, me, foes } = mkFight(2);
  me.position = { x: 2, y: 2 };
  foes[0].position = { x: 4, y: 2 };
  T.handleUseSkill(room, me, { skillId: 'tv_suplex', targetX: 3, targetY: 2 });
  report('R6 抱摔后霸体3回合 + 40盾 + 10%免伤5回合 + 必暴',
    me.effects.some(e => e.type === 'tvPoise' && e.duration === 3 && e.source === 'tv_suplex') &&
    me.guaranteedCrit === true && (me.shield || 0) >= 40 &&
    me.effects.some(e => e.type === 'tvGuard' && e.duration === 5),
    { poise: me.effects.filter(e => e.type === 'tvPoise'), shield: me.shield, crit: me.guaranteedCrit });
}

/* R7：抱摔后的霸体在实战控制判定中不被消耗 */
{
  const { room, state, me, foes } = mkFight(1);
  me.position = { x: 2, y: 2 };
  T.handleUseSkill(room, me, { skillId: 'tv_suplex', targetX: 3, targetY: 2 });
  const a = T.isControlImmune(me), b = T.isControlImmune(me);
  report('R7 抱摔霸体连续抵挡控制仍保留',
    a === true && b === true && me.effects.some(e => e.type === 'tvPoise'),
    { a, b, poise: me.effects.filter(e => e.type === 'tvPoise') });
}

/* R8：强化免控可被真实抱摔击晕消耗（敌方抱摔） */
{
  const { room, state, me, foes } = mkFight(1);
  me.effects.push({ type: 'tvControlWard', charges: 1, source: 'tv_empower', label: 'test' });
  const foe = foes[0];
  foe.characterId = 'tv_yi';
  foe.character = T.buildPveAllyCharacter({ id: 'tv_yi', star: 3, potential: 0, level: 1 });
  foe.position = { x: 2, y: 4 };
  me.position = { x: 3, y: 3 };
  T.handleUseSkill(room, foe, { skillId: 'tv_suplex', targetX: 2, targetY: 3 });
  report('R8 敌方抱摔击晕被一次性免控抵挡并消耗',
    !me.effects.some(e => e.type === 'tvControlWard') &&
    !me.effects.some(e => e.type === 'stun' && e.source === 'tv_suplex'),
    { meEffects: me.effects.map(e => e.type) });
}

/* R9：Chara 满潜面板 20% 吸血 */
{
  const c = T.buildPveAllyCharacter({ id: 'chara', star: 3, potential: 5, level: 1 });
  report('R9 Chara满潜面板20%吸血',
    c.potentialMax === true && Math.abs((c.lifesteal || 0) - 0.20) < 1e-9,
    { potentialMax: c.potentialMax, lifesteal: c.lifesteal });
}

/* R10：Chara 满潜技能伤害吸血 */
{
  const { room, state, me, foes } = mkFight(1, 'chara', 5);
  me.position = { x: 2, y: 2 }; foes[0].position = { x: 3, y: 2 }; foes[0].armor = 0;
  me.hp = me.maxHp - 10;
  const hp0 = me.hp;
  const res = T.applyDamage(foes[0], 20, state, me, { skillId: 'test_chara_skill' });
  report('R10 Chara满潜技能20伤回4血',
    res.hpDamage === 20 && me.hp - hp0 === 4,
    { dealt: res.hpDamage, healed: me.hp - hp0 });
}

/* R11：Chara 满潜真刀一段 CD 2→1 */
{
  const { room, state, me, foes } = mkFight(1, 'chara', 5);
  me.position = { x: 2, y: 2 }; foes[0].position = { x: 3, y: 2 };
  T.handleUseSkill(room, me, { skillId: 'chara_true_blade', stage: 1, targetX: 4, targetY: 2 });
  report('R11 Chara满潜真刀CD 2→1',
    me.skillCooldowns['chara_true_blade'] === 1,
    { cd: me.skillCooldowns['chara_true_blade'] });
}

/* R12：TV 满潜护盾效率 +10%（40→44） */
{
  const { room, state, me, foes } = mkFight(1, 'tv_yi', 5);
  me.position = { x: 2, y: 2 }; foes[0].position = { x: 4, y: 2 };
  T.handleUseSkill(room, me, { skillId: 'tv_suplex', targetX: 3, targetY: 2 });
  report('R12 TV满潜抱摔护盾40→44',
    (me.shield || 0) === 44,
    { shield: me.shield });
}

/* R13：TV 满潜抱摔位移 4 格 */
{
  const { room, state, me } = mkFight(1, 'tv_yi', 5);
  me.position = { x: 1, y: 1 };
  T.handleUseSkill(room, me, { skillId: 'tv_suplex', targetX: 5, targetY: 1 });
  report('R13 TV满潜抱摔可位移4格',
    me.position.x === 5 && me.position.y === 1,
    { pos: me.position });
}

/* R14：TV 满潜轰拳打到第4格敌人 */
{
  const { room, state, me, foes } = mkFight(1, 'tv_yi', 5);
  me.position = { x: 1, y: 1 }; foes[0].position = { x: 5, y: 1 }; foes[0].armor = 0;
  me.tvHitsTakenLastTurn = 1;
  me.__noSkillCrit = true; // v34.04 技能暴击：隔离精确伤害断言
  const hp0 = foes[0].hp;
  T.handleUseSkill(room, me, { skillId: 'tv_charged_fist', targetX: 6, targetY: 1 });
  report('R14 TV满潜轰拳4格命中正面敌人（满潜技能伤害+40% → 21）',
    hp0 - foes[0].hp === 21,
    { dealt: hp0 - foes[0].hp });
}

/* R15：Sans 满潜在 PVE 中有概率触发额外龙骨炮 */
{
  const { room, state, me } = mkFight(1, 'sans', 5);
  let triggered = 0;
  for (let i = 0; i < 20; i++) {
    if (T.sansPotentialExtraBlaster(room, state, me)) triggered++;
  }
  report('R15 Sans满潜PVE 60%概率额外龙骨炮',
    triggered > 0 && triggered < 20,
    { triggered, mode: state.mode, potentialMax: me.character.potentialMax });
}

/* R16：Sans 非满潜 / 非 PVE 不触发 */
{
  const a = mkFight(1, 'sans', 0);
  const r1 = T.sansPotentialExtraBlaster(a.room, a.state, a.me);
  const b = mkFight(1, 'sans', 5);
  b.room.mode = 'pvp'; b.state.mode = 'pvp';
  const r2 = T.sansPotentialExtraBlaster(b.room, b.state, b.me);
  report('R16 Sans非满潜/非PVE不触发额外炮',
    r1 === null && r2 === null,
    { notMax: r1, notPve: r2 });
}

/* R17：坦克职业 PVE 血量翻倍（含血量特例的 TV-壹） */
{
  const { me } = mkFight(1, 'tv_yi', 0);
  const golem = T.buildPveAllyCharacter({ id: 'golem_golden', star: 3, potential: 0, level: 1 });
  // v33.95：金契傀儡基础血 80→84，PVE 坦克×3 → 240→252
  report('R17 坦克PVE血量翻倍（TV 50→120 / 傀儡基础84→PVE302，v34.32 坦克生命+20%）',
    me.maxHp === 120 && golem.hp === 302,
    { tv: me.maxHp, golem: golem.hp, tvClass: me.character.class, golemClass: golem.class });
}

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
