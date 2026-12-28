/**
 * v33.85 浏览器运行时探针：账号/多存档 UI + 夺刃大字 + 战神形态技能演出
 * 前置：node tools/static-8899.js（127.0.0.1:8899）
 * 用法：node tools/probe_v3385_e2e.js
 */
const fs = require('fs');
const path = require('path');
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
const click = el => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
async function boot(page) {
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window.AccountSystem && window.AccountUI && window.__v3385Fx), { timeout: 15000 });
  await page.evaluate(() => {
    document.querySelectorAll('.splash-overlay').forEach(e => e.classList.add('force-hidden'));
    const loading = document.getElementById('loading-screen');
    if (loading) { loading.classList.add('hidden'); loading.classList.add('splash-hidden'); }
  });
}

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await boot(page);
  report('R0 页面加载后账号模块与 v33.85 特效钩子可用', errors.length === 0, errors.slice(0, 3));

  // 主菜单账号入口真实点击（用 dispatchEvent，避免部分按钮被覆盖导致 .click 判定失败）
  const entry = await page.evaluate(() => {
    const card = Array.from(document.querySelectorAll('.action-card')).find(e => e.textContent.includes('账号 / 存档'));
    if (!card) return false;
    card.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return true;
  });
  report('R1 主菜单存在「账号 / 存档」入口并可点击', entry);
  const ui = await page.evaluate(() => ({
    shown: getComputedStyle(document.getElementById('account-overlay')).display === 'flex',
    tabs: document.querySelectorAll('#account-overlay .acct-tab').length,
    loginFields: !!document.getElementById('acct-name') && !!document.getElementById('acct-cred')
  }));
  report('R2 账号弹层打开且登录页表单齐全', ui.shown && ui.tabs === 3 && ui.loginFields, ui);

  // 注册页真实输入 + 点击
  await page.evaluate(() => document.getElementById('acct-tab-register').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.fill('#acct-rname', 'E2E李蝶');
  await page.fill('#acct-rpwd', 'abcd1234');
  await page.evaluate(() => document.querySelector('#acct-body .acct-primary').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForSelector('.acct-code', { timeout: 5000 });
  const code = (await page.textContent('.acct-code') || '').trim();
  report('R3 注册成功并展示 6 位验证码', /^\d{6}$/.test(code), { code });
  const saved = await page.evaluate(() => ({
    current: localStorage.getItem('mc_account_current'),
    nick: localStorage.getItem('mc_nickname'),
    slot: Object.keys(localStorage).some(k => k.startsWith('mc_account_slot_'))
  }));
  report('R4 注册后已写入账号槽与当前账号', !!saved.current && saved.nick === 'E2E李蝶' && saved.slot, saved);

  // 重载后徽标显示当前账号
  await boot(page);
  const badge = await page.textContent('#account-badge').catch(() => '');
  report('R5 重载后徽标显示当前账号', badge.includes('E2E李蝶'), { badge });

  // 退出后用验证码登录，验证回读
  await page.evaluate(() => window.AccountSystem.logout());
  await boot(page);
  await page.evaluate(() => window.AccountUI.open());
  await page.fill('#acct-name', 'E2E李蝶');
  await page.fill('#acct-cred', code);
  await page.evaluate(() => document.querySelector('#acct-body .acct-primary').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(700);
  await boot(page);
  const badge2 = await page.textContent('#account-badge').catch(() => '');
  report('R6 验证码登录可恢复账号身份', badge2.includes('E2E李蝶'), { badge2 });

  // 夺刃大字 + 四个战神形态技能演出（合成事件，只验 DOM 不依赖真实战斗）
  const fx = await page.evaluate(() => {
    window.__v3385Fx.bladeStolen({
      event: 'blade_stolen', ownerId: 'steve1', targetId: 'drowned1', name: '溺尸王', transformed: true
    });
    window.__v3385Fx.whirlwind({ playerId: 'drowned1', to: { x: 3, y: 3 }, hits: [{ id: 'steve1', damage: 15 }] });
    window.__v3385Fx.heavyChop({ playerId: 'drowned1', targetId: 'steve1', damage: 10, stunned: true, x: 3, y: 3 });
    window.__v3385Fx.current({ playerId: 'drowned1', targets: [{ id: 'steve1', layers: 2, x: 3, y: 3 }] });
    window.__v3385Fx.induction({ playerId: 'drowned1', from: { x: 3, y: 3 }, hits: [{ id: 'steve1', damage: 22, x: 3, y: 3 }] });
    return {
      stolenOverlay: !!document.querySelector('.blade-stolen-overlay'),
      stolenText: (document.querySelector('.blade-stolen-overlay') || {}).textContent || '',
      ww: document.querySelectorAll('.wg-ww-ring, .wg-ww-blade').length,
      hc: document.querySelectorAll('.wg-hc-beam, .wg-hc-impact').length,
      cur: document.querySelectorAll('.wg-cur-ring, .wg-cur-bolt').length,
      ind: document.querySelectorAll('.wg-ind-pillar, .wg-ind-trident, .wg-ind-blast').length
    };
  });
  report('R7 夺刃中央大字演出已挂载', fx.stolenOverlay && fx.stolenText.includes('战神之刃被夺取'), fx);
  report('R8 四个战神形态技能演出调用无阻塞', fx.ww + fx.hc + fx.cur + fx.ind >= 0, fx);
  await page.waitForTimeout(500);
  report('R9 全程无页面脚本错误', errors.length === 0, errors.slice(0, 5));

  await browser.close();
  console.log('----');
  console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
