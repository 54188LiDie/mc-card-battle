// v32.88 专项测试：100 抽兑换码（李蝶100米）+ 免费共鸣次数 + 上线送 100 经验
// 用法: node tools/test_v3288_redeem_exp.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');

const SAVE_KEY = 'pkzs_gos_v1';

// ---------------- 静态 ----------------
report('S1 版本号 bump（pve.js?v=60 / pve.css?v=43 / sw 1.3.249）',
  htmlSrc.includes('js/pve.js?v=60') && htmlSrc.includes('css/pve.css?v=43') &&
  swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.249'"),
  {});

report('S2 兑换码「李蝶100米」= 100 次免费共鸣',
  /'李蝶100米': \{ pulls: 100, label: '李蝶100米 · 100 连共鸣' \}/.test(pveSrc) &&
  pveSrc.includes("'GOS群星璀璨': { emeralds: 676767,"),
  {});

report('S3 新存档：exp=100 / welcomeExp=true / freePulls=0',
  pveSrc.includes('exp: 100,') && pveSrc.includes('welcomeExp: true,') && pveSrc.includes('freePulls: 0,'),
  {});

const iWelcome = pveSrc.indexOf('if (!d.welcomeExp) {');
const iFill = pveSrc.indexOf('for (var k in base) if (!(k in d)) d[k] = base[k];');
const iLegacySave = pveSrc.indexOf('if (legacyExpGrant) {');
report('S4 老存档迁移：welcomeExp 判断在 base 补键之前，补发后立即落盘',
  iWelcome > 0 && iFill > 0 && iWelcome < iFill && iLegacySave > iFill,
  { iWelcome, iFill, iLegacySave });

report('S5 pull() 免费次数优先消耗 + 免费抽结果字段',
  /var useFree = !isSource && !isWeapon( && !isGear)? && \(typeof s\.freePulls === 'number' \? s\.freePulls : 0\) >= n;/.test(pveSrc) &&
  pveSrc.includes('s.freePulls -= n;') &&
  pveSrc.includes('freeUsed: useFree ? n : 0') &&
  pveSrc.includes('freeLeft: s.freePulls || 0'),
  {});

report('S6 抽卡页免费次数横幅 + 金色图标样式',
  pveSrc.includes('class="pve-free-box"') && pveSrc.includes('pve-gacha-free') &&
  pveCss.includes('.pve-free-box') && pveCss.includes('.ico-pull') && pveCss.includes('.pve-btn-gacha.pve-gacha-free'),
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

// U1 新存档即带 100 经验
{
  P.resetSave();
  const s = P.state();
  report('U1 新存档上线赠 100 经验（welcomeExp 已标记）',
    s.exp === 100 && s.welcomeExp === true && s.freePulls === 0,
    { exp: s.exp, welcomeExp: s.welcomeExp, freePulls: s.freePulls });
}

// U2 兑换「李蝶100米」→ +100 次免费共鸣，不清空其他货币
{
  P.resetSave();
  const s = P.state();
  s.emeralds = 7;
  const r = P.redeem('李蝶100米');
  report('U2 兑换成功：freePulls=100，返回 pulls=100，绿宝石不变',
    r.ok === true && r.pulls === 100 && s.freePulls === 100 && s.emeralds === 7 && r.freePulls === 100,
    { r, freePulls: s.freePulls, emeralds: s.emeralds });
}

// U3 同一存档重复兑换被拒
{
  const s = P.state();
  const r2 = P.redeem('李蝶100米');
  report('U3 重复兑换拦截：reason=used，次数不再增加',
    r2.ok === false && r2.reason === 'used' && s.freePulls === 100,
    { r2, freePulls: s.freePulls });
}

// U4 归一化：带空格 / 全角空格也能识别
{
  P.resetSave();
  const s = P.state();
  const r = P.redeem(' 李蝶 100 米 ');
  report('U4 兑换码归一化（含空格）仍可识别',
    r.ok === true && s.freePulls === 100,
    { r, freePulls: s.freePulls });
}

// U5 单抽优先消耗免费次数，不扣绿宝石
{
  P.resetSave();
  const s = P.state();
  s.freePulls = 100;
  s.emeralds = 0;
  const r = P.pull('normal', 1);
  report('U5 单抽免费：freePulls 99，绿宝石仍 0，totalPulls+1',
    r.ok === true && r.freeUsed === 1 && r.freeLeft === 99 &&
    s.freePulls === 99 && s.emeralds === 0 && s.totalPulls === 1,
    { freeUsed: r.freeUsed, freePulls: s.freePulls, emeralds: s.emeralds, totalPulls: s.totalPulls });
}

// U6 十连免费：一次扣 10 次，不出绿宝石
{
  P.resetSave();
  const s = P.state();
  s.freePulls = 100;
  s.emeralds = 0;
  const r = P.pull('normal', 10);
  report('U6 十连免费：freePulls 90，绿宝石 0，出 10 件',
    r.ok === true && r.freeUsed === 10 && s.freePulls === 90 && s.emeralds === 0 && r.results.length === 10,
    { freeUsed: r.freeUsed, freePulls: s.freePulls, n: r.results.length });
}

// U7 剩 5 次时点十连 → 回落到扣绿宝石
{
  P.resetSave();
  const s = P.state();
  s.freePulls = 5;
  s.emeralds = 100;
  const r = P.pull('normal', 10);
  report('U7 免费次数不足十连时回落扣绿宝石（剩 5 次不被吞）',
    r.ok === true && r.freeUsed === 0 && s.freePulls === 5 && s.emeralds === 0,
    { freeUsed: r.freeUsed, freePulls: s.freePulls, emeralds: s.emeralds });
}

// U8 免费次数不足 + 绿宝石不足 → 失败并回传 freePulls
{
  P.resetSave();
  const s = P.state();
  s.freePulls = 3;
  s.emeralds = 10;
  const r = P.pull('normal', 10);
  report('U8 双不足时失败：err=绿宝石不足，freePulls=3 一并返回',
    r.ok === false && r.err === '绿宝石不足' && r.freePulls === 3 && s.freePulls === 3 && s.emeralds === 10,
    { r, freePulls: s.freePulls, emeralds: s.emeralds });
}

// U9 本源共鸣不消耗免费次数（只扣钻石）
{
  P.resetSave();
  const s = P.state();
  s.freePulls = 100;
  s.diamonds = 10;
  const r = P.pull('source', 1);
  report('U9 本源共鸣只扣钻石：freePulls 仍 100，钻石 0',
    r.ok === true && r.freeUsed === 0 && s.freePulls === 100 && s.diamonds === 0,
    { freeUsed: r.freeUsed, freePulls: s.freePulls, diamonds: s.diamonds });
}

// U10 老存档（无 welcomeExp）迁移：原经验 +100，且只发一次
{
  P.resetSave();
  const s = P.state();
  s.exp = 50;
  s.welcomeExp = undefined;
  delete s.welcomeExp;
  global.localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  const loaded = P.load();
  const afterFirst = loaded.exp;
  const loaded2 = P.load();
  report('U10 老存档补发：50 → 150，二次读取不重复发放',
    afterFirst === 150 && loaded2.exp === 150 && loaded2.welcomeExp === true,
    { afterFirst, second: loaded2.exp, welcomeExp: loaded2.welcomeExp });
}

// U11 老存档缺失 exp 字段 → 也算 0+100
{
  P.resetSave();
  const s = P.state();
  delete s.exp;
  delete s.welcomeExp;
  global.localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  const loaded = P.load();
  report('U11 老存档无 exp 字段 → 补 100', loaded.exp === 100 && loaded.welcomeExp === true, { exp: loaded.exp });
}

// U12 兑换码只发一次：redeemed 记录持久化
{
  P.resetSave();
  P.redeem('李蝶100米');
  const raw = JSON.parse(global.localStorage.getItem(SAVE_KEY));
  report('U12 redeemed 落盘包含「李蝶100米」，freePulls 同步持久化',
    Array.isArray(raw.redeemed) && raw.redeemed.indexOf('李蝶100米') >= 0 && raw.freePulls === 100,
    { redeemed: raw.redeemed, freePulls: raw.freePulls });
}

console.log('\n' + pass + '/' + (pass + fail) + ' passed' + (fail ? '  (' + fail + ' failed)' : ''));
process.exit(fail ? 1 : 0);
