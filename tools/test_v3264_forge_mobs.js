// v32.64 专项测试：武器锻造 + 重复兑换规则 + 怪物加强 + 队友主动性 + 吞噬 UX
// 用法: node tools/test_v3264_forge_mobs.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail || null)); }
}

const indexHtml = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swJs = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');

// ---------- 静态 ----------
report('S1 版本（local-server?v=73 / game?v=84 / pve.js?v=10 / pve.css?v=10 / sw 1.3.25x）',
  indexHtml.includes('js/local-server.js?v=199') && indexHtml.includes('js/game.js?v=227') &&
  indexHtml.includes('js/pve.js?v=61') && indexHtml.includes('css/pve.css?v=44') &&
  swJs.includes("CACHE_NAME = 'mc-card-battle-v1.3.255'"),
  {});

report('S2 怪物加强：PVE_MOB_BUFF 常量 + buildPveMonsterCharacter 应用加成（v32.78 叠加难度倍率）',
  lsSrc.includes('const PVE_MOB_BUFF = { mobHpMul: 1.35, mobAtkAdd: 2, bossHpMul: 1.15, bossAtkAdd: 2 }') &&
  (lsSrc.includes('const buffedHp = Math.max(1, Math.round(d.hp * (isBoss ? PVE_MOB_BUFF.bossHpMul : PVE_MOB_BUFF.mobHpMul) * hpMul));') ||
   lsSrc.includes('let buffedHp = Math.max(1, Math.round(d.hp * (isBoss ? PVE_MOB_BUFF.bossHpMul : PVE_MOB_BUFF.mobHpMul) * hpMul));')) &&
  lsSrc.includes('const baseAtk = d.attack > 0 ? d.attack +') &&
  lsSrc.includes('const buffedAtk = d.attack > 0 ? Math.max(1, Math.round(baseAtk * atkMul)) : d.attack;'),
  {});

report('S3 图鉴数值抽查（僵尸68/7、监守者943/21、苦力怕攻仍为0）',
  pveSrc.includes('hp: 68, atk: 7, range: 1, armor: 0,') &&
  pveSrc.includes('hp: 943, atk: 21, range: 1, armor: 4,') &&
  pveSrc.includes('hp: 47, atk: 0, range: 1, armor: 0,'),
  {});

report('S4 GOS 队友主动性：撤退阈值 20% + 跳过天气走位',
  lsSrc.includes('const _isPveAlly = state.mode === \'pve\' && !pveMobDefOf(aiPlayer);') &&
  lsSrc.includes('const _retreatThreshold = _isPveAlly ? 0.2 : 0.35;') &&
  lsSrc.includes('&& !_isPveAlly)'),
  {});

report('S5 武器锻造：常量/重复锻造分支/数值加成/徽章',
  pveSrc.includes('var FORGE_MAX = 5;') && pveSrc.includes('var FORGE_ATK = 2;') && pveSrc.includes('var FORGE_HP = 4;') &&
  pveSrc.includes('cur.forge = f + 1;') && pveSrc.includes('forged: true') &&
  pveSrc.includes('(w.forge || 0) * FORGE_ATK') && pveSrc.includes('(w.forge || 0) * FORGE_HP') &&
  pveSrc.includes('pve-gear-card') && pveCss.includes('.pve-forge-tag'),
  {});

report('S6 重复角色兑换规则（v32.87）：4★→2经验 / 5★→6经验 / 6★→10经验 / 武器满级→1绿宝石',
  pveSrc.includes('var dupExp = realStar >= 6 ? 10 : (realStar >= 5 ? 6 : 2);') &&
  pveSrc.includes('s.exp = (s.exp || 0) + dupExp;') && pveSrc.includes("cur: 'exp'") &&
  pveSrc.includes("converted: 1, cur: 'emerald'"),
  {});

report('S7 吞噬 UX：客户端射程校验 + 无目标提示',
  gjSrc.includes("'alloy_dagger', 'devour', 'fine_snow', 'ash_burn', 'royal_scepter', 'heritage'") &&
  gjSrc.includes("State.skillTargetId === 'devour'") &&
  gjSrc.includes('吞噬范围为 3 格内') &&
  gjSrc.includes('3格内没有可吞噬的目标'),
  {});

// ---------- 运行时：怪物加成 ----------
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
const T = window.LocalGameServer._test;

// U1 小怪加成：僵尸 50→68 / 5→7
{
  const z = T.buildPveMonsterCharacter('zombie');
  report('U1 僵尸加强后 血68 攻7', z.hp === 68 && z.maxHp === 68 && z.attack === 7,
    { hp: z.hp, atk: z.attack });
}
// U2 BOSS 加成：监守者 820→943 / 19→21
{
  const w = T.buildPveMonsterCharacter('boss_warden');
  report('U2 监守者加强后 血943 攻21', w.hp === 943 && w.attack === 21, { hp: w.hp, atk: w.attack });
}
// U3 苦力怕攻 0 保持（自爆设计不被破坏）
{
  const c = T.buildPveMonsterCharacter('creeper');
  report('U3 苦力怕 血47 攻仍为0', c.hp === 47 && c.attack === 0, { hp: c.hp, atk: c.attack });
}

// ---------- 运行时：锻造 + 兑换 ----------
eval(pveSrc);
const P = window.PVE;

// U4 武器锻造闭环：首次获得 → 重复→锻造+1 → 满级5 → 溢出折算 1 绿宝石
{
  P.resetSave();
  const s = P.state();
  // 反复抽 5★ 武器池直到出现重复，直至满级再溢出
  let firstDef = null, forgedTo = 0, emeraldGain = 0, guard = 0;
  while (guard < 500) {
    guard++;
    const r = P.grantWeapon(5);
    if (!r.dup && !firstDef) firstDef = r.defId;
    if (r.dup && r.defId === firstDef) {
      if (r.forged) forgedTo = Math.max(forgedTo, r.forge);
      if (!r.forged && r.cur === 'emerald') { emeraldGain = r.converted; break; }
    }
    if (guard > 400 && !firstDef) break;
  }
  report('U4 武器锻造闭环：锻造到5级后溢出折算1绿宝石',
    firstDef && forgedTo === 5 && emeraldGain === 1,
    { firstDef, forgedTo, emeraldGain, guard });
}
// U5 锻造加成进数值：装备 5 锻武器 effAttack 增加 10（5×2）
{
  const s = P.state();
  const s2 = P.state();
  s2.roster['alex'] = { star: 4, level: 1, weapon: null, gear: null, potential: 0 };
  // 找到 forge=5 的武器（U4 溢出前那把仍在库中）或手动构造
  let instId = null;
  for (const k in s2.weapons) if ((s2.weapons[k].forge || 0) === 5) { instId = k; break; }
  if (!instId) { instId = 'w_t'; s2.weapons['w_t'] = { defId: 'w5_nether', forge: 5 }; }
  s2.roster['alex'].weapon = instId;
  const withForge = P.effAttack('alex');
  s2.weapons[instId].forge = 0;
  const noForge = P.effAttack('alex');
  report('U5 锻造5级 → 攻击显著提升（≥10，含全局 ATK_MUL 放大）', withForge > noForge && (withForge - noForge) >= 10,
    { withForge, noForge, diff: withForge - noForge });
}
// U6 角色兑换：4★ 潜能满 → 1 绿宝石；5★ 潜能满 → 5 钻石
{
  const s = P.state();
  // 找一个可入池的 4★ 与 5★ 角色定义
  const all = P.allCharDefs().filter(d => d.rarity === 'rare');
  const d4 = all[0];
  const d5 = P.allCharDefs().filter(d => d.rarity === 'epic')[0];
  s.roster[d4.id] = { star: 4, level: 1, weapon: null, gear: null, potential: 5 };
  s.emeralds = 0; s.diamonds = 0; s.exp = 0;
  const r4 = P.grantChar(d4, 4);
  const em = s.emeralds, exp4 = s.exp;
  s.roster[d5.id] = { star: 5, level: 1, weapon: null, gear: null, potential: 5 };
  const r5 = P.grantChar(d5, 5);
  const dia = s.diamonds, exp5 = s.exp;
  report('U6 重复角色改为经验：4★满潜能→+2经验，5★满潜能→+6经验（不再给货币）',
    r4.cur === 'exp' && r4.converted === 2 && exp4 === 2 && em === 0 &&
    r5.cur === 'exp' && r5.converted === 6 && exp5 === 8 && dia === 0,
    { r4: [r4.cur, r4.converted, exp4, em], r5: [r5.cur, r5.converted, exp5, dia] });
}
// U7 潜能未满仍正常 +1 潜能（不被兑换规则影响）
{
  const s = P.state();
  const d = P.allCharDefs().filter(x => x.rarity === 'rare')[1] || P.allCharDefs().filter(x => x.rarity === 'rare')[0];
  s.roster[d.id] = { star: 4, level: 1, weapon: null, gear: null, potential: 2 };
  s.exp = 0;
  const r = P.grantChar(d, 4);
  report('U7 潜能未满：重复→潜能3 且同样给 2 经验',
    r.potentialGot === true && r.potential === 3 && r.converted === 2 && s.exp === 2,
    { potential: r.potential, exp: s.exp, converted: r.converted });
}

console.log('\n========== v32.64 锻造/兑换/怪物/队友 专项: ' + pass + ' PASS / ' + fail + ' FAIL ==========');
process.exit(fail > 0 ? 1 : 0);
