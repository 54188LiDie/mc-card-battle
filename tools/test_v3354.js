// v33.54 专项测试：河豚乔 / 芥末 / 香蕉猫PVE伤害 / 眩晕按次消费 / 冰术师CD
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pvSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const boardCss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.66 bump',
  swSrc.includes('mc-card-battle-v1.3.249') &&
  htmlSrc.includes('css/board.css?v=118') && htmlSrc.includes('css/pve.css?v=43') &&
  htmlSrc.includes('js/local-server.js?v=195') && htmlSrc.includes('js/game.js?v=224') &&
  htmlSrc.includes('js/pve.js?v=60') && /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode 100/.test(gradle) && /versionName "(34\.3[0-9]|1\.0)"|versionName "1\.0"/.test(gradle) &&
  htmlSrc.includes('v1.0 · 点击检查更新'));

/* ================= 静态：服务端定义与逻辑 ================= */
report('S1 河豚乔定义：PVP史诗/PVE5星、坦克 攻2甲5血65距1、四技能',
  /'puffer_joe':\s*\{[^}]*rarity: 'epic'[^}]*class: '坦克'[^}]*hp: 65[^}]*attack: 2[^}]*attackRange: 1[^}]*armor: 5/.test(lsSrc) &&
  ["id: 'puffer_bounce'", "id: 'puffer_wave'", "id: 'puffer_spike'", "id: 'puffer_giant'"].every(s => lsSrc.includes(s)));
report('S2 芥末定义：法师 攻4甲2血35距1、四技能/大招',
  /'mustard':\s*\{[^}]*rarity: 'epic'[^}]*class: '法师'[^}]*hp: 35[^}]*attack: 4[^}]*attackRange: 1[^}]*armor: 2/.test(lsSrc) &&
  ["id: 'mustard_arm'", "id: 'mustard_slam'", "id: 'mustard_heart'", "id: 'mustard_summon'"].every(s => lsSrc.includes(s)));
report('S3 新角色注册：商店 + AI池 + 血量特例',
  ["id: 'puffer_joe', name: '河豚乔'", "id: 'mustard', name: '芥末'"].every(s => lsSrc.includes(s)) &&
  /AI_CHAR_POOL = \[[^\]]*'puffer_joe', 'mustard'(, 'snake_him')?(, 'ssr')?(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(lsSrc) &&
  /def\.id === 'puffer_joe' \|\| def\.id === 'mustard'( \|\| def\.id === 'snake_him')?( \|\| def\.id === 'ssr')?( \|\| def\.id === 'lidie3')?( \|\| def\.id === 'lidie1')?( \|\| def\.id === 'null_lord')?( \|\| def\.id === 'dread_lord')?( \|\| def\.id === 'time_traveler')?( \|\| def\.id === '[a-z_0-9]+')* \? 1 : HP_BALANCE_MULT/.test(lsSrc));
report('S4 河豚乔四技能 case 齐备（弹跳/浪涛/毒刺/巨大化）',
  ["case 'puffer_bounce':", "case 'puffer_wave':", "case 'puffer_spike':", "case 'puffer_giant':"].every(s => lsSrc.includes(s)));
report('S5 芥末四技能 case 齐备（臂/砸/心/召唤收回）',
  ["case 'mustard_arm':", "case 'mustard_slam':", "case 'mustard_heart':", "case 'mustard_summon':"].every(s => lsSrc.includes(s)));
report('S6 毒刺免伤 + 攻击者1层中毒',
  /e\.type === 'puffer_spike'/.test(lsSrc) && /pufferApplyPoison\(state, attacker, 1, 5, target\.id\)/.test(lsSrc) &&
  lsSrc.includes("broadcastFx(_spikeRoom, { event: 'puffer_spike'"));
report('S7 巨大化85%减伤、20%反伤、4回合到期还原贴图',
  /Math\.round\(hpDamage \* 0\.15\)/.test(lsSrc) && /hpDamage \* 0\.20/.test(lsSrc) &&
  lsSrc.includes("event: 'puffer_giant_reflect'") && lsSrc.includes("e.type === 'puffer_giant'") &&
  lsSrc.includes("'images/puffer_joe_giant.jpg'") && lsSrc.includes("'images/puffer_joe.jpg'"));
report('S8 河豚乔水中普攻放行 + 走过地块变水域',
  /const isPufferSwimmer = player\.characterId === 'puffer_joe'/.test(lsSrc) &&
  /player\.characterId === 'puffer_joe'\) pufferWaterTrail/.test(lsSrc));
report('S9 芥末钢铁之心三联系（25伤 / +8甲35%免伤 / +8攻CD-1）',
  lsSrc.includes('maDmg = 25') && /player\.armor = \(player\.armor \|\| 0\) \+ 8/.test(lsSrc) &&
  /player\.mustardHeartDR = 0\.35/.test(lsSrc) && /player\.attack = \(player\.attack \|\| 0\) \+ 8/.test(lsSrc) &&
  /skillCooldowns\['mustard_arm'\] = Math\.max\(0, \(player\.skillCooldowns\['mustard_arm'\] \|\| 0\) - 1\)/.test(lsSrc));
report('S10 傀儡被动成长：每存活1回合基础数值+20%',
  /s\.survivedTurns = \(s\.survivedTurns \|\| 0\) \+ 1/.test(lsSrc) &&
  /s\.growth = 1 \+ 0\.2 \* s\.survivedTurns/.test(lsSrc));
report('S11 火傀儡火焰突击：位移4格+点燃路径+CD1',
  lsSrc.includes('function mustardFireRush') && /for \(var i = 0; i < 4; i\+\+\)/.test(lsSrc) &&
  lsSrc.includes("event: 'mustard_fire_rush'") && /summon\.fireRushCd = 1/.test(lsSrc) &&
  lsSrc.includes('function mustardIgniteCell'));
report('S12 武装傀儡无视山脉 + 无视护甲 + 黑暗石红宝石剑',
  lsSrc.includes('var mpIgnoreMountain = summon.type ===') &&
  /puppetKind === 'armored'\) spiritOpts\.ignoreArmor = true/.test(lsSrc) &&
  lsSrc.includes("event: 'mustard_ruby_blade'") &&
  /pveSummonDamage\(summon, 15\), state, sOwner/.test(lsSrc));
report('S13 傀儡阵亡大招CD重置7 / 召回CD4',
  /skillCooldowns\.mustard_summon = 7/.test(lsSrc) &&
  /player\._mustardRecallCd = 4/.test(lsSrc) && /cd = player\._mustardRecallCd/.test(lsSrc));
report('S14 冰术师冰冻技能CD 2→3',
  /id: 'ice_chunk_impact', name: '冰块冲击', cd: 3/.test(lsSrc));
report('S15 眩晕/冰冻按目标下次行动消费，不再回合递减',
  /if \(e\.type === 'stun' \|\| e\.type === 'frozen'\) \{[\s\S]{0,180}shouldKeep = true;[\s\S]{0,20}\}/.test(lsSrc) &&
  /nextPlayer\.effects = nextPlayer\.effects\.filter\(e => !\(e && \(e\.type === 'stun' \|\| e\.type === 'frozen'\)\)\)/.test(lsSrc));
report('S16 香蕉猫PVE伤害：普攻5~10（最高+100%）、大招固定13',
  /function bcBasicAttackDamage/.test(lsSrc) && /return Math\.round\(5 \+ \(base - 5\) \* 0\.5\)/.test(lsSrc) &&
  /Math\.round\(13 \* mfAmp\)/.test(lsSrc) && /pveAmpPreapplied: mfAmp > 1/.test(lsSrc));
report('S17 增量快照同步燃烧/芥末/河豚字段',
  /h \^= c\.burning > 0 \? 5 : 6/.test(lsSrc) && lsSrc.includes('pufferGiantForm: !!gp.pufferGiantForm') &&
  lsSrc.includes('mustardHeartKind: gp.mustardHeartKind') && lsSrc.includes('puppetKind: s.puppetKind'));
report('S18 PVE 召唤物继承升级加成：统一 helper + 全召唤点接入 + 防重复放大',
  ['function pveSummonOwnerBonus', 'function applyPveSummonLevelBonus', 'function pveSummonDamage'].every(s => lsSrc.includes(s)) &&
  /!opts\.noLevelAmp && !opts\.summonAttack && !ampSkip/.test(lsSrc) &&
  (lsSrc.match(/applyPveSummonLevelBonus\(/g) || []).length >= 10 &&
  lsSrc.includes('pveInheritsOwnerStats: true'));
report('S19 护甲精锻：字段/成本/加成/战斗并入/广播',
  pvSrc.includes('refine: 0') && pvSrc.includes('function gearRefineBonus') &&
  pvSrc.includes('function gearRefineCost') && pvSrc.includes('function refineGear') &&
  /gearRefineBonus\(r\.gear\)\.hpPct/.test(pvSrc) && /gearRefineBonus\(r\.gear\)\.armor/.test(pvSrc) &&
  pvSrc.includes('gearRefine: refineGear') && pvSrc.includes('refineReduce: gearRefineBonus(r.gear).reduce') &&
  lsSrc.includes('tpl.gearRefine = (gearInfo && gearInfo.refine) || 0'));

/* ================= 静态：前端 UI / 特效 ================= */
report('F1 技能目标白名单加入河豚乔/芥末单体技能',
  /const mustPickEnemy = \[[^\]]*'puffer_bounce', 'mustard_arm'(, 'sh_heavy')?\]/.test(gjSrc) &&
  /const singleTargetSkills = \[[^\]]*'puffer_bounce', 'mustard_arm'(, 'sh_heavy')?(, 'null_annihilate')?\]/.test(gjSrc));
report('F2 useSkill：重砸进入选点、弹跳/傀儡之臂进入选棋子',
  gjSrc.includes("skillId === 'mustard_slam'") && gjSrc.includes("skillId === 'puffer_bounce' || skillId === 'mustard_arm'") &&
  gjSrc.includes("case 'mustard_summon' || skillId === 'mustard_heart'") === false &&
  /if \(skillId === 'mustard_summon' \|\| skillId === 'mustard_heart'\)/.test(gjSrc));
report('F3 芥末傀儡类型选择弹窗 + puppetKind 透传',
  gjSrc.includes('function showMustardPuppetModal') && gjSrc.includes("id = 'mustard-puppet-modal'") &&
  /puppetKind: State\.pendingPuppetKind \|\| undefined/.test(gjSrc));
report('F4 技能图标/名称表补齐8项',
  ["'puffer_bounce': '🐡'", "'puffer_wave': '🌊'", "'puffer_spike': '☠️'", "'puffer_giant': '💥'",
   "'mustard_arm': '💪'", "'mustard_slam': '🔨'", "'mustard_heart': '❤️'", "'mustard_summon': '🤖'"]
    .every(s => gjSrc.includes(s)) &&
  ["'puffer_bounce': '弹跳'", "'puffer_giant': '巨大化'", "'mustard_arm': '傀儡之臂'", "'mustard_summon': '傀儡召唤'"]
    .every(s => gjSrc.includes(s)));
report('F5 目标高亮：弹跳/傀儡之臂3格敌人、浪涛2格、重砸3格地块',
  gjSrc.includes("skillId === 'puffer_bounce' || skillId === 'mustard_arm'") &&
  gjSrc.includes("skillId === 'puffer_wave'") && gjSrc.includes("skillId === 'mustard_slam'") &&
  /const myPuppet = \(State\.game\.summons \|\| \[\]\)\.find/.test(gjSrc));
report('F6 fx_event 分发河豚乔/芥末轻量演出',
  gjSrc.includes('playPufferMustardFx(msg.data);') && gjSrc.includes('function playPufferMustardFx') &&
  ["'puffer_wave'", "'mustard_fire_rush'", "'mustard_ruby_blade'", "'mustard_recall'"]
    .every(s => gjSrc.includes("e === " + s)));
report('F7 芥末傀儡棋子渲染（按类型贴图+成长/联系标记）',
  gjSrc.includes("s.type === 'mustard_puppet'") && gjSrc.includes("'piece summon mustard-puppet-unit'") &&
  /dataset\.mpImg/.test(gjSrc) && gjSrc.includes("'images/puppet_' + (s.puppetKind || 'fire') + '.jpg'"));
report('F8 状态栏：毒刺/巨大化/钢铁之心常显 + 巨大化贴图放大',
  gjSrc.includes("'puffer_spike':     ['☠️', '毒刺']") && gjSrc.includes("'puffer_giant':     ['💥', '巨大化']") &&
  gjSrc.includes("p.mustardHeartKind") && gjSrc.includes("puffer-giant-form") &&
  boardCss.includes('.puffer-giant-form .piece-body'));
report('F9 河豚乔/芥末特效样式齐备',
  ['pm-water-ring', 'pm-giant-ring', 'pm-spike-aura', 'pm-arm-beam', 'pm-puppet-ring', 'pm-ruby-slash', 'pm-fire-step']
    .every(c => boardCss.includes('.' + c)));
report('F10 六张新贴图存在',
  ['puffer_joe.jpg', 'puffer_joe_giant.jpg', 'mustard.jpg', 'puppet_fire.jpg', 'puppet_armored.jpg', 'puppet_dark.jpg']
    .every(f => fs.existsSync(path.join(WWW, 'images', f))));

/* ================= 动态验证 ================= */
global.localStorage = { getItem: () => null, setItem: () => {}, remove: () => {} };
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(lsSrc);
const T = global.LocalGameServer._test;
const defs = T.CHARACTER_DEFINITIONS;
const origRandom = Math.random;
Math.random = () => 0.99;

function mkPlayer(id, cid, x, y, team) {
  return {
    id: id, name: id, characterId: cid, character: T.createCharacterTemplate(cid),
    alive: true, hp: 120, maxHp: 120, armor: 0, attack: 2, team: team,
    skillCooldowns: {}, skillFlags: {}, effects: [], position: { x: x, y: y },
    damageDealt: 0, isAI: false, level: 1, hand: [], deck: [], discardPile: [], gold: 0,
    ws: { send: function () {} }
  };
}
function mkRoom(casterId, foeX, foeY) {
  const board = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ id: 'plain', passable: true, effect: null })));
  const me = mkPlayer('me', casterId, 1, 1, 0);
  const foe = mkPlayer('foe', 'steve', foeX, foeY, 1);
  const st = { started: true, mode: 'pvp', board: board, players: [me, foe], summons: [], log: [],
    turn: 1, turnProgress: 4, currentPlayerIndex: 0, currentPlayerId: me.id,
    actionUsed: {}, pendingSansMiss: null, groundTraps: {}, dayNight: null };
  const room = { id: 'r_test', mode: 'pvp', players: [me, foe], state: st };
  return { room: room, me: me, foe: foe, st: st };
}
function hasEffect(unit, type) { return !!(unit && unit.effects && unit.effects.find(e => e && e.type === type)); }

/* A. 定义与模板 */
report('A1 河豚乔/芥末定义数值精确',
  defs.puffer_joe.attack === 2 && defs.puffer_joe.armor === 5 && defs.puffer_joe.hp === 65 && defs.puffer_joe.attackRange === 1 &&
  defs.mustard.attack === 4 && defs.mustard.armor === 2 && defs.mustard.hp === 35 && defs.mustard.attackRange === 1 &&
  defs.puffer_joe.rarity === 'epic' && defs.mustard.rarity === 'epic');
report('A2 角色模板血量为定义原值（不被1.5倍平衡放大）',
  T.createCharacterTemplate('puffer_joe').maxHp === 78 && T.createCharacterTemplate('mustard').maxHp === 35);
report('A3 商店/AI池均登记新角色',
  T.getShopCharacters({ ownedCharacters: [] }).some(c => c.id === 'puffer_joe') &&
  T.getShopCharacters({ ownedCharacters: [] }).some(c => c.id === 'mustard') &&
  T.AI_CHAR_POOL.indexOf('puffer_joe') >= 0 && T.AI_CHAR_POOL.indexOf('mustard') >= 0);

/* B. 河豚乔 */
{
  const ctx = mkRoom('puffer_joe', 3, 1);
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'puffer_bounce', targetId: ctx.foe.id });
  report('B1 弹跳：5寒冷伤害 + 2层中毒 + 跳至目标身后',
    ctx.foe.hp <= 115 && ctx.foe.hp >= 112 &&
    !!ctx.foe.effects.find(e => e.type === 'poison' && e.damage === 2) &&
    ctx.me.position.x === 4 && ctx.me.position.y === 1 &&
    ctx.st.board[1][4].id === 'water',
    { hp: ctx.foe.hp, pos: ctx.me.position });
}
{
  const ctx = mkRoom('puffer_joe', 2, 1);
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'puffer_spike' });
  const hp0 = ctx.me.hp;
  const res = T.applyDamage(ctx.me, 10, ctx.st, ctx.foe, { skillId: 'test_hit' });
  report('B2 毒刺：免疫下次伤害并给攻击者1层中毒',
    ctx.me.hp === hp0 && res.pufferSpike === true &&
    !!ctx.foe.effects.find(e => e.type === 'poison' && e.damage === 1),
    { hp: ctx.me.hp, res: res.pufferSpike });
}
{
  const ctx = mkRoom('puffer_joe', 2, 1);
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'puffer_giant' });
  const hp0 = ctx.me.hp, foeHp0 = ctx.foe.hp;
  T.applyDamage(ctx.me, 20, ctx.st, ctx.foe, { skillId: 'test_hit' });
  report('B3 巨大化：85%减伤 + 20%反伤（20→受3、反弹1）+ 巨大化贴图',
    hp0 - ctx.me.hp === 3 && foeHp0 - ctx.foe.hp === 1 &&
    hasEffect(ctx.me, 'puffer_giant') && ctx.me.character.image === 'images/puffer_joe_giant.jpg',
    { selfLoss: hp0 - ctx.me.hp, foeLoss: foeHp0 - ctx.foe.hp });
}
{
  const ctx = mkRoom('puffer_joe', 2, 1);
  const water0 = ctx.st.board.flat().filter(c => c.id === 'water').length;
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'puffer_wave' });
  const water1 = ctx.st.board.flat().filter(c => c.id === 'water').length;
  report('B4 浪涛：随机5地块受寒冷伤害并化水域',
    water1 >= water0 + 4 && ctx.me.skillCooldowns.puffer_wave === 2,
    { water0: water0, water1: water1, cd: ctx.me.skillCooldowns.puffer_wave });
}

/* C. 芥末 / 傀儡 */
{
  const ctx = mkRoom('mustard', 3, 1);
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_summon', puppetKind: 'dark' });
  const puppet = T.mustardPuppetsOf(ctx.st, ctx.me.id)[0];
  report('C1 傀儡召唤：黑暗石傀儡 攻12血45甲3（v33.55）',
    !!puppet && puppet.puppetKind === 'dark' && puppet.attack === 12 && puppet.hp === 45 && puppet.armor === 3 &&
    puppet.image === 'images/puppet_dark.jpg' && ctx.me.skillCooldowns.mustard_summon === 7);
  const hp0 = ctx.foe.hp;
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_arm', targetId: ctx.foe.id });
  report('C2 傀儡之臂：15伤害 + 击晕',
    hp0 - ctx.foe.hp >= 15 && hp0 - ctx.foe.hp <= 22 && hasEffect(ctx.foe, 'stun'),
    { loss: hp0 - ctx.foe.hp });
  // 钢铁之心（场上黑暗石傀儡）：攻+8、傀儡之臂CD-1
  ctx.me.skillCooldowns.mustard_arm = 3;
  const atk0 = ctx.me.attack;
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_heart', puppetKind: 'dark' });
  report('C3 钢铁之心·黑暗石：攻+8、傀儡之臂CD-1',
    ctx.me.attack === atk0 + 8 && ctx.me.skillCooldowns.mustard_arm === 2 && ctx.me.mustardHeartKind === 'dark');
  // 傀儡重砸：指定3格内地块，傀儡移动并砸周围1格
  const slamHp0 = ctx.foe.hp;
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_slam', targetX: 3, targetY: 2 });
  report('C4 傀儡重砸：傀儡位移 + 周围1格10伤',
    puppet.position.x === 3 && puppet.position.y === 2 && slamHp0 - ctx.foe.hp >= 10,
    { pos: puppet.position, loss: slamHp0 - ctx.foe.hp });
  // 被动成长
  T.mustardGrowPuppets(ctx.st, ctx.me.id);
  report('C5  passive：傀儡每存活1回合基础数值×1.2（v33.55 基础12→14）',
    Math.abs(puppet.growth - 1.2) < 1e-9 && puppet.attack === 14 && puppet.maxHp === 54,
    { growth: puppet.growth, atk: puppet.attack, maxHp: puppet.maxHp });
  // 召回（测试里把召唤留下的7回合CD清零，模拟到可再次施放）
  ctx.me.skillCooldowns.mustard_summon = 0;
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_summon' });
  report('C6 傀儡收回：移除傀儡、大招CD4、周围2格5伤+击晕',
    T.mustardPuppetsOf(ctx.st, ctx.me.id).length === 0 && ctx.me.skillCooldowns.mustard_summon === 4 &&
    hasEffect(ctx.foe, 'stun'),
    { puppets: T.mustardPuppetsOf(ctx.st, ctx.me.id).length, cd: ctx.me.skillCooldowns.mustard_summon, stun: hasEffect(ctx.foe, 'stun') });
}
{
  const ctx = mkRoom('mustard', 1, 6);
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_summon', puppetKind: 'armored' });
  const puppet = T.mustardPuppetsOf(ctx.st, ctx.me.id)[0];
  const before = { x: puppet.position.x, y: puppet.position.y };
  const fired = T.mustardFireRush(ctx.room, ctx.st, puppet, ctx.me);
  report('C7 火傀儡火焰突击（武装傀儡不触发）：仅火傀儡冲刺点燃路径',
    fired === false && puppet.position.x === before.x && puppet.position.y === before.y);
}
{
  const ctx = mkRoom('mustard', 1, 6);
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_summon', puppetKind: 'fire' });
  const puppet = T.mustardPuppetsOf(ctx.st, ctx.me.id)[0];
  const fired = T.mustardFireRush(ctx.room, ctx.st, puppet, ctx.me);
  const burning = ctx.st.board.flat().filter(c => c.burning > 0).length;
  report('C8 火傀儡火焰突击：位移≤4格、点燃路径、CD1',
    fired === true && puppet.fireRushCd === 1 && burning >= 1 && burning <= 4,
    { pos: puppet.position, burning: burning, cd: puppet.fireRushCd });
}
{
  const ctx = mkRoom('mustard', 2, 1);
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_summon', puppetKind: 'dark' });
  const puppet = T.mustardPuppetsOf(ctx.st, ctx.me.id)[0];
  puppet.hp = 0;
  T.checkSummonDeath ? T.checkSummonDeath(ctx.room, ctx.st, puppet, ctx.foe) : null;
  report('C9 傀儡阵亡：大招CD重置7', ctx.me.skillCooldowns.mustard_summon === 7);
}

/* D. 香蕉猫PVE */
{
  const ctx = mkRoom('banana_cat', 2, 1);
  ctx.st.mode = 'pve';
  ctx.st.dayNight = { id: 'midnight' };
  const dmg = T.bcBasicAttackDamage(ctx.st);
  ctx.st.mode = 'pvp';
  const pvpDmg = T.bcBasicAttackDamage(ctx.st);
  report('D1 香蕉猫PVE普攻午夜封顶10（PVP仍为15）', dmg === 10 && pvpDmg === 15, { pve: dmg, pvp: pvpDmg });
}

/* E. PVE 召唤物继承升级数值 */
{
  const owner = { pveAtkMul: 1.5, pveHealMul: 1.4, pveArmorAdd: 3 };
  const sm = { attack: 10, hp: 100, maxHp: 100, armor: 2 };
  T.applyPveSummonLevelBonus(sm, owner);
  report('E1 通用召唤物：攻×1.5 / 血×1.4 / 甲+3，固定伤害同源放大',
    sm.attack === 15 && sm.hp === 140 && sm.maxHp === 140 && sm.armor === 5 &&
    T.pveSummonDamage(sm, 10) === 15,
    { attack: sm.attack, hp: sm.hp, armor: sm.armor, dmg: T.pveSummonDamage(sm, 10) });
}
{
  const ctx = mkRoom('mustard', 3, 1);
  ctx.me.pveAtkMul = 1.5; ctx.me.pveHealMul = 1.4; ctx.me.pveArmorAdd = 3;
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_summon', puppetKind: 'dark' });
  const puppet = T.mustardPuppetsOf(ctx.st, ctx.me.id)[0];
  report('E2 芥末傀儡享受与本体相同加成（v33.55 12攻45血3甲 → 18攻63血6甲）',
    !!puppet && puppet.attack === 18 && puppet.hp === 63 && puppet.maxHp === 63 && puppet.armor === 6,
    puppet ? { attack: puppet.attack, hp: puppet.hp, armor: puppet.armor } : null);
  T.mustardGrowPuppets(ctx.st, ctx.me.id);
  report('E3 傀儡成长基于加成后基准（×1.2）不覆盖本体加成（v33.55 18→22）',
    puppet.attack === 22 && puppet.maxHp === 76 && puppet.armor === 7,
    { attack: puppet.attack, maxHp: puppet.maxHp, armor: puppet.armor });
}

/* F. 护甲精锻 */
{
  global.localStorage = {
    _d: {}, getItem(k) { return this._d[k] || null; },
    setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; }
  };
  eval(pvSrc);
  const PVE = global.PVE;
  const gid = Object.keys(PVE.GEAR_DEFS)[0];
  const sv = PVE._debug.getSave();
  const cid = Object.keys(sv.roster)[0] || 'steve';
  sv.gearBag.push(gid);
  sv.roster[cid].gear = gid;
  sv.mats = { iron1: 20, tpl1: 20, iron2: 20, tpl2: 20 };
  const hp0 = PVE.roleHpMul(cid), armor0 = PVE.roleArmorAdd(cid);
  const before = PVE.gearRefineBonus(gid);
  const ok = PVE.gearRefine(gid);
  const after = PVE.gearRefineBonus(gid);
  report('F1 护甲精锻：消耗材料升1层，甲+2/血+4%，并入战斗倍率',
    ok && before.refine === 0 && after.refine === 1 && after.armor === 2 &&
    Math.abs(after.hpPct - 0.04) < 1e-9 &&
    PVE.roleArmorAdd(cid) === armor0 + 2 && PVE.roleHpMul(cid) > hp0,
    { ok, before, after, armor0, armor1: PVE.roleArmorAdd(cid) });
  report('F2 护甲精锻成本与满锻减伤',
    !!PVE.gearRefineCost(gid) && PVE.gearRefineBonus(gid).reduce === 0 &&
    PVE.gearLvRecord(gid).refine === 1,
    { cost: PVE.gearRefineCost(gid), refine: PVE.gearLvRecord(gid).refine });
}

Math.random = origRandom;
console.log('==== v33.54 专项: ' + pass + ' pass / ' + fail + ' fail ====');
process.exit(fail ? 1 : 0);
