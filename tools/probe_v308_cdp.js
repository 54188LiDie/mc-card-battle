// v30.8 探针2：CDP直连已运行的 Electron，测试兑换码输入
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
(async () => {
  const browser = await pw.chromium.connectOverCDP('http://127.0.0.1:9225', { timeout: 15000 });
  const ctx = browser.contexts()[0];
  const pages = ctx.pages();
  const page = pages.find(p => p.url().includes('index.html')) || pages[0];
  console.log('pages:', pages.map(p => p.url().slice(0, 80)));
  await page.waitForTimeout(2000);
  console.log('ws-status:', await page.$eval('#ws-status', el => el.textContent).catch(e => 'ERR'));

  await page.evaluate(() => { window.showRedeemCode(); });
  await page.waitForTimeout(400);
  console.log('overlay:', await page.$eval('#redeem-overlay', el => el.style.display));

  await page.click('#redeem-input');
  await page.waitForTimeout(200);
  console.log('activeElement:', JSON.stringify(await page.evaluate(() => {
    const el = document.activeElement;
    return { tag: el && el.tagName, id: el && el.id };
  })));
  await page.type('#redeem-input', 'ld7891', { delay: 60 });
  const val = await page.$eval('#redeem-input', el => el.value);
  console.log('input value after CDP type:', JSON.stringify(val));

  if (!val) {
    // 键盘事件是否被吞：监听
    const diag = await page.evaluate(() => new Promise((resolve) => {
      const events = [];
      document.addEventListener('keydown', e => events.push('keydown:' + e.key), true);
      document.addEventListener('keypress', e => events.push('keypress:' + e.key), true);
      document.addEventListener('textInput', e => events.push('textInput:' + e.data), true);
      setTimeout(() => resolve(events), 2500);
    }));
    console.log('captured events window (from page-side listener):', JSON.stringify(diag));
    await page.keyboard.press('a');
    await page.waitForTimeout(300);
    console.log('value after keyboard.press a:', JSON.stringify(await page.$eval('#redeem-input', el => el.value)));
  }

  await page.click('#redeem-overlay .mc-btn-green').catch(e => console.log('submit click err', e.message));
  await page.waitForTimeout(1500);
  const toasts = await page.evaluate(() => Array.from(document.querySelectorAll('.toast, [class*="toast"]')).map(t => t.textContent.trim()).filter(Boolean));
  console.log('toasts:', JSON.stringify(toasts));
  console.log('gems:', await page.$eval('#player-gems', el => el.textContent).catch(() => '?'));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(2); });
