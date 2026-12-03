// v33.10 效果截图：游戏内嵌第八章 CG（幕一 / 幕五）+ 经验条加载
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require(path.join(ROOT, 'node_modules', 'playwright-core')); }
const CHROME = [
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'
].find(p => p && fs.existsSync(p));

(async () => {
  const out = path.join(ROOT, 'outputs', 'v33.10');
  if (!fs.existsSync(out)) fs.mkdirSync(out, { recursive: true });
  const browser = await playwright.chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto('http://127.0.0.1:8899/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.StoryCG && !!window.BattleLoading, { timeout: 15000 });

  await page.evaluate(() => window.StoryCG.play({ act: 1, intro: false }));
  await page.waitForTimeout(3300);
  await page.screenshot({ path: path.join(out, '村民王国CG-幕一.png') });
  await page.evaluate(() => window.StoryCG.cancel());

  await page.evaluate(() => window.StoryCG.play({ act: 5, intro: false }));
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(out, '村民王国CG-幕五.png') });
  await page.evaluate(() => window.StoryCG.cancel());

  await page.evaluate(() => window.BattleLoading.show('正在加载战场...'));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(out, '经验条加载动画.png') });

  await browser.close();
  console.log('screenshots saved to outputs/v33.10/');
})().catch(e => { console.error(e); process.exit(1); });
