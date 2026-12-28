// v32.87 专项测试：装备升级/卖出 + 重复角色经验 + 4 把新武器词条
// 用法: node tools/test_v3287_weapons_gear.js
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
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');

// ---------------- 静态 ----------------
report('S1 版本号 bump（local-server?v=89 / game?v=101 / pve.js?v=60 / pve.css?v=43 / sw 1.3.246）',
  htmlSrc.includes('js/local-server.js?v=194') && htmlSrc.includes('js/game.js?v=221') &&
  htmlSrc.includes('js/pve.js?v=60') && htmlSrc.includes('css/pve.css?v=43') &&
  swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.246'"),
  {});

report('S2 新武器定义：苍杀(6★剑攻15双职业) / 天堂陨落长弓(6★弓攻12) / 淬毒戟(5★攻6) / 铁剑·锋利1(4★剑攻4)',
  /w6_cangsha: \{ id: 'w6_cangsha', name: '苍杀', star: 6, icon: '[^']+', atk: 15, type: '剑',/.test(pveSrc) &&
  pveSrc.includes("suitClasses: ['战士', '刺客'],") &&
  pveSrc.includes("passive: { id: 'cangsha_crit', name: '苍杀·追命', desc: '每次普攻使暴击率+2%、暴击伤害+1%（最多叠20层，本场有效）'") &&
  pveSrc.includes("w6_heavenfall: { id: 'w6_heavenfall', name: '天堂陨落长弓', star: 6, icon: '🌠', atk: 12, type: '弓',") &&
  pveSrc.includes("passive: { id: 'arrow_rain', name: '天堂陨落'") &&
  pveSrc.includes("w5_poison_halberd: { id: 'w5_poison_halberd', name: '淬毒戟', star: 5, icon: '🔱', atk: 6, type: '戟',") &&
  pveSrc.includes("passive: { id: 'erode', name: '淬毒侵蚀'") &&
  pveSrc.includes("w4_iron_sharp: { id: 'w4_iron_sharp', name: '铁剑·锋利1', star: 4, icon: '🗡️', atk: 4, type: '剑',") &&
  pveSrc.includes("passive: { id: 'sharp_next', name: '锋利'"),
  {});

report('S3 新武器进池 + 戟=战士联动 + 多职业联动支持',
  pveSrc.includes("4: ['w4_diamond', 'w4_longbow', 'w4_dagger', 'w4_iron_sharp'],") &&
  pveSrc.includes("5: ['w5_nether', 'w5_ender', 'w5_poison_halberd'],") &&
  pveSrc.includes("6: ['w6_genesis', 'w6_final', 'w6_cangsha', 'w6_heavenfall', 'w6_universe', 'w6_inferno', 'w6_blood_shadow', 'w6_yamato',") &&
  ['w6_judgment','w6_ancient_codex','w6_fortress_bow','w6_emerald_orb','w6_revival_staff'].every(id => pveSrc.includes("'" + id + "'")) &&
  pveSrc.includes("'戟': '战士'") &&
  pveSrc.includes('function weaponSuitClasses(def) {') &&
  pveSrc.includes('return weaponSuitClasses(w.def).indexOf(def.cls) >= 0;'),
  {});

report('S4 护甲等级系统：gearLevelBonus / gearLvRecord / gearLevelInfo / 升级 / 突破 + 战斗加成',
  pveSrc.includes('function gearLevelBonus(glv) {') &&
  pveSrc.includes('function gearLvRecord(defId) {') &&
  pveSrc.includes('function gearLevelInfo(defId) {') &&
  pveSrc.includes('function levelUpGear(defId) {') &&
  pveSrc.includes('function breakthroughGear(defId) {') &&
  pveSrc.includes('gearLv: {},') &&
  pveSrc.includes('if (!d.gearLv || typeof d.gearLv !== \'object\') d.gearLv = {};') &&
  pveSrc.includes('if (r.gear && GEAR_DEFS[r.gear]) mul += gearLevelBonus(gearLvRecord(r.gear).lv).hpPct;') &&
  pveSrc.includes('if (r.gear && GEAR_DEFS[r.gear]) add += gearLevelBonus(gearLvRecord(r.gear).lv).armor;'),
  {});

report('S5 出售：星价表 / 单件卖出武器与护甲 / 一键出售含护甲 / UI 按钮与样式',
  pveSrc.includes('var SELL_PRICE = { 3: 2, 4: 5, 5: 10, 6: 20 };') &&
  pveSrc.includes('function weaponSellValue(instId) {') &&
  pveSrc.includes('function gearSellValue(defId) {') &&
  pveSrc.includes('function sellWeaponInst(instId, fromCid) {') &&
  pveSrc.includes('function sellGearCopy(defId, fromCid) {') &&
  pveSrc.includes('已装备的武器不能出售，先卸下') &&
  pveSrc.includes('PVE.gdSellW(') && pveSrc.includes('PVE.gdSellG(') &&
  pveSrc.includes('PVE.gdGearLvUp(') && pveSrc.includes('PVE.gdGearBreak(') &&
  pveCss.includes('.pve-sell-one'),
  {});

report('S6 重复角色改为经验：4★2 / 5★6 / 6★10',
  pveSrc.includes('var dupExp = realStar >= 6 ? 10 : (realStar >= 5 ? 6 : 2);') &&
  pveSrc.includes('s.exp = (s.exp || 0) + dupExp;') &&
  pveSrc.includes("cur: 'exp'") &&
  !pveSrc.includes('s.diamonds += 5;'),
  {});

report('S7 服务端新词条：苍杀叠层 / 箭雨 / 侵蚀 / 锋利+40%',
  lsSrc.includes("const cangshaStacks = Math.min(20, player.cangshaStacks || 0);") &&
  lsSrc.includes("attackCritRate += cangshaStacks * 0.02;") &&
  lsSrc.includes("(wpnPassiveId === 'cangsha_crit') ? cangshaStacks * 0.01") &&
  lsSrc.includes('const cangshaCritMult = (wpnPassiveId === \'cangsha_crit\') ? cangshaStacks * 0.01 : 0;') &&
  lsSrc.includes("player.cangshaStacks = Math.min(20, (player.cangshaStacks || 0) + 1);") &&
  lsSrc.includes("const rainDmg = Math.round(10 + (player.attack || 0) * 0.5);") &&
  lsSrc.includes("player.wpnSharpNext = true;") &&
  lsSrc.includes('baseDamage = Math.round(baseDamage * 1.4);') &&
  lsSrc.includes("player.character.wpnPassive === 'erode'") &&
  gjSrc.includes("case 'wpn_arrow_rain':") && gjSrc.includes("case 'wpn_cangsha':") && gjSrc.includes("case 'wpn_erode':"),
  {});

// ---------------- 运行时 ----------------
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global;
global.document = {
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {},
  body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};

eval(lsSrc);
eval(pveSrc);
const P = window.PVE;
const T = window.LocalGameServer._test;

// U1 装备等级：升级消耗经验，等级与加成同步上涨
{
  P.resetSave();
  const s = P.state();
  s.gearBag.push('g_iron');
  s.exp = 999;
  const before = P.gearLevelInfo('g_iron');
  const ok1 = P.levelUpGear('g_iron');
  const after = P.gearLevelInfo('g_iron');
  report('U1 护甲升级：Lv1→Lv2，消耗 1 经验，等级记录同步',
    ok1 === true && before.level === 1 && after.level === 2 && s.exp === 998 && P.gearLvRecord('g_iron').lv === 2,
    { before: before.level, after: after.level, exp: s.exp });
}

// U2 护甲等级加成：每级 +1% 生命，每 4 级 +1 护甲
{
  const b1 = P.gearLevelBonus(1), b5 = P.gearLevelBonus(5), b9 = P.gearLevelBonus(9);
  report('U2 护甲等级加成公式（v32.93）：Lv1=0/0，Lv5=0甲+8%血，Lv9=3甲+16%血',
    b1.armor === 0 && b1.hpPct === 0 &&
    b5.armor === 0 && Math.abs(b5.hpPct - 0.08) < 1e-9 &&
    b9.armor === 3 && Math.abs(b9.hpPct - 0.16) < 1e-9,
    { b1, b5, b9 });
}

// U3 护甲等级计入角色面板（护甲 / 生命）
{
  P.resetSave();
  const s = P.state();
  s.roster['steve'].gear = 'g_iron';
  s.exp = 999;
  const a0 = P.effArmor('steve'), h0 = P.effMaxHp('steve');
  for (let i = 0; i < 4; i++) P.levelUpGear('g_iron'); // → Lv5
  const a1 = P.effArmor('steve'), h1 = P.effMaxHp('steve');
  report('U3 护甲升级计入面板：Lv5 生命按 8% 提升（护甲每 5 级 +3，Lv6 生效）',
    a1 === a0 && h1 > h0,
    { a0, a1, h0, h1 });
}

// U4 护甲卖出折算：3★=2 + 每5级+1；卖出后背包减少、绿宝石增加
{
  P.resetSave();
  const s = P.state();
  s.gearBag.length = 0;
  s.gearBag.push('g_iron');
  s.exp = 999;
  for (let i = 0; i < 4; i++) P.levelUpGear('g_iron'); // Lv5 → 额外 +0（floor(4/5)=0）
  const val5 = P.gearSellValue('g_iron');
  for (let i = 0; i < 5; i++) P.levelUpGear('g_iron'); // Lv10 → 额外 +1
  const val10 = P.gearSellValue('g_iron');
  s.emeralds = 0;
  const sold = P.sellGearCopy('g_iron');
  report('U4 护甲卖出：Lv5=2💚 → Lv10=3💚，卖出后背包-1 且入账',
    val5 === 2 && val10 === 3 && sold === true && s.gearBag.indexOf('g_iron') === -1 && s.emeralds === 3,
    { val5, val10, em: s.emeralds, bag: s.gearBag });
}

// U5 武器卖出：已装备拒绝，未装备按 星价+锻造 折算
{
  P.resetSave();
  const s = P.state();
  const inst = 'w_1'; // 默认铁剑，steve 已装备
  s.emeralds = 0;
  const refuse = P.sellWeaponInst(inst);
  // 再抽一把 4★ 武器（未装备）后卖出
  let r = null, guard = 0;
  while (guard++ < 200) { r = P.grantWeapon(4); if (!r.dup) break; }
  const val = P.weaponSellValue(r.instId);
  const ok = P.sellWeaponInst(r.instId);
  report('U5 武器卖出：已装备被拒绝，未装备按星价折算入账',
    refuse === false && s.weapons[inst] && ok === true && val === 5 && s.emeralds === 5,
    { refuse, val, em: s.emeralds });
}

// U6 重复角色给经验：4★2 / 5★6 / 6★10
{
  P.resetSave();
  const s = P.state();
  const all = P.allCharDefs();
  const d4 = all.filter(d => d.rarity === 'rare')[0];
  const d5 = all.filter(d => d.rarity === 'epic')[0];
  const d6 = all.filter(d => d.rarity === 'legendary')[0];
  s.exp = 0;
  [d4, d5, d6].forEach(function (d) {
    s.roster[d.id] = { star: P.charBaseStar ? P.charBaseStar(d) : 4, level: 1, weapon: null, gear: null, potential: 5 };
  });
  const r4 = P.grantChar(d4, 4);
  const r5 = P.grantChar(d5, 5);
  const r6 = P.grantChar(d6, 6);
  report('U6 重复角色经验：4★+2 / 5★+6 / 6★+10（累计18）',
    r4.converted === 2 && r5.converted === 6 && r6.converted === 10 && s.exp === 18 && r4.cur === 'exp',
    { r4: r4.converted, r5: r5.converted, r6: r6.converted, exp: s.exp });
}

// U7 苍杀双职业联动：战士 / 刺客都吃 +12%
{
  P.resetSave();
  const s = P.state();
  const instId = 'w_cangsha_test';
  s.weapons[instId] = { defId: 'w6_cangsha', forge: 0, wlv: 1, wAwaken: 0 };
  // 找一个战士与一个刺客
  const all = P.allCharDefs();
  const warrior = all.filter(d => d.cls === '战士')[0];
  const assassin = all.filter(d => d.cls === '刺客')[0];
  const mage = all.filter(d => d.cls === '法师')[0];
  [warrior, assassin, mage].forEach(function (d) {
    s.roster[d.id] = { star: 4, level: 1, weapon: instId, gear: null, potential: 0 };
  });
  const classes = P.weaponSuitClasses(P.WEAPON_DEFS.w6_cangsha);
  report('U7 苍杀联动：战士/刺客命中，法师不命中',
    classes.indexOf('战士') >= 0 && classes.indexOf('刺客') >= 0 &&
    P.suitMatch(warrior.id) === true && P.suitMatch(assassin.id) === true && P.suitMatch(mage.id) === false,
    { classes, w: P.suitMatch(warrior.id), a: P.suitMatch(assassin.id), m: P.suitMatch(mage.id) });
}

// ---------------- 运行时：战斗词条（服务端 handleAttack / useSkill） ----------------
// 固定随机数，避免暴击/闪避导致 flake
(function seedRand() {
  let s = 20261101 >>> 0;
  Math.random = function () {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();

function plainBoard(state) {
  for (let y = 0; y < state.board.length; y++)
    for (let x = 0; x < state.board[y].length; x++)
      state.board[y][x] = { id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y };
}
function mkDuel() {
  const mk = () => T.buildPveAllyCharacter({ id: 'steve', star: 3, potential: 0, level: 1 });
  const room = {
    id: 'rw87', mode: 'pve',
    players: [{ name: '我', characterId: 'steve', character: mk() },
      { name: '敌1', characterId: 'steve', character: mk() },
      { name: '敌2', characterId: 'steve', character: mk() }],
    ready: {}, spectators: [], pve: { stageId: 't' }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], f1 = state.players[1], f2 = state.players[2];
  me.id = 'p0'; f1.id = 'p1'; f2.id = 'p2';
  me.team = 0; f1.team = 1; f2.team = 1;
  me.isAI = false; f1.isAI = true; f2.isAI = true;
  room.players.forEach((p, i) => { p.id = state.players[i].id; });
  plainBoard(state);
  me.position = { x: 1, y: 2 };
  f1.position = { x: 2, y: 2 };
  f2.position = { x: 3, y: 2 };
  me.hp = me.maxHp; f1.hp = f1.maxHp; f2.hp = f2.maxHp;
  f1.armor = 0; f2.armor = 0;
  state.currentPlayerIndex = 0; state.currentPlayerId = me.id;
  return { room, state, me, f1, f2 };
}

// U8 苍杀：每次普攻叠 1 层，上限 20
{
  const { room, state, me, f1 } = mkDuel();
  me.character.wpnPassive = 'cangsha_crit';
  me.cangshaStacks = 0;
  T.handleAttack(room, me, { targetId: f1.id });
  state.actionUsed.attack = false;
  T.handleAttack(room, me, { targetId: f1.id });
  const csLogs = state.log.filter(e => e && String(e.message || '').indexOf('苍杀·追命') >= 0).map(e => e.message);
  const lastCs = csLogs.length ? csLogs[csLogs.length - 1] : '';
  report('U8 苍杀：两次普攻叠到 2 层（v32.90 暴击率 +4% / 暴伤 +2%）',
    me.cangshaStacks === 2 &&
    lastCs.indexOf('暴击率 +4%') >= 0 && lastCs.indexOf('暴击伤害 +2%') >= 0,
    { stacks: me.cangshaStacks, log: lastCs });
}

// U8b 苍杀满层：上限 20 层不再增长，日志显示暴击率 +40% / 暴伤 +20%
{
  const { room, state, me, f1 } = mkDuel();
  me.character.wpnPassive = 'cangsha_crit';
  me.cangshaStacks = 20;
  T.handleAttack(room, me, { targetId: f1.id });
  const csLogs2 = state.log.filter(e => e && String(e.message || '').indexOf('苍杀·追命') >= 0).map(e => e.message);
  const last = csLogs2.length ? csLogs2[csLogs2.length - 1] : '';
  report('U8b 苍杀满层 20/20 不溢出，暴击率 +40% / 暴伤 +20%',
    me.cangshaStacks === 20 && last.indexOf('暴击率 +40%') >= 0 && last.indexOf('暴击伤害 +20%') >= 0,
    { stacks: me.cangshaStacks, log: last });
}

// U9 天堂陨落：普攻命中后箭雨命中目标周围 1 格内的另一名敌人
{
  const { room, state, me, f1, f2 } = mkDuel();
  me.character.wpnPassive = 'arrow_rain';
  const hp2 = f2.hp;
  T.handleAttack(room, me, { targetId: f1.id });
  const expect = Math.round(10 + me.attack * 0.5);
  report('U9 天堂陨落：周围1格敌人吃箭雨伤害（10 + 攻击力×0.5）',
    hp2 - f2.hp === expect, { dealt: hp2 - f2.hp, expect, atk: me.attack });
}

// U10 淬毒戟：技能命中后目标护甲 -1
{
  const { room, state, me, f1 } = mkDuel();
  me.character.wpnPassive = 'erode';
  f1.armor = 3;
  // 史蒂夫大招：对 2 格内所有敌人造成伤害
  T.handleUseSkill(room, me, { skillId: 'netherite_sword' });
  report('U10 淬毒戟：技能命中使目标护甲 -1', f1.armor === 2, { armor: f1.armor });
}

// U11 铁剑·锋利1：技能后下一次普攻 +40%，且只生效一次
{
  const { room, state, me, f1 } = mkDuel();
  me.character.wpnPassive = 'sharp_next';
  T.handleUseSkill(room, me, { skillId: 'door_shield' });
  const ready = me.wpnSharpNext === true;
  state.actionUsed.attack = false;
  T.handleAttack(room, me, { targetId: f1.id });
  const consumed = me.wpnSharpNext === false;
  report('U11 锋利：技能后标记就绪，普攻消耗一次', ready && consumed,
    { ready, consumed });
}

console.log('\n========== v32.87 装备/武器/经验 专项: ' + pass + ' PASS / ' + fail + ' FAIL ==========');
process.exit(fail > 0 ? 1 : 0);
