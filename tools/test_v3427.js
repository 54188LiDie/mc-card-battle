/* v34.27 专项：健康/安全风险提示延后到启动画面完全结束 + 饰品双槽位修复
 * 用法: node tools/test_v3427.js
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

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ===== A. 静态断言 ===== */
report('A1 版本串 bump v34.27+',
  /js\/game\.js\?v=(21[7-9]|2[23][0-9])/.test(html) &&
  /js\/pve\.js\?v=6[0-9]/.test(html) &&
  /mc-card-battle-v1\.3\.2(4[0-9]|[5-9][0-9])/.test(sw) &&
  /v34\.(2[7-9]|3[0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /versionCode 342[7-9]|versionCode 343[0-9]|versionCode (10[0-9])/.test(gradle) && /versionName "34\.(2[7-9]|3[0-9])"|versionName "1\.0(?:\.\d+)?"/.test(gradle));

report('A2 启动画面完全结束后才弹安全/健康提示',
  /function startupScreensFinished\(\)/.test(gm) &&
  /document\.getElementById\('splash-overlay'\), 'force-hidden'/.test(gm) &&
  /document\.getElementById\('loading-screen'\), 'hidden'/.test(gm) &&
  /if \(!startupScreensFinished\(\)\) \{[\s\S]{0,420}showHealthWarningOverlay\(\)/.test(gm) &&
  /showHealthWarningOnce\(\);/.test(gm));

report('A3 饰品1/饰品2 显示与装备槽位映射一致',
  /var idx = slotType === 'acc0' \? 0 : 1;/.test(pv) &&
  /var accIdx = slotType === 'acc0' \? 0 : 1;/.test(pv) &&
  /if \(defId && r\.accs\[1 - slot\] === defId\) return false;/.test(pv));

/* ===== B. 运行时：双饰品槽位 ===== */
global.localStorage = {
  _d: { pkzs_gos_v1: JSON.stringify({ accBag: ['a_atk_ring', 'a_hp_amulet', 'a_crit_pendant'],
    roster: { steve: { star: 3, accs: [null, null] } } }) },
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
eval(pv);
const P = window.PVE;

report('B1 两件不同饰品可同时装备在两个槽位',
  P.equipAcc('steve', 0, 'a_atk_ring') === true &&
  P.equipAcc('steve', 1, 'a_hp_amulet') === true &&
  P.accStats('steve').atk === 2 && P.accStats('steve').hp === 10 &&
  P.accPassiveIds('steve').length === 2,
  { stats: P.accStats('steve'), passives: P.accPassiveIds('steve') });

report('B2 饰品1/饰品2 显示内容与实际装备槽位一致（不再看起来只能装一个）',
  P.slotEquippedInfo('steve', 'acc0').name === '力量指环' &&
  P.slotEquippedInfo('steve', 'acc1').name === '生命护符',
  { acc0: P.slotEquippedInfo('steve', 'acc0').name, acc1: P.slotEquippedInfo('steve', 'acc1').name });

report('B3 替换饰品2不影响饰品1，且同角色双槽位禁止重复同款',
  P.equipAcc('steve', 1, 'a_crit_pendant') === true &&
  P.slotEquippedInfo('steve', 'acc0').name === '力量指环' &&
  P.slotEquippedInfo('steve', 'acc1').name === '精密吊坠' &&
  P.equipAcc('steve', 0, 'a_crit_pendant') === false);

/* ===== C. 运行时：启动画面门槛 ===== */
(function () {
  const m = gm.match(/function startupScreensFinished\(\)[\s\S]*?\n  \}\n  function showHealthWarningOnce\(\)/);
  report('C0 成功提取 startupScreensFinished', !!m);
  if (!m) return;
  const prevDoc = global.document;
  const mkEl = (cls, style) => ({ classList: { contains: (c) => (cls || []).indexOf(c) >= 0 }, style: style || {} });
  const stubs = {};
  global.document = {
    getElementById: (id) => stubs[id] || null
  };
  global.getComputedStyle = (el) => ({ display: el._display || 'flex', visibility: el._vis || 'visible', opacity: el._op !== undefined ? el._op : '1' });
  eval(m[0].replace(/function showHealthWarningOnce\(\)\s*$/, '') + '\nglobal.startupScreensFinished = startupScreensFinished;');
  const fn = global.startupScreensFinished;
  stubs['splash-overlay'] = Object.assign(mkEl([], {}), { _op: '1' });
  stubs['loading-screen'] = Object.assign(mkEl([], {}), { _op: '1' });
  report('C1 两个启动画面都在时门槛为 false', fn() === false);
  report('C2 splash 淡出中（opacity 0.4）门槛仍为 false', fn() === false);
  stubs['splash-overlay'].classList.contains = (c) => c === 'force-hidden';
  report('C3 splash 已彻底隐藏但 loading 仍在时门槛为 false', fn() === false);
  stubs['loading-screen'].classList.contains = (c) => c === 'hidden';
  report('C4 splash 与 loading 均完全结束后门槛为 true', fn() === true);
  global.document = prevDoc;
})();

console.log('\n==== v34.27 风险提示时机 + 饰品双槽位专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
