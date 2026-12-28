/**
 * v33.95 浏览器运行时探针：点券中心 / 未成年人禁充门槛 / 订单兑换 / 点券兑换与告示
 * 前置：node tools/static-8899.js（127.0.0.1:8899）
 * 用法：node tools/probe_v3386_e2e.js
 */
const fs = require('fs');
const path = require('path');
const child = require('child_process');
const ROOT = path.resolve(__dirname, '..');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require(path.join(ROOT, 'node_modules', 'playwright-core')); }
const CHROME = [
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
].find(p => p && fs.existsSync(p));

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}
const click = sel => sel;
async function boot(page) {
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window.PointsSystem && window.PointsUI), { timeout: 15000 });
  await page.evaluate(() => {
    document.querySelectorAll('.splash-overlay').forEach(e => e.classList.add('force-hidden'));
    const loading = document.getElementById('loading-screen');
    if (loading) { loading.classList.add('hidden'); loading.classList.add('splash-hidden'); }
    localStorage.removeItem('mc_points_v1');
    localStorage.removeItem('mc_points_adult_v1');
    window.PointsUI.close();
  });
}

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await boot(page);
  report('R0 页面加载后点券模块可用且无脚本错误', errors.length === 0, errors.slice(0, 3));

  // v33.95 点券入口已移至 PVP 模式中心，先进入该模式再查找入口
  await page.evaluate(() => { window.showPvpMode && window.showPvpMode(); });
  const entry = await page.evaluate(() => {
    const card = Array.from(document.querySelectorAll('.mode-service-btn, .action-card')||[]).find(e => e.textContent.includes('PVP 点券充值'));
    if (!card) return false;
    card.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return true;
  });
  report('R1 PVP 模式中心存在「点券充值」入口并可点击', !!entry);
  const ui = await page.evaluate(() => ({
    shown: getComputedStyle(document.getElementById('points-overlay')).display === 'flex',
    tabs: document.querySelectorAll('#points-overlay .pts-tab').length,
    warn: (document.querySelector('#points-overlay .pts-warn') || {}).textContent || '',
    birth: !!document.getElementById('pts-birth'),
    pkgs: document.querySelectorAll('#points-overlay .pts-pkg').length,
    newbie: (document.querySelector('#points-overlay .pts-newbie') || {}).textContent || '',
    body: document.querySelector('#points-overlay').textContent
  }));
  report('R2 点券弹层打开：5页签 + 禁充警示 + 年龄输入 + 6档位 + 新人5折',
    ui.shown && ui.tabs === 5 && ui.warn.includes('未成年人禁止充值') && ui.birth &&
    ui.pkgs === 6 && ui.newbie.includes('新人首单 5 折') &&
    ui.body.includes('买得越多赠送越多'), ui);

  // 未成年拦截
  await page.fill('#pts-birth', String(new Date().getFullYear() - 12));
  await page.evaluate(() => PointsUI.doAdult());
  const minor = await page.evaluate(() => ({
    msg: (document.querySelector('#points-overlay .pts-msg') || {}).textContent || '',
    confirmed: PointsSystem.isAdultConfirmed(),
    orders: PointsSystem.orders().length
  }));
  report('R3 未满18周岁申报被拒绝且无法下单', minor.msg.includes('未满 18 周岁') && !minor.confirmed && minor.orders === 0, minor);

  // 成年确认 + 下单
  await page.fill('#pts-birth', '1998');
  await page.evaluate(() => PointsUI.doAdult());
  await page.evaluate(() => Array.from(document.querySelectorAll('.pts-pkg')).find(e => e.textContent.includes('¥6'))?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForSelector('.pts-qr', { timeout: 5000 });
  const pay = await page.evaluate(() => ({
    qr: document.querySelector('.pts-qr').getAttribute('src'),
    order: (document.querySelector('.pts-pay-head') || {}).textContent || '',
    orders: PointsSystem.orders()
  }));
  report('R4 成年后首单5折成功并显示二维码与订单号',
    pay.qr === 'images/recharge_qr.jpg' && /PZ[A-Z0-9]+/.test(pay.order) &&
    pay.order.includes('¥3') && pay.order.includes('新人5折') &&
    pay.orders[0].cny === 3 && pay.orders[0].points === 60 && pay.orders.length === 1, pay);

  // 用作者工具生成兑换码并核销
  const orderId = pay.orders[0].id;
  const gen = child.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'gen_points_code_v3386.js'), orderId, '60'], { encoding: 'utf8' });
  const code = (gen.stdout.match(/兑换码：(PD-\S+)/) || [])[1] || '';
  await page.fill('#pts-code', code);
  await page.evaluate(() => PointsUI.doRedeem());
  const afterRedeem = await page.evaluate(() => ({
    balance: PointsSystem.balance(),
    msg: (document.querySelector('#points-overlay .pts-msg') || {}).textContent || '',
    claimed: PointsSystem.orders()[0].status
  }));
  report('R5 兑换码核销后余额增加且订单标记为已兑换',
    afterRedeem.balance === 60 && afterRedeem.claimed === 'claimed' && afterRedeem.msg.includes('兑换成功'), { afterRedeem, code });

  // 点券兑换抽卡货币
  const before = await page.evaluate(() => { const s = window.PVE.state(); return s.emeralds; });
  await page.evaluate(() => PointsUI.doExchange('gem10'));
  const after = await page.evaluate(() => ({ emeralds: window.PVE.state().emeralds, balance: PointsSystem.balance() }));
  report('R6 点券兑换 PVE 绿宝石成功（10→1000）并扣点券',
    after.emeralds === before + 1000 && after.balance === 50, { before, after });

  // 告示与订单页
  await page.evaluate(() => PointsUI.setTab('notice'));
  const notice = await page.evaluate(() => document.querySelector('#points-overlay .pts-notice').textContent);
  report('R7 未成年人告示完整展示法规依据',
    notice.includes('第七十四条') && notice.includes('国务院令第 766 号') &&
    notice.includes('国新出发〔2021〕14 号') && notice.includes('12318'));
  await page.evaluate(() => PointsUI.setTab('orders'));
  const ordersTab = await page.evaluate(() => document.querySelector('#points-overlay').textContent);
  report('R8 订单记录页显示已兑换订单与流水', ordersTab.includes('已兑换') && ordersTab.includes('兑换到账'));

  // 作者工具：错误口令拒绝、正确口令解锁后生成与客户端一致的兑换码
  await page.evaluate(() => PointsUI.setTab('author'));
  const locked = await page.evaluate(() => ({
    hasInput: !!document.getElementById('pts-author-pass'),
    unlocked: PointsSystem.isAuthorUnlocked()
  }));
  report('R9 作者工具默认锁定且要求口令', locked.hasInput && locked.unlocked === false, locked);
  await page.fill('#pts-author-pass', 'wrong');
  await page.evaluate(() => PointsUI.doUnlockAuthor());
  const wrong = await page.evaluate(() => ({ unlocked: PointsSystem.isAuthorUnlocked(), body: document.querySelector('#points-overlay').textContent }));
  report('R10 错误作者口令被拒绝', wrong.unlocked === false && wrong.body.includes('作者口令错误'), wrong);
  await page.fill('#pts-author-pass', '李蝶NB666');
  await page.evaluate(() => PointsUI.doUnlockAuthor());
  const unlocked = await page.evaluate(() => ({
    unlocked: PointsSystem.isAuthorUnlocked(),
    hasOrder: !!document.getElementById('pts-author-order'),
    hasPoints: !!document.getElementById('pts-author-points'),
    pending: document.querySelectorAll('.pts-order-btn').length
  }));
  report('R11 正确作者口令解锁并出现生成器', unlocked.unlocked && unlocked.hasOrder && unlocked.hasPoints && unlocked.pending >= 0, unlocked);
  await page.evaluate(() => { const o = document.getElementById('pts-author-order'); const p = document.getElementById('pts-author-points'); if (o) o.value = 'PZPROBE888'; if (p) p.value = '330'; });
  await page.evaluate(() => PointsUI.doGenerateAuthorCode());
  const genCode = await page.evaluate(() => ({
    code: (document.getElementById('pts-author-code') || {}).value || '',
    expected: 'PD-PZPROBE888-330-' + PointsSystem.authorMacOf('PZPROBE888', 330)
  }));
  report('R12 作者工具生成的兑换码与摘要一致', genCode.code === genCode.expected, genCode);
  await page.evaluate(() => PointsUI.doLockAuthor());
  report('R13 作者权限可立即锁定', await page.evaluate(() => PointsSystem.isAuthorUnlocked() === false));

  report('R14 全程无页面脚本错误', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  console.log('----');
  console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
