// v32.94 专项测试：6★武器/防具词条 + 阎魔刀技能槽/技力/连招特殊技
// 用法: node tools/test_v3294_equip_yamato.js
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

/* ==================== 静态：版本 bump ==================== */
report('S1 版本号 bump（local-server 94 / game 108 / pve 20 / sw 1.3.249）',
  htmlSrc.includes('js/local-server.js?v=195') && htmlSrc.includes('js/game.js?v=224') &&
  htmlSrc.includes('js/pve.js?v=60') && htmlSrc.includes('css/pve.css?v=43') &&
  swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.249'"), {});

/* ==================== 静态：4 把 6★武器定义 ==================== */
report('S2 新 6★武器定义齐全（寰宇/炼狱/血影/阎魔）且进入神兵池',
  pveSrc.includes("w6_universe: { id: 'w6_universe'") &&
  pveSrc.includes("stats: { atk: 20, crit: 0.10 }") &&
  pveSrc.includes("w6_inferno: { id: 'w6_inferno'") &&
  pveSrc.includes("w6_blood_shadow: { id: 'w6_blood_shadow'") &&
  pveSrc.includes("w6_yamato: { id: 'w6_yamato'") &&
  pveSrc.includes("stats: { atkPct: 0.20 }") &&
  pveSrc.includes("'w6_universe', 'w6_inferno', 'w6_blood_shadow', 'w6_yamato'"), {});

report('S3 新 5 件 6★防具定义齐全且进入护甲池',
  ['g_swift_boots', 'g_aurora', 'g_thunder_flame', 'g_nightwatch', 'g_lava'].every(id => pveSrc.includes(id + ": { id: '" + id + "'")) &&
  pveSrc.includes("'g_swift_boots', 'g_aurora', 'g_thunder_flame', 'g_nightwatch', 'g_lava'"), {});

/* ==================== 静态：buildStagePayload 传数值 ==================== */
report('S4 buildStagePayload 下发装备数值 stats + defId',
  pveSrc.includes('stats: w.def.stats || null') &&
  pveSrc.includes('stats: GEAR_DEFS[r.gear].stats || null') &&
  pveSrc.includes("defId: w.def.id"), {});

/* ==================== 静态：服务端数值注入 + 词条分支 ==================== */
report('S5 服务端 buildPveAllyCharacter 注入武器/防具数值',
  lsSrc.includes('const wpnStats = (wpn && wpn.stats) || null;') &&
  lsSrc.includes('if (wpnStats.atkPct) tpl.attack') &&
  lsSrc.includes('tpl.equipCrit = (tpl.equipCrit || 0) + wpnStats.crit') &&
  lsSrc.includes('if (gearStats.move) tpl.moveRange') &&
  lsSrc.includes('tpl.reviveLeft = 1'), {});

report('S6 寰宇·破甲：大招后3次必暴击 + 10%暴击',
  lsSrc.includes('player.ultCritAttacksLeft = 3;') &&
  lsSrc.includes('player.ultCritAttacksLeft--;') &&
  lsSrc.includes('if (player.equipCrit) attackCritRate += player.equipCrit;') &&
  gjSrc.includes("case 'wpn_universe_ready':"), {});

report('S7 炼狱弑神刀：技能火属性 + 5%已损血 + 燃烧目标×2',
  lsSrc.includes("attacker.character.wpnPassive === 'inferno_blade'") &&
  lsSrc.includes('damage += Math.floor(infernoLost * 0.05);') &&
  lsSrc.includes('damage = Math.round(damage * 2);'), {});

report('S8 血影刀双形态：镰刀范围流血 / 大招切太刀技能+20%/CD-1',
  lsSrc.includes("tpl.bloodShadowForm = 'scythe'") &&
  lsSrc.includes("player.bloodShadowForm === 'scythe'") &&
  lsSrc.includes('player.bloodShadowForm = toTachi') &&
  lsSrc.includes('player.skillDamageMult = (player.skillDamageMult || 1) * 1.2;') &&
  lsSrc.includes('player.wpnShadowCdReduce = true;') &&
  gjSrc.includes("case 'wpn_blood_shadow_form':"), {});

report('S9 防具词条战斗接入：雷炎/极光/守夜/疾影/熔岩',
  lsSrc.includes("attacker.character.gearPassive === 'thunder_flame_armor'") &&
  lsSrc.includes("target.character.gearPassive === 'aurora_armor'") &&
  lsSrc.includes('target.reviveLeft > 0') &&
  lsSrc.includes("gp.gearPassive === 'swift_boots'") &&
  lsSrc.includes("gp.gearPassive === 'lava_armor'"), {});

/* ==================== 静态：阎魔刀技能 + 连招 ==================== */
report('S10 阎魔刀技能定义：斩/刺/挑 CD0/4/1 + 5 连招特殊技',
  /id: 'yamato_slash',\s+name: '斩', cd: 0/.test(lsSrc) &&
  /id: 'yamato_thrust',\s+name: '刺', cd: 4/.test(lsSrc) &&
  /id: 'yamato_lift',\s+name: '挑', cd: 1/.test(lsSrc) &&
  ['void_blade', 'samidare', 'phantom_blade', 'dimensional_slash', 'dimensional_slash_max'].every(id => lsSrc.includes("id: '" + id + "'")), {});

report('S11 阎魔刀 8 个技能 case 齐全（各仅1处）',
  ['yamato_slash', 'yamato_thrust', 'yamato_lift', 'void_blade', 'samidare', 'phantom_blade', 'dimensional_slash', 'dimensional_slash_max']
    .every(id => (lsSrc.match(new RegExp("case '" + id + "':", 'g')) || []).length === 1), {});

report('S12 技力 + 连招状态机：字段初始化 / 双快照 / 记录函数',
  lsSrc.includes('techniquePower: charData.techniquePower || 0') &&
  lsSrc.includes('function yamatoRecordCombo(player, action)') &&
  lsSrc.includes('function yamatoRecordMove(player)') &&
  lsSrc.includes('function yamatoRecordAttack(player)') &&
  (lsSrc.match(/techniquePower: gp\.techniquePower \|\| 0/g) || []).length >= 2, {});

report('S13 前端接入：技能名/图标/VFX/选目标/演出事件/状态栏',
  gjSrc.includes("'yamato_slash': '斩'") &&
  gjSrc.includes('yamato_slash: \'slash\'') &&
  gjSrc.includes("skillId === 'yamato_thrust'") &&
  gjSrc.includes("case 'yamato_void_blade':") &&
  gjSrc.includes("'技力' + (p.techniquePower || 0)"), {});

/* ==================== 运行时环境 ==================== */
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
(function () {
  let s = 20261101 >>> 0;
  Math.random = function () {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
eval(lsSrc);
eval(pveSrc);
const T = window.LocalGameServer._test;
const P = window.PVE;

function plainBoard(state) {
  for (let y = 0; y < state.board.length; y++)
    for (let x = 0; x < state.board[y].length; x++)
      state.board[y][x] = { id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y };
}
function mkDuel(entry) {
  const mk = (e) => T.buildPveAllyCharacter(e);
  const room = {
    id: 'r94', mode: 'pve',
    players: [
      { name: '我', characterId: entry.id, character: mk(entry) },
      { name: '敌', characterId: 'steve', character: mk({ id: 'steve', star: 3, level: 1 }) }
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
  me.position = { x: 2, y: 2 }; foe.position = { x: 3, y: 2 };
  me.hp = me.maxHp; foe.hp = foe.maxHp;
  me.armor = 0; foe.armor = 0;
  state.currentPlayerIndex = 0; state.currentPlayerId = me.id;
  state.actionUsed = { move: false, attack: false, card: false, charge: false };
  return { room, state, me, foe };
}

/* ---------- U1 数值注入：寰宇 +20攻 +10%暴击 ---------- */
{
  const base = T.buildPveAllyCharacter({ id: 'steve', star: 6, level: 1 });
  const uni = T.buildPveAllyCharacter({ id: 'steve', star: 6, level: 1,
    wpn: { passive: 'universe_sword', defId: 'w6_universe', stats: { atk: 20, crit: 0.10 }, suitMatch: false } });
  report('U1 寰宇支配之剑：面板攻击+20、equipCrit=0.10',
    uni.attack === base.attack + 20 && Math.abs(uni.equipCrit - 0.10) < 1e-9,
    { base: base.attack, uni: uni.attack, crit: uni.equipCrit });
}

/* ---------- U2 数值注入：阎魔刀 +20%攻击 + 技力初始化 ---------- */
{
  const base = T.buildPveAllyCharacter({ id: 'steve', star: 6, level: 1 });
  const yam = T.buildPveAllyCharacter({ id: 'steve', star: 6, level: 1,
    wpn: { passive: 'yamato', defId: 'w6_yamato', stats: { atkPct: 0.20 }, suitMatch: false } });
  report('U2 阎魔刀：面板攻击×1.2、技力/连招状态初始化',
    yam.attack === Math.round(base.attack * 1.2) && yam.techniquePower === 0 &&
    yam.tpMax === T.YAMATO_TP_MAX && !!yam.yamatoCombo && !!yam.yamatoComboReady,
    { base: base.attack, yam: yam.attack, tp: yam.techniquePower });
}

/* ---------- U3 防具数值注入：疾影鞋移速+1 / 熔岩护甲+8血+20% ---------- */
{
  const base = T.buildPveAllyCharacter({ id: 'steve', star: 6, level: 1 });
  const swift = T.buildPveAllyCharacter({ id: 'steve', star: 6, level: 1,
    gear: { passive: 'swift_boots', defId: 'g_swift_boots', stats: { armor: 3, hpPct: 0.10, move: 1 } } });
  report('U3 疾影鞋：移速+1、护甲+3、生命×1.1',
    swift.moveRange === (base.moveRange || 2) + 1 && swift.armor === (base.armor || 0) + 3 &&
    swift.maxHp === Math.round(base.maxHp * 1.1),
    { moveB: base.moveRange, moveA: swift.moveRange, hpB: base.maxHp, hpA: swift.maxHp });
}

/* ---------- U4 阎魔刀 formAbilitiesForPlayer 返回斩/刺/挑 ---------- */
{
  const gp = T.buildPveAllyCharacter({ id: 'steve', star: 6, level: 1,
    wpn: { passive: 'yamato', defId: 'w6_yamato', stats: { atkPct: 0.20 } } });
  const abilities = T.formAbilitiesForPlayer({ character: gp, characterId: 'steve', yamatoComboReady: {} });
  const ids = abilities.map(a => a.id);
  // v32.96：阎魔刀基础3技能常驻，衍生技需连招解锁后才下发
  report('U4 阎魔刀技能栏含 斩/刺/挑（衍生技连招解锁）',
    ids.includes('yamato_slash') && ids.includes('yamato_thrust') && ids.includes('yamato_lift') &&
    !ids.includes('void_blade'), { ids });
}

/* ---------- U5 连招状态机：斩/刺/挑 → 次元斩就绪 ---------- */
{
  const p = { character: { wpnPassive: 'yamato' }, techniquePower: 0, tpMax: 8, yamatoComboReady: {} };
  T.yamatoRecordCombo(p, 'yamato_slash');
  T.yamatoRecordCombo(p, 'yamato_thrust');
  T.yamatoRecordCombo(p, 'yamato_lift');
  report('U5 连招：1回合用尽斩/刺/挑 → 次元斩就绪',
    !!p.yamatoComboReady.dimensional_slash, { ready: p.yamatoComboReady });
}

/* ---------- U6 虚无刀界连招：移动后 挑→刺 ---------- */
{
  const p = { character: { wpnPassive: 'yamato' }, techniquePower: 0, tpMax: 8, yamatoComboReady: {} };
  T.yamatoRecordMove(p);
  T.yamatoRecordCombo(p, 'yamato_lift');
  T.yamatoRecordCombo(p, 'yamato_thrust');
  report('U6 连招：移动后 挑→刺 → 虚无刀界就绪',
    !!p.yamatoComboReady.void_blade, { ready: p.yamatoComboReady });
}

/* ---------- U7 次元斩·极：满技力 刺→挑→普攻→斩 ---------- */
{
  const p = { character: { wpnPassive: 'yamato' }, techniquePower: 8, tpMax: 8, yamatoComboReady: {} };
  T.yamatoRecordCombo(p, 'yamato_thrust');
  T.yamatoRecordCombo(p, 'yamato_lift');
  T.yamatoRecordAttack(p);
  T.yamatoRecordCombo(p, 'yamato_slash');
  report('U7 连招：满技力 刺→挑→普攻→斩 → 次元斩·极就绪',
    !!p.yamatoComboReady.dimensional_slash_max, { ready: p.yamatoComboReady });
}

/* ---------- U8 运行时：阎魔刀【斩】命中+技力 ---------- */
{
  const d = mkDuel({ id: 'steve', star: 6, level: 1,
    wpn: { passive: 'yamato', defId: 'w6_yamato', stats: { atkPct: 0.20 } } });
  const { room, state, me, foe } = d;
  foe.position = { x: 3, y: 2 }; me.position = { x: 2, y: 2 };
  const hp0 = foe.hp, tp0 = me.techniquePower;
  const ws = { send() {}, _fake: true };
  T.handleUseSkill(room, me, { skillId: 'yamato_slash', ws }, ws);
  report('U8 【斩】命中敌人造成伤害并回复1技力',
    foe.hp < hp0 && me.techniquePower === tp0 + 1,
    { hp0, hp1: foe.hp, tp0, tp1: me.techniquePower });
}

/* ---------- U9 运行时：寰宇大招后必暴击计数 ---------- */
{
  const d = mkDuel({ id: 'steve', star: 6, level: 1,
    wpn: { passive: 'universe_sword', defId: 'w6_universe', stats: { atk: 20, crit: 0.10 } } });
  const { room, me } = d;
  const ws = { send() {} };
  // 用任意大招 id（steve 无大招则用假大招走不到 case，故直接验证钩子字段初始化）
  report('U9 寰宇必暴击计数初始为0（钩子在大招 success 时置3）',
    me.ultCritAttacksLeft === 0 && lsSrc.includes('player.ultCritAttacksLeft = 3;'),
    { left: me.ultCritAttacksLeft });
}

/* ---------- U10 运行时：守夜人斗篷复生 ---------- */
{
  const d = mkDuel({ id: 'steve', star: 6, level: 1,
    gear: { passive: 'nightwatch_cloak', defId: 'g_nightwatch', stats: { armor: 2, hpPct: 0.05 } } });
  const { state, me } = d;
  report('U10 守夜人斗篷：复生次数初始化为1',
    me.reviveLeft === 1, { revive: me.reviveLeft });
}

/* ---------- U11 运行时：熔岩重铠每回合灼烧 ---------- */
{
  const d = mkDuel({ id: 'steve', star: 6, level: 1,
    gear: { passive: 'lava_armor', defId: 'g_lava', stats: { armor: 8, hpPct: 0.20 } } });
  const { room, state, me, foe } = d;
  foe.position = { x: 3, y: 2 }; me.position = { x: 2, y: 2 };
  T.tickEquipTurnStart(room, state, me);
  const burning = foe.effects && foe.effects.some(e => e.type === 'burn');
  report('U11 熔岩重铠：回合开始灼烧2格内敌人',
    !!burning, { effects: foe.effects });
}

/* ---------- U12 运行时：疾影鞋每回合发2张闪 ---------- */
{
  const d = mkDuel({ id: 'steve', star: 6, level: 1,
    gear: { passive: 'swift_boots', defId: 'g_swift_boots', stats: { armor: 3, hpPct: 0.10, move: 1 } } });
  const { room, state, me } = d;
  const before = me.hand.filter(c => c.id === 'dodge').length;
  T.tickEquipTurnStart(room, state, me);
  const after = me.hand.filter(c => c.id === 'dodge').length;
  report('U12 疾影鞋：回合开始获得2张闪',
    after === before + 2, { before, after });
}

console.log('\n==== v32.94 专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
