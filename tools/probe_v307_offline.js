// 快速探针：8899 静态页（无ws参数）在 v30.7 自动联机回退后能否正常进入离线流程
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';
(async () => {
  const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await (await browser.newContext({ viewport: { width: 430, height: 932 } })).newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push('[console]' + m.text().slice(0, 150)); });
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'load', timeout: 15000 });
  await page.evaluate(() => {
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex', 'golem_golden', 'evoker', 'piglin_priest', 'blood_abyss', 'a_camp', 'wither', 'entity303']));
    localStorage.setItem('mc_nickname', '探针');
  });
  await page.reload({ waitUntil: 'load' });
  for (let t = 0; t < 8; t++) {
    await page.waitForTimeout(1000);
    const st = await page.evaluate(() => ({
      ws: (document.getElementById('ws-status') || {}).textContent,
      loadingVisible: (function () {
        const ls = document.getElementById('loading-screen');
        return ls ? (ls.style.display !== 'none' && !ls.classList.contains('hidden')) : 'n/a';
      })(),
      overlays: Array.from(document.querySelectorAll('.modal-overlay-v2, .loading-overlay')).length
    })).catch(e => ({ err: String(e) }));
    console.log('t=' + (t + 1) + 's', JSON.stringify(st));
  }
  // 尝试走选人流程
  await page.evaluate(() => { window.showModeSelect(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMode('village', null); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(400);
  const cards = await page.evaluate(() => Array.from(document.querySelectorAll('.character-card')).map(c => c.getAttribute('data-char-id')).slice(0, 12));
  console.log('char cards:', JSON.stringify(cards));
  console.log('errs:', errs.slice(0, 6).join(' || ') || '(none)');
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(2); });
