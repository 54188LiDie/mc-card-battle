// v32.92 专项测试：实体303强化（被动引爆/血镰刷新/瞬身刀翻倍/代码空间CD5与增益/虚化净化护盾/回刀刷新移动）
//                    + 史蒂夫加强（矿车方向位移牵引/末影珍珠范围普攻+50%/门板2格8伤AOE）
// 用法: node tools/test_v3292_303_steve.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8').replace(/\r\n/g, '\n');
const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8').replace(/\r\n/g, '\n').replace(/\r\n/g, '\n');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8').replace(/\r\n/g, '\n').replace(/\r\n/g, '\n');

/* ==================== 静态 ==================== */
report('S1 版本号 bump（local-server?v=92 / game?v=106 / sw 1.3.25x）',
  htmlSrc.includes('js/local-server.js?v=201') && htmlSrc.includes('js/game.js?v=230') &&
  swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.258'"), {});

report('S2 被动·血蚀共生加强：流血/侵蚀≥3层引爆 = 清层数 + 10+已损10%真伤 + 各附1层',
  lsSrc.includes('function detonate303Stacks(target, state, p303, type)') &&
  lsSrc.includes('if (cnt < 3) return null;') &&
  lsSrc.includes('target.effects = target.effects.filter(e => e.type !== type);') &&
  lsSrc.includes('10 + Math.floor(lostHp * 0.1)') &&
  lsSrc.includes("applyBleed(target, 1, state, p303, bonusDur);") &&
  lsSrc.includes("applyCorrosion(target, 1, state, p303, bonusDur);") &&
  lsSrc.includes("const boom = detonate303Stacks(target, state, p303, 'bleed');") &&
  lsSrc.includes("const boom = detonate303Stacks(target, state, p303, 'corrosion');"), {});

report('S3 血镰刷新CD（每回合限1次）+ 代码空间负面+1回合 helper',
  lsSrc.includes('if (bsCorrosionHit && !player.skillFlags.bsCdRefresh)') &&
  lsSrc.includes('player.__bsRefreshCdNow = true;') &&
  lsSrc.includes("if (skillId === 'blood_scythe' && player.__bsRefreshCdNow)") &&
  lsSrc.includes("player.skillCooldowns['blood_scythe'] = 0;") &&
  lsSrc.includes('function p303NegDur(player, state, baseDur)') &&
  lsSrc.includes('return p303InCodeSpace(player, state) ? (baseDur + 1) : baseDur;'), {});

report('S4 瞬身刀代码空间内伤害翻倍 + 回刀刷新移动',
  lsSrc.includes('const fbInCodeSpace = p303InCodeSpace(player, state);') &&
  lsSrc.includes('const fbDmg = fbInCodeSpace ? 20 : 10;') &&
  lsSrc.includes('applyDamage(t, fbDmg, state, player)') &&
  lsSrc.includes('if (state.actionUsed) state.actionUsed.move = false;') &&
  lsSrc.includes('【回刀·追击】'), {});

report('S5 代码空间 CD5 + 空间内攻击距离+1 + 负面+1',
  /id: 'code_space', name: '代码空间', cd: 5,/.test(lsSrc) &&
  lsSrc.includes('const csRange = p303InCodeSpace(player, state) ? 1 : 0;') &&
  lsSrc.includes('base + weatherRangeMod(state) + bonus + csRange') &&
  lsSrc.includes("duration: p303NegDur(owner, state, 1)"), {});

report('S6 虚化：切换形态清除负面 + 已损生命20%护盾',
  lsSrc.includes('const shiftShield = shieldByLevel(player, Math.floor(shiftLostHp * 0.2));') &&
  lsSrc.includes('if (shiftShield > 0) player.shield = (player.shield || 0) + shiftShield;') &&
  lsSrc.includes('player.effects = player.effects.filter(e => !shiftNegatives.includes(e.type));') &&
  lsSrc.includes('cleansed: shiftRemoved, shield: shiftShield'), {});

report('S7 史蒂夫·门板 2格8伤AOE',
  lsSrc.includes('// v32.92 史蒂夫加强：门板增加2格内所有敌人8点范围伤害') &&
  lsSrc.includes('const doorResult = applyDamage(t, 8, state, player);') &&
  lsSrc.includes('doorAoe: true'), {});

report('S8 史蒂夫·末影珍珠范围普攻+50%',
  lsSrc.includes('player.pearlAoeAttack = true;') &&
  lsSrc.includes('let pearlAoeDmg = 0;') &&
  lsSrc.includes('if (player.pearlAoeAttack) pearlAoeDmg = baseDamage;') &&
  lsSrc.includes("event: 'pearl_aoe_attack'"), {});

report('S9 史蒂夫·矿车方向位移+牵引每格6伤',
  lsSrc.includes('// v32.92 史蒂夫加强：矿车改为向一个方向位移最多4格，并牵引沿途目标') &&
  lsSrc.includes('for (let step = 1; step <= 4; step++)') &&
  lsSrc.includes('const dmg = applyDamage(enemy, 6, state, player);') &&
  lsSrc.includes('player.position = { x: curX, y: curY };') &&
  gjSrc.includes("else if (skillId === 'minecart') hintText = '🚋【矿车】") &&
  gjSrc.includes("if (skillId === 'minecart') {\n      // v32.92 矿车：高亮上下左右相邻格"), {});

report('S10 前端技能文案同步 + 服务端角色描述更新（矿车/门板/珍珠/303/虚化）',
  gjSrc.includes("'minecart':        { type: 'position', range: 4") &&
  gjSrc.includes("'door_shield':     { type: 'self', range: 0, desc: '获得10点护盾") &&
  gjSrc.includes('冲刺最多4格，牵引沿途目标每格6伤害') &&
  lsSrc.includes('处于空间内时攻击距离+1，且技能造成的负面效果持续时间+1回合') &&
  lsSrc.includes('切换时清除自身所有负面状态并获得护盾') &&
  lsSrc.includes('目标流血或侵蚀达到3层时再次施加会引爆全部层数'), {});

/* ==================== 运行时 ==================== */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
(function() {
  let s = 20261101 >>> 0;
  Math.random = function() {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
eval(lsSrc);
const T = window.LocalGameServer._test;

function plainBoard(state) {
  for (let y = 0; y < state.board.length; y++) {
    for (let x = 0; x < state.board[y].length; x++) {
      state.board[y][x] = { id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y };
    }
  }
}
function deepClone(o) { return JSON.parse(JSON.stringify(o)); }

function mkFight(charId) {
  const room = {
    id: 'r92', mode: 'pve',
    players: [
      { name: '我', characterId: charId },
      { name: '友', characterId: 'steve' },
      { name: '敌', characterId: 'steve' }
    ],
    ready: {}, spectators: [], pve: { stageId: 't' }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], ally = state.players[1], foe = state.players[2];
  me.id = 'p0'; ally.id = 'p1'; foe.id = 'p2';
  me.team = 0; ally.team = 0; foe.team = 1;
  me.isAI = false; ally.isAI = true; foe.isAI = true;
  // 用真实角色定义覆盖，确保技能表/CD正确
  if (charId === 'entity303') me.character = deepClone(T.__characters['entity303']);
  me.characterId = charId;
  room.players.forEach((p, i) => { p.id = state.players[i].id; });
  plainBoard(state);
  me.position = { x: 1, y: 2 };
  ally.position = { x: 0, y: 7 };
  foe.position = { x: 4, y: 2 };
  me.hp = me.maxHp; ally.hp = ally.maxHp; foe.hp = foe.maxHp;
  if (!me.skillCooldowns) me.skillCooldowns = {};
  if (!me.skillFlags) me.skillFlags = {};
  if (!me.effects) me.effects = [];
  state.currentPlayerIndex = 0;
  state.currentPlayerId = me.id;
  state.actionUsed = { move: false, attack: false, card: false, charge: false };
  return { room, state, me, ally, foe };
}

/* ---------- U1 被动引爆：流血≥3层 ---------- */
{
  const { state, me, foe } = mkFight('entity303');
  foe.maxHp = 100; foe.hp = 60; // 已损40 → 10+4=14真伤
  foe.effects = [{ type: 'bleed', duration: 3 }, { type: 'bleed', duration: 3 }, { type: 'bleed', duration: 3 }];
  const hpBefore = foe.hp;
  const boom = T.applyBleedBy303 ? T.applyBleedBy303(foe, 1, state, me) : T.detonate303Stacks(foe, state, me, 'bleed');
  report('U1 流血3层引爆：造成14真伤（10+已损40×10%），清除全部流血，各附1层流血/侵蚀',
    boom === 14 && foe.hp === hpBefore - 14 &&
    foe.effects.filter(e => e.type === 'bleed').length === 1 &&
    foe.effects.filter(e => e.type === 'corrosion').length === 1,
    { boom, hp: foe.hp, bleed: foe.effects.filter(e => e.type === 'bleed').length, corr: foe.effects.filter(e => e.type === 'corrosion').length });
}

/* ---------- U2 被动引爆：侵蚀≥3层 ---------- */
{
  const { state, me, foe } = mkFight('entity303');
  foe.maxHp = 100; foe.hp = 50; // 已损50 → 10+5=15真伤
  foe.effects = [{ type: 'corrosion', duration: 3 }, { type: 'corrosion', duration: 3 }, { type: 'corrosion', duration: 3 }, { type: 'corrosion', duration: 3 }];
  const beforeHp = foe.hp;
  const boom = T.detonate303Stacks(foe, state, me, 'corrosion');
  report('U2 侵蚀4层引爆：造成15真伤，清除全部侵蚀，各附1层流血/侵蚀',
    boom === 15 && foe.hp === beforeHp - 15 &&
    foe.effects.filter(e => e.type === 'corrosion').length === 1 &&
    foe.effects.filter(e => e.type === 'bleed').length === 1,
    { boom, hp: foe.hp, corr: foe.effects.filter(e => e.type === 'corrosion').length });
}

/* ---------- U3 未达3层不引爆 ---------- */
{
  const { state, me, foe } = mkFight('entity303');
  foe.effects = [{ type: 'bleed', duration: 3 }, { type: 'bleed', duration: 3 }];
  const beforeHp = foe.hp;
  const r = T.detonate303Stacks(foe, state, me, 'bleed');
  report('U3 流血仅2层不引爆（返回null，血量不变，层数保留）',
    r === null && foe.hp === beforeHp && foe.effects.filter(e => e.type === 'bleed').length === 2,
    { r, hp: foe.hp, layers: foe.effects.filter(e => e.type === 'bleed').length });
}

/* ---------- U4 代码空间判定 + 攻击距离+1 + 负面时长+1 ---------- */
{
  const { state, me, foe } = mkFight('entity303');
  const baseRange = T.effectiveAttackRange(state, me);
  state.codeSpace = { ownerId: me.id, team: me.team, cx: me.position.x, cy: me.position.y, radius: 5, roundsLeft: 4 };
  const inCs = T.p303InCodeSpace(me, state);
  const csRange = T.effectiveAttackRange(state, me);
  const durBase = T.p303NegDur(me, state, 2);
  // 移出空间后恢复
  me.position = { x: 7, y: 7 };
  const outCs = T.p303InCodeSpace(me, state);
  const outRange = T.effectiveAttackRange(state, me);
  const outDur = T.p303NegDur(me, state, 2);
  report('U4 代码空间内：判定true + 攻击距离+1 + 负面时长+1；移出后全部恢复',
    inCs === true && csRange === baseRange + 1 && durBase === 3 &&
    outCs === false && outRange === baseRange && outDur === 2,
    { baseRange, csRange, durBase, inCs, outCs, outRange, outDur });
}

/* ---------- U5 血镰命中侵蚀目标刷新CD（每回合限1次） ---------- */
{
  const { room, state, me, foe } = mkFight('entity303');
  foe.position = { x: 2, y: 2 }; // 血镰2格内
  foe.effects = [{ type: 'corrosion', duration: 3 }];
  me.skillCooldowns = {};
  T.handleUseSkill(room, me, { skillId: 'blood_scythe' });
  const cdAfter1 = me.skillCooldowns['blood_scythe'];
  // 第二次使用（伪造已过回合但同一回合标记仍在）——标记存在则不再刷新
  report('U5 血镰命中侵蚀目标：CD被刷新为0（第一轮）',
    cdAfter1 === 0 && me.skillFlags.bsCdRefresh === true,
    { cdAfter1, flag: me.skillFlags.bsCdRefresh });
}

/* ---------- U6 虚化：清负面 + 已损20%护盾 ---------- */
{
  const { room, state, me } = mkFight('entity303');
  me.hp = me.maxHp - 30; // 已损30 → 护盾6
  me.effects = [{ type: 'bleed', duration: 3 }, { type: 'stun', duration: 1 }, { type: 'vulnerable', duration: 2 }];
  const shieldBefore = me.shield || 0;
  T.handleUseSkill(room, me, { skillId: 'form_shift' });
  const cleaned = me.effects.filter(e => ['bleed','stun','vulnerable'].includes(e.type)).length;
  report('U6 虚化切换：清除负面 + 获得6护盾（已损30×20%）+ 切换到太刀形态',
    cleaned === 0 && (me.shield || 0) >= shieldBefore + 6 && me.formState === 'tachi',
    { cleaned, shield: me.shield, form: me.formState });
}

/* ---------- U7 回刀使用后刷新移动 ---------- */
{
  const { room, state, me, foe } = mkFight('entity303');
  foe.position = { x: 3, y: 2 }; // 同行3格内
  state.actionUsed.move = true;
  T.handleUseSkill(room, me, { skillId: 'reel_blade', targetId: foe.id });
  report('U7 回刀成功：actionUsed.move 被刷新为false',
    state.actionUsed.move === false, { move: state.actionUsed.move, foePos: foe.position });
}

/* ---------- U8 门板：2格8伤AOE ---------- */
{
  const { room, state, me, foe } = mkFight('steve');
  foe.position = { x: 2, y: 2 }; // 2格内
  const hpBefore = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'door_shield' });
  report('U8 门板：对2格内敌人造成8伤害（无暴击基础）',
    foe.hp <= hpBefore - 8, { before: hpBefore, after: foe.hp, dmg: hpBefore - foe.hp });
}

/* ---------- U9 末影珍珠：范围普攻标记 + 普攻溅射 ---------- */
{
  const { room, state, me, foe } = mkFight('steve');
  // 珍珠位移到空地(2,2)，然后敌方在周围
  T.handleUseSkill(room, me, { skillId: 'ender_pearl', targetX: 2, targetY: 2 });
  const flag = me.pearlAoeAttack === true && me.potPearlAtk === true;
  // 构造两名敌人：主目标(2,3) 与周围(3,3)
  const foe2 = state.players[1];
  foe.position = { x: 2, y: 3 };
  foe2.position = { x: 3, y: 3 };
  foe2.team = 1; // 改为敌方
  foe.hp = foe.maxHp; foe2.hp = foe2.maxHp;
  state.actionUsed.attack = false;
  T.handleAttack(room, me, { targetId: foe.id });
  const splashHit = foe2.hp < foe2.maxHp;
  report('U9 末影珍珠后普攻：标记置位 + 溅射命中主目标周围敌人',
    flag && splashHit && me.pearlAoeAttack === false,
    { flag, splashHit, cleared: me.pearlAoeAttack === false, foe2Hp: foe2.hp });
}

/* ---------- U10 矿车：方向位移+牵引沿途目标每格6伤 ---------- */
{
  const { room, state, me, foe } = mkFight('steve');
  // 玩家(1,2)，敌人在右侧(2,2)，选右方向
  foe.position = { x: 2, y: 2 };
  const hpBefore = foe.hp;
  const posBefore = { ...me.position };
  T.handleUseSkill(room, me, { skillId: 'minecart', targetX: 3, targetY: 2 });
  const moved = me.position.x > posBefore.x;
  const hurt = foe.hp <= hpBefore - 6;
  const pulled = foe.position.x > 2;
  report('U10 矿车向右冲刺：玩家位移+沿途敌人受6伤并被牵引',
    moved && hurt && pulled,
    { posBefore, posAfter: me.position, hpBefore, hpAfter: foe.hp, foePos: foe.position });
}

/* ---------- U11 瞬身刀代码空间内伤害翻倍 ---------- */
{
  const { room, state, me, foe } = mkFight('entity303');
  // 落到(2,2)，代码空间以(2,2)为中心，敌人在落点周围(3,2)
  me.formState = 'tachi'; // 瞬身刀属太刀形态技能组
  state.codeSpace = { ownerId: me.id, team: me.team, cx: 2, cy: 2, radius: 5, roundsLeft: 4 };
  foe.position = { x: 3, y: 2 };
  const hpBefore = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'flash_blade', targetX: 2, targetY: 2 });
  const dmg = hpBefore - foe.hp;
  report('U11 瞬身刀落于代码空间内：伤害翻倍为20',
    dmg >= 20, { dmg, hpBefore, hpAfter: foe.hp, inCs: true });
}

console.log('\n==== v32.92 RESULT: ' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail === 0 ? 0 : 1);
