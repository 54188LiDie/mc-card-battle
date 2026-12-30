/* v33.95 专项：
   A. 点券充值：档位 / 成年门槛 / 订单 / 一次性兑换码 / 余额流水
   B. 点券消费：PVE 绿宝石钻石 / PVP 绿宝石 / 直购 PVE 角色
   C. 账号隔离：点券余额随账号槽切换
   D. 未成年人禁充告示：法规条款 + 年龄拦截 + UI + 二维码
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
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pointsSrc = fs.readFileSync(path.join(WWW, 'js', 'points.js'), 'utf8');
const accountSrc = fs.readFileSync(path.join(WWW, 'js', 'account.js'), 'utf8');
const styleCss = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');
const genSrc = fs.readFileSync(path.join(ROOT, 'tools', 'gen_points_code_v3386.js'), 'utf8');

/* ============ 版本与资源 ============ */
report('VER v33.95 版本串五端一致',
  sw.includes('mc-card-battle-v1.3.252') &&
  html.includes('js/points.js?v=10') && html.includes('css/style.css?v=27') &&
  html.includes('js/account.js?v=3') && /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (100|101)/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));
report('RES 充值二维码入包',
  fs.existsSync(path.join(WWW, 'images', 'recharge_qr.jpg')) &&
  pointsSrc.includes("images/recharge_qr.jpg"));

/* ============ 沙箱载入 ============ */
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
  localStorage: makeLocalStorage(store),
  console: console, Date: Date, Math: Math, JSON: JSON, parseInt: parseInt, String: String,
  module: { exports: {} }, exports: {}
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(pointsSrc, sandbox, { filename: 'points.js' });
vm.runInContext(accountSrc, sandbox, { filename: 'account.js' });
const P = sandbox.PointsSystem;
const A = sandbox.AccountSystem;

function setPve() {
  const S = { emeralds: 0, diamonds: 0, exp: 0, roster: {} };
  sandbox.PVE = {
    state: () => S,
    save: () => {},
    charDef: id => ({ id: id, name: '测试角色' + id, rarity: 'epic', image: '' }),
    allCharDefs: () => [
      { id: 'test_char', name: '测试角色', rarity: 'epic', image: '' },
      { id: 'test_6', name: '测试六星', rarity: 'legendary', image: '' }
    ],
    grantChar: (def, star) => { S.roster[def.id] = { star: star, level: 1, weapon: null, gear: null, potential: 0 }; return { defId: def.id, star: star }; }
  };
  return S;
}
const pveS = setPve();

/* ============ A. 充值与兑换码 ============ */
report('A1 档位基础 1元=10点券，赠送随档位递增',
  P.PACKAGES.length === 6 &&
  P.PACKAGES.every(p => p.basePoints === p.cny * 10 && p.points === p.basePoints + p.bonusPoints) &&
  P.PACKAGES.every((p, i) => i === 0 || p.bonusPoints > P.PACKAGES[i - 1].bonusPoints));
report('A2 未成年出生年份被拒绝',
  P.confirmAdult(String(new Date().getFullYear() - 10)).ok === false &&
  P.isAdultConfirmed() === false);
report('A3 成年出生年份确认成功',
  P.confirmAdult('1998').ok === true && P.isAdultConfirmed() === true);
const order = P.createOrder('p30');
report('A4 首单5折下单返回订单号/实付/二维码/兑换码',
  order.ok === true && /^PZ[A-Z0-9]+$/.test(order.id) && order.cny === 15 &&
  order.points === 330 && order.newbie === true &&
  /^PD-PZ[A-Z0-9]+-330-[A-F0-9]{8}$/.test(order.code), order);
const badMac = order.code.slice(0, -1) + (order.code.slice(-1) === 'A' ? 'B' : 'A');
report('A5 摘要错误的兑换码被拒绝', P.redeem(badMac).ok === false);
report('A6 不存在的订单号被拒绝',
  P.redeem('PD-PZNOPE-300-' + P.macOf('PZNOPE', 300)).ok === false);
const redeemed = P.redeem(order.code.toLowerCase());
report('A7 正确兑换码到账（大小写不敏感）',
  redeemed.ok === true && redeemed.points === 330 && P.balance() === 330, redeemed);
report('A8 同一订单重复兑换被拒绝', P.redeem(order.code).ok === false);
report('A9 订单状态写回 claimed',
  P.orders().find(o => o.id === order.id).status === 'claimed');
report('A10 点券不足时消费被拒绝', P.spend(331, 'test').ok === false);
report('A11 点券消费成功并写流水',
  P.spend(50, '测试消费').ok === true && P.balance() === 280 &&
  P.logs().some(l => l.type === 'spend' && l.delta === -50));
report('A12 撤销成年确认后禁止再次下单',
  P.revokeAdult() === true && P.createOrder('p6').ok === false);
P.confirmAdult('1998');
const order2 = P.createOrder('p128');
report('A13 重新确认成年后可再次下单（首单优惠已用，恢复原价）',
  order2.ok === true && order2.cny === 128 && order2.points === 1460 && order2.newbie === false);
P.redeem(order2.code);

/* ============ B. 点券消费 ============ */
const beforeGem = pveS.emeralds;
const exGem = P.exchange('gem10');
report('B1 点券兑换 PVE 绿宝石 10→1000',
  exGem.ok === true && exGem.gain === 1000 && pveS.emeralds === beforeGem + 1000 && P.balance() === 1730);
const exDia = P.exchange('dia5');
report('B2 点券兑换 PVE 钻石 25→5',
  exDia.ok === true && exDia.gain === 5 && pveS.diamonds === 5 && P.balance() === 1705);
store['mc_gems'] = '100';
const exPvp = P.exchange('pvp50');
report('B3 点券兑换 PVP 绿宝石 50→5000',
  exPvp.ok === true && store['mc_gems'] === '5100');
const bought = P.buyPveCharacter('test_char');
report('B4 点券直购 PVE 角色（5★=25点券）',
  bought.ok === true && bought.price === 25 && !!pveS.roster['test_char'], bought);
report('B5 重复购买角色被拒绝', P.buyPveCharacter('test_char').ok === false);
report('B6 已拥有角色不出现在点券商城',
  P.pveCharacterShop().every(c => c.id !== 'test_char'));
report('B7 传说英雄（6★）定价 50 点券', P.charPriceOf({ rarity: 'legendary' }).price === 50);

/* ============ C. 账号隔离 ============ */
report('C1 点券键纳入账号存档槽',
  A.GAME_SAVE_KEYS.includes('mc_points_v1') && A.GAME_SAVE_KEYS.includes('mc_points_adult_v1'));
const regA = A.register('充值甲', 'pass1234');
P.revokeAdult(); P.confirmAdult('1998');
const o3 = P.createOrder('p6'); P.redeem(o3.code);
const balA = P.balance();
const regB = A.register('充值乙', 'pass1234');
// 新账号继承当前存档，随后单独充值；切回原账号时应恢复原余额
P.confirmAdult('1998');
const o4 = P.createOrder('p6');
P.redeem(o4.code);
const balB = P.balance();
report('C2 账号B点券单独变化而不影响账号A槽', regB.ok === true && balB === balA + 60, { balA, balB });
A.switchAccount(regA.id);
report('C3 切回原账号恢复点券余额', P.balance() === balA && P.isAdultConfirmed() === true, { bal: P.balance(), balA });

/* ============ D. 未成年人禁充告示 ============ */
const notice = P.NOTICE_HTML;
report('D1 告示声明未满18周岁禁止充值', notice.includes('不向未满 18 周岁的未成年人提供任何充值'));
report('D2 未成年人保护法条款与施行时间',
  notice.includes('第七十四条') && notice.includes('第七十五条') && notice.includes('2021 年 6 月 1 日'));
report('D3 未成年人网络保护条例（国务院令766号）条款',
  notice.includes('国务院令第 766 号') && notice.includes('2024 年 1 月 1 日') &&
  notice.includes('第四十二条') && notice.includes('第四十三条') &&
  notice.includes('第四十四条') && notice.includes('第四十六条'));
report('D4 2019/2021 新闻出版署通知与民法典',
  notice.includes('国新出发〔2019〕34 号') && notice.includes('国新出发〔2021〕14 号') &&
  notice.includes('第十九条') && notice.includes('第二十条'));
report('D5 本地核验边界与举报渠道',
  notice.includes('不等同于法定实名认证') && notice.includes('12318') &&
  notice.includes('12377') && notice.includes('12315'));
report('D6 PVP/PVE 模式中心入口 + 二维码 + 告示页签 + 年龄门槛 UI',
  html.includes('onclick="PointsUI.open(\'recharge\',\'pvp\')"') &&
  html.includes('onclick="PointsUI.open(\'recharge\',\'pve\')"') && html.includes('点券充值') &&
  pointsSrc.includes('class="pts-qr"') && pointsSrc.includes('未成年人告示') &&
  pointsSrc.includes('id="pts-birth"') && pointsSrc.includes('pts-warn'));
report('D7 点券中心样式入包',
  styleCss.includes('.pts-overlay') && styleCss.includes('.pts-pkgs') &&
  styleCss.includes('.pts-scope') && styleCss.includes('.pts-notice-warn'));
report('D8 作者兑换码生成器读取同一摘要盐',
  genSrc.includes('MAC_SECRET') && genSrc.includes('fnv1a(SECRET') &&
  genSrc.includes('orderId') && genSrc.includes('points'));
report('D9 生成器输出可被客户端核销', (function () {
  const child = require('child_process');
  const fresh = P.createOrder('p6'); // 新订单，避免复用已兑换订单
  const r = child.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'gen_points_code_v3386.js'), fresh.id, String(fresh.points)], { encoding: 'utf8' });
  const line = (r.stdout.match(/兑换码：(PD-\S+)/) || [])[1];
  return !!line && P.redeem(line).ok === true;
})());

console.log('\n========== v33.95 专项：' + pass + ' PASS / ' + fail + ' FAIL ==========');
process.exit(fail ? 1 : 0);
