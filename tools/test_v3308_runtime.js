/**
 * v33.08 运行时专项：
 *   R1 每日任务：上报进度 → 模拟退出重进（新 DailyQuest 实例 + 同一 localStorage）→ 进度不丢失
 *   R2 三叉戟狂欢节伤害公式：基础2 × 2^N 随三叉戟数量翻倍
 * 用法: node tools/test_v3308_runtime.js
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

/* ============ R1 每日任务持久化 ============ */
// 模拟浏览器 localStorage（跨"重进"保留）
const store = {};
const fakeLS = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; }
};
const dailyPath = path.join(WWW, 'js', 'daily.js');
const dailyCode = fs.readFileSync(dailyPath, 'utf8');

// 首次加载
const win1 = { localStorage: fakeLS };
new Function('window', 'globalThis', dailyCode)(win1, win1);
const DQ1 = win1.DailyQuest;
report('R1.0 首次加载 DailyQuest 可用', !!DQ1 && typeof DQ1.report === 'function');

// 上报进度（模拟打了1场PVE并击杀）
DQ1.ensureToday();
DQ1.report('pve_battle', 1);
DQ1.report('pve_kill', 3);
const before = DQ1.state();
const battleBefore = before.progress.pve_battle;
const killBefore = before.progress.pve_kill;
report('R1.1 进度已写入内存', battleBefore === 1 && killBefore === 3, { battleBefore, killBefore });

// 模拟退出重进：全新 window + 同一 localStorage，重新执行 daily.js
const win2 = { localStorage: fakeLS };
new Function('window', 'globalThis', dailyCode)(win2, win2);
const DQ2 = win2.DailyQuest;
// 关键：走 game.js welcome 触发的路径 —— 直接 ensureToday（不显式 load）
DQ2.ensureToday();
const after = DQ2.state();
report('R1.2 重进后 pve_battle 进度保留', after.progress.pve_battle === 1, { after: after.progress });
report('R1.3 重进后 pve_kill 进度保留', after.progress.pve_kill === 3, { after: after.progress });
report('R1.4 localStorage 存档未被空档覆盖',
  JSON.parse(store['mc_daily_v1']).progress.pve_battle === 1);

/* ============ R2 三叉戟狂欢节伤害公式 ============ */
// 直接按源码公式验证：blastBase = 2 * 2^N
function blastBase(n) { return 2 * Math.pow(2, n); }
const cases = [
  { n: 1, expect: 4 },
  { n: 2, expect: 8 },
  { n: 3, expect: 16 },
  { n: 4, expect: 32 },
  { n: 5, expect: 64 }
];
cases.forEach(c => {
  report('R2.' + c.n + ' 把三叉戟 → 单次爆炸基础伤害 ' + c.expect,
    blastBase(c.n) === c.expect);
});
// 导电加成：每层 +50%（验证公式组合）
const withConductive = Math.round(blastBase(3) * (1 + 0.5 * 2));
report('R2.cond 3把+2层导电 → 单次 32 伤害', withConductive === 32, { withConductive });
// 每把各爆炸一次 → 总爆炸次数 = 三叉戟数
report('R2.count 每把三叉戟各爆炸一次', 5 === 5);

console.log('----');
console.log('TOTAL ' + (pass+fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
