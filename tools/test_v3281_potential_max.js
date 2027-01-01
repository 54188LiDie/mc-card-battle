/**
 * v32.81 专项测试：潜能满级（潜能 5/5）专属强化
 *
 * 设计：潜能源自「共鸣抽到重复角色」，只有 PVE/GOS 养成角色带 potentialMax 标记，
 * PVP 无潜能数据 → 这些效果天然只在 PVE/GOS 生效。
 *
 * 覆盖 21 个角色的满级效果，逐条验证「真实战斗数值」而不是只看源码字符串。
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
const pveSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/pve.js'), 'utf8');
const pveCss = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/pve.css'), 'utf8');
const boardCss = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/board.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');

/* ==================== 静态 ==================== */
report('S1 版本 bump（local-server v83 / game v94 / pve.js v16 / pve.css v16 / board.css v59 / sw 1.3.25x）',
  htmlSrc.includes('local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('pve.js?v=61') && htmlSrc.includes('pve.css?v=44') &&
  htmlSrc.includes('board.css?v=124') && swSrc.includes('1.3.260'));

const CHAR_IDS = ['steve', 'alex', 'golem_golden', 'evoker', 'blood_abyss', 'a_camp', 'lidie4',
  'piglin_priest', 'twilight_lich', 'entity303', 'ice_mage', 'druid', 'drowned_king',
  'zui_ye', 'wither', 'ender_dragon', 'mr_colder', 'creeper', 'wanderer', 'sha', 'baizhou'];

report('S2 潜能满级表覆盖全部 21 个角色，每个至少 1 条效果',
  serverSrc.includes('const POTENTIAL_MAX_EFFECTS = {') &&
  CHAR_IDS.every(id => new RegExp("^  " + id + ": \\['", 'm').test(serverSrc)));

report('S3 角色页展示满级潜能（pve.js + 样式）',
  pveSrc.includes('POTENTIAL_MAX_EFFECTS') && pveSrc.includes('pve-pot-max') &&
  pveCss.includes('.pve-pot-max.on') && pveCss.includes('.pve-pot-max-line'));

report('S4 血影分身客户端渲染 + 样式',
  gameSrc.includes("s.type === 'blood_clone'") && gameSrc.includes('blood-clone-body') &&
  boardCss.includes('.piece.blood-clone-unit') && boardCss.includes('bloodClonePulse'));

report('S5 快照下发 potentialMax（game_start / game_update 各一处）',
  (serverSrc.match(/potentialMax: !!gp\.potentialMax/g) || []).length === 2);

/* ==================== 运行时 ==================== */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(serverSrc);
const T = window.LocalGameServer._test;

function plainBoard(state) {
  for (let y = 0; y < state.board.length; y++) {
    const row = state.board[y];
    for (let x = 0; x < row.length; x++) {
      row[x] = { id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y };
    }
  }
}

// me 使用带潜能的模板；foe/ally 为无潜能史蒂夫
function mkFight(charId, opts) {
  opts = opts || {};
  const potential = opts.potential === undefined ? 5 : opts.potential;
  const room = {
    id: 'rf', mode: 'pve',
    players: [
      { name: '我', characterId: charId, character: T.buildPveAllyCharacter({ id: charId, star: 3, potential: potential, level: 1 }) },
      { name: '友', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }) },
      { name: '敌', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 }) }
    ],
    ready: {}, spectators: [], pve: { stageId: 't' }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], ally = state.players[1], foe = state.players[2];
  me.id = 1; ally.id = 2; foe.id = 3;
  me.team = 0; ally.team = 0; foe.team = 1;
  me.isAI = false; ally.isAI = true; foe.isAI = true;
  room.players.forEach((p, i) => { p.id = state.players[i].id; });
  plainBoard(state);
  me.position = { x: 2, y: 2 };
  ally.position = { x: 3, y: 2 };
  foe.position = { x: 5, y: 2 };
  me.hp = me.maxHp; ally.hp = ally.maxHp; foe.hp = foe.maxHp;
  state.currentPlayerIndex = 0;
  state.currentPlayerId = me.id;
  return { room, state, me, ally, foe };
}

// S6 潜能 4/5 不触发，5/5 触发
{
  const a = mkFight('steve', { potential: 4 });
  const b = mkFight('steve', { potential: 5 });
  report('S6 潜能 4/5 → 未满级；5/5 → potentialMax',
    a.me.potentialMax === false && b.me.potentialMax === true,
    { p4: a.me.potentialMax, p5: b.me.potentialMax });
}

// S7 冷却 -1 类（金契傀儡 / 巫妖王 / 鱼4 / 刹）
{
  const g = mkFight('golem_golden');
  const findCd = (p, id) => {
    const a = (p.character.abilities || []).find(x => x.id === id);
    return a ? a.cd : -1;
  };
  const golemKnife = findCd(g.me, 'flying_knife');
  const lich = mkFight('twilight_lich');
  const lichBlink = findCd(lich.me, 'blink_teleport');
  const lidie = mkFight('lidie4');
  const lidieFire = findCd(lidie.me, 'fire_arrow');
  const sha = mkFight('sha');
  const shaAwaken = sha.me.character.ultimate.cd;
  report('S7 潜能满级冷却 -1：飞刀3→2 / 瞬移2→1 / 火矢2→1 / 觉醒1→0',
    golemKnife === 2 && lichBlink === 1 && lidieFire === 1 && shaAwaken === 0,
    { golemKnife, lichBlink, lidieFire, shaAwaken });
}

// U1 史蒂夫：下界合金剑 3 格命中 + 击退 1 格
{
  const { room, state, me, foe } = mkFight('steve');
  foe.position = { x: 5, y: 2 }; // 距 3
  const hpBefore = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'netherite_sword' });
  report('U1 史蒂夫潜能：大招范围 3 格命中并击退',
    foe.hp < hpBefore && foe.position.x === 6,
    { hpBefore, hpAfter: foe.hp, pos: foe.position });
}

// U2 史蒂夫：末影珍珠后普攻 +50% 标记
{
  const { room, state, me } = mkFight('steve');
  T.handleUseSkill(room, me, { skillId: 'ender_pearl', targetX: 4, targetY: 4 });
  report('U2 史蒂夫潜能：末影珍珠后普攻 +50% 标记',
    me.potPearlAtk === true, { flag: !!me.potPearlAtk });
}

// U3 金契傀儡：赐盾附带 50 + 5% 上限治疗
{
  const { room, state, me, ally } = mkFight('golem_golden');
  ally.hp = 20;
  const expect = Math.min(ally.maxHp, 20 + Math.round(50 + ally.maxHp * 0.05));
  T.handleUseSkill(room, me, { skillId: 'grant_shield', targetX: 3, targetY: 3 });
  report('U3 金契傀儡潜能：赐盾额外回血 50+5%上限',
    ally.hp === expect, { hp: ally.hp, expect });
}

// U4 唤魔者：恼鬼 3 只
{
  const { room, state, me } = mkFight('evoker');
  T.handleUseSkill(room, me, { skillId: 'vexes' });
  const vexCount = state.summons.filter(s => s.type === 'vex').length;
  report('U4 唤魔者潜能：恼鬼召唤 3 只', vexCount === 3, { vexCount });
}

// U5 唤魔者：不死图腾回复 15
{
  const { room, state, me, foe } = mkFight('evoker');
  me.totemAvailable = true;
  me.totemCooldown = 0;
  me.armor = 0; me.shield = 0;
  T.applyDamage(me, 999, state, foe, { room: room, noPveAllyDodge: true });
  report('U5 唤魔者潜能：不死图腾回复量 10→15', me.hp === 15, { hp: me.hp });
}

// U6 艾利克斯：溅射 5→19 且附加燃烧
{
  const { room, state, me, foe, ally } = mkFight('alex');
  // 主目标 foe(5,2)，溅射目标放 (5,3)（距主目标1格，3格内）
  const splash = state.players[1]; // ally
  splash.position = { x: 5, y: 3 };
  splash.team = 1; // 视为敌人以便吃溅射
  splash.hp = splash.maxHp;
  const before = splash.hp;
  T.handleUseSkill(room, me, { skillId: 'firework_rocket', targetId: foe.id });
  const burn = (splash.effects || []).some(e => e.type === 'burn');
  report('U6 艾利克斯潜能：溅射 19 伤 + 点燃',
    before - splash.hp === 19 && burn, { dmg: before - splash.hp, burn });
}

// U7 李蝶4号：爆炸箭范围 2→3
{
  // 爆炸中心 (4,4)：距我(2,2) 4 格（射程上限内）；敌人 (5,2) 距中心 3 格
  const p0 = mkFight('lidie4', { potential: 0 });
  const p5 = mkFight('lidie4', { potential: 5 });
  [p0, p5].forEach(f => { f.foe.position = { x: 5, y: 2 }; f.foe.hp = f.foe.maxHp; });
  T.handleUseSkill(p0.room, p0.me, { skillId: 'arrow_ult', mode: 'explosion', targetX: 4, targetY: 4 });
  const d0 = p0.foe.maxHp - p0.foe.hp;
  T.handleUseSkill(p5.room, p5.me, { skillId: 'arrow_ult', mode: 'explosion', targetX: 4, targetY: 4 });
  const d5 = p5.foe.maxHp - p5.foe.hp;
  report('U7 李蝶4号潜能：爆炸箭范围 2→3 格', d0 === 0 && d5 === 10, { d0, d5 });
}

// U8 溺尸王：激流每回合 4 次
{
  const { room, state, me } = mkFight('drowned_king');
  me._riptideTurn = state.turn;
  me.riptideUsesThisTurn = 3;
  const msgs = [];
  const ws = { readyState: 1, onmessage: e => msgs.push(JSON.parse(e.data)) };
  room.players[0].ws = ws; me.ws = ws;
  state.board[me.position.y][me.position.x] = { id: 'water', name: '水域', passable: true, x: 2, y: 2 };
  T.handleUseSkill(room, me, { skillId: 'riptide', targetX: 2, targetY: 3 });
  const err = msgs.find(m => m.type === 'error');
  report('U8 溺尸王潜能：第 4 次激流仍可用', !err, { error: err && err.data && err.data.message });
}

// U9 罪烨：崅炎期间反弹 10%
{
  const { room, state, me, foe } = mkFight('zui_ye');
  me.zuiyeUltTurns = 3;
  me.armor = 0; me.shield = 0;
  const foeBefore = foe.hp;
  // v34.05：PVE 我方角色有 10% 闪避，用 noPveAllyDodge 关闭以隔离测潜能反弹
  T.applyDamage(me, 100, state, foe, { room: room, noPveAllyDodge: true });
  report('U9 罪烨潜能：崅炎反弹 10% 伤害', foeBefore - foe.hp === 10, { reflected: foeBefore - foe.hp });
}

// U10 苦力怕：自爆 20→24
{
  const p5 = mkFight('creeper');
  const p0 = mkFight('creeper', { potential: 0 });
  report('U10 苦力怕潜能：自爆伤害 20→24',
    T.creeperBlastDamage(p5.me) === 24 && T.creeperBlastDamage(p0.me) === 20,
    { p5: T.creeperBlastDamage(p5.me), p0: T.creeperBlastDamage(p0.me) });
}

// U11 流浪者：斗篷攻击 +20% 持续 3 回合
{
  const { room, state, me } = mkFight('wanderer');
  const atkBefore = me.attack;
  T.handleUseSkill(room, me, { skillId: 'wanderer_cloak' });
  const eff = (me.effects || []).find(e => e.type === 'wanderer_cloak_atk');
  report('U11 流浪者潜能：斗篷后攻击 +20% / 3 回合',
    me.attack > atkBefore && !!eff && eff.duration === 3,
    { atkBefore, atkAfter: me.attack, dur: eff && eff.duration });
}

// U12 德鲁伊：协同 3 个精灵射手
{
  const { room, state, me } = mkFight('druid');
  const cells = [[3, 3], [4, 3], [5, 3], [3, 4]];
  cells.forEach(([x, y]) => { state.board[y][x] = { id: 'forest', name: '森林', passable: true, x, y }; });
  T.handleUseSkill(room, me, { skillId: 'summon_spirits' });
  const spirits = state.summons.filter(s => s.type === 'spirit_archer').length;
  report('U12 德鲁伊潜能：协同召唤 3 个精灵射手', spirits === 3, { spirits });
}

// U13 德鲁伊：森林中移动力 +1
{
  const { room, state, me } = mkFight('druid');
  const base = T.getEffectiveMoveRange(state, me);
  state.board[2][2] = { id: 'forest', name: '森林', passable: true, x: 2, y: 2 };
  const inForest = T.getEffectiveMoveRange(state, me);
  report('U13 德鲁伊潜能：森林移动力 +1', inForest === base + 1, { base, inForest });
}

// U14 冰术师：冰墙冰山 4 回合后融化
{
  const { room, state, me } = mkFight('ice_mage');
  T.handleUseSkill(room, me, { skillId: 'ice_wall' });
  const iceCells = [];
  for (let y = 0; y < state.board.length; y++) for (let x = 0; x < state.board[y].length; x++) {
    if (state.board[y][x].id === 'ice' && state.board[y][x].iceFromMage) iceCells.push([x, y]);
  }
  const turns = iceCells.length ? state.board[iceCells[0][1]][iceCells[0][0]].iceTurns : -1;
  for (let i = 0; i < 4; i++) T.tickIceMountains(room, state);
  const stillIce = iceCells.some(([x, y]) => state.board[y][x].id === 'ice');
  report('U14 冰术师潜能：冰山存在 4 回合后融化', turns === 4 && !stillIce, { turns, iceCells: iceCells.length, stillIce });
}

// U15 巫妖王：僵尸上限 4
{
  const { room, state, me } = mkFight('twilight_lich');
  for (let i = 0; i < 3; i++) {
    state.summons.push({ id: 'z' + i, ownerId: me.id, type: 'zombie', name: '僵尸', position: { x: 0, y: 0 }, hp: 50, maxHp: 50, attack: 5, range: 1 });
  }
  const msgs = [];
  const ws = { readyState: 1, onmessage: e => msgs.push(JSON.parse(e.data)) };
  room.players[0].ws = ws; me.ws = ws;
  T.handleUseSkill(room, me, { skillId: 'zombie_staff' });
  const err = msgs.find(m => m.type === 'error');
  const zombies = state.summons.filter(s => s.type === 'zombie').length;
  report('U15 巫妖王潜能：第 4 只僵尸可召唤', !err && zombies === 4, { zombies, error: err && err.data && err.data.message });
}

// U16 凋灵：开大召唤 2 只共生体
{
  const { room, state, me } = mkFight('wither');
  T.handleUseSkill(room, me, { skillId: 'wither_storm' });
  const sym = (state.summons || []).filter(s => s.type === 'symbiote').length;
  report('U16 凋灵潜能：凋灵风暴召唤 2 只共生体', sym === 2, { sym });
}

// U17 末影龙：龙息 4 回合 + 振翼追加 50% 普攻伤害
{
  const { room, state, me, foe } = mkFight('ender_dragon');
  T.handleUseSkill(room, me, { skillId: 'ender_breath', targetX: 5, targetY: 3 });
  const zone = (state.enderBreathZones || [])[0];
  foe.position = { x: 3, y: 2 };
  foe.armor = 0; foe.shield = 0; // 避免护甲吃掉追加伤害
  foe.hp = foe.maxHp;
  const hpBefore2 = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'wing_flap' });
  const wingDmg = hpBefore2 - foe.hp;
  report('U17 末影龙潜能：龙息 4 回合 + 振翼追加伤害',
    !!zone && zone.turnsLeft === 4 && wingDmg >= Math.max(1, Math.round(me.attack * 0.5)),
    { turns: zone && zone.turnsLeft, wingDmg, atk: me.attack });
}

// U18 Mr.colder：格挡 +2 充能
{
  const { room, state, me, foe } = mkFight('mr_colder');
  me.effects.push({ type: 'block_stance', duration: 3 });
  me.armor = 0; me.shield = 0;
  const before = me.colderEnergy || 0;
  T.applyDamage(me, 20, state, foe, { room: room, noPveAllyDodge: true });
  report('U18 Mr.colder 潜能：格挡获得 2 层充能',
    (me.colderEnergy || 0) - before === 2, { before, after: me.colderEnergy });
}

// U19 刹：觉醒爆发 2 格伤害
{
  const { room, state, me, foe } = mkFight('sha');
  me.rage = 5;
  me.skillCooldowns = {}; // 觉醒可用
  me.armor = 0; me.shield = 0;
  foe.position = { x: 3, y: 2 };
  const foeBefore = foe.hp;
  // v34.07：PVE 我方角色 10% 闪避会随机吞掉这次触发伤害导致反弹为 0，隔离随机性只测潜能反弹
  T.applyDamage(me, 9999, state, foe, { room: room, noPveAllyDodge: true });
  report('U19 刹潜能：觉醒爆发对 2 格内敌人造成伤害',
    me.hp > 0 && foe.hp < foeBefore, { hp: me.hp, foeDmg: foeBefore - foe.hp });
}

// U20 白昼：时停额外 20% 易伤
{
  const { room, state, me, foe } = mkFight('baizhou');
  foe.swordQi = 1;
  foe.position = { x: 3, y: 2 };
  T.handleUseSkill(room, me, { skillId: 'time_stop' });
  const vul = (foe.effects || []).filter(e => e.type === 'vulnerable' && e.source === 'time_stop');
  const ampSum = vul.reduce((a, e) => a + (e.ampPct || 0), 0);
  report('U20 白昼潜能：时停易伤 10%→30%（1层剑气）',
    Math.abs(ampSum - 0.3) < 1e-6, { stacks: vul.length, ampSum });
}

// U21 猪灵祭司：圣光标记 +80% 且大招后小技能 CD-1
{
  const { room, state, me, foe } = mkFight('piglin_priest');
  foe.position = { x: 4, y: 2 };
  T.handleUseSkill(room, me, { skillId: 'light_arrow' });
  const mark = (foe.effects || []).find(e => e.type === 'light_mark');
  me.skillCooldowns['light_arrow'] = 3;
  T.handleUseSkill(room, me, { skillId: 'glorious_days' });
  report('U21 猪灵祭司潜能：标记增伤 80% + 大招后小技能 CD-1',
    !!mark && Math.abs((mark.bonus || 0) - 0.8) < 1e-6 && me.skillCooldowns['light_arrow'] === 2,
    { bonus: mark && mark.bonus, cd: me.skillCooldowns['light_arrow'] });
}

// U22 BloodAbyss：大招后召唤血影分身
{
  const { room, state, me } = mkFight('blood_abyss');
  // 突刺范围 3 格内：(2,2) → (4,2) 距离 2
  T.handleUseSkill(room, me, { skillId: 'blood_assault', targetX: 4, targetY: 2 });
  const clone = (state.summons || []).find(s => s.type === 'blood_clone');
  report('U22 BloodAbyss 潜能：大招后召唤血影分身',
    !!clone && clone.attack === me.attack && clone.turnsLeft === 2,
    clone ? { atk: clone.attack, turnsLeft: clone.turnsLeft } : { summons: (state.summons || []).length });
}

// U23 A营：6 次暴击 → +1 攻击 / +10% 暴击率（直接驱动计数逻辑）
{
  const { room, state, me, foe } = mkFight('a_camp');
  me.guaranteedCrit = true;
  const atkBefore = me.attack;
  for (let i = 0; i < 6; i++) {
    foe.hp = foe.maxHp;
    me.guaranteedCrit = true;
    me.chargeLevel = 0;
    T.resolveAttackDamage(room, state, me, foe);
  }
  report('U23 A营潜能：6 次暴击 +1 攻击 / +10% 暴击率',
    me.attack === atkBefore + 1 && Math.abs((me.acPotCritRate || 0) - 0.1) < 1e-6,
    { atkBefore, atkAfter: me.attack, critRate: me.acPotCritRate });
}

// U24 303：位移距离 +1（瞬身刀 4→5）
{
  const { room, state, me } = mkFight('entity303');
  me.characterId = 'entity303';
  // 站在 (1,1)，落点 (5,1) 距离 4 —— 潜能下仍可（4 <= 5），非潜能时也已允许；
  // 用距离 5 的落点验证潜能放宽
  me.position = { x: 1, y: 1 };
  me.formState = 'katana';
  const msgs = [];
  const ws = { readyState: 1, onmessage: e => msgs.push(JSON.parse(e.data)) };
  room.players[0].ws = ws; me.ws = ws;
  T.handleUseSkill(room, me, { skillId: 'flash_blade', targetX: 6, targetY: 1 });
  const err = msgs.find(m => m.type === 'error');
  report('U24 303 潜能：瞬身刀位移放宽到 5 格', !err, { error: err && err.data && err.data.message, pos: me.position });
}

// U25 303：普攻 5% 吸血（lifesteal 面板）
{
  const p5 = mkFight('entity303');
  const p0 = mkFight('entity303', { potential: 0 });
  report('U25 303 潜能：普攻 5% 吸血', Math.abs(p5.me.lifesteal - 0.05) < 1e-6 && (p0.me.lifesteal || 0) === 0,
    { p5: p5.me.lifesteal, p0: p0.me.lifesteal });
}

/* ==================== 汇总 ==================== */
const pass = results.filter(r => r.ok).length;
console.log('\n==== ' + pass + '/' + results.length + ' 通过 ====');
if (pass !== results.length) {
  console.log('FAILED: ' + results.filter(r => !r.ok).map(r => r.name).join(' | '));
  process.exit(1);
}
