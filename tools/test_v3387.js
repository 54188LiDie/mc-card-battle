/* v33.95 专项：点券经济调整
   A. 充值档位递增赠送 + 新人首单5折仅一次
   B. 10点券=1000绿宝石 + 传说英雄50点券
   C. UI/QR/成年门槛/兑换码仍完整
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

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const pointsSrc = fs.readFileSync(path.join(WWW, 'js', 'points.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');
const store = {};
function makeLocalStorage(s) {
  return {
    getItem: k => (Object.prototype.hasOwnProperty.call(s, k) ? s[k] : null),
    setItem: (k, v) => { s[k] = String(v); },
    removeItem: k => { delete s[k]; },
    clear: () => { Object.keys(s).forEach(k => delete s[k]); }
  };
}
const sandbox = {
  localStorage: makeLocalStorage(store), console: console, Date: Date, Math: Math,
  JSON: JSON, parseInt: parseInt, String: String, module: { exports: {} }, exports: {}
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(pointsSrc, sandbox, { filename: 'points.js' });
const P = sandbox.PointsSystem;

const pve = { emeralds: 0, diamonds: 0, roster: {} };
sandbox.PVE = {
  state: () => pve, save: () => {},
  charDef: id => ({ id: id, name: '测试' + id, rarity: 'legendary', image: '' }),
  allCharDefs: () => [
    { id: 'hero_legend', name: '测试传说英雄', rarity: 'legendary', image: '' }
  ],
  grantChar: (def, star) => { pve.roster[def.id] = { star: star }; return { defId: def.id, star: star }; }
};

report('VER v33.95 版本与资源串',
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) && html.includes('js/points.js?v=10') &&
  html.includes('css/style.css?v=27') &&
  html.includes('onclick="PointsUI.open(\'recharge\',\'pvp\')"') &&
  html.includes('onclick="PointsUI.open(\'recharge\',\'pve\')"'));
report('UI 新人5折/大额赠送/绿宝石文案入包',
  pointsSrc.includes('新人首单 5 折') && pointsSrc.includes('买得越多赠送越多') &&
  pointsSrc.includes('PVE 绿宝石 ×1000') && cssSrc.includes('.pts-newbie'));
report('QR 收款码仍使用用户提供的图片',
  fs.existsSync(path.join(WWW, 'images', 'recharge_qr.jpg')) && P.QR_IMAGE === 'images/recharge_qr.jpg');

report('A1 充值基础价仍为1元=10点券',
  P.PACKAGES.length === 6 && P.PACKAGES.every(p => p.basePoints === p.cny * 10));
report('A2 赠送点券随档位严格递增',
  P.PACKAGES.every((p, i) => p.points === p.basePoints + p.bonusPoints &&
    (i === 0 || p.bonusPoints > P.PACKAGES[i - 1].bonusPoints)),
  P.PACKAGES.map(p => p.bonusPoints));
report('A3 未成年无法使用新人优惠下单', (function () {
  P.confirmAdult(String(new Date().getFullYear() - 10));
  const r = P.createOrder('p30');
  return r.ok === false && P.isNewbieEligible() === true;
})());
P.confirmAdult('1998');
const first = P.createOrder('p30');
report('A4 新人首单实付5折但到账全额+赠送',
  first.ok === true && first.newbie === true && first.cny === 15 &&
  first.points === 330 && first.bonusPoints === 30, first);
report('A5 新人首单兑换码可核销', (function () {
  P.redeem('bad');
  const r = P.redeem(first.code);
  return r.ok === true && r.points === 330 && P.balance() === 330;
})());
report('A6 新人资格立即失效', P.isNewbieEligible() === false);
const second = P.createOrder('p30');
report('A7 第二单恢复原价且仍含赠送',
  second.ok === true && second.newbie === false && second.cny === 30 &&
  second.points === 330 && second.originalCny === 30, second);
P.redeem(second.code);

report('B1 PVE绿宝石10点券=1000',
  (function () {
    const before = pve.emeralds, bal = P.balance();
    const r = P.exchange('gem10');
    return r.ok === true && r.gain === 1000 && pve.emeralds === before + 1000 && P.balance() === bal - 10;
  })());
report('B2 PVE绿宝石50点券=5000',
  (function () {
    const before = pve.emeralds;
    const r = P.exchange('gem50');
    return r.ok === true && r.gain === 5000 && pve.emeralds === before + 5000;
  })());
report('B3 PVP绿宝石50点券=5000', (function () {
  store['mc_gems'] = '100';
  const r = P.exchange('pvp50');
  return r.ok === true && store['mc_gems'] === '5100';
})());
report('B4 传说英雄定价50点券',
  P.charPriceOf({ rarity: 'legendary' }).price === 50);
report('B5 50点券可直购传说英雄', (function () {
  const bal = P.balance();
  const r = P.buyPveCharacter('hero_legend');
  return r.ok === true && r.price === 50 && pve.roster.hero_legend.star === 6 && P.balance() === bal - 50;
})());
report('B6 成年门槛与未成年人告示保留',
  P.isAdultConfirmed() === true && P.NOTICE_HTML.includes('不向未满 18 周岁的未成年人提供任何充值') &&
  P.NOTICE_HTML.includes('第七十四条') && P.NOTICE_HTML.includes('12318'));
report('B7 订单流水含新人折扣记录',
  P.orders().some(o => o.newbie === true && o.cny === 15 && o.originalCny === 30) &&
  P.logs().some(l => l.type === 'recharge' && l.delta === 330));

/* ============ C. 作者专用兑换码生成器 ============ */
report('C1 作者页与摘要入包且不明文保存口令',
  pointsSrc.includes('作者工具') && pointsSrc.includes('AUTHOR_HASH') &&
  pointsSrc.includes('authorCode') && cssSrc.includes('.pts-author-panel') &&
  !pointsSrc.includes('李蝶NB666'));
report('C2 未解锁时拒绝生成兑换码',
  P.isAuthorUnlocked() === false && P.authorCode(first.id, first.points).ok === false);
report('C3 错误作者口令被拒绝',
  P.unlockAuthor('wrong').ok === false && P.isAuthorUnlocked() === false);
report('C4 正确作者口令解锁且仅存内存会话',
  P.unlockAuthor('李蝶NB666').ok === true && P.isAuthorUnlocked() === true &&
  store['mc_author_v1'] === undefined);
report('C5 生成的兑换码与客户端摘要一致且可核销', (function () {
  const o = P.createOrder('p6');
  const g = P.authorCode(o.id, o.points);
  const ok = g.ok === true && g.code === 'PD-' + o.id + '-' + o.points + '-' + P.authorMacOf(o.id, o.points);
  const redeemed = ok ? P.redeem(g.code) : { ok: false };
  return ok && redeemed.ok === true;
})());
report('C6 作者权限可随时锁定', P.lockAuthor().ok === true && P.isAuthorUnlocked() === false);

console.log('----');
console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
