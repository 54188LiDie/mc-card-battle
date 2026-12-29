/**
 * v33.44 专项测试：第三幕第一章《白银之城》
 *   A) 静态接线：幕/章节/五关/剧情/分支解锁/贴图/服务端机制/前端事件
 *   B) 运行时：盾兵120护甲光环、矛兵流血、弓箭手燃烧、巡逻守卫视野与增援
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

const srv = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const pve = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pcss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER local-server.js?v=195', idx.includes('js/local-server.js?v=195'));
report('VER js/game.js?v=224', idx.includes('js/game.js?v=224'));
report('VER pve.js?v=60', idx.includes('js/pve.js?v=60'));
report('VER pve.css?v=43', idx.includes('css/pve.css?v=43'));
report('VER sw 1.3.249', sw.includes('mc-card-battle-v1.3.249'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ============ A. 静态接线 ============ */
report('A1 第三幕与第十二章注册',
  /\{ id: 3, name: '白银之城'/.test(pve) &&
  /\{ id: 12, name: '白银之城', icon: '🏙️', open: true, act: 3/.test(pve) &&
  pcss.includes('grid-template-columns: repeat(3, minmax(0, 1fr))'));
report('A2 五关关卡齐全（含地牢分支）',
  ["id: '12-1'", "id: '12-2'", "id: '12-3'", "id: '12-4'", "id: '12-5'"].every(k => pve.includes(k)) &&
  pve.includes("branch: 'dungeon'") && pve.includes('goal: \'避开视野2格的巡逻守卫，击杀白银二世\''));
report('A3 第一关配置：2盾2矛1弓', (() => {
  const i = pve.indexOf("id: '12-1'");
  const seg = pve.slice(i, pve.indexOf("id: '12-2'"));
  return seg.includes("{ id: 'silver_shield', count: 2") &&
    seg.includes("{ id: 'silver_spearman', count: 2") &&
    seg.includes("{ id: 'silver_archer', count: 1") &&
    !/\{ id: '(?!silver_shield|silver_spearman|silver_archer)[a-z_]+', count:/.test(seg);
})());
report('A4 分支解锁：打赢12-1直开12-3 / 输了才开地牢12-2',
  pve.includes("if (stageId === '12-2') return !!(s.failedStages && s.failedStages['12-1']) || !!s.cleared['12-2'];") &&
  pve.includes("if (stageId === '12-3') return !!s.cleared['12-1'] || !!s.cleared['12-2'];") &&
  pve.includes('failedStages: {},     // v33.44') &&
  pve.includes("if (!win && st && st.id === '12-1')"));
report('A5 第三幕幕选择放开 act3',
  pve.includes('if (a !== 1 && a !== 2 && a !== 3) return;') &&
  pve.includes("(s.currentAct === 2 || s.currentAct === 3) ? s.currentAct : 1") &&
  pve.includes('if (curAct !== 1 && curAct !== 2 && curAct !== 3) curAct = 1;'));
report('A6 五关剧情脚本齐全',
  ['s12_1_pre','s12_1_post','s12_2_pre','s12_2_post','s12_3_pre','s12_3_post','s12_4_pre','s12_4_post','s12_5_pre','s12_5_post']
    .every(k => pve.includes(k + ':')));
report('A7 剧情要点：GOS汇报/单刀小队/芩真相/格灵科技/闭关锁国',
  pve.includes('GOS会长香蕉猫') &&
  (pve.includes('单刀小队，蝶四、blood、A营') || pve.includes('单刀小队，李蝶四号分身（蝶四）、刺客blood、A营')) &&
  pve.includes('芩') && pve.includes('格灵') && pve.includes('闭关锁国'));
report('A8 12-3 通关跳出救援 CG',
  pve.includes("st.id === '12-3'") && pve.includes('sc.seenCinematic.cg12_rescue') &&
  pve.includes("image: 'images/cg12/rescue.jpg'") && pve.includes('黑影从屋檐落下'));
report('A9b 香蕉猫注册为剧情立绘角色（不进商店/AI池）',
  srv.includes("'banana_cat': { id: 'banana_cat', name: 'GOS会长香蕉猫'") &&
  srv.includes("image: 'images/banana_cat_gos.jpg'") &&
  !/\'banana_cat_gos\'/.test(srv.slice(srv.indexOf('const AI_CHAR_POOL'), srv.indexOf('const AI_CHAR_POOL') + 3000)));
report('A9 三张贴图存在',
  fs.existsSync(path.join(WWW, 'images/banana_cat_gos.jpg')) &&
  fs.existsSync(path.join(WWW, 'images/mob_king_guard.jpg')) &&
  fs.existsSync(path.join(WWW, 'images/mob_boss_silver_ii.jpg')) &&
  fs.existsSync(path.join(WWW, 'images/cg12/rescue.jpg')));
report('A10 前端图鉴怪物定义（盾兵/矛兵/弓箭手/守卫/国王）',
  ['silver_shield','silver_spearman','silver_archer','dungeon_guard','boss_silver_guard','king_guard','boss_silver_ii']
    .every(k => new RegExp('\\b' + k + ': \\{').test(pve)));
report('A11 服务端怪物定义同步',
  ['silver_shield','silver_spearman','silver_archer','dungeon_guard','boss_silver_guard','king_guard','boss_silver_ii']
    .every(k => new RegExp('\\b' + k + ': \\{ id:').test(srv)));
report('A12 盾阵 120 护甲光环',
  srv.includes('shieldAura: { radius: 1, armor: 120 }') &&
  srv.includes('function pveShieldAuraArmor(state, target)') &&
  srv.includes('if (state && state.mode === \'pve\') effArmor += pveShieldAuraArmor(state, target);'));
report('A13 矛兵流血 / 弓箭手燃烧',
  srv.includes('attackBleed: { stacks: 1, duration: 3 }') &&
  srv.includes('attackBurn: { damage: 4, duration: 2 }') &&
  srv.includes('function pveMobApplyAttackEffects') &&
  srv.includes('pveMobApplyAttackEffects(room, state, player, target, finalDamage);'));
report('A14 潜行守卫视野2格巡逻 + 加入战斗',
  srv.includes('patrolVision: 2') &&
  srv.includes('function pvePatrolGuardTurn(room, me, def)') &&
  srv.includes('function pvePatrolGuardDetect(room, state)') &&
  srv.includes('if (def.patrolVision && aiPlayer.pveDormantGuard) return pvePatrolGuardTurn(room, aiPlayer, def);') &&
  srv.includes('pvePatrolGuardDetect(room, state);\n  checkGameOver(room);'));
report('A15 未发现守卫不计入通关目标 / 攻击守卫会暴露',
  srv.includes('p.team === 1 && p.alive && !p.pveDormantGuard') &&
  srv.includes("if (target && target.pveDormantGuard) pveActivatePatrolGuard(room, state, target, '被攻击');"));
report('A16 守卫长【军令】增援机制',
  /mechanic: \{ type: 'summon', mob: 'silver_spearman', count: 1 \}/.test(srv) &&
  srv.includes("} else if (type === 'summon') {") && srv.includes("state.players.push(clone);"));
report('A17 章末武器白银之刃',
  pve.includes('w12_silver_edge') && pve.includes("passive: { id: 'silver_edge'") &&
  srv.includes("wpnPassiveId === 'silver_edge'"));
report('A18 前端事件演出接线',
  gm.includes("case 'pve_guard_alert':") && gm.includes("case 'pve_attack_bleed':") && gm.includes("case 'pve_attack_burn':"));
report('A19 地狱模式怪物强化：倍率/下限/狂热',
  pve.includes('var HELL_BASE = 5.00, HELL_PER_LEVEL = 0.05, HELL_MAX = 8.00, HELL_BOSS_HP_FLOOR = 10000;') &&
  srv.includes('const PVE_HELL = { base: 5.00, perLevel: 0.05, max: 8.00, bossHpFloor: 10000 };') &&
  srv.includes('atkMul: 1 + (scale - 1) * 1.10,') &&
  srv.includes('armorAdd: Math.floor((scale - 1) * 9),') &&
  srv.includes('hellFury: true') &&
  srv.includes('moveRange: d.moveRange + (o.hellFury ? 1 : 0),') &&
  srv.includes('Math.round(hpDmg * 0.12)') &&
  gm.includes("'pveHellFury':      ['💀', '地狱狂热']"));
report('A19b PVP排位赛：加载后模式选择 + 排位/休闲分流',
  idx.includes('id="pvp-queue-select"') &&
  idx.includes("onclick=\"showPvpQueueSelect()\"") &&
  idx.includes("selectPvpQueue('ranked')") &&
  idx.includes("selectPvpQueue('casual')") &&
  gm.includes("var RANK_KEY = 'mc_rank_v1';") &&
  gm.includes("var RANK_WIN = 90;") && gm.includes("var RANK_KILL = 20;") && gm.includes("var RANK_LOSE = -60;") &&
  gm.includes("{ name: '木板', stars: 3 }") && gm.includes("{ name: '基岩', stars: Infinity }") &&
  gm.includes("queueType: State.pvpQueueType === 'ranked' ? 'ranked' : 'casual'") &&
  srv.includes("const qKey = queueType + ':' + modeKey;") &&
  srv.includes("queueType: room.queueType || 'casual'"));
report('A19c 溺尸王形态强化与三技能护盾',
  srv.includes('drownedMeleeArmor: Math.round(((charData.armor || 0) + 3) * 1.5)') &&
  srv.includes('player.attack = Math.max(1, Math.round(dBaseAtk * 1.25));') &&
  srv.includes('player.armor = dMeleeArmor;') &&
  srv.includes('const dShield = shieldByLevel(player, 20);') &&
  srv.includes("source: 'drowned_form_switch'"));
report('A20 测试钩子齐全',
  /_test: \{[\s\S]{0,9000}PVE_MONSTER_DEFS: PVE_MONSTER_DEFS,[\s\S]{0,600}pveShieldAuraArmor:/.test(srv) &&
  srv.includes('pvePatrolGuardDetect: pvePatrolGuardDetect,') && srv.includes('checkGameOver: checkGameOver,'));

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
function mkRoster(kinds) {
  // kinds[0] 固定为玩家小队，其余为怪物
  const players = kinds.map(function (k, i) {
    if (typeof k === 'string' && T.PVE_MONSTER_DEFS[k]) {
      return { name: T.PVE_MONSTER_DEFS[k].name, character: T.buildPveMonsterCharacter(k) };
    }
    return { name: '英雄' + i, character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }) };
  });
  const room = { id: 'rv344', mode: 'pve', players, ready: {}, spectators: [], pve: { stageId: '12-1' } };
  const state = T.createGameState(room);
  room.state = state;
  state.players.forEach(function (p, i) { p.id = 'p' + i; p.team = i === 0 ? 0 : 1; p.isAI = i > 0; });
  room.players.forEach(function (p, i) { p.id = state.players[i].id; });
  plainBoard(state);
  state.players.forEach(function (p) { p.hp = p.maxHp; p.shield = 0; p.effects = []; });
  return { room, state, hero: state.players[0], mobs: state.players.slice(1) };
}

/* R1：盾兵光环半径内 +120 护甲 */
{
  const { state, mobs } = mkRoster(['hero', 'silver_shield', 'silver_spearman']);
  mobs[0].position = { x: 3, y: 3 };
  mobs[1].position = { x: 4, y: 3 };
  const near = T.pveShieldAuraArmor(state, mobs[1]);
  mobs[1].position = { x: 7, y: 6 };
  const far = T.pveShieldAuraArmor(state, mobs[1]);
  report('R1 盾阵：相邻+120甲，远离后为0', near === 120 && far === 0, { near, far });
}

/* R2：真实伤害结算吃盾阵减伤 */
{
  const given = mkRoster(['hero', 'silver_shield', 'silver_spearman']);
  given.mobs[0].position = { x: 3, y: 3 };
  given.mobs[1].position = { x: 4, y: 3 };
  const dmgNearGiven = T.applyDamage(given.mobs[1], 200, given.state, given.hero, {});
  const nearDealt = dmgNearGiven && dmgNearGiven.hpDamage;
  const alone = mkRoster(['hero', 'silver_spearman']);
  alone.mobs[0].position = { x: 2, y: 2 };
  const dmgAlone = T.applyDamage(alone.mobs[0], 200, alone.state, alone.hero, {});
  const aloneDealt = dmgAlone && dmgAlone.hpDamage;
  report('R2 盾阵实际减伤120点', nearDealt === 76 && aloneDealt === 196, { nearDealt, aloneDealt });
}

/* R3：矛兵普攻施加流血 */
{
  const { room, state, hero, mobs } = mkRoster(['hero', 'silver_spearman']);
  mobs[0].position = { x: 3, y: 3 };
  hero.position = { x: 4, y: 3 };
  T.pveMobApplyAttackEffects(room, state, mobs[0], hero, 10);
  report('R3 矛兵命中附加流血', hero.effects.some(e => e.type === 'bleed'), { effects: hero.effects });
}

/* R4：弓箭手普攻施加燃烧 */
{
  const { room, state, hero, mobs } = mkRoster(['hero', 'silver_archer']);
  mobs[0].position = { x: 3, y: 3 };
  hero.position = { x: 6, y: 3 };
  T.pveMobApplyAttackEffects(room, state, mobs[0], hero, 10);
  report('R4 弓箭手命中附加燃烧', hero.effects.some(e => e.type === 'burn' && e.damage === 4), { effects: hero.effects });
}

/* R5：守卫视野2格触发，加入战斗后数值暴涨 */
{
  const { room, state, hero, mobs } = mkRoster(['hero', 'king_guard']);
  const guard = mobs[0];
  guard.position = { x: 1, y: 1 };
  hero.position = { x: 5, y: 5 };
  const before = T.pvePatrolGuardDetect(room, state);
  const atk0 = guard.attack, armor0 = guard.armor, hp0 = guard.maxHp;
  hero.position = { x: 2, y: 2 };
  const after = T.pvePatrolGuardDetect(room, state);
  report('R5 视野2格：远处不触发，靠近后守卫加入战斗且数值暴涨',
    before === 0 && after === 1 && guard.pveDormantGuard === false &&
    guard.attack === atk0 + 12 && guard.armor === armor0 + 10 && guard.maxHp === Math.round(hp0 * 1.5),
    { before, after, atk0, atk1: guard.attack, armor0, armor1: guard.armor, hp0, hp1: guard.maxHp });
}

/* R6：未被发现的守卫不阻挡刺杀胜利 */
{
  const { room, state, hero, mobs } = mkRoster(['hero', 'boss_silver_ii', 'king_guard']);
  const king = mobs[0], guard = mobs[1];
  guard.position = { x: 1, y: 1 };
  hero.position = { x: 5, y: 5 };
  king.alive = false;
  T.checkGameOver(room);
  report('R6 国王死亡即通关（潜行守卫不计入）', state.winner === 'players' && guard.pveDormantGuard === true,
    { winner: state.winner, dormant: guard.pveDormantGuard });
}

/* R7：军令召来援兵 */
{
  const { room, state, mobs } = mkRoster(['hero', 'boss_silver_guard', 'silver_spearman']);
  const boss = mobs[0];
  boss.position = { x: 4, y: 4 };
  const before = state.players.length;
  T.pveBossMechanic(room, state, boss, boss, {
    id: 'call_reinforce', name: '军令', vfx: 'summon',
    mechanic: { type: 'summon', mob: 'silver_spearman', count: 1 }
  }, 0);
  const after = state.players.length;
  report('R7 【军令】追加一名长矛兵援军', after === before + 1 &&
    state.players[after - 1].characterId === 'mob_silver_spearman',
    { before, after, last: state.players[after - 1] && state.players[after - 1].name });
}

/* R8：攻击巡逻守卫立即暴露 */
{
  const { room, state, hero, mobs } = mkRoster(['hero', 'king_guard']);
  const guard = mobs[0];
  guard.position = { x: 1, y: 1 };
  hero.position = { x: 6, y: 6 };
  T.pveActivatePatrolGuard(room, state, guard, '被攻击');
  report('R8 主动攻击守卫也会触发加入战斗', guard.pveDormantGuard === false && guard._pveGuardAlertReason === '被攻击',
    { dormant: guard.pveDormantGuard, reason: guard._pveGuardAlertReason });
}

/* R9：地狱模式倍率与【地狱狂热】吸血 */
{
  const cfg = T.pveDifficultyScale('hell', 30);
  const zombie = T.buildPveMonsterCharacter('zombie', cfg);
  const boss = T.buildPveMonsterCharacter('boss_magma', cfg);
  report('R9 地狱强化：更高倍率 / 移动+1 / BOSS血量下限10000 / 狂热标记',
    cfg.hellFury === true && cfg.hpMul > 5 && cfg.atkMul > 5 && cfg.armorAdd > 20 &&
    zombie.pveHellFury === true && zombie.moveRange === 3 && boss.maxHp >= 10000,
    { scale: cfg.scale, hpMul: cfg.hpMul, atkMul: cfg.atkMul, armorAdd: cfg.armorAdd,
      zMove: zombie.moveRange, bossHp: boss.maxHp });

  const room = { id: 'rv344h', mode: 'pve', players: [], ready: {}, spectators: [], pve: { stageId: 'hell' } };
  const state = { mode: 'pve', players: [], board: [[{ passable: true }]], log: [], turn: 1 };
  const attacker = { id: 'h1', name: '地狱怪', team: 1, alive: true, hp: 50, maxHp: 100, pveHellFury: true, damageDealt: 0 };
  const victim = { id: 'v1', name: '目标', team: 0, alive: true, hp: 200, maxHp: 200, armor: 0, shield: 0, effects: [], position: { x: 0, y: 0 } };
  state.players = [attacker, victim];
  T.pveMobHit(room, state, attacker, victim, 50, {});
  report('R10 地狱狂热：造成伤害后按12%回血', attacker.hp === 56, { hp: attacker.hp });
}

/* R11：溺尸王形态百分比加成 + 三技能20护盾 */
{
  const players = [{ name: '溺尸王', characterId: 'drowned_king', character: T.buildPveAllyCharacter({ id: 'drowned_king', star: 3, potential: 0, level: 1 }) }];
  const room = { id: 'rv344d', mode: '1v1', players, ready: {}, spectators: [] };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0];
  me.id = 'p0'; me.team = 0; state.currentPlayerIndex = 0; state.currentPlayerId = me.id;
  state.actionUsed = { move: false, attack: true, card: false, charge: false, skill: false };
  const meleeArmor = me.armor, meleeAtk = me.attack;
  T.handleUseSkill(room, me, { skillId: 'drowned_form_switch' });
  const ranged = { form: me.drownedForm, atk: me.attack, armor: me.armor, range: me.attackRange, shield: me.shield };
  me.skillCooldowns = {};
  state.actionUsed.skill = false;
  T.handleUseSkill(room, me, { skillId: 'drowned_form_switch' });
  const melee = { form: me.drownedForm, atk: me.attack, armor: me.armor, range: me.attackRange, shield: me.shield };
  report('R11 溺尸王：近战护甲+50% / 远程攻击+25% / 转换获得20护盾',
    meleeArmor === 11 && meleeAtk === 5 &&
    ranged.form === 'ranged' && ranged.atk === 6 && ranged.armor === 4 && ranged.range === 4 && ranged.shield === 20 &&
    melee.form === 'melee' && melee.atk === 5 && melee.armor === 11 && melee.range === 2 && melee.shield === 40,
    { meleeArmor, meleeAtk, ranged, melee });
}

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
