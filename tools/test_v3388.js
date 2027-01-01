/**
 * v33.95 专项：PVP / PVE 模式拆分
 * A. 源码结构与版本串
 * B. 顶层模式选择、PVP/PVE 模式中心、返回路径
 * C. 点券中心按模式过滤 + PVE 角色不再直购
 * D. 皮肤商店双屏
 * 前置：node tools/static-8899.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
const fails = [];
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; fails.push(name); console.log('FAIL | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8').replace(/\r\n/g, '\n');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8').replace(/\r\n/g, '\n');
const pointsSrc = fs.readFileSync(path.join(WWW, 'js', 'points.js'), 'utf8').replace(/\r\n/g, '\n');
const styleSrc = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8').replace(/\r\n/g, '\n');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8').replace(/\r\n/g, '\n');

/* ============ A. 源码结构 ============ */
report('A1 v33.95 版本与资源串五端源码一致',
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  html.includes('css/style.css?v=27') && html.includes('css/pve.css?v=44') &&
  html.includes('js/game.js?v=230') && html.includes('js/pve.js?v=61') &&
  html.includes('js/points.js?v=10') && swSrc.includes('mc-card-battle-v1.3.259'),
  { len: html.length });

const mainMenu = (html.match(/<div id="main-menu"[\s\S]*?(?=<div id="playmode-select")/) || [''])[0];
const pvpHub = (html.match(/<div id="playmode-select"[\s\S]*?(?=<div id="pve-home")/) || [''])[0];
const pveHub = (html.match(/<div id="pve-home"[\s\S]*?(?=<div id="pvp-queue-select")/) || [''])[0];
report('A2 顶层只保留 PVP / PVE 模式入口，不再直挂商店与充值',
  mainMenu.includes('onclick="showPvpMode()"') && mainMenu.includes('onclick="showPveMode()"') &&
  mainMenu.includes('mode-entry-pvp') && mainMenu.includes('mode-entry-pve') &&
  !mainMenu.includes('onclick="showShop()"') && !mainMenu.includes('onclick="showSkinShop()') &&
  !mainMenu.includes('onclick="PointsUI.open('),
  { len: mainMenu.length });

report('A3 PVP 中心含开始游戏 / 角色购买 / PVP 皮肤 / PVP 充值',
  /playmode-card playmode-pvp/.test(pvpHub) && pvpHub.includes('showPvpQueueSelect()') &&
  pvpHub.includes('onclick="showShop()"') && pvpHub.includes("onclick=\"showSkinShop('pvp')\"") &&
  pvpHub.includes("onclick=\"PointsUI.open('recharge','pvp')\"") &&
  !pvpHub.includes('PVE.enter()') && !pvpHub.includes('PVE.contractEnter()'),
  { len: pvpHub.length });

report('A4 PVE 中心含 GOS / 危机合约 / 共鸣 / PVE 皮肤 / PVE 充值，无角色购买',
  pveHub.includes('onclick="PVE.enter()"') && pveHub.includes('onclick="PVE.contractEnter()"') &&
  pveHub.includes("onclick=\"PVE.enter();PVE.tab('gacha')\"") &&
  pveHub.includes("onclick=\"showSkinShop('pve')\"") &&
  pveHub.includes("onclick=\"PointsUI.open('recharge','pve')\"") &&
  !pveHub.includes('onclick="showShop()"') && pveHub.includes('角色仅通过共鸣获取'),
  { len: pveHub.length });

report('A5 PVE 退出回 PVE 中心，PVP 退出回 PVP 中心',
  /function exit\(\) \{[\s\S]{0,200}goScreen\('pve-home'\)/.test(pveSrc) &&
  /function contractExit\(\) \{[\s\S]{0,200}goScreen\('pve-home'\)/.test(pveSrc) &&
  /showScreen\('playmode-select'\)/.test(gameSrc));

report('A6 点券中心按模式过滤且不再提供 PVE 角色直购界面',
  pointsSrc.includes('function currentScope()') &&
  pointsSrc.includes("scope = mode === 'pve' ? 'pve' : 'pvp'") &&
  pointsSrc.includes("e.target === 'pvpGem'") &&
  pointsSrc.includes("e.target === 'pveGem' || e.target === 'pveDia'") &&
  !pointsSrc.includes('点券直购 PVE 角色') &&
  pointsSrc.includes('PVE 角色只能通过共鸣获取') &&
  styleSrc.includes('.pts-scope'));

/* ============ 浏览器运行时 ============ */
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require(path.join(ROOT, 'node_modules', 'playwright-core')); }
const CHROME = [
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
].find(p => p && fs.existsSync(p));

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 420, height: 800 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window.PVE && window.PointsUI && window.showPvpMode && window.showPveMode), { timeout: 15000 });
  await page.evaluate(() => {
    const s = document.querySelector('.splash-overlay'); if (s) s.classList.add('force-hidden');
    const l = document.getElementById('loading-screen'); if (l) l.classList.add('hidden');
    window.PointsUI.close();
    window.showRootModeSelect();
  });

  const root = await page.evaluate(() => ({
    active: document.getElementById('main-menu').classList.contains('active'),
    pvp: !!document.querySelector('#main-menu .mode-entry-pvp'),
    pve: !!document.querySelector('#main-menu .mode-entry-pve'),
    shop: !!document.querySelector('#main-menu [onclick="showShop()"]')
  }));
  report('B1 启动停在顶层模式选择，只有 PVP / PVE 两张模式卡', root.active && root.pvp && root.pve && !root.shop, root);

  await page.evaluate(() => document.querySelector('#main-menu .mode-entry-pvp').click());
  const pvpEnter = await page.evaluate(() => ({
    hub: document.getElementById('playmode-select').classList.contains('active'),
    start: (document.querySelector('#playmode-select .playmode-pvp') || {}).textContent || ''
  }));
  report('B2 点击 PVP 模式进入 PVP 中心，开始按钮位于模式内', pvpEnter.hub && pvpEnter.start.includes('开始游戏'), pvpEnter);

  await page.evaluate(() => document.querySelector('#playmode-select .playmode-pvp').click());
  await page.waitForTimeout(120);
  const queue = await page.evaluate(() => document.getElementById('pvp-queue-select').classList.contains('active'));
  report('B3 PVP 开始按钮进入排位 / 休闲选择', queue);

  await page.evaluate(() => { window.showPvpMode(); window.showSkinShop('pvp'); });
  await page.waitForTimeout(120);
  const pvpSkin = await page.evaluate(() => ({
    screen: (document.querySelector('.screen.active') || {}).id || '',
    back: (document.querySelector('#skin-shop-screen .screen-back') || {}).getAttribute ? document.querySelector('#skin-shop-screen .screen-back').getAttribute('onclick') : ''
  }));
  report('D1 PVP 皮肤入口进入 PVP 独立皮肤屏', pvpSkin.screen === 'skin-shop-screen' && pvpSkin.back.includes('playmode-select'), pvpSkin);

  await page.evaluate(() => { window.PointsUI.open('recharge', 'pvp'); window.PointsUI.setTab('shop'); });
  const pvpPoints = await page.evaluate(() => ({
    scope: window.PointsUI.currentScope(),
    body: document.querySelector('#points-overlay').textContent
  }));
  report('C1 PVP 点券商城只显示 PVP 绿宝石（v33.97 起额外提供李蝶一号传说点券直购）',
    pvpPoints.scope === 'pvp' && pvpPoints.body.includes('PVP 点券兑换') &&
    pvpPoints.body.includes('PVP 绿宝石 ×5000') && !pvpPoints.body.includes('PVE 绿宝石') &&
    pvpPoints.body.includes('传说 · 李蝶一号分身'), { scope: pvpPoints.scope });
  await page.evaluate(() => window.PointsUI.close());

  await page.evaluate(() => window.showRootModeSelect());
  await page.evaluate(() => document.querySelector('#main-menu .mode-entry-pve').click());
  const pveEnter = await page.evaluate(() => ({
    hub: document.getElementById('pve-home').classList.contains('active'),
    noShop: !document.querySelector('#pve-home [onclick="showShop()"]'),
    gacha: document.querySelector('#pve-home').textContent.includes('共鸣')
  }));
  report('B4 点击 PVE 模式进入 PVE 中心，角色购买不在该模式', pveEnter.hub && pveEnter.noShop && pveEnter.gacha, pveEnter);

  await page.evaluate(() => document.querySelector('#pve-home .playmode-pve').click());
  await page.waitForTimeout(120);
  const gos = await page.evaluate(() => document.getElementById('gos-home').classList.contains('active'));
  await page.evaluate(() => window.PVE.exit());
  const pveBack = await page.evaluate(() => document.getElementById('pve-home').classList.contains('active'));
  report('B5 GOS 进入与退出都在 PVE 模式闭环', gos && pveBack, { gos, pveBack });

  await page.evaluate(() => window.PVE.contractEnter());
  await page.waitForTimeout(120);
  const contract = await page.evaluate(() => document.getElementById('contract-home').classList.contains('active'));
  await page.evaluate(() => window.PVE.contractExit());
  const contractBack = await page.evaluate(() => document.getElementById('pve-home').classList.contains('active'));
  report('B6 危机合约退出回 PVE 中心', contract && contractBack, { contract, contractBack });

  await page.evaluate(() => { window.PointsUI.open('recharge', 'pve'); window.PointsUI.setTab('shop'); });
  const pvePoints = await page.evaluate(() => ({
    scope: window.PointsUI.currentScope(),
    body: document.querySelector('#points-overlay').textContent
  }));
  report('C2 PVE 点券商城只显示共鸣资源且明确不可直购角色',
    pvePoints.scope === 'pve' && pvePoints.body.includes('PVE 点券兑换') &&
    pvePoints.body.includes('PVE 绿宝石 ×1000') && !pvePoints.body.includes('PVP 绿宝石') &&
    pvePoints.body.includes('PVE 角色只能通过共鸣获取'), { scope: pvePoints.scope });
  await page.evaluate(() => window.PointsUI.close());

  await page.evaluate(() => window.showSkinShop('pve'));
  await page.waitForTimeout(120);
  const pveSkin = await page.evaluate(() => ({
    screen: (document.querySelector('.screen.active') || {}).id || '',
    grid: !!document.getElementById('pve-skin-shop-grid'),
    back: (document.querySelector('#pve-skin-shop-screen .screen-back') || {}).getAttribute ? document.querySelector('#pve-skin-shop-screen .screen-back').getAttribute('onclick') : ''
  }));
  report('D2 PVE 皮肤入口进入独立 PVE 皮肤屏', pveSkin.screen === 'pve-skin-shop-screen' && pveSkin.grid && pveSkin.back.includes('pve-home'), pveSkin);

  report('B7 全程无页面脚本错误', errors.length === 0, errors.slice(0, 3));

  await browser.close();
  console.log('\n========== v33.95 模式拆分专项: ' + pass + '/' + (pass + fail) + ' ==========');
  if (fail) console.log('FAILED: ' + fails.join(', '));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
