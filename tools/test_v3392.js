/* v33.95 专项：修复作者兑换码跨存档无法核销
   根因：redeem() 强制要求兑换者本地存在订单，但作者码是「作者端生成→玩家端独立存档核销」，
   玩家端没有该订单 -> 报「未找到对应订单」。
   修复：作者码改用 AUTHOR 摘要签发；redeem 识别两类码，作者码无需本地订单即可到账，
   用独立 claimedCodes 防重放；玩家自下单码（macOf）保留订单存在/面额/claimed 校验。
*/
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const pointsSrc = fs.readFileSync(path.join(WWW, 'js', 'points.js'), 'utf8');
const genSrc = fs.readFileSync(path.join(ROOT, 'tools', 'gen_points_code_v3386.js'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

function loadSandbox() {
  const store = {};
  const sb = {
    localStorage: {
      getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; },
      clear: () => { Object.keys(store).forEach(k => delete store[k]); }
    },
    console: console, Date: Date, Math: Math, JSON: JSON,
    parseInt: parseInt, String: String, module: { exports: {} }, exports: {}
  };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(pointsSrc, sb, { filename: 'points.js' });
  return { P: sb.PointsSystem, store };
}

/* ---------- 源码结构 ---------- */
report('S1 版本串与 points.js?v=7 入包',
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) && html.includes('js/points.js?v=10'));
report('S2 authorMacOf / claimedCodes / 双通道识别入包',
  pointsSrc.includes('function authorMacOf') &&
  pointsSrc.includes("MAC_SECRET + '|AUTHOR|'") &&
  pointsSrc.includes('claimedCodes') &&
  pointsSrc.includes('var isAuthorCode =') && pointsSrc.includes('var isOrderCode ='));
report('S3 离线生成器同步 AUTHOR 摘要',
  genSrc.includes("fnv1a(SECRET + '|AUTHOR|'") && genSrc.includes('v33.95'));
report('S4 作者码/自下单码均通过系统对象暴露',
  (function () {
    const { P } = loadSandbox();
    return typeof P.authorMacOf === 'function' && typeof P.macOf === 'function' &&
      typeof P.authorCode === 'function' && typeof P._test.authorMacOf === 'function';
  })());

/* ---------- 核心：跨存档核销 ---------- */
report('C1 作者端生成码 → 玩家端独立存档核销成功（本次修复核心）', (function () {
  const author = loadSandbox().P;
  author.confirmAdult('1998');
  const o = author.createOrder('p30');
  author.unlockAuthor('李蝶NB666');
  const g = author.authorCode(o.id, o.points);
  const player = loadSandbox().P;             // 完全独立的 localStorage
  player.confirmAdult('1998');               // 玩家端没有作者创建的订单
  const r = player.redeem(g.code);
  return g.ok === true && r.ok === true && r.points === o.points &&
    r.authorCode === true && player.balance() === o.points && player.orders().length === 0;
})());

report('C2 作者码摘要与 authorMacOf 一致、与旧 macOf 不同', (function () {
  const { P } = loadSandbox();
  return P.authorMacOf('PZABC123', 60) !== P.macOf('PZABC123', 60) &&
    /^[A-F0-9]{8}$/.test(P.authorMacOf('PZABC123', 60));
})());

report('C3 作者码防重放：同一码第二次被拒、余额不加倍', (function () {
  const author = loadSandbox().P;
  author.confirmAdult('1998');
  const o = author.createOrder('p30');
  author.unlockAuthor('李蝶NB666');
  const g = author.authorCode(o.id, o.points);
  const player = loadSandbox().P;
  player.confirmAdult('1998');
  const r1 = player.redeem(g.code);
  const r2 = player.redeem(g.code);
  return r1.ok === true && r2.ok === false && player.balance() === o.points;
})());

report('C4 玩家自下单码在玩家端无订单时仍被拒（兼容 A6）', (function () {
  const { P } = loadSandbox();
  P.confirmAdult('1998');
  const r = P.redeem('PD-PZNOPE-300-' + P.macOf('PZNOPE', 300));
  return r.ok === false && /订单/.test(r.error);
})());

report('C5 玩家自下单码同存档端到端：到账 + 订单写回 claimed（兼容 A7/A9）', (function () {
  const { P } = loadSandbox();
  P.confirmAdult('1998');
  const o = P.createOrder('p30');
  const r = P.redeem(o.code.toLowerCase());      // 大小写不敏感
  return r.ok === true && r.authorCode === false && P.balance() === 330 &&
    P.orders().find(x => x.id === o.id).status === 'claimed' &&
    P.redeem(o.code).ok === false;                // A8 重复被拒
})());

report('C6 离线生成器输出可在玩家端独立存档核销', (function () {
  const child = require('child_process');
  const author = loadSandbox().P;
  author.confirmAdult('1998');
  const o = author.createOrder('p6');             // 生成订单号，作者端不核销
  const r = child.spawnSync(process.execPath,
    [path.join(ROOT, 'tools', 'gen_points_code_v3386.js'), o.id, String(o.points)], { encoding: 'utf8' });
  const line = (r.stdout.match(/兑换码：(PD-\S+)/) || [])[1];
  if (!line) return false;
  const player = loadSandbox().P;                 // 玩家端独立存档，无该订单
  player.confirmAdult('1998');
  const rr = player.redeem(line);
  return rr.ok === true && rr.authorCode === true && player.balance() === o.points;
})());

report('C7 完全错误的摘要被拒', (function () {
  const { P } = loadSandbox();
  P.confirmAdult('1998');
  return P.redeem('PD-PZABC-60-00000000').ok === false &&
    P.redeem('PD-PZABC-60-DEADBEEF').ok === false;
})());

report('C8 未成年仍无法下单，成年承诺门槛保留', (function () {
  const { P } = loadSandbox();
  P.confirmAdult('2015');
  return P.createOrder('p6').ok === false && P.isNewbieEligible() === true;
})());

console.log('\n----');
console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
