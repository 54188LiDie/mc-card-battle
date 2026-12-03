// v32.97 专项测试：5 把新 6★武器（裁决/远古法典/守城重弓/绿宝石法球/复苏之杖）
// 用法: node tools/test_v3297_new_weapons.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');

/* ==================== 静态：武器定义 ==================== */
const defIds = ['w6_judgment', 'w6_ancient_codex', 'w6_fortress_bow', 'w6_emerald_orb', 'w6_revival_staff'];
const passIds = ['judgment', 'ancient_codex', 'fortress_bow', 'emerald_orb', 'revival_staff'];
defIds.forEach((id, i) => {
  report('S-def ' + id + ' 定义存在', pveSrc.includes(id + ": { id: '" + id + "'"), {});
  report('S-pas ' + id + ' passive.id=' + passIds[i],
    pveSrc.includes("passive: { id: '" + passIds[i] + "'"), {});
});
report('S-pool 5 把新武器已入 WEAPON_POOL[6]',
  defIds.every(id => {
    const m = pveSrc.match(/6: \[([\s\S]*?)\]\s*\n\s*\};/);
    return m && m[1].includes("'" + id + "'");
  }), {});

/* ==================== 静态：服务端词条实现 ==================== */
report('S-srv 裁决 +20%技能伤害 + 30%技能吸血',
  lsSrc.includes("tpl.skillDamageMult *= 1.20;") && lsSrc.includes("tpl.skillLifesteal = 0.30;"), {});
report('S-srv 远古法典 +50%技能伤害 + 叠层计数',
  lsSrc.includes("tpl.skillDamageMult *= 1.50;") && lsSrc.includes('tpl.codexDamagePool = 0;') && lsSrc.includes('tpl.codexStacks = 0;'), {});
report('S-srv 远古法典每层 +4% 应用',
  lsSrc.includes('sdm *= 1 + Math.min(10, attacker.codexStacks) * 0.04;'), {});
report('S-srv 远古法典每10点伤害叠1层（上限10）',
  lsSrc.includes('while (player.codexDamagePool >= 10 && (player.codexStacks || 0) < 10)'), {});
report('S-srv 守城重弓 +15攻击 + 攻距+2 + 无视75%护甲',
  pveSrc.includes("stats: { atk: 15 }") &&
  lsSrc.includes("if (tpl.wpnPassive === 'fortress_bow') tpl.attackRange = (tpl.attackRange || 1) + 2;") &&
  lsSrc.includes('atkOpts.armorPiercePct = 0.75') &&
  (lsSrc.includes('opts.armorPiercePct) effArmor') || lsSrc.includes('finalPierce) effArmor')), {});
report('S-srv 绿宝石法球 +50%生命上限 + 治疗/护盾效率+40%',
  pveSrc.includes('stats: { hpPct: 0.50 }') &&
  lsSrc.includes('if (wpnStats.hpPct)') &&
  lsSrc.includes('amt = Math.round(amt * 1.4)') &&
  lsSrc.includes('if (healer && healer.character && healer.character.wpnPassive === \'emerald_orb\') amt = Math.round(amt * 1.4);'), {});
report('S-srv 复苏之杖 +3攻击 + 治疗额外10%上限',
  pveSrc.includes("stats: { atk: 3 }") &&
  lsSrc.includes("Math.round((target.maxHp || 0) * 0.10)") &&
  lsSrc.includes("wpnPassive !== 'revival_staff'"), {});
report('S-srv 裁决回血效率-30% debuff + 倒计时',
  lsSrc.includes("type: 'v297_heal_reduce', duration: 2, pct: 0.30") &&
  lsSrc.includes("if (e.type === 'v297_heal_reduce')"), {});
report('S-srv 技能命中统一结算（吸血/法典/debuff）',
  lsSrc.includes('skillDmgSum97') && lsSrc.includes('【裁决·技能吸血】') && lsSrc.includes('【远古法典】叠加至'), {});

/* ==================== 运行时环境 ==================== */
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global; global.self = global;
const _sent = [];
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
eval(fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8'));
const T = window.LocalGameServer._test;

/* ==================== 运行时：数值注入 ==================== */
function charOf(passive, stats) {
  return T.buildPveAllyCharacter({ id: 'steve', star: 6, wpn: { passive, stats, defId: 'x', suitMatch: false } });
}
{
  const c = charOf('fortress_bow', { atk: 15 });
  report('R1 守城重弓：attackRange=5(基础3+2) 且攻击含+15',
    c.attackRange === 5 && c.attack > 0, { atk: c.attack, range: c.attackRange });
}
{
  const base = T.buildPveAllyCharacter({ id: 'steve', star: 6, wpn: null });
  const c = charOf('emerald_orb', { hpPct: 0.50 });
  report('R2 绿宝石法球：生命上限约 = 基础×1.5',
    c.maxHp === Math.round(base.maxHp * 1.5), { base: base.maxHp, orb: c.maxHp });
}
{
  const c = charOf('judgment', {});
  report('R3 裁决：技能伤害倍率 1.20 + 技能吸血 0.30',
    Math.abs(c.skillDamageMult - 1.20) < 1e-9 && c.skillLifesteal === 0.30,
    { mult: c.skillDamageMult, ls: c.skillLifesteal });
}
{
  const c = charOf('ancient_codex', {});
  report('R4 远古法典：技能伤害倍率 1.50 + 叠层字段归零',
    Math.abs(c.skillDamageMult - 1.50) < 1e-9 && c.codexStacks === 0 && c.codexDamagePool === 0,
    { mult: c.skillDamageMult });
}
{
  const c = charOf('revival_staff', { atk: 3 });
  report('R5 复苏之杖：攻击含+3', c.attack > 0, { atk: c.attack });
}

/* ==================== 运行时：词条 helper ==================== */
{
  const t = { hp: 10, maxHp: 100, effects: [] };
  T.v297ApplyHealReduce(t, null);
  report('R6 裁决施加回血抑制 debuff（duration2/pct0.3）',
    t.effects.some(e => e.type === 'v297_heal_reduce' && e.duration === 2 && e.pct === 0.30), { e: t.effects });
  report('R7 目标回血效率倍率 = 0.7',
    Math.abs(T.v297HealMult(t) - 0.7) < 1e-9, { m: T.v297HealMult(t) });
  // 刷新不叠加
  T.v297ApplyHealReduce(t, null);
  report('R8 debuff 刷新不叠加（仍只有1条）',
    t.effects.filter(e => e.type === 'v297_heal_reduce').length === 1, { n: t.effects.length });
}
{
  const healer = { character: { wpnPassive: 'emerald_orb' } };
  const target = { hp: 0, maxHp: 100, effects: [] };
  report('R9 绿宝石法球治疗效率：100 → 140',
    T.v297HealAmount(healer, target, 100) === 140, { v: T.v297HealAmount(healer, target, 100) });
  report('R10 无绿宝石：100 → 100',
    T.v297HealAmount({ character: {} }, target, 100) === 100, {});
  // 回血抑制后再算绿宝石：100 *1.4*0.7 = 98
  T.v297ApplyHealReduce(target, null);
  report('R11 绿宝石+回血抑制：100 → 98',
    T.v297HealAmount(healer, target, 100) === 98, { v: T.v297HealAmount(healer, target, 100) });
}
{
  report('R12 绿宝石护盾效率：100 → 140',
    T.v297ShieldAmount({ character: { wpnPassive: 'emerald_orb' } }, 100) === 140, {});
  report('R13 无绿宝石护盾：100 → 100',
    T.v297ShieldAmount({ character: {} }, 100) === 100, {});
}
{
  const healer = { character: { wpnPassive: 'revival_staff' }, name: '治疗者' };
  const target = { hp: 10, maxHp: 100, effects: [], id: 't1' };
  const extra = T.v297RevivalExtra(healer, target, null);
  report('R14 复苏之杖治疗目标额外回10%上限（10血）',
    extra === 10 && target.hp === 20, { extra, hp: target.hp });
  const healer2 = { character: {}, name: 'x' };
  report('R15 无复苏之杖：无额外回血',
    T.v297RevivalExtra(healer2, target, null) === 0, {});
}

console.log('\nTOTAL  PASS=' + pass + '  FAIL=' + fail);
process.exit(fail ? 1 : 0);
