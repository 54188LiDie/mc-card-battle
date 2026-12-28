const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const chromePath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
].find(p => fs.existsSync(p));
(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelectorAll('.splash-overlay').forEach(el => el.style.display = 'none'));
  const out = await page.evaluate(() => {
    window.showScreen('game-screen');
    document.getElementById('weather-banner').style.display = 'flex';
    window.__getState().game = { players: [], dayNight: { id: 'morning' } };
    const el = document.getElementById('daynight-indicator');
    const res = {};
    for (const id of Object.keys(window.TIME_CLOCK_PHASES)) {
      window.__getState().game.dayNight = { id };
      window.__renderDayNightIndicator(true);
      const dots = [...el.querySelectorAll('.dn-dot')];
      const active = dots.findIndex(d => d.classList.contains('active'));
      res[id] = { src: el.querySelector('.dn-phase-img').getAttribute('src'), active, text: el.textContent.trim(), dots: dots.length };
    }
    const r = el.getBoundingClientRect();
    const self = document.getElementById('self-slot').getBoundingClientRect();
    return { phases: res, rect: r.toJSON(), self: self.toJSON(), cs: getComputedStyle(el).borderRadius };
  });
  console.log(JSON.stringify(out, null, 2));
  console.log('errors', errs);
  await browser.close();
})();
