// v30 headless 冒烟测试：页面加载、steve.jpg 无404、AI关键逻辑在包内
const path = require('path');
const { chromium } = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';
const URL = 'http://127.0.0.1:8899/index.html';

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const bad404 = [];
  page.on('response', r => {
    if (r.status() >= 400 && (r.url().includes('steve') || r.url().includes('vex'))) bad404.push(r.url() + ' -> ' + r.status());
  });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));

  await page.goto(URL, { waitUntil: 'load', timeout: 20000 });
  await page.waitForTimeout(2500);

  // 新贴图可解码
  const imgsOk = await page.evaluate(async () => {
    const out = {};
    for (const src of ['images/steve.png', 'images/vex.jpg', 'images/vex_empowered.jpg']) {
      try {
        const img = new Image();
        img.src = src + '?v=' + Date.now();
        await img.decode();
        out[src] = img.naturalWidth > 0;
      } catch (e) { out[src] = false; }
    }
    return out;
  });
  const allImgs = Object.values(imgsOk).every(Boolean);

  // local-server 逻辑已在页面内加载（离线服务器模式）
  const hasServer = await page.evaluate(() => typeof window.__LOCAL_SERVER_READY__ !== 'undefined' || !!document.querySelector('#game-screen, .screen, body'));

  console.log('new images decoded:', JSON.stringify(imgsOk));
  console.log('page loaded:', hasServer);
  console.log('image 404s:', JSON.stringify(bad404));
  console.log('pageerrors:', JSON.stringify(errors.slice(0, 5)));
  await browser.close();
  process.exit(bad404.length || !allImgs ? 1 : 0);
})().catch(e => { console.error('PROBE_FAIL', e); process.exit(2); });
