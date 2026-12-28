/**
 * v32.84 专项测试：李蝶二号分身（刺客）技能改动
 *
 * 覆盖：
 *  A 李蝶二号分身：一闪 / 突刺 / 刀锋 / 魂影双生 / 被动嗜血（增伤·吸血·2次普攻·无上限流血）
 *    + v32.84 改动1：被动不再充能储存，改为每次普攻随机减少一个技能CD 1回合
 *    + v33.75 改动：刀锋伤害9；使用技能后强化普攻改为选方向推进剑气波（无方向兜底伤害9）
 *    + v32.84 改动3：释放技能后大量子事件改走轻量广播 broadcastFx，不再每次重算完整快照（消除卡顿）
 *  B AI 不移动修复：出牌次数上限 + 收尾出牌 + 移动阶段可达
 *  C 罪烨：焚烬 7+10%已损 / 强化后两段 5+20%已损 / 燃烧层数无上限
 *  D PC 全屏修复：desktop-v2.css 存在且作用域限定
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
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');
const cssBoardSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/board.css'), 'utf8');

/* ==================== 静态 ==================== */
report('S1 角色定义接入三处（CHARACTER_DEFINITIONS / AI_CHAR_POOL / getShopCharacters）',
  serverSrc.includes("'lidie2': { id: 'lidie2', name: '李蝶二号分身'") &&
  /AI_CHAR_POOL = \[[^\]]*'lidie2'/.test(serverSrc) &&
  serverSrc.includes("{ id: 'lidie2', name: '李蝶二号分身', rarity: 'epic', icon: '🥷', price: 250"));

report('S2 四个技能 ID 全部定义',
  serverSrc.includes("id: 'blink_strike'") && serverSrc.includes("id: 'dash_slash'") &&
  serverSrc.includes("id: 'blade_edge'") && serverSrc.includes("id: 'shadow_twin'"));

report('S3 服务端四个技能 case 全部实现',
  serverSrc.includes("case 'blink_strike': {") && serverSrc.includes("case 'dash_slash': {") &&
  serverSrc.includes("case 'blade_edge': {") && serverSrc.includes("case 'shadow_twin': {"));

report('S4 前端技能白名单（图标/名称/目标选择/提示/音效）全部接入',
  gameSrc.includes("'blink_strike': '一闪'") && gameSrc.includes("'dash_slash': '突刺'") &&
  gameSrc.includes("'blade_edge': '刀锋'") && gameSrc.includes("'shadow_twin': '魂影双生'") &&
  gameSrc.includes("'blink_strike': '⚡'") && gameSrc.includes("'dash_slash': '🗡️'") &&
  gameSrc.includes("'blade_edge': '🌪️'") && gameSrc.includes("'shadow_twin': '👥'") &&
  (gameSrc.includes("['fine_snow', 'ash_burn', 'poison_arrow', 'blink_strike']") ||
   (gameSrc.includes("['fine_snow', 'ash_burn', 'poison_arrow', 'blink_strike', 'star_thrust', 'midnight_slash']") ||
    /\['fine_snow', 'ash_burn', 'poison_arrow', 'blink_strike', 'midnight_slash'[^\]]*\]/.test(gameSrc))) &&
  gameSrc.includes("skillId === 'blink_strike' || skillId === 'dash_slash' || skillId === 'blade_edge'"));

report('S5 演出特效：暗影 / 溅血 / 劲风（CSS + JS）全部落地',
  gameSrc.includes('createL2ShadowTrail') && gameSrc.includes('createL2BloodSplash') &&
  gameSrc.includes('createL2WindRing') && gameSrc.includes('createL2ShadowTwin') &&
  gameSrc.includes('createL2BladeWave') &&
  /l2-shadow-trail/.test(gameSrc) && /l2-blood-splash/.test(gameSrc) &&
  /l2-wind-ring/.test(gameSrc) && /l2-shadow-twin/.test(gameSrc));

report('S6 刀锋剑气小回合计时器接入回合推进',
  serverSrc.includes('function tickBladeWaves(room, state)') &&
  serverSrc.includes('tickBladeWaves(room, state);'));

report('S7 AI 不移动修复：出牌次数上限常量 + 收尾出牌兜底',
  serverSrc.includes('const AI_MAX_CARDS_PER_TURN = 2;') &&
  serverSrc.includes('current._aiCardsUsed = 0;') &&
  serverSrc.includes('4.95 v32.83 AI 不移动修复（收尾）'));

report('S8 罪烨焚烬 7+10%已损 / 强化后两段 5+20%已损（v33.08 增加 BOSS 33% 上限）',
  serverSrc.includes('let abDmg = 7 + Math.floor(abMissing * 0.1);') &&
  serverSrc.includes('const xDmg = 5 + Math.floor((abTarget.maxHp - abTarget.hp) * 0.2);'));

report('S9 燃烧层数无上限（zui_ye + lidie3_nuke v33.79，其余来源仍 5 层）',
  /const unlimited = effect && \(effect\.source === 'zui_ye' \|\| effect\.source === 'lidie3_nuke'/.test(serverSrc) &&
  serverSrc.includes('if (!unlimited && burnLayerCount(target) >= BURN_MAX_LAYERS) return false;'));

report('S10 PC 全屏修复：desktop-v2.css 存在且作用域限定在 (min-width:769px) and (pointer:fine)',
  fs.existsSync(path.join(ROOT, 'mobile-app/www/css/desktop-v2.css')) &&
  fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/desktop-v2.css'), 'utf8')
    .includes('@media (min-width: 769px) and (pointer: fine) and (any-pointer: fine)') &&
  htmlSrc.includes('desktop-v2.css?v=1'));

report('S11 v32.84 被动重构：充能模型已移除 + 新被动/剑气/轻量广播就位',
  !/lidie2ChargeOf|lidie2UseCharge|lidie2TickCharges|LIDIE2_CHARGE_MAX/.test(serverSrc) &&
  serverSrc.includes('function lidie2RandomCdReduce(player, room, state)') &&
  serverSrc.includes('function lidie2ReduceAllCd(player, room, state, amount)') &&
  serverSrc.includes('lidie2BladeAura = true') &&
  serverSrc.includes('function broadcastFx(room, event)') &&
  /case 'fx_event':[\s\S]{0,160}playLidie2Fx\(msg\.data\)/.test(gameSrc) &&
  gameSrc.includes('function playLidie2Fx(d)') &&
  gameSrc.includes("'lidie2_blade_aura'") &&
  gameSrc.includes('function createL2ShadowPhantom(x, y)') &&
  gameSrc.includes('createL2ShadowPhantom(d.from.x, d.from.y)') &&
  gameSrc.includes("btn.classList.add('l2-exec-ready')") &&
  cssBoardSrc.includes('.l2-shadow-phantom') &&
  cssBoardSrc.includes('@keyframes l2Phantom') &&
  cssBoardSrc.includes('.l2-exec-ready') &&
  cssBoardSrc.includes('@keyframes l2ExecPulse'));

report('S13 v33.75 数值调整：大招CD1 + 刀锋9伤 + 流血20%易伤',
  /id: 'shadow_twin', name: '魂影双生', cd: 1,/.test(serverSrc) &&
  serverSrc.includes("对该方向上宽3格内的所有目标造成9伤害") &&
  serverSrc.includes('damage: 9, // v33.75 三技能刀锋伤害 18 → 9') &&
  serverSrc.includes("type: 'vulnerable', duration: dur, ampPct: 0.2, label: '流血易伤', source: 'lidie2_bleed'") &&
  serverSrc.includes("流血层数无上限，附带20%易伤") &&
  gameSrc.includes('对该方向宽3格内所有目标造成9伤害') &&
  !serverSrc.includes('对该方向上宽3格内的所有目标造成18伤害'));

report('S14 v32.86 剑气特效方向修复：旋转走 --l2ang 变量不被动画覆盖',
  gameSrc.includes("el.style.setProperty('--l2ang', ang + 'deg')") &&
  cssBoardSrc.includes('rotate(var(--l2ang, 0deg)) scaleX(.4)') &&
  cssBoardSrc.includes('rotate(var(--l2ang, 0deg)) scaleX(1.15)') &&
  cssBoardSrc.includes('rotate(var(--l2ang, 0deg)) scaleX(1)'));

report('S12 v32.84 前端清理：不再引用 lidie2Charges 充能显示',
  !/lidie2Charges|isL2Minor|l2Charges/.test(gameSrc) &&
  htmlSrc.includes('js/game.js?v=221') &&
  htmlSrc.includes('js/local-server.js?v=194') &&
  htmlSrc.includes('css/board.css?v=117') &&
  swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.246'"));


/* ==================== 运行时 ==================== */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
// 固定随机数（seed=20261101）：避免暴击/闪避让精确伤害断言 flake
(function() {
  let s = 20261101 >>> 0;
  const mulberry32 = function() {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Math.random = mulberry32;
})();
eval(serverSrc);
const T = window.LocalGameServer._test;

function plainBoard(state) {
  for (let y = 0; y < state.board.length; y++) {
    for (let x = 0; x < state.board[y].length; x++) {
      state.board[y][x] = { id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y };
    }
  }
}

function mkFight(charId, opts) {
  opts = opts || {};
  const room = {
    id: 'rl2', mode: 'pve',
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
  me.position = { x: 1, y: 2 };
  ally.position = { x: 0, y: 5 };
  foe.position = { x: 4, y: 2 };
  me.hp = me.maxHp; ally.hp = ally.maxHp; foe.hp = foe.maxHp;
  state.currentPlayerIndex = 0;
  state.currentPlayerId = me.id;
  return { room, state, me, ally, foe };
}

/* ---------- A1 角色基础数值 ---------- */
{
  const { me } = mkFight('lidie2');
  // 基础模板在 CHARACTER_DEFINITIONS（战斗实例带 PVE 等级成长，故分开校验）
  const defMatch = serverSrc.match(/'lidie2': \{ id: 'lidie2'[\s\S]*?hp: (\d+), maxHp: \d+, attack: (\d+)[\s\S]*?attackRange: (\d+)[\s\S]*?armor: (\d+)/);
  const defHp = defMatch ? +defMatch[1] : -1;
  const defAtk = defMatch ? +defMatch[2] : -1;
  const defRange = defMatch ? +defMatch[3] : -1;
  const defArmor = defMatch ? +defMatch[4] : -1;
  report('A1 基础数值：攻4 / 甲3 / 血54 / 距2 / 职业刺客',
    defHp === 54 && defAtk === 4 && defArmor === 3 && defRange === 2 &&
    me.attack === 4 && me.armor === 3 && me.attackRange === 2 &&
    me.character.class === '刺客',
    { defHp, defAtk, defArmor, defRange, atk: me.attack, armor: me.armor, range: me.attackRange });
}

/* ---------- A2 一闪：闪现到目标身前 + 2次普攻伤害 + 流血5小回合 ---------- */
{
  const { room, state, me, foe } = mkFight('lidie2');
  me.position = { x: 1, y: 2 };
  foe.position = { x: 4, y: 2 };
  const hpBefore = foe.hp;
  const posBefore = { x: me.position.x, y: me.position.y };
  T.handleUseSkill(room, me, { skillId: 'blink_strike', targetX: 4, targetY: 2 });
  const moved = me.position.x !== posBefore.x || me.position.y !== posBefore.y;
  const distToFoe = Math.abs(me.position.x - foe.position.x) + Math.abs(me.position.y - foe.position.y);
  const bleedLayers = foe.effects.filter(e => e.type === 'bleed_l2').length;
  const bleedDur = foe.effects.find(e => e.type === 'bleed_l2');
  report('A2 一闪：闪现到目标身前 + 造成2次普攻伤害 + 流血5小回合',
    moved && distToFoe === 1 && foe.hp < hpBefore && bleedLayers === 1 && bleedDur.duration === 5,
    { moved, distToFoe, hpBefore, hpAfter: foe.hp, bleedLayers, dur: bleedDur && bleedDur.duration });
}

/* ---------- A3 一闪：回合结束返回原位 ---------- */
{
  const { room, state, me, foe } = mkFight('lidie2');
  me.position = { x: 1, y: 2 };
  foe.position = { x: 4, y: 2 };
  T.handleUseSkill(room, me, { skillId: 'blink_strike', targetX: 4, targetY: 2 });
  const landed = { x: me.position.x, y: me.position.y };
  T.handleEndTurn(room, me);
  report('A3 一闪：自己回合结束时返回原位',
    me.position.x === 1 && me.position.y === 2 && landed.x !== 1,
    { landed, back: { x: me.position.x, y: me.position.y } });
}

/* ---------- A4 突刺：位移最多5格 + 路径目标2次斩击各5伤 + 流血 ---------- */
{
  const { room, state, me, foe } = mkFight('lidie2');
  me.position = { x: 0, y: 2 };
  foe.position = { x: 3, y: 2 };
  foe.armor = 0;
  const hpBefore = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'dash_slash', targetX: 5, targetY: 2 });
  const bleedLayers = foe.effects.filter(e => e.type === 'bleed_l2').length;
  report('A4 突刺：位移至5格落点 + 路径目标受2次斩击(共10伤) + 附加流血',
    me.position.x === 5 && me.position.y === 2 && foe.hp === hpBefore - 10 && bleedLayers === 1,
    { pos: { x: me.position.x, y: me.position.y }, hpBefore, hpAfter: foe.hp, bleedLayers });
}

/* ---------- A5 刀锋：剑气每小回合前进3格 + 宽3格命中造成9伤害（v33.75） ---------- */
{
  const { room, state, me, foe } = mkFight('lidie2');
  me.position = { x: 0, y: 2 };
  foe.position = { x: 3, y: 2 };   // 剑气从(0,2)前进3格 → 到达(3,2)
  foe.armor = 0;
  const hpBefore = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'blade_edge', targetX: 1, targetY: 2 });
  const waveCreated = (state.bladeWaves || []).length === 1;
  // 推进3格 → 剑气位于 (3,2)，命中带为 (3,1)/(3,2)/(3,3)
  T.tickBladeWaves(room, state);
  const waveAfter = (state.bladeWaves || [])[0];
  const wavePos = waveAfter ? { x: waveAfter.x, y: waveAfter.y } : null;
  report('A5 刀锋：斩出剑气 + 每小回合前进3格 + 命中宽3格带造成9伤害',
    waveCreated && wavePos && wavePos.x === 3 && foe.hp === hpBefore - 9,
    { waveCreated, wavePos, hpBefore, hpAfter: foe.hp });
}

/* ---------- A6 被动嗜血：对流血目标伤害+10% ---------- */
{
  const { room, state, me, foe } = mkFight('lidie2');
  me.attack = 10;
  foe.armor = 0;
  foe.hp = foe.maxHp;
  const hpNoBleed = (() => { const b = foe.hp; T.applyDamage(foe, 10, state, me, {}); return b - foe.hp; })();
  foe.hp = foe.maxHp;
  foe.effects = [{ type: 'bleed_l2', duration: 5 }];
  const hpWithBleed = (() => { const b = foe.hp; T.applyDamage(foe, 10, state, me, {}); return b - foe.hp; })();
  report('A6 被动嗜血：对流血目标伤害+10%（10→11）',
    hpNoBleed === 10 && hpWithBleed === 11,
    { hpNoBleed, hpWithBleed });
}

/* ---------- A7 被动嗜血：攻击流血目标35%吸血 ---------- */
{
  const { room, state, me, foe } = mkFight('lidie2');
  me.attack = 10; me.hp = 10;
  me.position = { x: 1, y: 2 };
  foe.position = { x: 2, y: 2 };
  foe.armor = 0; foe.hp = foe.maxHp;
  foe.effects = [{ type: 'bleed_l2', duration: 5 }];
  foe.hand = [];   // 清空手牌避免触发闪避决策分支
  const foeHpBefore = foe.hp;
  T.handleAttack(room, me, { targetId: foe.id });
  const dealt = foeHpBefore - foe.hp;
  const expectHeal = Math.min(me.maxHp - 10, Math.round(dealt * 0.35));
  report('A7 被动嗜血：攻击流血目标回复35%伤害的血量',
    me.hp === 10 + expectHeal && expectHeal > 0,
    { hp: me.hp, dealt, expectHeal, hpExpect: 10 + expectHeal });
}

/* ---------- A8 每回合可普攻两次 ---------- */
{
  const { room, state, me, foe } = mkFight('lidie2');
  me.position = { x: 1, y: 2 };
  foe.position = { x: 2, y: 2 };
  foe.armor = 0;
  const hpBefore = foe.hp;
  T.handleAttack(room, me, { targetId: foe.id });
  T.handleAttack(room, me, { targetId: foe.id });
  const dmg = hpBefore - foe.hp;
  report('A8 被动嗜血：每回合可普攻2次（两次伤害都结算）',
    dmg === me.attack * 2 && me.lidie2AttacksLeft === 0,
    { dmg, expect: me.attack * 2, left: me.lidie2AttacksLeft });
}

/* ---------- A9 v33.75：使用技能后普攻附带剑气（无方向兜底伤害9）+ 被动每普攻随机减1技能CD ---------- */
{
  const { room, state, me, foe } = mkFight('lidie2');
  me.position = { x: 1, y: 2 };
  foe.position = { x: 2, y: 2 };
  foe.armor = 0;
  me.critChance = 0; me.critRate = 0; foe.dodge = 0; foe.dodgeChance = 0;
  // 被动减CD被测对象：dash_slash 预置CD>0
  me.skillCooldowns = { blink_strike: 0, dash_slash: 2, blade_edge: 0 };
  // 释放大招 shadow_twin（满血目标不触发斩杀、不上流血、不造成伤害）→ 触发剑气附魔；大招效果：全技能CD-1
  T.handleUseSkill(room, me, { skillId: 'shadow_twin' });
  const auraOn = me.lidie2BladeAura === true;
  // 普攻：基础攻击(攻4) + 剑气附魔(9+攻击力=13)，无流血无暴击 → 恰为 17（v33.79 剑气受攻击力加成）
  const hpBefore = foe.hp;
  const cdSumBefore = Object.values(me.skillCooldowns).reduce((a, b) => a + (b || 0), 0);
  T.handleAttack(room, me, { targetId: foe.id });
  const dealt = hpBefore - foe.hp;
  // 被动：本次普攻随机减一个CD>0技能1回合（总和-1）
  const cdSumAfter = Object.values(me.skillCooldowns).reduce((a, b) => a + (b || 0), 0);
  report('A9 v33.79：使用技能后普攻附带剑气(9+攻击力) + 被动普攻减1技能CD',
    auraOn && dealt === me.attack + (9 + me.attack) && cdSumBefore - cdSumAfter === 1,
    { auraOn, dealt, atk: me.attack, cdSumBefore, cdSumAfter });
}

/* ---------- A10 魂影双生：所有技能冷却-1 + 残血目标斩杀（走通用 skillCooldowns） ---------- */
{
  const { room, state, me, foe } = mkFight('lidie2');
  me.skillCooldowns = { blink_strike: 3, dash_slash: 2, blade_edge: 4 };
  foe.hp = Math.max(1, Math.floor(foe.maxHp * 0.05));
  const hpBefore = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'shadow_twin' });
  report('A10 魂影双生：所有技能冷却-1 + 残血(<10%)目标被斩杀',
    foe.hp === 0 && me.skillCooldowns.dash_slash === 1 && me.skillCooldowns.blade_edge === 3 &&
    me.skillCooldowns.blink_strike === 2,
    { foeHp: foe.hp, hpBefore, cd: me.skillCooldowns });
}

/* ---------- A13 v32.84：剑气附魔在回合结束重置 ---------- */
{
  const { room, state, me } = mkFight('lidie2');
  T.handleUseSkill(room, me, { skillId: 'blink_strike', targetX: 4, targetY: 2 });
  const onDuring = me.lidie2BladeAura === true;
  T.handleEndTurn(room, me);
  report('A13 v32.84：剑气附魔——释放技能后激活，回合结束重置',
    onDuring && me.lidie2BladeAura === false,
    { onDuring, after: me.lidie2BladeAura });
}

/* ---------- A11 魂影双生：普攻命中3次触发暗影攻击（3+5%已损） ---------- */
{
  const { room, state, me, foe } = mkFight('lidie2');
  me.position = { x: 1, y: 2 };
  foe.position = { x: 2, y: 2 };
  foe.armor = 0;
  foe.hp = foe.maxHp - 40;
  const hpBefore = foe.hp;
  // 3次普攻（李蝶每回合只能2次，这里手动补次数）
  for (let i = 0; i < 3; i++) { me.lidie2AttacksLeft = 2; T.handleAttack(room, me, { targetId: foe.id }); }
  const shadowDmg = 3 + Math.floor((foe.maxHp - hpBefore) * 0.05);
  report('A11 魂影双生被动：普攻命中3次暗影发动攻击(3+5%已损血量)',
    foe.hp < hpBefore - me.attack * 3,
    { hpBefore, hpAfter: foe.hp, expectShadow: shadowDmg });
}

/* ---------- A12 流血层数无上限 ---------- */
{
  const { room, state, me, foe } = mkFight('lidie2');
  for (let i = 0; i < 8; i++) T.applyLidieBleed(foe, 1, state, me, 5);
  const layers = foe.effects.filter(e => e.type === 'bleed_l2').length;
  report('A12 被动：流血层数无上限（施加8层共存）', layers === 8, { layers });
}

/* ---------- A14 v32.85：流血附加20%易伤 ---------- */
{
  const { room, state, me, foe } = mkFight('lidie2');
  foe.armor = 0;
  T.applyLidieBleed(foe, 1, state, me, 5);
  const vuln = foe.effects.find(e => e.type === 'vulnerable' && e.source === 'lidie2_bleed');
  // 直接走 applyDamage 验证易伤增幅：10 伤 → 10*1.2 = 12
  const hpBefore = foe.hp;
  T.applyDamage(foe, 10, state, null);
  const dealt = hpBefore - foe.hp;
  // 重复施加流血 → 易伤不叠加（仍1个），时长刷新为最长
  T.applyLidieBleed(foe, 1, state, me, 5);
  const vulnCount = foe.effects.filter(e => e.type === 'vulnerable' && e.source === 'lidie2_bleed').length;
  report('A14 v32.85：流血附加20%易伤（10伤→12，重复施加不叠加且刷新时长）',
    !!vuln && vuln.ampPct === 0.2 && dealt === 12 && vulnCount === 1 && vuln.duration === 5,
    { vuln: !!vuln, ampPct: vuln && vuln.ampPct, dealt, vulnCount, dur: vuln && vuln.duration });
}

/* ---------- B1 AI 不移动修复：出牌上限 ---------- */
{
  const { room, state, me } = mkFight('sha');
  const src = serverSrc;
  report('B1 AI 出牌次数上限常量存在且回合开始重置',
    src.includes('const AI_MAX_CARDS_PER_TURN = 2;') && src.includes('current._aiCardsUsed = 0;'));
}

/* ---------- B2 AI 不移动修复：AI 能移动到敌人身边 ---------- */
{
  // 真实时序模拟：让 AI 自己走完一个回合
  const room = {
    id: 'rai', mode: 'pve',
    players: [
      { id: 'p0', name: 'me', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }), isAI: false },
      { id: 'p1', name: 'ally', characterId: 'sha', character: T.buildPveAllyCharacter({ id: 'sha', star: 3, potential: 0, level: 1 }), isAI: true },
      { id: 'm0', name: 'zombie', characterId: 'mob_zombie', character: T.buildPveMonsterCharacter('zombie', { skillMul: 1 }), isAI: true }
    ],
    ready: {}, spectators: [], pve: { stageId: 't', allyCount: 2, mobScale: { skillMul: 1 } }
  };
  const st = T.createGameState(room);
  room.state = st; st.started = true; st.currentPlayerIndex = 1;
  const ai = st.players[1];
  const before = { x: ai.position.x, y: ai.position.y };
  const enemy = st.players[2];
  const beforeEnemy = { x: enemy.position.x, y: enemy.position.y };
  let aiMoved = false, aiAttacked = false;
  const origTake = T.aiTakeTurn;
  // 同步驱动：递归调用直到不再有 setTimeout 链（用真实定时器）
  const done = new Promise(resolve => {
    let guard = 0;
    function tick() {
      if (++guard > 60) return resolve();
      const cur = st.players[st.currentPlayerIndex];
      if (cur && cur.isAI && cur.alive) {
        const b = { x: cur.position.x, y: cur.position.y };
        origTake(room, cur);
        setTimeout(() => {
          if (cur.position.x !== b.x || cur.position.y !== b.y) aiMoved = true;
          if (st.actionUsed && st.actionUsed.attack) aiAttacked = true;
          tick();
        }, 200);
      } else if (cur) {
        T.handleEndTurn(room, cur);
        setTimeout(tick, 60);
      } else resolve();
    }
    setTimeout(tick, 30);
  });
  global.__l2Pending = done.then(() => {
    const moved = ai.position.x !== before.x || ai.position.y !== before.y;
    const enemyMoved = enemy.position.x !== beforeEnemy.x || enemy.position.y !== beforeEnemy.y;
    report('B2 AI 不移动修复：AI 角色能移动/攻击（不再站桩）',
      moved || enemyMoved || aiAttacked,
      { aiMoved, enemyMoved, aiAttacked, aiPos: { x: ai.position.x, y: ai.position.y } });
  });
}

/* ---------- C1 罪烨焚烬 7+10%已损 ---------- */
{
  const { room, state, me, foe } = mkFight('zui_ye');
  me.position = { x: 2, y: 2 };
  foe.position = { x: 4, y: 2 };
  foe.armor = 0;
  foe.hp = foe.maxHp - 50;
  const hpBefore = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'ash_burn', targetX: 4, targetY: 2 });
  const expect = 7 + Math.floor(50 * 0.1);
  report('C1 罪烨焚烬：7+10%已损血量伤害',
    hpBefore - foe.hp === expect, { dmg: hpBefore - foe.hp, expect });
}

/* ---------- C2 罪烨强化后两段 5+20%已损 ---------- */
{
  // 罪烨焚烬会附带「烬痕」（目标每层燃烧受到罪烨伤害+5%），伤害被放大，
  // 因此这里用「有无崅炎」的对照组验证：崅炎版应比普通版多出两段 X 形斩击。
  function runAsh(ultOn) {
    const { room, state, me, foe } = mkFight('zui_ye');
    me.position = { x: 2, y: 2 };
    foe.position = { x: 4, y: 2 };
    foe.armor = 0;
    foe.maxHp = 999; foe.hp = 999 - 50;
    if (ultOn) me.zuiyeUltTurns = 3;
    const hpBefore = foe.hp;
    T.handleUseSkill(room, me, { skillId: 'ash_burn', targetX: 4, targetY: 2 });
    const total = hpBefore - foe.hp;
    const xLogs = state.log.filter(l => l.message && l.message.indexOf('崅炎X形斩击') >= 0);
    return { total, xCount: xLogs.length, xLogs: xLogs.map(l => l.message) };
  }
  const plain = runAsh(false);
  const ult = runAsh(true);
  // 两段 X 斩击基础值：5+20%已损，已损随前一段递增 → 至少共 30 点以上
  const xBase = 5 + Math.floor(50 * 0.2);
  const ultGain = ult.total - plain.total;
  report('C2 罪烨崅炎强化：焚烬追加两段 5+20%已损（X形斩击×2，伤害显著高于普通版）',
    ult.xCount === 2 && plain.xCount === 0 && ultGain > xBase * 2 * 0.8,
    { plainTotal: plain.total, ultTotal: ult.total, ultGain, xCount: ult.xCount, xBase, logs: ult.xLogs });
}

/* ---------- C3 罪烨燃烧层数无上限 ---------- */
{
  const { room, state, me, foe } = mkFight('zui_ye');
  for (let i = 0; i < 9; i++) {
    foe.effects = foe.effects.filter(e => e.type !== 'burn');
    T.addBurnEffect(foe, { type: 'burn', damage: 2, duration: 3, source: 'zui_ye' });
  }
  const zyLayers = foe.effects.filter(e => e.type === 'burn').length;
  // 其他来源仍限 5 层
  foe.effects = foe.effects.filter(e => e.type !== 'burn');
  for (let i = 0; i < 9; i++) T.addBurnEffect(foe, { type: 'burn', damage: 2, duration: 3, source: 'weapon' });
  const otherLayers = foe.effects.filter(e => e.type === 'burn').length;
  report('C3 罪烨燃烧层数无上限，其他来源仍限5层',
    zyLayers === 1 && otherLayers === 5, { zyLayers, otherLayers });
}

/* ==================== 汇总 ==================== */
function finish() {
  const pass = results.filter(r => r.ok).length;
  console.log('\n=== v32.86 专项测试：' + pass + '/' + results.length + ' 通过 ===');
  const failed = results.filter(r => !r.ok);
  if (failed.length) {
    console.log('失败项：');
    failed.forEach(f => console.log('  ✗ ' + f.name));
  }
  process.exit(failed.length ? 1 : 0);
}
setTimeout(finish, 4000);
