// 探针：匹配等待时 game-loading-overlay 的真实遮挡状态
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';
const BASE = 'http://127.0.0.1:8899/index.html';

(async () => {
  const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await (await browser.newContext({ viewport: { width: 430, height: 932 } })).newPage();
  page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 150)));
  await page.goto(BASE, { waitUntil: 'load', timeout: 15000 });
  await page.evaluate(() => {
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex']));
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(1600);

  await page.evaluate(() => { window.showModeSelect(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(250);
  await page.click('#opponent-modal .primary-btn');
  await page.waitForTimeout(700);

  const probe = await page.evaluate(() => {
    const ov = document.getElementById('game-loading-overlay');
    const btn = document.querySelector('#matching .mc-btn-red');
    const r = btn ? btn.getBoundingClientRect() : null;
    let topEl = null, topDesc = '';
    if (r) {
      topEl = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      topDesc = topEl ? (topEl.tagName + '#' + (topEl.id || '') + '.' + (topEl.className || '')) : 'null';
    }
    return {
      ovExists: !!ov,
      ovDisplay: ov ? ov.style.display : 'n/a',
      btnRect: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
      topElementAtBtn: topDesc,
      activeScreen: (document.querySelector('.screen.active') || {}).id
    };
  });
  console.log('PROBE:', JSON.stringify(probe, null, 2));
  await browser.close();
})().catch(e => { console.error('ERR', e); process.exit(2); });
