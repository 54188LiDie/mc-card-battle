// 探针：抓开局阶段的页面错误
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  const cand = [
    'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core',
    'C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core'
  ];
  for (const c of cand) { try { playwright = require(c); break; } catch (e2) {} }
  if (!playwright) { console.error('playwright-core not found'); process.exit(1); }
}
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const BASE = 'http://127.0.0.1:8899';

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + String(e).slice(0, 300)));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text().slice(0, 300)); });

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['steve', 'sha', 'alex'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(() => { document.body.click(); });
  await page.waitForTimeout(400);

  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(150);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.startGame(true); });
  await page.waitForTimeout(4000);

  const state = await page.evaluate(() => {
    const L = window.LocalGameServer;
    const rooms = [];
    try { L._lobby.rooms.forEach(r => rooms.push({ mode: r.state && r.state.mode, started: !!(r.state && r.state.started), n: r.players ? r.players.length : -1 })); } catch (e) { rooms.push({ err: String(e) }); }
    return {
      hasLS: !!L,
      screen: (document.querySelector('.screen:not(.hidden)') || {}).id || 'none',
      rooms
    };
  });
  console.log('STATE:', JSON.stringify(state));
  console.log('ERRORS (' + errs.length + '):');
  errs.slice(0, 12).forEach(e => console.log('  ' + e));
  await browser.close();
})();
