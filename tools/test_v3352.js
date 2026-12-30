// v33.52 专项测试：真刀二段无视障碍 / 武器卖出确认 / 护甲潜能 / 香蕉猫区间增伤语义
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
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.66 bump',
  swSrc.includes('mc-card-battle-v1.3.251') &&
  htmlSrc.includes('js/local-server.js?v=196') && htmlSrc.includes('js/game.js?v=225') &&
  htmlSrc.includes('js/pve.js?v=60') && /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode 100/.test(gradle) && /versionName "(34\.3[0-9]|1\.0)"|versionName "1\.0"/.test(gradle) &&
  htmlSrc.includes('v1.0 · 点击检查更新'));

/* ================= A. Chara 真刀二段无视障碍 ================= */
report('A1 服务端二段位移移除 canMoveTo 障碍中断 + 保留占位校验',
  /v33\.52：真刀二段位移斩击无视地形障碍物/.test(lsSrc) &&
  /if \(nx < 0 \|\| ny < 0 \|\| nx >= boardCols\(state\) \|\| ny >= boardRows\(state\)\) break;/.test(lsSrc) &&
  lsSrc.includes("some(function (q) { return q && q.alive && q !== player && q.position && q.position.x === nx && q.position.y === ny; })"));
report('A2 前端二段高亮放开建筑格过滤',
  gjSrc.includes('const bcStage2 = skillId === \'chara_true_blade\' && (State.charaCastStage || 1) === 2;') &&
  gjSrc.includes('if (!bcStage2 && isBuildingAtFE(x, y)) continue;'));

/* ================= B. 武器/护甲卖出确认 ================= */
report('B1 单件卖出改弹确认弹窗（sellW/sellG 指向确认函数）',
  pveSrc.includes('function confirmSellWeapon(instId, fromCid)') &&
  pveSrc.includes('function confirmSellGear(defId, fromCid)') &&
  pveSrc.includes('sellW: function (instId, cid) { confirmSellWeapon(instId, cid); }') &&
  pveSrc.includes('sellG: function (gid, cid) { confirmSellGear(gid, cid); }') &&
  pveSrc.includes('sellWConfirm: function (instId, cid)') &&
  pveSrc.includes('sellGConfirm: function (gid, cid)') &&
  pveSrc.includes('出售后无法找回。请确认这是你要卖掉的武器。'));
report('B2 底层卖出函数保持不变（历史测试兼容）',
  pveSrc.includes('function sellWeaponInst(instId, fromCid) {') &&
  pveSrc.includes('function sellGearCopy(defId, fromCid) {'));

/* ================= C. 护甲潜能 ================= */
report('C1 护甲潜能数据结构与老存档迁移',
  pveSrc.includes('s.gearLv[defId] = { lv: 1, awaken: 0, potential: 0, refine: 0 };') &&
  pveSrc.includes('// v33.52 护甲潜能老存档迁移') &&
  pveSrc.includes('if (typeof g.potential !== \'number\' || g.potential < 0) g.potential = 0;'));
report('C2 重复抽到护甲觉醒潜能',
  pveSrc.includes('var pot = g.potential || 0;') &&
  pveSrc.includes('if (had && pot < 5) {') &&
  pveSrc.includes('g.potential = pot + 1;') &&
  pveSrc.includes('potentialGot: true, potential: pot + 1'));
report('C3 潜能加成并入面板（生命/护甲）',
  pveSrc.includes('if (r.gear && GEAR_DEFS[r.gear]) mul += gearPotentialBonus(r.gear).hpPct;') &&
  pveSrc.includes('if (r.gear && GEAR_DEFS[r.gear]) add += gearPotentialBonus(r.gear).armor;') &&
  pveSrc.includes('gb.hpPct + gp.hpPct + gr.hpPct') &&
  pveSrc.includes('gearLvArmor + gearPotArmor + gearRefineArmor'));
report('C4 潜能下发服务端 + 满潜减伤战斗消费',
  pveSrc.includes('potential: gearPotentialBonus(r.gear).potential,') &&
  pveSrc.includes('reduce: gearPotentialBonus(r.gear).reduce') &&
  /tpl\.gearReduce = \(gearInfo && gearInfo\.reduce \? gearInfo\.reduce : 0\) \+[\s\S]{0,120}gearInfo\.refineReduce/.test(lsSrc) &&
  lsSrc.includes('// v33.52 护甲潜能满级（5/5）：受到伤害额外减免 10%') &&
  lsSrc.includes('hpDamage * (1 - target.gearReduce)'));
report('C6 星辉剑改为刺客武器（显式 suitClasses 覆盖 type=剑 默认战士）',
  /w6_starlight: \{ id: 'w6_starlight'[\s\S]{0,120}suitClasses: \['刺客'\]/.test(pveSrc) &&
  pveSrc.includes('// v33.52：星辉剑为刺客武器'));

report('C5 护甲潜能 UI 展示与导出',
  pveSrc.includes('<div class="pve-gd-row"><span>潜能</span>') &&
  pveSrc.includes('gearPotentialBonus: gearPotentialBonus, // v33.52 护甲潜能加成'));

/* ================= D. 香蕉猫区间增伤语义 ================= */
report('D1 bcPveRoll 统一区间增伤模型（min/max 同时增伤后随机 + 返回 lo/hi）',
  /v33\.52 香蕉猫 PVE 统一伤害模型：直接在「原有范围」上增伤/.test(lsSrc) &&
  lsSrc.includes('var lo = Math.max(1, Math.round(min * amp));') &&
  lsSrc.includes('var hi = Math.max(lo, Math.round(max * amp));') &&
  lsSrc.includes('return { damage: lo + Math.floor(Math.random() * (hi - lo + 1)), amp: amp, lo: lo, hi: hi };') &&
  lsSrc.includes('if (amp <= 1) return { damage: lo + Math.floor(Math.random() * (hi - lo + 1)), amp: 1, lo: lo, hi: hi };'));

/* ================= 运行时 ================= */
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};

// 固定随机种子
(function(){ let s=20261201; Math.random=function(){ s|=0;s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; })();
eval(lsSrc);
eval(pveSrc);
const T = window.LocalGameServer._test;
const P = window.PVE;

// R1: bcPveRoll 区间增伤（PVE 10~15 ×3 → 30~45）
{
  const me = P ? null : null;
  // 用 local-server 的 buildPveAllyCharacter 造一个 3 倍攻击的香蕉猫
  const ally = T.buildPveAllyCharacter({ id: 'banana_cat', star: 6, level: 80, lvAtkMul: 3 });
  let min = 999, max = 0;
  for (let i = 0; i < 300; i++) {
    const r = T.bcPveRoll({ mode: 'pve' }, ally, 10, 15);
    min = Math.min(min, r.damage); max = Math.max(max, r.damage);
    if (r.lo !== 30 || r.hi !== 45) { report('R1 lo/hi 区间', false, r); break; }
  }
  report('R1 PVE 10~15 区间两端增伤为 30~45 并在区间内随机', min === 30 && max === 45, { min, max });
  const pvp = T.bcPveRoll({ mode: 'pvp' }, ally, 10, 15);
  report('R2 PVP 区间不变（10~15）', pvp.lo === 10 && pvp.hi === 15 && pvp.damage >= 10 && pvp.damage <= 15, pvp);
}

// R3: 护甲潜能公式 + 面板加成
{
  if (P) {
    P.resetSave();
    const s = P.state();
    const b0 = P.gearPotentialBonus('g_iron');
    const g = P.gearLvRecord('g_iron');
    g.potential = 5;
    const b5 = P.gearPotentialBonus('g_iron');
    report('R3 护甲潜能公式：0层=0/0，5层=甲+15血+25%且减伤10%',
      b0.armor === 0 && b0.hpPct === 0 && b0.reduce === 0 &&
      b5.armor === 15 && Math.abs(b5.hpPct - 0.25) < 1e-9 && b5.reduce === 0.10,
      { b0, b5 });
    // 面板：潜能提升护甲/生命
    g.potential = 0;
    s.roster['steve'].gear = 'g_iron';
    const a0 = P.effArmor('steve'), h0 = P.effMaxHp('steve');
    g.potential = 5;
    const a5 = P.effArmor('steve'), h5 = P.effMaxHp('steve');
    report('R4 护甲潜能计入面板：满潜护甲+15、生命提升', a5 === a0 + 15 && h5 > h0, { a0, a5, h0, h5 });
    // 重复抽卡觉醒潜能：把某款护甲塞满背包，反复 grantGear 直到抽中同款，验证潜能增长
    P.resetSave();
    const s2 = P.state();
    const gdef = P.GEAR_DEFS;
    const target = 'g_iron';
    s2.gearBag.push(target, target);
    let gotPotential = false;
    for (let i = 0; i < 200; i++) {
      const r = P.grantGear(3);
      if (r && r.potentialGot && r.defId === target) { gotPotential = true; break; }
    }
    report('R5 重复抽到同款护甲觉醒潜能（potentialGot）', gotPotential, { pot: P.gearLvRecord(target).potential });
    // 星辉剑职业联动：suitClasses 返回刺客
    const suits = P.weaponSuitClasses(P.WEAPON_DEFS.w6_starlight);
    report('R7 星辉剑职业联动 = 刺客', suits.length === 1 && suits[0] === '刺客', { suits });
  } else {
    report('R3 PVE 对象加载失败', false);
  }
}

// R6: 满潜减伤（applyDamage 目标侧 gearReduce=0.1）
{
  const me = T.buildPveAllyCharacter({ id: 'steve', star: 3, level: 1, lvAtkMul: 1 });
  const foe = T.buildPveAllyCharacter({ id: 'steve', star: 3, level: 1 });
  foe.id = 'f0'; foe.team = 1; foe.armor = 0; foe.gearReduce = 0.10;
  me.id = 'p0'; me.team = 0;
  const room = { id: 'r', mode: 'pve', players: [me, foe], ready: {}, spectators: [], pve: { stageId: 't' } };
  const st = T.createGameState(room); room.state = st; st.mode = 'pve';
  st.players.forEach(p => { p.hp = p.maxHp; });
  const r = T.applyDamage(foe, 100, st, me, { skillId: 'test' });
  // applyDamage 的 totalDamage 是护甲结算前口径；实际扣血为 hpDamage
  report('R6 满潜减伤 10%：100 伤害 → 实际扣血 90', r.hpDamage === 90, { hpDamage: r.hpDamage, totalDamage: r.totalDamage });
}

console.log(`\n==== v33.52 专项: ${pass} pass / ${fail} fail ====`);
process.exit(fail ? 1 : 0);
