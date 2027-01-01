// v32.93 专项测试：PVE 独立武器池 / 装备成长公式 / 夜铠+昭阳词条 / 末影龙大招「咆哮」
// 用法: node tools/test_v3293_pve_gear_roar.js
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

/* ==================== 静态 ==================== */
report('S1 版本号 bump（local-server 93 / game 107 / pve 19 / pve.css 19 / sw 1.3.25x）',
  htmlSrc.includes('js/local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('js/pve.js?v=61') && htmlSrc.includes('css/pve.css?v=44') &&
  swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.260'"), {});

report('S2 PVE 独立武器池：rollWeapon + isWeapon 分支 + 前端入口 + 保底 UI',
  pveSrc.includes('function rollWeapon()') &&
  pveSrc.includes("var isWeapon = kind === 'weapon';") &&
  pveSrc.includes('rollWeapon()') &&
  pveSrc.includes('function pullWeapon(n) { doPull(\'weapon\', n); }') &&
  pveSrc.includes('onclick="PVE.pullWeapon(10)"') &&
  pveSrc.includes('pve-weapon-box') && pveCss.includes('.pve-btn-weapon') &&
  pveSrc.includes('weaponPity: { p10: 0, p67: 0, p91: 0 }'), {});

report('S3 装备成长：每级 +2% 生命 / 每 5 级 +3 护甲',
  pveSrc.includes('return { hpPct: (lv - 1) * 0.02, armor: Math.floor((lv - 1) / 5) * 3 };'), {});

report('S4 新 6★装备：夜铠（闪避暴击）/ 昭阳（普攻护盾）+ 加入护甲池',
  pveSrc.includes("g_night_veil: { id: 'g_night_veil', name: '夜铠', star: 6, icon: '🌑', armor: 5, hp: 10") &&
  pveSrc.includes("passive: { id: 'night_veil', name: '夜影闪袭'") &&
  pveSrc.includes("g_zhaoyang: { id: 'g_zhaoyang', name: '昭阳', star: 6, icon: '☀️', armor: 4, hp: 15") &&
  pveSrc.includes("passive: { id: 'zhaoyang', name: '昭阳护佑'") &&
  pveSrc.includes("6: ['g_night_veil', 'g_zhaoyang', 'g_swift_boots', 'g_aurora', 'g_thunder_flame', 'g_nightwatch', 'g_lava',") &&
  // v33.80 墨蝶守护入池后，6★池尾字符串随之扩展
  pveSrc.includes("'g_lava', 'g_sea_god', 'g_beast_guard', 'g_wrist_guard', 'g_ancient_armor', 'g_moth_guard']"), {});

report('S5 词条进入战斗：buildStagePayload 传 gear + 服务端 tpl.gearPassive',
  pveSrc.includes('gear: (r.gear && GEAR_DEFS[r.gear])') &&
  lsSrc.includes('tpl.gearPassive = (gearInfo && gearInfo.passive) || null;') &&
  lsSrc.includes("player.character && player.character.gearPassive === 'zhaoyang'"), {});

report('S6 夜铠战斗接入：闪避后下一次攻击必暴击（v34.04 改版）',
  lsSrc.includes("if (nvPassive === 'night_veil')") &&
  lsSrc.includes('p.nightVeilCritNext = true;') &&
  /if \(player\.nightVeilCritNext\)[\s\S]{0,80}isCritical = true;/.test(lsSrc) &&
  lsSrc.includes('if (attacker.nightVeilCritNext)'), {});

report('S7 昭阳战斗接入：5+5%最大生命护盾（命中后结算）',
  lsSrc.includes('const zyShield = 5 + Math.floor((player.maxHp || 0) * 0.05);') &&
  lsSrc.includes("event: 'gear_shield_gain'") &&
  gjSrc.includes("case 'gear_shield_gain':"), {});

report('S8 咆哮：定义 / case / tick / 减伤 / 状态到期 / 前端演出',
  /ultimate: \{ id: 'roar', name: '咆哮', cd: 9,/.test(lsSrc) &&
  lsSrc.includes("case 'roar': {") &&
  lsSrc.includes('function tickRoar(room, state)') &&
  lsSrc.includes("attacker.effects.some(e => e.type === 'roar_intimidate')") &&
  lsSrc.includes("if (e.type === 'roar_intimidate') {") &&
  gjSrc.includes("'roar':            { type: 'self', range: 4") &&
  gjSrc.includes("case 'roar_cast':") && gjSrc.includes("case 'roar_breath':") &&
  gjSrc.includes("'roar': '咆哮'"), {});

/* ==================== 运行时环境 ==================== */
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {},
  body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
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
  for (let y = 0; y < state.board.length; y++) {
    for (let x = 0; x < state.board[y].length; x++) {
      state.board[y][x] = { id: 'plain', name: '平原', passable: true, color: '#5a8a3a', x, y };
    }
  }
}
function deepClone(o) { return JSON.parse(JSON.stringify(o)); }
function mkDuel(charId) {
  const entry = { id: charId, star: 6, potential: 0, level: 1 };
  const mk = () => T.buildPveAllyCharacter(entry);
  const room = {
    id: 'r93', mode: 'pve',
    players: [
      { name: '我', characterId: charId, character: mk() },
      { name: '友', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, level: 1 }) },
      { name: '敌', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, level: 1 }) }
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
  ally.position = { x: 0, y: 7 };
  foe.position = { x: 4, y: 2 };
  me.hp = me.maxHp; ally.hp = ally.maxHp; foe.hp = foe.maxHp;
  me.armor = 0; ally.armor = 0; foe.armor = 0;
  state.currentPlayerIndex = 0; state.currentPlayerId = me.id;
  state.actionUsed = { move: false, attack: false, card: false, charge: false };
  return { room, state, me, ally, foe };
}

/* ---------- U1 独立武器池：只出武器，绿宝石扣费，不影响普通保底 ---------- */
{
  P.resetSave();
  const s = P.state();
  s.emeralds = 1000;
  const beforeTotal = s.totalPulls, beforePity = s.pity.p10;
  const r = P.pull('weapon', 10);
  report('U1 神兵十连（v33.08 含25%护甲变体）：10 件武器/护甲，扣 100💚，神兵计数+10，普通保底不变',
    r.ok && r.kind === 'weapon' && r.results.length === 10 &&
    r.results.every(x => x.kind === 'weapon' || x.kind === 'gear') &&
    s.emeralds === 900 && s.weaponPulls === 10 &&
    s.totalPulls === beforeTotal && s.pity.p10 === beforePity,
    { ok: r.ok, kinds: r.results.map(x => x.kind), em: s.emeralds, wp: s.weaponPulls });
}

/* ---------- U2 独立保底：第 91 抽必出 6★武器 ---------- */
{
  P.resetSave();
  const s = P.state();
  s.emeralds = 100;
  s.weaponPity.p91 = 90; s.weaponPity.p67 = 66; s.weaponPity.p10 = 9;
  const r = P.pull('weapon', 1);
  report('U2 神兵池独立保底：91 抽必 6★武器，三档保底全部清零',
    r.ok && r.results[0].star === 6 && r.results[0].kind === 'weapon' &&
    s.weaponPity.p91 === 0 && s.weaponPity.p67 === 0 && s.weaponPity.p10 === 0,
    { star: r.results[0] && r.results[0].star, pity: s.weaponPity });
}

/* ---------- U3 免费券不适用于武器池 ---------- */
{
  P.resetSave();
  const s = P.state();
  s.freePulls = 100;
  s.emeralds = 10;
  const r = P.pull('weapon', 1);
  report('U3 神兵池不消耗免费共鸣券，照常扣绿宝石',
    r.ok && r.freeUsed === 0 && s.freePulls === 100 && s.emeralds === 0,
    { freeUsed: r.freeUsed, freeLeft: s.freePulls, em: s.emeralds });
}

/* ---------- U4 装备成长公式 ---------- */
{
  const b1 = P.gearLevelBonus(1), b6 = P.gearLevelBonus(6), b11 = P.gearLevelBonus(11), b90 = P.gearLevelBonus(90);
  report('U4 护甲成长：Lv1=0/0，Lv6=10%/3甲，Lv11=20%/6甲，Lv90=178%/51甲',
    b1.hpPct === 0 && b1.armor === 0 &&
    b6.hpPct === 0.1 && b6.armor === 3 &&
    b11.hpPct === 0.2 && b11.armor === 6 &&
    b90.hpPct === 1.78 && b90.armor === 51,
    { b1, b6, b11, b90 });
}

/* ---------- U5 装备词条进入战斗载荷 ---------- */
{
  P.resetSave();
  const s = P.state();
  s.roster.steve.gear = 'g_night_veil';
  s.gearLv.g_night_veil = { lv: 6, awaken: 0 };
  const payload = P._debug.buildStagePayload({ id: 'stub', name: '测试', enemies: [] });
  const entry = payload.team.find(x => x.id === 'steve');
  report('U5 出战载荷携带护甲词条与成长（Lv6 → +10%血/+3甲）',
    entry && entry.gear && entry.gear.passive === 'night_veil' && entry.gear.defId === 'g_night_veil' &&
    Math.abs(entry.lvHpMul - (1 + P.levelBonus(1).hpPct + 0.1)) < 1e-8 &&
    entry.lvArmorAdd === P.levelBonus(1).armor + 3,
    { gear: entry && entry.gear, hp: entry && entry.lvHpMul, armor: entry && entry.lvArmorAdd });
}

/* ---------- U6 服务端模板读取护甲词条 ---------- */
{
  const tpl = T.buildPveAllyCharacter({ id: 'steve', star: 3, level: 1,
    gear: { passive: 'zhaoyang', defId: 'g_zhaoyang' } });
  report('U6 buildPveAllyCharacter 接收 gearPassive / gearDefId',
    tpl.gearPassive === 'zhaoyang' && tpl.gearDefId === 'g_zhaoyang',
    { passive: tpl.gearPassive, defId: tpl.gearDefId });
}

/* ---------- U7 夜铠：闪避后下一次攻击必暴击（一次性标记，v34.04） ---------- */
{
  const { state, me } = mkDuel('steve');
  me.character.gearPassive = 'night_veil';
  me.hand = [{ id: 'dodge', uid: 'd1' }, { id: 'dodge', uid: 'd2' }];
  T.consumeDodgeCard(me, state);
  const after1 = me.nightVeilCritNext;
  T.consumeDodgeCard(me, state);
  report('U7 夜铠闪避 → 下一次攻击必暴标记置位（一次性）',
    after1 === true && me.nightVeilCritNext === true,
    { after1, after2: me.nightVeilCritNext });
}

/* ---------- U8 昭阳：普攻命中获得 5+5%最大生命护盾 ---------- */
{
  const { room, state, me, foe } = mkDuel('steve');
  me.character.gearPassive = 'zhaoyang';
  const expect = 5 + Math.floor(me.maxHp * 0.05);
  T.handleAttack(room, me, { targetId: foe.id });
  const logs = state.log.filter(e => String(e.message || '').indexOf('昭阳护佑') >= 0);
  report('U8 昭阳普攻命中获得护盾（5+5%血）',
    me.shield === expect && logs.length > 0,
    { shield: me.shield, expect, log: logs.length });
}

/* ---------- U9 咆哮：施放震慑 + 每回合 15 伤 + 40% 龙息 ---------- */
{
  const { room, state, me, ally, foe } = mkDuel('ender_dragon');
  me.character = T.buildPveAllyCharacter({ id: 'ender_dragon', star: 6, level: 1 });
  const hpBefore = foe.hp;
  T.handleUseSkill(room, me, { skillId: 'roar' });
  const stun = foe.effects.find(e => e.type === 'roar_intimidate');
  report('U9a 咆哮施放：4格内敌人受震慑（伤害-50%，3回合），不立即扣血',
    !!stun && stun.duration === 3 && stun.damageMul === 0.5 &&
    state.roarFields.length === 1 && state.roarFields[0].targetIds.indexOf(foe.id) >= 0 &&
    foe.hp === hpBefore,
    { stun, fields: state.roarFields, hp: foe.hp, before: hpBefore });

  const origRandom = Math.random;
  Math.random = () => 0.1; // 强制触发 40% 龙息
  const zonesBefore = (state.enderBreathZones || []).length;
  T.tickRoar(room, state);
  Math.random = origRandom;
  report('U9b 每回合结算：15点伤害 + 40% 概率追加龙息领域（3回合）',
    foe.hp === hpBefore - 15 &&
    (state.enderBreathZones || []).length === zonesBefore + 1 &&
    state.roarFields[0].turnsLeft === 2,
    { hp: foe.hp, before: hpBefore, zones: (state.enderBreathZones || []).length,
      turnsLeft: state.roarFields[0] && state.roarFields[0].turnsLeft });
}

/* ---------- U10 咆哮震慑：攻击者伤害减半 ---------- */
{
  const { state, me, foe } = mkDuel('ender_dragon');
  foe.effects.push({ type: 'roar_intimidate', duration: 3, damageMul: 0.5, label: '咆哮震慑' });
  const r = T.applyDamage(me, 20, state, foe);
  report('U10 受震慑目标造成伤害减半：20 → 10',
    r.hpDamage === 10, { hpDamage: r.hpDamage, shieldAbsorb: r.shieldAbsorb });
}

console.log('\n==== RESULT ' + pass + '/' + (pass + fail) + ' PASS, ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
