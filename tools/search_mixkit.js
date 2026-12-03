// playwright渲染搜索Mixkit，抓预览mp4直链
const path = require('path');
const { chromium } = require(path.join(process.env.NODE_PATH || 'C:/Users/admin/.workbuddy/binaries/node/workspace', 'node_modules', 'playwright-core'));

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe'
  });
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/154.0.0.0', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  for (const q of process.argv.slice(2)) {
    try {
      await page.goto('https://mixkit.co/free-stock-video/?q=' + encodeURIComponent(q), { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(3500);
      for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 900); await page.waitForTimeout(800); }
      const items = await page.evaluate(() => {
        const out = [];
        document.querySelectorAll('video source, video').forEach(v => {
          const src = v.src || (v.querySelector('source') && v.querySelector('source').src) || '';
          if (src && src.includes('.mp4')) out.push(src);
        });
        const titles = [];
        document.querySelectorAll('a[href*="/free-stock-video/"]').forEach(a => {
          const t = (a.getAttribute('title') || a.textContent || '').trim();
          const h = a.href;
          if (t && t.length > 6 && h.includes('/free-stock-video/') && !h.includes('?q=')) titles.push(t + ' :: ' + h);
        });
        return { vids: Array.from(new Set(out)).slice(0, 10), titles: Array.from(new Set(titles)).slice(0, 10) };
      });
      console.log('=== Q:', q);
      items.vids.forEach(v => console.log(' V:', v));
      items.titles.forEach(t => console.log(' T:', t));
    } catch (e) {
      console.log('=== Q:', q, 'ERR', e.message);
    }
  }
  await browser.close();
})();
