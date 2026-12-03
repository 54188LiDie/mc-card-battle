// v30.8 探针：PC客户端（Electron同路径 ?ws=127.0.0.1）兑换码输入+提交全流程
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';
const PORT = process.argv[2] || '3460';
(async () => {
  const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const page = await (await browser.newContext({ viewport: { width: 480, height: 820 } })).newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push('[console]' + m.text().slice(0, 120)); });
  await page.goto('http://127.0.0.1:' + PORT + '/index.html?ws=127.0.0.1:' + PORT + '&hostpc=1', { waitUntil: 'load', timeout: 15000 });
  await page.evaluate(() => {
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex']));
    localStorage.setItem('mc_nickname', 'PC测试');
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const ws = await page.$eval('#ws-status', el => el.textContent);
  console.log('ws-status:', ws);

  // 打开兑换码
  await page.evaluate(() => { window.showRedeemCode(); });
  await page.waitForTimeout(400);
  const vis = await page.$eval('#redeem-overlay', el => el.style.display);
  console.log('overlay display:', vis);

  // 尝试键盘输入
  await page.click('#redeem-input');
  await page.type('#redeem-input', 'ld7891', { delay: 40 });
  const val = await page.$eval('#redeem-input', el => el.value);
  console.log('input value after type:', JSON.stringify(val));

  // 提交
  const msgs = [];
  page.on('websocket', w => {
    w.on('framereceived', f => {
      try { const d = JSON.parse(f.payload); if (d.type && d.type.includes('redeem')) msgs.push(JSON.stringify(d.data || {}).slice(0, 120)); } catch (e) {}
    });
  });
  await page.click('#redeem-overlay .mc-btn-green');
  await page.waitForTimeout(1500);
  console.log('redeem ws msgs:', JSON.stringify(msgs));
  const toasts = await page.evaluate(() => Array.from(document.querySelectorAll('.toast, [class*="toast"]')).map(t => t.textContent.trim()).filter(Boolean));
  console.log('toasts:', JSON.stringify(toasts));
  const gems = await page.$eval('#player-gems', el => el.textContent);
  console.log('gems display:', gems);
  console.log('errs:', errs.slice(0, 4).join(' || ') || '(none)');
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(2); });
