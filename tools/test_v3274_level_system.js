/**
 * v32.74 专项测试：PVE 角色/武器等级系统 + 突破材料副本
 *   · 经验：击杀 +1 / 通关 +2；角色 1-90 分段成长；20/40/60/80 突破
 *   · 武器 1-90，只加攻击；突破用铁锭 + 锻造模板
 *   · 燃烧上限 5 层；罪烨大招 X 斩改为 5 + 5% 已损
 *   · 天机屠龙炮 10000 伤害；力量药水 +150% 持续 2 大回合
 *   · 吞噬不选方向自动随机吐出；跳字只留数字/状态，说明进右侧面板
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
const pveSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/pve.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const pveCssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/pve.css'), 'utf8');
const b3CssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/battle-v3.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');

/* ============ S 系列：静态 ============ */
report('S1 版本 bump（local-server v78 / game v89 / pve v14 / pve.css v14 / battle-v3 v14 / sw 1.3.252）',
  htmlSrc.includes('local-server.js?v=196') && htmlSrc.includes('js/game.js?v=225') &&
  htmlSrc.includes('js/pve.js?v=60') && htmlSrc.includes('pve.css?v=44') &&
  htmlSrc.includes('battle-v3.css?v=50') && swSrc.includes('1.3.252'));

report('S2 等级常量：上限 90 + 5 段成长 + 4 个突破门槛',
  pveSrc.includes('var LEVEL_CAP = 90;') &&
  pveSrc.includes('{ from: 1,  to: 20, cost: 1,  atk: 0.01, hp: 0.02, armorStep: 1 }') &&
  pveSrc.includes('{ from: 21, to: 40, cost: 3,  atk: 0.02, hp: 0.03, armorStep: 2 }') &&
  pveSrc.includes('{ from: 41, to: 60, cost: 7,  atk: 0.02, hp: 0.04, armorStep: 2 }') &&
  pveSrc.includes('{ from: 61, to: 80, cost: 10, atk: 0.02, hp: 0.04, armorStep: 2, atkStep: 0.01 }') &&
  pveSrc.includes('{ from: 81, to: 90, cost: 50, atk: 0.05, hp: 0.05, armorStep: 3, atkStep: 0.05 }') &&
  pveSrc.includes('var BREAK_LEVELS = [20, 40, 60, 80];'));

report('S3 突破材料：角色金锭+钻石 / 武器铁锭+模板（按阶）',
  pveSrc.includes('var ROLE_BREAK = {') && pveSrc.includes('20: { gold: 2, diamond: 1 }') &&
  pveSrc.includes('80: { gold: 8, diamond: 6 }') &&
  pveSrc.includes('var WEAPON_BREAK = {') && pveSrc.includes('20: { iron1: 2, tpl1: 1 }') &&
  pveSrc.includes('40: { iron2: 3, tpl1: 2 }') && pveSrc.includes('80: { iron2: 7, tpl2: 4 }'));

report('S4 六个突破材料副本（iron1/gold/iron2/diamond/tpl1/tpl2）',
  pveSrc.includes("name: '铁匠遗物'") && pveSrc.includes('matDrops: { iron1: 1 }') &&
  pveSrc.includes("name: '猪灵堡垒'") && pveSrc.includes('matDrops: { gold: 1 }') &&
  pveSrc.includes("name: '古城遗址'") && pveSrc.includes('matDrops: { iron2: 1 }') &&
  pveSrc.includes("name: '钻石傀儡'") && pveSrc.includes('matDrops: { diamond: 1 }') &&
  pveSrc.includes("name: '废墟图书馆'") && pveSrc.includes('matDrops: { tpl1: 1 }') &&
  pveSrc.includes("name: '废墟图书馆 Lv2'") && pveSrc.includes('matDrops: { tpl2: 1 }'));

report('S5 经验获取：普通关 击杀+1/通关+2；经验副本 击杀+10/通关+20',
  pveSrc.includes('var kills = info.kills || 0;') &&
  pveSrc.includes('var isExpRun = !!(st && st.expDungeon);') &&
  pveSrc.includes('var perKill = isExpRun ? (st.expPerKill || 10) : 1;') &&
  pveSrc.includes('var clearExp = isExpRun ? (st.expClear || 20) : 2;') &&
  pveSrc.includes('var expGain = kills * perKill + (win ? clearExp : 0);') &&
  pveSrc.includes('if (expGain > 0) addExp(expGain);'));

report('S6 战斗数值接入：payload 传 lvAtkMul/lvHpMul/lvArmorAdd，服务端应用',
  pveSrc.includes('lvAtkMul: roleAtkMul(id),') && pveSrc.includes('lvHpMul: roleHpMul(id),') &&
  pveSrc.includes('lvArmorAdd: roleArmorAdd(id),') &&
  serverSrc.includes('const lvAtkMul = Math.max(1, (entry && entry.lvAtkMul) || 1);') &&
  /tpl\.pveAtkMul = lvAtkMul( \* talentAtkMul)?;/.test(serverSrc) && serverSrc.includes('tpl.pveHealMul = lvHpMul;'));

report('S7 燃烧上限 5 层（addBurnEffect 统一收口；罪烨除外）',
  serverSrc.includes('var BURN_MAX_LAYERS = 5;') &&
  serverSrc.includes('if (!unlimited && burnLayerCount(target) >= BURN_MAX_LAYERS) return false;') &&
  serverSrc.includes('const zyPushed = addBurnEffect(target,') &&
  serverSrc.includes('燃烧已达 5 层上限'));

report('S8 罪烨大招 X 斩：5 + 20% 已损（描述同步）',
  serverSrc.includes('const xDmg = 5 + Math.floor((abTarget.maxHp - abTarget.hp) * 0.2);') &&
  !serverSrc.includes('* 0.45);') &&
  serverSrc.includes('各5+20%已损'));

report('S9 天机屠龙炮 10000 伤害（不再直接置 0）',
  serverSrc.includes("applyDamage(target, 10000, state, player, {})") &&
  !serverSrc.includes('秒杀了 ${target.name}') &&
  serverSrc.includes('对1个目标造成10000点伤害'));

report('S10 力量药水 +150% 持续 2 大回合',
  serverSrc.includes('target.potionAtkBuff = { turns: 2, mult: 2.5 };') &&
  serverSrc.includes('attacker.potionAtkBuff.turns > 0') &&
  serverSrc.includes('力量药水效果结束') &&
  !serverSrc.includes('target.attack = Math.round(target.attack * 1.5);'));

report('S11 吞噬未选方向自动随机吐出',
  serverSrc.includes('玩家一整个回合都没选择吐出方向') &&
  serverSrc.includes('自动把 ${target.name} 随机吐到了') &&
  serverSrc.includes('auto: true'));

report('S12 跳字只留数字/状态，说明进右侧面板',
  gameSrc.includes('function sanitizeFloatText(text)') &&
  gameSrc.includes('function pushEffectText(text)') &&
  gameSrc.includes('cib-fxlog') &&
  gameSrc.includes('resetFxLog(); // v32.74 新对局清空战斗效果面板') &&
  b3CssSrc.includes('#game-screen .cib-fxlog'));

report('S13 大招运镜下方文字显示具体大招名',
  gameSrc.includes('if (cdef && cdef.ultimate && cdef.ultimate.name) ultName = cdef.ultimate.name;') &&
  gameSrc.includes("(ultName ? ' · ' + ultName : ' · 大招')"));

/* ============ U 系列：运行时（local-server） ============ */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(serverSrc);
const T = window.LocalGameServer._test;

function mkRoom(mode) {
  const room = { id: 'r1', mode: mode || '1v1', players: [{ name: '甲', characterId: 'steve' }, { name: '乙', characterId: 'steve' }], ready: {}, spectators: [] };
  const state = T.createGameState(room); room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 1; foe.id = 2;
  state.currentPlayerIndex = 0;
  return { room, state, me, foe };
}

// U1 等级加成：生命/护甲直接加到面板，攻击走倍率
{
  const tpl = T.buildPveAllyCharacter({ id: 'steve', star: 4, level: 60, lvAtkMul: 2, lvHpMul: 1.5, lvArmorAdd: 12 });
  const base = T.buildPveAllyCharacter({ id: 'steve', star: 4, level: 1 });
  report('U1 等级加成：生命×1.5 / 护甲+12 / 攻击倍率 2（attack 面板不叠加）',
    tpl.maxHp === Math.round(base.maxHp * 1.5) &&
    tpl.armor === (base.armor || 0) + 12 &&
    tpl.pveAtkMul === 2 && tpl.attack === base.attack,
    { hp: tpl.maxHp, baseHp: base.maxHp, armor: tpl.armor, atk: tpl.attack, baseAtk: base.attack });
}

// U2 applyDamage 乘攻击倍率
{
  const { room, state, me, foe } = mkRoom();
  me.pveAtkMul = 2;
  me.attack = 10;
  const r1 = T.applyDamage(foe, 10, state, me, {});
  foe.armor = 0;
  const before = foe.hp;
  const r2 = T.applyDamage(foe, 10, state, me, {});
  report('U2 伤害倍率：10 点伤害 ×2 = 20（护甲 0 时）',
    (r2.totalDamage || 0) === 20 && before - foe.hp === 20,
    { dmg: r2.totalDamage, hpLost: before - foe.hp });
}

// U3 燃烧上限 5 层
{
  const { state, me, foe } = mkRoom();
  foe.effects = [];
  let ok = 0;
  for (let i = 0; i < 8; i++) if (T.addBurnEffect(foe, { type: 'burn', damage: 2, duration: 3 })) ok++;
  report('U3 燃烧最多 5 层（8 次施加只成功 5 次）',
    ok === 5 && T.burnLayerCount(foe) === 5 && T.BURN_MAX_LAYERS === 5,
    { ok, layers: T.burnLayerCount(foe) });
}

// U4 力量药水：倍率 2.5 + 倒计时字段
{
  const { state, me, foe } = mkRoom();
  me.potionAtkBuff = { turns: 2, mult: 2.5 };
  foe.armor = 0;
  const before = foe.hp;
  const r = T.applyDamage(foe, 10, state, me, {});
  report('U4 力量药水：10 点伤害 ×2.5 = 25',
    (r.totalDamage || 0) === 25 && before - foe.hp === 25, { dmg: r.totalDamage });
}

// U5 无 buff 时不额外放大
{
  const { state, me, foe } = mkRoom();
  foe.armor = 0;
  const before = foe.hp;
  const r = T.applyDamage(foe, 10, state, me, {});
  report('U5 无等级/药水加成时伤害不变（10）', (r.totalDamage || 0) === 10, { dmg: r.totalDamage });
}

/* ============ P 系列：pve.js 等级公式 ============ */
const store = {};
global.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; }
};
global.document = {
  addEventListener: () => {}, removeEventListener: () => {},
  createElement: () => ({ style: {}, classList: { add: () => {}, remove: () => {}, toggle: () => {} }, appendChild: () => {}, setAttribute: () => {}, addEventListener: () => {} }),
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
  body: { appendChild: () => {} }, documentElement: { style: {} }
};
try {
  eval(pveSrc);
} catch (e) {
  console.log('WARN pve.js eval:', e.message);
}
const P = global.PVE || {};

if (P.levelBonus) {
  const b1 = P.levelBonus(1), b20 = P.levelBonus(20), b21 = P.levelBonus(21), b90 = P.levelBonus(90);
  report('P1 等级成长公式：20 级 = 攻+19% 血+38% 甲+4',
    Math.abs(b20.atkPct - 0.19) < 1e-9 && Math.abs(b20.hpPct - 0.38) < 1e-9 && b20.armor === 4,
    b20);
  report('P2 21 级进入第二段（攻+21% 血+41% 甲+4）',
    Math.abs(b21.atkPct - 0.21) < 1e-9 && Math.abs(b21.hpPct - 0.41) < 1e-9 && b21.armor === 4, b21);
  report('P3 90 级累计（攻 203% / 血 308% / 甲 34）',
    Math.abs(b90.atkPct - 2.03) < 0.001 && Math.abs(b90.hpPct - 3.08) < 0.001 && b90.armor === 34, b90);
  report('P4 1 级无加成', b1.atkPct === 0 && b1.hpPct === 0 && b1.armor === 0, b1);

  const w90 = P.weaponLevelBonus(90);
  report('P5 武器 90 级攻击 +349%', Math.abs(w90.atkPct - 3.49) < 0.001, w90);

  report('P6 升级经验：2级1 / 21级3 / 41级7 / 61级10 / 81级50',
    P.levelUpCost(2) === 1 && P.levelUpCost(21) === 3 && P.levelUpCost(41) === 7 &&
    P.levelUpCost(61) === 10 && P.levelUpCost(81) === 50,
    [P.levelUpCost(2), P.levelUpCost(21), P.levelUpCost(41), P.levelUpCost(61), P.levelUpCost(81)]);
} else {
  report('P1 等级公式可加载', false, 'PVE 未导出 levelBonus');
}

// P7 升级 / 突破流程（必须给足经验与材料）
if (P.roleLvUp && P.roleBreak && P.roleLevelInfo) {
  P.resetSave && P.resetSave();
  const s = P.state();
  const cid = Object.keys(s.roster)[0];
  s.exp = 200; s.roster[cid].level = 1; s.roster[cid].awaken = 0;
  P.roleLvUp(cid);
  const lv2 = P.state().roster[cid].level;
  const expAfter = P.state().exp;
  report('P7 升级消耗经验（1级→2级，经验 200→199）', lv2 === 2 && expAfter === 199, { lv2, expAfter });

  // 20 级未突破时不能继续升级
  P.state().roster[cid].level = 20;
  P.state().exp = 200;
  const info20 = P.roleLevelInfo(cid);
  P.roleLvUp(cid);
  const still20 = P.state().roster[cid].level === 20;
  report('P8 20 级上限：未突破无法升级', still20 && info20.blocked && info20.cap === 20, { lvl: P.state().roster[cid].level, blocked: info20.blocked });

  // 材料不足突破失败
  P.state().mats = { iron1: 0, iron2: 0, gold: 0, diamond: 0, tpl1: 0, tpl2: 0 };
  P.roleBreak(cid);
  const noAwaken = (P.state().roster[cid].awaken || 0) === 0;
  report('P9 材料不足时突破失败', noAwaken, { awaken: P.state().roster[cid].awaken });

  // 材料足够突破成功 → 上限 40
  P.state().mats = { iron1: 0, iron2: 0, gold: 2, diamond: 1, tpl1: 0, tpl2: 0 };
  P.roleBreak(cid);
  const aw = P.state().roster[cid].awaken;
  const info21 = P.roleLevelInfo(cid);
  report('P10 突破成功：觉醒+1、上限 40、材料扣除',
    aw === 1 && info21.cap === 40 && P.state().mats.gold === 0 && P.state().mats.diamond === 0,
    { awaken: aw, cap: info21.cap, mats: P.state().mats });
} else {
  report('P7 升级/突破接口存在', false);
}

// P11 武器升级与突破
if (P.wpnLvUp && P.wpnBreak && P.weaponLevelInfo) {
  const s = P.state();
  const wid = Object.keys(s.weapons)[0];
  s.exp = 100; s.weapons[wid].wlv = 1; s.weapons[wid].wAwaken = 0;
  P.wpnLvUp(wid);
  const wlv = P.state().weapons[wid].wlv;
  report('P12 武器升级（1→2，经验 100→99）', wlv === 2 && P.state().exp === 99, { wlv, exp: P.state().exp });

  P.state().weapons[wid].wlv = 20;
  P.state().mats = { iron1: 2, iron2: 0, gold: 0, diamond: 0, tpl1: 1, tpl2: 0 };
  P.wpnBreak(wid);
  const wInfo = P.weaponLevelInfo(wid);
  report('P13 武器突破成功（上限 40、铁锭/模板扣除）',
    (P.state().weapons[wid].wAwaken || 0) === 1 && wInfo.cap === 40 &&
    P.state().mats.iron1 === 0 && P.state().mats.tpl1 === 0,
    { awaken: P.state().weapons[wid].wAwaken, cap: wInfo.cap });
} else {
  report('P12 武器升级接口存在', false);
}

// P14 材料副本掉落（重复挑战每次都掉）
if (P.claimStageReward && P.state) {
  const s = P.state();
  s.cleared = { '4-5': true };
  const before = P.matCount('iron1');
  const r1 = P.claimStageReward('5-1');
  const r2 = P.claimStageReward('5-1');
  const after = P.matCount('iron1');
  report('P14 材料副本可重复掉落（5-1 两次 → 铁锭 +2）',
    r1.ok && r2.ok && after - before === 2, { delta: after - before });
}

/* ============ 汇总 ============ */
const pass = results.filter(r => r.ok).length;
console.log('\n==== ' + pass + '/' + results.length + ' 通过 ====');
if (pass !== results.length) {
  console.log('FAILED: ' + results.filter(r => !r.ok).map(r => r.name).join(' | '));
  process.exit(1);
}
