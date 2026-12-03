// 快速探测：捕获404请求URL + 验证steve.png可加载 + 特效层位置
const path = require('path');
const { chromium } = require(path.join(process.env.NODE_PATH || 'C:/Users/admin/.workbuddy/binaries/node/workspace', 'node_modules', 'playwright-core'));

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe'
  });
  const page = await browser.newPage({ viewport: { width: 900, height: 1600 } });
  const failures = [];
  page.on('response', r => { if (r.status() === 404) failures.push(r.url()); });
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'networkidle' });

  // steve.png 可加载性
  const steveOk = await page.evaluate(() => new Promise(res => {
    const img = new Image();
    img.onload = () => res('OK ' + img.naturalWidth + 'x' + img.naturalHeight);
    img.onerror = () => res('FAIL');
    img.src = 'images/steve.png';
  }));

  // 特效层位置检查：应在board-container内、board-wrapper外
  const layerCheck = await page.evaluate(() => {
    const fx = document.getElementById('effects-layer');
    const ft = document.getElementById('float-text-layer');
    const bc = document.getElementById('board-container');
    const bw = document.getElementById('board-wrapper');
    return {
      fxInContainer: !!fx && fx.parentElement === bc,
      fxNotInWrapper: !!fx && !bw.contains(fx),
      ftInContainer: !!ft && ft.parentElement === bc,
      ftNotInWrapper: !!ft && !bw.contains(ft),
      fxLayered: !!fx && getComputedStyle(fx).position === 'absolute'
    };
  });

  console.log('STEVE_IMG:', steveOk);
  console.log('LAYERS:', JSON.stringify(layerCheck));
  console.log('FAILED_404:', JSON.stringify(failures, null, 1));
  await browser.close();
})();
