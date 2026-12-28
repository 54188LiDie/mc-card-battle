/* v34.04 专项：技能暴击（与普攻同一套暴击率）+ 夜铠闪避必暴 + PVE 饰品栏 + 装备/武器分开共鸣
 * 用法: node tools/test_v3404.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');

/* ===== A. 静态断言 ===== */
report('A1 技能暴击：applyDamage 技能块掷暴击并用公共暴击率/倍率',
  /function computeSkillCritRate\(player, target\)/.test(ls) &&
  /function computeSkillCritMult\(player\)/.test(ls) &&
  /attacker\.__skillDamageActive && !ampSkip && !opts\.noSkillCrit/.test(ls) &&
  /var skCritMult = computeSkillCritMult\(attacker\)/.test(ls) &&
  /var skCritRate = computeSkillCritRate\(attacker, target\)/.test(ls));
report('A2 技能暴击率口径与普攻一致（基础10%/A营/装备/苍杀/寂夜/绝境）',
  /var rate = 0\.10;/.test(ls) &&
  /if \(player\.characterId === 'a_camp'\) rate \+= 0\.30;/.test(ls) &&
  /if \(player\.equipCrit\) rate \+= player\.equipCrit;/.test(ls) &&
  /if \(wpnPassiveId === 'cangsha_crit'\) rate \+= cangshaStacks \* 0\.02;/.test(ls) &&
  /rate \+= bcMarks \* 0\.05;/.test(ls));
report('A3 技能暴击跳字/返回值带 isCritical',
  /isCritical: skillIsCritical,/.test(ls) &&
  /isCritical: skillIsCritical\s*\n\s*};/.test(ls));
report('A4 夜铠改为闪避后下一次攻击必暴击（一次性标记）',
  /p\.nightVeilCritNext = true;/.test(ls) &&
  /if \(player\.nightVeilCritNext\)[\s\S]{0,120}isCritical = true;/.test(ls) &&
  /if \(attacker\.nightVeilCritNext\)/.test(ls) &&
  !/p\.nightVeilCrit = \(p\.nightVeilCrit \|\| 0\) \+ 0\.2;/.test(ls));
report('A5 夜铠描述文案更新',
  pv.includes('每次闪避后，下一次攻击（普攻和技能）必定暴击'));

report('A6 饰品定义表 + 共享背包 + 每角色2栏',
  /var ACC_DEFS = \{/.test(pv) && /var ACC_POOL = \{/.test(pv) &&
  /accBag: \[\]/.test(pv) && /accs: \[null, null\]/.test(pv) &&
  /function equipAcc\(charId, slot, defId\)/.test(pv) &&
  /function accStats\(charId\)/.test(pv) && /function accPassiveIds\(charId\)/.test(pv));
report('A7 饰品面板接入：下发 accs/accStats/accPassives，服务端注入 hp/armor/crit',
  /accs: equippedAccDefs\(id\)\.map/.test(pv) &&
  /accStats: accStats\(id\)/.test(pv) && /accPassives: accPassiveIds\(id\)/.test(pv) &&
  /if \(accStatsIn\.hp\)/.test(ls) && /if \(accStatsIn\.armor\)/.test(ls) && /if \(accStatsIn\.crit\)/.test(ls));
report('A8 饰品被动词条服务端结算（吸血/破甲/暴伤/减伤/技能伤害）',
  ls.includes("accPassives.indexOf('acc_lifesteal')") &&
  ls.includes("accPassives.indexOf('acc_pierce')") &&
  ls.includes("accPassives.indexOf('acc_critdmg')") &&
  ls.includes("accPassives.indexOf('acc_titan')") &&
  ls.includes("accPassives.indexOf('acc_storm')") &&
  /target\.accDamageReduce/.test(ls) && /player\.accCritDamageBonus/.test(ls));
report('A9 装备/武器分开共鸣：神兵池只出武器 + 独立装备共鸣池',
  /function rollGear\(\)/.test(pv) && /function pullGear\(n\)/.test(pv) &&
  /gearPity: \{ p10: 0, p67: 0, p91: 0 \}/.test(pv) &&
  /isGear \? rollGear\(\) : rollNormal\(\)/.test(pv) &&
  !/Math\.random\(\) < 0\.25 && \(GEAR_POOL\[star\]/.test(pv));
report('A10 饰品通过副本掉落（按章节档位；v34.08 起按难度概率）',
  /function pickAccByStar\(star\)/.test(pv) &&
  /function rollAccDrops\(diff, star\)/.test(pv) &&
  /rewardChips \+= '<span class="pve-reward-tag acc">/.test(pv));

/* ===== B. 运行时：mock 环境 ===== */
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
eval(ls);
eval(pv);
const T = window.LocalGameServer._test;
const P = window.PVE;

function mkDuel(charId, entryOverride) {
  const entry = Object.assign({ id: charId, star: 6, potential: 0, level: 1 }, entryOverride || {});
  const mk = () => T.buildPveAllyCharacter(entry);
  const room = {
    id: 'r04', mode: 'pve',
    players: [
      { name: '我', characterId: charId, character: mk() },
      { name: '敌', characterId: 'steve', character: T.buildPveAllyCharacter({ id: 'steve', star: 3, level: 1 }) }
    ],
    ready: {}, spectators: [], pve: { stageId: 't' }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 'p0'; foe.id = 'p2';
  state.board = state.board.map(row => row.map(c => ({ id: 'plain', name: '平原', passable: true, x: c.x, y: c.y })));
  me.position = { x: 1, y: 1 }; foe.position = { x: 2, y: 1 };
  foe.hp = 100; foe.maxHp = 100; foe.shield = 0; foe.armor = 0; foe.effects = [];
  return { room, state, me, foe, entry };
}

/* B1: 技能暴击率构成 */
{
  const c = mkDuel('steve');
  c.me.equipCrit = 0.10;
  const rate = T.computeSkillCritRate(c.me, c.foe);
  // 基础0.10 + 装备0.10 = 0.20（无寂夜/绝境/苍杀）
  report('B1 技能暴击率=普攻口径 0.10+equipCrit 0.10=0.20',
    Math.abs(rate - 0.20) < 1e-9, { rate });
}
/* B2: 技能暴击倍率（基础1.5，饰品暴伤+0.5 → 2.0） */
{
  const c = mkDuel('steve');
  const m1 = T.computeSkillCritMult(c.me);
  c.me.accCritDamageBonus = 0.5;
  const m2 = T.computeSkillCritMult(c.me);
  report('B2 技能暴击倍率基础1.5，饰品暴君+0.5→2.0',
    Math.abs(m1 - 1.5) < 1e-9 && Math.abs(m2 - 2.0) < 1e-9, { m1, m2 });
}
/* B3: 技能伤害强制暴击（夜铠标记）→ 20基础伤害 ×1.5 = 30 */
{
  const c = mkDuel('steve');
  c.me.__skillDamageActive = true;
  c.me.nightVeilCritNext = true;
  const before = c.foe.hp;
  const r = T.applyDamage(c.foe, 20, c.state, c.me, { skillId: 'test_skill', room: c.room });
  const dealt = before - c.foe.hp;
  report('B3 夜铠必暴：技能 20→30（×1.5）且标记被消耗',
    dealt === 30 && c.me.nightVeilCritNext === false && r.isCritical === true,
    { dealt, next: c.me.nightVeilCritNext, isCritical: r.isCritical });
}
/* B4: 普攻必暴（夜铠标记） */
{
  const c = mkDuel('steve');
  c.me.nightVeilCritNext = true;
  // 用 consumeDodgeCard 触发标记（模拟闪避）
  c.me.character.gearPassive = 'night_veil';
  c.me.nightVeilCritNext = false;
  c.me.hand = [{ id: 'dodge', uid: 'd01' }];
  T.consumeDodgeCard(c.me, c.state);
  report('B4 夜铠闪避→普攻必暴标记置位',
    c.me.nightVeilCritNext === true, { next: c.me.nightVeilCritNext });
}
/* B5: 饰品基础属性进面板（泰坦之心 hp+40 armor+4） */
{
  const entry = { id: 'steve', star: 6, level: 1, accStats: { atk: 0, hp: 40, armor: 4, crit: 0 }, accPassives: [] };
  const withAcc = T.buildPveAllyCharacter(entry);
  const without = T.buildPveAllyCharacter({ id: 'steve', star: 6, level: 1 });
  report('B5 饰品 hp+40 / armor+4 注入面板',
    withAcc.maxHp - without.maxHp === 40 && withAcc.armor - without.armor === 4,
    { hp: withAcc.maxHp - without.maxHp, armor: withAcc.armor - without.armor });
}
/* B6: 饰品被动词条注入（吸血/破甲/暴伤/减伤/技能伤害） */
{
  const entry = { id: 'steve', star: 6, level: 1, accStats: { atk: 0, hp: 0, armor: 0, crit: 0.1 },
    accPassives: ['acc_lifesteal', 'acc_pierce', 'acc_critdmg', 'acc_titan', 'acc_storm'] };
  const t = T.buildPveAllyCharacter(entry);
  report('B6 饰品被动：吸血15%/破甲30%/暴伤50%/减伤10%/技能+20%/暴击+10%',
    Math.abs((t.lifesteal || 0) - 0.15) < 1e-9 &&
    Math.abs((t.equipArmorPierce || 0) - 0.30) < 1e-9 &&
    Math.abs((t.accCritDamageBonus || 0) - 0.50) < 1e-9 &&
    Math.abs((t.accDamageReduce || 0) - 0.10) < 1e-9 &&
    Math.abs(t.skillDamageMult - 1.20) < 1e-9 &&
    Math.abs((t.equipCrit || 0) - 0.10) < 1e-9,
    { ls: t.lifesteal, pierce: t.equipArmorPierce, cd: t.accCritDamageBonus, dr: t.accDamageReduce, sd: t.skillDamageMult, crit: t.equipCrit });
}
/* B7: PVE 存档饰品字段 + 装备/卸下 */
{
  const s = P.load();
  s.accBag = ['a_atk_ring', 'a_storm_sigil'];
  P.equipAcc('steve', 0, 'a_atk_ring');
  const base = P.effAttack('steve');
  P.equipAcc('steve', 1, 'a_storm_sigil');
  const boosted = P.effAttack('steve');
  report('B7 饰品装备：atk 固定值提升场外攻击',
    s.roster.steve.accs[0] === 'a_atk_ring' && s.roster.steve.accs[1] === 'a_storm_sigil' &&
    boosted > base, { accs: s.roster.steve.accs, base, boosted });
  P.equipAcc('steve', 0, null);
  report('B7b 饰品卸下：槽位清空',
    s.roster.steve.accs[0] === null, { accs: s.roster.steve.accs });
}
/* B8: 装备共鸣独立保底 */
{
  const s = P.load();
  s.gearPity = { p10: 0, p67: 0, p91: 91 };
  const r = P.pull('gear', 1, { free: true });
  report('B8 装备共鸣：91 抽必 6★护甲，返回 kind=gear',
    r.ok && r.kind === 'gear' && r.results.length === 1 && r.results[0].star === 6 && r.results[0].kind === 'gear',
    { ok: r.ok, kind: r.kind, star: r.results && r.results[0] && r.results[0].star });
  report('B8b 装备共鸣不消耗武器保底',
    s.weaponPity.p91 === 0, { weaponPity: s.weaponPity });
}
/* B9: 神兵共鸣只出武器（无护甲变体） */
{
  const s = P.load();
  s.weaponPity = { p10: 0, p67: 0, p91: 0 };
  let allWeapon = true;
  for (let i = 0; i < 20; i++) {
    const r = P.rollWeapon();
    if (r.kind !== 'weapon') { allWeapon = false; break; }
  }
  report('B9 神兵共鸣连抽20次全部为武器（护甲已分离）', allWeapon, { allWeapon });
}
/* B10: 副本掉落饰品（重置存档隔离前置关卡领取状态污染） */
{
  P.resetSave();
  const s = P.load();
  const before = s.accBag.length;
  const st = P.stageById('1-1');
  const _origForce = global.window.__forceAccDrop;
  global.window.__forceAccDrop = 1; // v34.08 概率掉落：强制掉1件以稳定断言
  const r = P.claimStageReward('1-1');
  global.window.__forceAccDrop = _origForce;
  report('B10 关卡存在且 claimStageReward 掉落饰品入包',
    !!st && r.ok && s.accBag.length > before && r.gain.drops.some(d => d.kind === 'acc'),
    { before, after: s.accBag.length, ok: r.ok, err: r.err });
}

console.log('\n==== RESULT ' + pass + '/' + (pass + fail) + ' PASS, ' + fail + ' FAIL ====');
if (fail > 0) process.exitCode = 1;
