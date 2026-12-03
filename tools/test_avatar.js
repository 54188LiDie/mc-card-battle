// 聚焦排查：史蒂夫头像 computed style
const { chromium } = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage({ viewport: { width: 412, height: 892 } });
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('开始游戏')).click(); });
  await page.waitForTimeout(600);
  await page.evaluate(() => { Array.from(document.querySelectorAll('.select-card')).filter(e => e.offsetParent).find(b => b.textContent.includes('史蒂夫') || b.textContent.includes('1v1'))?.click(); });
  // 进 1v1 → 地图 → 角色（简单路径），主要目的是看选人卡片头像
  await page.waitForTimeout(600);
  const info = await page.evaluate(async () => {
    // 直接查当前可见的 character-avatar
    const av = Array.from(document.querySelectorAll('.character-avatar')).filter(e => e.offsetParent);
    if (!av.length) return { avatars: 0 };
    const first = av[0];
    const cs = getComputedStyle(first);
    // 探测图片能否加载
    const imgTest = await new Promise(res => {
      const i = new Image();
      i.onload = () => res('load ok ' + i.naturalWidth + 'x' + i.naturalHeight);
      i.onerror = (e) => res('load FAIL');
      i.src = 'images/steve.jpg';
    });
    return {
      avatars: av.length,
      firstClass: first.className,
      bgImage: cs.backgroundImage.slice(0, 80),
      bgSize: cs.backgroundSize,
      inlineStyle: first.getAttribute('style'),
      parentCls: first.parentElement.className,
      imgTest
    };
  });
  console.log(JSON.stringify(info, null, 1));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
