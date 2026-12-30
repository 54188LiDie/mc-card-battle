// v1.0 专项测试：PVE 共鸣自定义抽取数量（百抽 / 千抽）
// 用法: node tools/test_v1_0_custom_pull.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');

// ---------------- 静态 ----------------
report('S1 次数上限 / 档位 / 线性计费函数存在',
  /var MAX_PULL_COUNT = 5000;/.test(pveSrc) &&
  /var PULL_PRESETS = \[10, 50, 100, 500, 1000\];/.test(pveSrc) &&
  pveSrc.includes('function clampPullCount(n)') &&
  /return clampPullCount\(n\) \* \(kind === 'source' \? DIA_COST : GEM_COST\);/.test(pveSrc) &&
  pveSrc.includes('var cost = pullCost(kind, n);'),
  {});

report('S2 四个共鸣池均有自定义连抽按钮',
  ["customPullButton('normal', '普通')", "customPullButton('source', '本源')",
   "customPullButton('weapon', '神兵')", "customPullButton('gear', '装备')"]
    .every(x => pveSrc.includes(x)) &&
  pveSrc.includes('function pullCustom(kind) { doPull(kind, customPullCount); }'),
  {});

report('S3 自定义档位控件（快捷档位 / 输入框 / 消耗提示）',
  pveSrc.includes('class="pve-custom-pull"') &&
  pveSrc.includes('pve-pull-presets') &&
  pveSrc.includes('id="pve-pull-count"') &&
  pveSrc.includes("onchange=\"PVE.setPullCount(this.value)\"") &&
  pveSrc.includes('pve-custom-cost') &&
  pveCss.includes('.pve-custom-pull') && pveCss.includes('.pve-pull-preset.on') &&
  pveCss.includes('.pve-btn-gacha-custom'),
  {});

report('S4 批量结果聚合（>20 次走聚合视图，只渲染 12 张亮点）',
  /var PULL_RESULT_CARD_LIMIT = 20;/.test(pveSrc) &&
  pveSrc.includes('function bulkPullSummary(results)') &&
  pveSrc.includes('function showBulkPullResult(') &&
  pveSrc.includes('if (results.length > PULL_RESULT_CARD_LIMIT) return showBulkPullResult') &&
  pveSrc.includes('.slice(0, 12)') &&
  pveCss.includes('.pve-pull-bulk .pve-pull-summary'),
  {});

report('S5 批量抽取跳过前置视频，仅高星播 CG',
  pveSrc.includes('if (n > 10) {') &&
  /if \(best >= 5\) playGachaCinematic\(r\.results, kind, finishPull\);/.test(pveSrc) &&
  pveSrc.includes('else finishPull();'),
  {});

report('S6 新 API 导出',
  ['MAX_PULL_COUNT', 'PULL_PRESETS', 'setPullCount', 'getPullCount', 'pullCost',
   'pullCustom', 'clampPullCount', 'bulkPullSummary'].every(k => pveSrc.includes(k + ': ' + k)),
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

report('U1 次数归一化（下限 1 / 上限 5000 / 小数取整 / 非法值）',
  P.clampPullCount(0) === 1 && P.clampPullCount(-5) === 1 &&
  P.clampPullCount('abc') === 1 && P.clampPullCount(1.9) === 1 &&
  P.clampPullCount(100.8) === 100 && P.clampPullCount(99999) === 5000,
  {});

report('U2 线性计费（1/10/100/1000 抽）',
  P.pullCost('normal', 1) === 10 && P.pullCost('normal', 10) === 100 &&
  P.pullCost('normal', 100) === 1000 && P.pullCost('normal', 1000) === 10000 &&
  P.pullCost('source', 100) === 1000 && P.pullCost('weapon', 500) === 5000 &&
  P.pullCost('gear', 1000) === 10000,
  {});

report('U3 setPullCount / getPullCount 与档位联动',
  P.setPullCount(1000) === 1000 && P.getPullCount() === 1000 &&
  P.setPullCount('250') === 250 && P.getPullCount() === 250 &&
  P.setPullCount(0) === 1,
  {});

{
  P.resetSave();
  const s = P.state();
  s.emeralds = 1000; s.freePulls = 0; P.save();
  const r = P.pull('normal', 100);
  // 重复满锻武器/护甲会折算少量绿宝石（历史机制），故余额用上限断言
  report('U4 百抽：100 件结果、扣 1000 绿宝石、免费次数不变',
    r.ok === true && r.results.length === 100 && s.emeralds >= 0 && s.emeralds < 200 &&
    r.freeUsed === 0 && s.freePulls === 0,
    { ok: r.ok, n: r.results && r.results.length, emeralds: s.emeralds });
}

{
  P.resetSave();
  const s = P.state();
  s.diamonds = 10000; P.save();
  const t0 = Date.now();
  const r = P.pull('source', 1000);
  const ms = Date.now() - t0;
  report('U5 千抽：1000 件结果、扣 10000 钻石、全为 4★+ 且性能可接受',
    r.ok === true && r.results.length === 1000 && s.diamonds === 0 &&
    r.results.every(x => x.star >= 4 && x.kind === 'char') && ms < 15000,
    { ok: r.ok, n: r.results && r.results.length, diamonds: s.diamonds, ms });
}

{
  P.resetSave();
  const s = P.state();
  s.freePulls = 100; s.emeralds = 0; P.save();
  const r = P.pull('normal', 100);
  report('U6 免费次数覆盖百抽：整体消耗 100 次、绿宝石不变',
    r.ok === true && r.freeUsed === 100 && r.freeLeft === 0 &&
    s.freePulls === 0 && s.emeralds >= 0 && s.emeralds < 200 && r.results.length === 100,
    { r: { ok: r.ok, freeUsed: r.freeUsed, freeLeft: r.freeLeft }, emeralds: s.emeralds });
}

{
  P.resetSave();
  const s = P.state();
  s.emeralds = 999; P.save();
  const r = P.pull('normal', 100);
  report('U7 资源不足返回 need=1000 / have=999',
    r.ok === false && r.need === 1000 && r.have === 999 && s.emeralds === 999,
    r);
}

{
  P.resetSave();
  const s = P.state();
  s.emeralds = 5000; P.save();
  const r = P.pull('weapon', 100);
  const sm = P.bulkPullSummary(r.results);
  const total = Object.keys(sm.stars).reduce((a, k) => a + sm.stars[k], 0);
  report('U8 聚合统计：星级总数 = 抽取次数、新增+重复 = 抽取次数',
    total === 100 && (sm.fresh.char + sm.fresh.weapon + sm.fresh.gear + sm.dup) === 100 &&
    sm.kinds.weapon === 100,
    { total, sm });
}

{
  P.resetSave();
  const s = P.state();
  s.emeralds = 110; P.save();
  const one = P.pull('normal', 1);
  const afterOne = s.emeralds;
  const ten = P.pull('normal', 10);
  report('U9 历史 1 抽 / 十连行为不变（10 / 100，1 / 10 件）',
    one.ok && one.results.length === 1 && afterOne >= 90 && afterOne <= 120 &&
    ten.ok && ten.results.length === 10 && s.emeralds >= 0 && s.emeralds < 60,
    { one: one.ok, ten: ten.ok, left: s.emeralds });
}

console.log('\n==== v1.0 自定义抽取数量专项 ' + pass + '/' + (pass + fail) + ' PASS ====');
if (fail) process.exit(1);
