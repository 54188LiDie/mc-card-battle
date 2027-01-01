/**
 * test_v1_0_newyear.js —— v1.0.3 新年限定活动 + 血条靠左 + 棋子名字完整显示 专项
 * 用法: node tools/test_v1_0_newyear.js
 */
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
const pvSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const dlSrc = fs.readFileSync(path.join(WWW, 'js', 'daily.js'), 'utf8');
const nySrc = fs.readFileSync(path.join(WWW, 'js', 'newyear.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

/* ================= S. 静态断言 ================= */

report('S1 限定饰品「新年夜」注册 pve.js（6★/acc_new_year_base/不进掉落池）',
  pvSrc.includes("a_new_year_eve: { id: 'a_new_year_eve', name: '新年夜', star: 6") &&
  pvSrc.includes("acc_new_year_base") &&
  pvSrc.includes('基础数值+20%') &&
  !/ACC_POOL\s*=\s*\{[\s\S]*?a_new_year_eve/.test(pvSrc),
  { hasDef: pvSrc.includes('a_new_year_eve') });

report('S2 服务端接线：基础数值×1.2（攻/蓄力/甲/血）+ 技能伤害×1.5',
  lsSrc.includes("accPassives.indexOf('acc_new_year_base') >= 0") &&
  /acc_new_year_base[\s\S]{0,520}tpl\.skillDamageMult = \(tpl\.skillDamageMult \|\| 1\) \* 1\.50;/.test(lsSrc) &&
  /acc_new_year_base[\s\S]{0,300}Math\.round\(\(tpl\.attack \|\| 1\) \* 1\.20\)/.test(lsSrc) &&
  /acc_new_year_base[\s\S]{0,400}Math\.round\(\(tpl\.hp \|\| 100\) \* 1\.20\)/.test(lsSrc));

report('S3 newyear.js 活动定义（时间窗/礼包/6任务/login auto）',
  nySrc.includes("SAVE_KEY = 'mc_newyear_v1'") &&
  nySrc.includes("EVENT_START = '2026-12-31'") &&
  nySrc.includes("EVENT_END = '2027-02-15'") &&
  nySrc.includes('PVP_GIFT = { medals: 12, gems: 2027 }') &&
  nySrc.includes("PVE_GIFT_ACC = 'a_new_year_eve'") &&
  (nySrc.match(/id: 'ny_pvp_/g) || []).length === 3 &&
  (nySrc.match(/id: 'ny_pve_/g) || []).length === 3 &&
  (nySrc.match(/auto: true/g) || []).length === 2);

report('S4 daily.js report 自动转发 NewYearEvent',
  dlSrc.includes('global.NewYearEvent.report(event, amount)'));

report('S5 game.js DailyQuestUI 支持 ny 页签',
  gjSrc.includes("if (tab === 'ny' && window.NewYearEventUI)") &&
  gjSrc.includes("window.NewYearEventUI.renderBody()") &&
  gjSrc.includes("which === 'pve' || which === 'pvp' || which === 'ny'") &&
  gjSrc.includes("var p = $('daily-tab-pve'), v = $('daily-tab-pvp'), ny = $('daily-tab-ny');"));

report('S6 index.html：页签/脚本/版本串 + SW bump',
  htmlSrc.includes("id=\"daily-tab-ny\" onclick=\"DailyQuestUI.switchTab('ny')\"") &&
  htmlSrc.includes('js/newyear.js?v=1') &&
  htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('js/local-server.js?v=201') &&
  htmlSrc.includes('js/pve.js?v=61') &&
  htmlSrc.includes('js/daily.js?v=7') &&
  htmlSrc.includes('css/board.css?v=124') &&
  swSrc.includes("mc-card-battle-v1.3.260"));

report('S7 棋子血条居中 + 棋子名字完整显示 + 新年样式',
  /\.piece-hp-bar \{[\s\S]{0,200}left: 50%;[\s\S]{0,80}transform: translateX\(-50%\)/.test(cssSrc) &&
  /\.vex-hp-bar \{[\s\S]{0,200}left: 50%;[\s\S]{0,80}transform: translateX\(-50%\)/.test(cssSrc) &&
  !/\.piece-nickname \{[\s\S]{0,300}text-overflow: ellipsis/.test(cssSrc) &&
  !/\.piece-char-name \{[\s\S]{0,300}text-overflow: ellipsis/.test(cssSrc) &&
  /\.piece-nickname \{[\s\S]{0,300}left: 50%;[\s\S]{0,80}transform: translateX\(-50%\)/.test(cssSrc) &&
  cssSrc.includes('.ny-banner') && cssSrc.includes('.ny-gift-row') && cssSrc.includes('.ny-tag'));

/* ================= U. 运行时：mock 环境 ================= */
// 先建 mock，再加载 daily.js / newyear.js / pve.js / local-server.js
const store = { _d: {} };
global.localStorage = {
  getItem(k) { return store._d[k] !== undefined ? store._d[k] : null; },
  setItem(k, v) { store._d[k] = String(v); },
  removeItem(k) { delete store._d[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};

const DailyQuest = require(path.join(WWW, 'js', 'daily.js'));
const NewYearEvent = require(path.join(WWW, 'js', 'newyear.js'));

// 固定活动窗口为超宽范围（运行时测试不依赖真实日期；窗口本身有 U7 专项验证）
NewYearEvent._test._setWindow('2000-01-01', '2099-12-31');

// PVE mock（礼包入包验证）
const pveCalls = { save: 0 };
global.PVE = {
  state() { return pveCalls.st || (pveCalls.st = { accBag: [] }); },
  save() { pveCalls.save++; }
};

/* U0 默认时间窗常量 */
report('U0 默认活动窗 2026-12-31 ~ 2027-02-15',
  NewYearEvent.EVENT_START === '2026-12-31' && NewYearEvent.EVENT_END === '2027-02-15');

/* U8 daily.js report 联动转发（真实 DailyQuest → NewYearEvent，先重置存档） */
{
  DailyQuest.resetSave();
  NewYearEvent.resetSave();
  NewYearEvent._test._setWindow('2000-01-01', '2099-12-31');
  const before = NewYearEvent.state().progress.ny_pvp_win || 0;
  DailyQuest.report('pvp_win', 1);
  const after = NewYearEvent.state().progress.ny_pvp_win || 0;
  report('U8 DailyQuest.report(pvp_win) 转发推进 ny_pvp_win',
    after === Math.min(1, before + 1) && after === 1, { before, after });
  // 重置存档：转发已验证完毕，后续 U1~U6 从干净状态走完整流程
  NewYearEvent.resetSave();
}

/* U1 载入即自动达成 login 任务（重置后 load 会重新 fillAuto） */
{
  const v = NewYearEvent.getView();
  const qLoginPvp = v.quests.find(q => q.id === 'ny_pvp_login');
  const qLoginPve = v.quests.find(q => q.id === 'ny_pve_login');
  report('U1 载入自动达成 login 任务（pvp/pve）', qLoginPvp.done && qLoginPve.done,
    { pvp: qLoginPvp, pve: qLoginPve });
}

/* U2 report 推进任务 */
{
  const before = NewYearEvent.state().progress.ny_pvp_battle || 0;
  const n = NewYearEvent.report('pvp_battle', 1);
  const after = NewYearEvent.state().progress.ny_pvp_battle || 0;
  report('U2 report(pvp_battle) 推进 PVP 完成任务', n >= 1 && after === Math.min(1, before + 1) && after === 1,
    { n, before, after });
}

/* U3 未完成时领取拒绝 */
{
  const r = NewYearEvent.claimGift('pvp');
  report('U3 PVP 礼包未完成拒绝领取', r.ok === false && /未全部完成/.test(r.reason || ''), r);
}

/* U4 完成全部 PVP 任务 → ready */
{
  NewYearEvent.report('pvp_win', 1);
  report('U4 完成 PVP 全部任务 → giftPvp ready',
    NewYearEvent.isGiftReady('pvp') === true && NewYearEvent.isGiftReady('pve') === false,
    { pvp: NewYearEvent.isGiftReady('pvp'), pve: NewYearEvent.isGiftReady('pve') });
}

/* U5 领取 PVP 礼包：勋章+12 绿宝石+2027 */
{
  const medalsBefore = DailyQuest.getSummary().medals;
  const gemsBefore = parseInt(localStorage.getItem('mc_gems'), 10) || 0;
  const r = NewYearEvent.claimGift('pvp');
  const medalsAfter = DailyQuest.getSummary().medals;
  const gemsAfter = parseInt(localStorage.getItem('mc_gems'), 10) || 0;
  const again = NewYearEvent.claimGift('pvp');
  report('U5 PVP 礼包：勋章+12 / 绿宝石+2027 / 重复领取拒绝',
    r.ok === true && r.reward.medals === 12 && r.reward.gems === 2027 &&
    medalsAfter === medalsBefore + 12 && gemsAfter === gemsBefore + 2027 &&
    again.ok === false && NewYearEvent.isGiftClaimed('pvp') === true,
    { r, medalsBefore, medalsAfter, gemsBefore, gemsAfter, again });
}

/* U6 完成全部 PVE 任务 → 领取：新年夜入 accBag（mock PVE） */
{
  NewYearEvent.report('pve_battle', 1);
  NewYearEvent.report('pve_win', 1);
  const r = NewYearEvent.claimGift('pve');
  const bag = global.PVE.state().accBag;
  const again = NewYearEvent.claimGift('pve');
  report('U6 PVE 礼包：新年夜入 accBag / save 落盘 / 重复领取拒绝',
    r.ok === true && r.reward.acc === 'a_new_year_eve' && r.reward.granted === true &&
    bag.indexOf('a_new_year_eve') >= 0 && pveCalls.save > 0 &&
    again.ok === false && NewYearEvent.isGiftClaimed('pve') === true,
    { r, bag, save: pveCalls.save, again });
}

/* U7 活动窗口外：不推进、不领取 */
{
  NewYearEvent._test._setWindow('2027-03-01', '2027-03-15');
  const n = NewYearEvent.report('pvp_battle', 1);
  const r = NewYearEvent.claimGift('pve');
  NewYearEvent._test._setWindow('2000-01-01', '2099-12-31');
  report('U7 窗口外 report 不推进 / claim 拒绝', n === 0 && r.ok === false, { n, r });
}

/* U9 getView 状态视图（承接 U5/U6 的领取状态） */
{
  const v = NewYearEvent.getView();
  const q = v.quests.find(x => x.id === 'ny_pvp_battle');
  report('U9 getView：ready/claimed/进度 正确',
    v.online === true && v.giftPvp.claimed === true && v.giftPve.claimed === true &&
    q.done === true && q.target === 1 && q.progress === 1 &&
    v.pvpGift.medals === 12 && v.pvpGift.gems === 2027 && v.pveGiftAcc === 'a_new_year_eve',
    { online: v.online, giftPvp: v.giftPvp, q });
}

/* U10 UI 渲染 renderBody（newyear.js 载入时已注册 NewYearEventUI，不覆盖） */
{
  const ui = global.NewYearEventUI;
  const html = ui && ui.renderBody ? ui.renderBody() : '';
  report('U10 NewYearEventUI.renderBody 含礼包/任务/页签文案',
    ui && typeof ui.renderBody === 'function' && typeof ui.claimGift === 'function' &&
    html.indexOf('PVP 新年礼包') >= 0 && html.indexOf('PVE 新年礼包') >= 0 &&
    html.indexOf('新年夜') >= 0 && html.indexOf('已领取') >= 0,
    { hasRender: !!(ui && ui.renderBody), len: html.length });
}

/* ================= V. 服务端饰品被动结算 ================= */
eval(lsSrc);
eval(pvSrc);
const T = window.LocalGameServer._test;

/* V1 新年夜：基础数值×1.2 + 技能伤害×1.5 */
{
  const base = { id: 'steve', star: 6, level: 1 };
  const without = T.buildPveAllyCharacter(Object.assign({}, base));
  const withAcc = T.buildPveAllyCharacter(Object.assign({}, base, {
    accStats: {}, accPassives: ['acc_new_year_base']
  }));
  const round = (x) => Math.round(x * 1.20);
  report('V1 新年夜被动：攻击/护甲/生命 ×1.2 + 技能伤害 ×1.5',
    withAcc.attack === Math.max(1, round(without.attack)) &&
    withAcc.armor === Math.round((without.armor || 0) * 1.20) &&
    withAcc.hp === Math.max(1, round(without.hp)) &&
    withAcc.maxHp === withAcc.hp &&
    Math.abs((withAcc.skillDamageMult || 1) - 1.50) < 1e-9,
    { without: { a: without.attack, ar: without.armor, hp: without.hp },
      withAcc: { a: withAcc.attack, ar: withAcc.armor, hp: withAcc.hp, sd: withAcc.skillDamageMult } });
}

/* V2 与技能伤害类饰品叠加（风暴徽记 1.20 × 1.50 = 1.80） */
{
  const t = T.buildPveAllyCharacter({ id: 'steve', star: 6, level: 1, accPassives: ['acc_storm', 'acc_new_year_base'] });
  report('V2 技能伤害叠加：风暴徽记 × 新年夜 = 1.80',
    Math.abs((t.skillDamageMult || 1) - 1.80) < 1e-9, { sd: t.skillDamageMult });
}

/* V3 新年夜不在掉落池（随机星池抽不到） */
{
  const pool6 = window.PVE.ACC_POOL[6];
  report('V3 a_new_year_eve 不在 6★ 掉落池',
    pool6.indexOf('a_new_year_eve') === -1 && window.PVE.accDef('a_new_year_eve').name === '新年夜',
    { pool6 });
}

/* V4 端到端（真实 PVE 模块）：完成任务 → 领取 → accBag 入包可装备 */
{
  NewYearEvent.resetSave();
  NewYearEvent._test._setWindow('2000-01-01', '2099-12-31');
  NewYearEvent.report('pve_battle', 1);
  NewYearEvent.report('pve_win', 1);
  const r = NewYearEvent.claimGift('pve');
  const bag = window.PVE.state().accBag;
  report('V4 真实 PVE 存档 accBag 含新年夜（可装备）',
    r.ok === true && bag.indexOf('a_new_year_eve') >= 0 &&
    window.PVE.accDef('a_new_year_eve').star === 6, { r, bag });
}

console.log('\n==== v1.0.3 新年活动+血条/名字专项: PASS ' + pass + ' | FAIL ' + fail + ' ====');
process.exit(fail > 0 ? 1 : 0);
