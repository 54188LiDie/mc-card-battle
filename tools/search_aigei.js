// 搜索爱给网特效视频素材：抓取结果标题+链接，供后续核对积分价格
const path = require('path');
const { chromium } = require(path.join(process.env.NODE_PATH || 'C:/Users/admin/.workbuddy/binaries/node/workspace', 'node_modules', 'playwright-core'));

const KEYWORDS = process.argv[2] || '刀光特效';

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe'
  });
  const ctx = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36',
    viewport: { width: 1440, height: 900 }
  });
  const page = await ctx.newPage();
  const out = [];
  try {
    const url = 'https://www.aigei.com/s?q=' + encodeURIComponent(KEYWORDS) + '&type=video';
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(4000);
    // 滚动触发懒加载
    for (let i = 0; i < 4; i++) {
      await page.mouse.wheel(0, 800);
      await page.waitForTimeout(1200);
    }
    const hrefDump = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('a[href]').forEach(a => {
        const h = a.getAttribute('href') || '';
        if (h.length > 5 && !/javascript|#|^\/(s|help|about|login)/.test(h)) out.push(h.slice(0, 100));
      });
      return Array.from(new Set(out)).slice(0, 40);
    });
    console.log('HREFS:', JSON.stringify(hrefDump, null, 1));
    // 通用抓取：所有含/view/链接的卡片
    const items = await page.evaluate(() => {
      const seen = new Set();
      const res = [];
      document.querySelectorAll('a[href]').forEach(a => {
        const href = a.href || '';
        if (!/aigei\.com\/(view|detail|s)\//.test(href) && !/\/view\//.test(href)) return;
        const key = href.split('?')[0];
        if (seen.has(key)) return;
        seen.add(key);
        const card = a.closest('li, article, div') || a;
        const text = (card.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 90);
        res.push({ href: key, text });
      });
      return res.slice(0, 14);
    });
    console.log('KEYWORD:', KEYWORDS);
    items.forEach((it, i) => console.log((i + 1) + '. ' + it.text + ' >> ' + it.href));
    if (!items.length) {
      const sample = await page.evaluate(() => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          if (node.textContent.includes('刀光')) {
            let el = node.parentElement;
            for (let i = 0; i < 6 && el.parentElement; i++) el = el.parentElement;
            return el.outerHTML.slice(0, 3000);
          }
        }
        return 'NOT_FOUND';
      });
      console.log('STRUCT_SAMPLE:', sample);
    }
    if (!items.length) {
      const bodyText = await page.evaluate(() => document.body.innerText.slice(0, 500));
      console.log('NO_ITEMS_BODY:', bodyText.replace(/\n+/g, ' | '));
    }
  } catch (e) {
    console.log('ERROR:', e.message);
  }
  await browser.close();
})();
