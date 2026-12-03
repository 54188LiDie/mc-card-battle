/** 截取 GOS 关卡战斗（PVP 棋盘）画面 */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const OUT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/_shots';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 430 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  await page.evaluate(() => {
    window.PVE.resetSave();
    const s = window.PVE.state();
    // 上四人队，方便看小队站位
    ['handsome'].forEach(() => {});
    window.PVE.save();
    window.PVE.enter();
    window.PVE.closeModal();
  });
  await page.waitForTimeout(400);

  await page.evaluate(() => window.PVE.startStage('1-1'));
  await page.waitForTimeout(3200);
  await page.screenshot({ path: OUT + '/gosb_01_start.png' });

  // 结束回合，让 AI/怪物动起来
  await page.evaluate(() => { const b = document.getElementById('end-turn-btn'); if (b) b.click(); });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: OUT + '/gosb_02_turn2.png' });

  await page.waitForTimeout(6000);
  await page.screenshot({ path: OUT + '/gosb_03_turn3.png' });

  await browser.close();
  console.log('shots done');
})();
