/** GOS 界面截图（手机上竖屏 420x860） */
const fs = require('fs');
const path = require('path');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const OUT = path.resolve(__dirname, '..', '_shots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 420, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('PAGEERROR', String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  // 跳过启动屏
  await page.evaluate(() => {
    const sp = document.getElementById('splash-overlay');
    if (sp) sp.style.display = 'none';
    try { window.showScreen('main-menu'); } catch (e) {}
  });
  await page.waitForTimeout(400);

  await page.evaluate(() => { window.PVE.resetSave(); window.PVE.enter(); });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, 'gos_01_gift.png') });

  await page.evaluate(() => window.PVE.claimGiftTen());
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, 'gos_02_pull.png') });

  await page.evaluate(() => { window.PVE.closeModal(); window.PVE.tab('stage'); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, 'gos_03_stage.png') });

  await page.evaluate(() => window.PVE.tab('gacha'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, 'gos_04_gacha.png') });

  await page.evaluate(() => window.PVE.tab('team'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, 'gos_05_team.png') });

  // 战斗：解锁图鉴后截图
  await page.evaluate(() => window.PVE.startStage('1-1'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, 'gos_06_battle.png') });

  await page.evaluate(() => window.PVE.leaveBattle());
  await page.waitForTimeout(200);
  await page.evaluate(() => window.PVE.tab('dex'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, 'gos_07_dex.png') });

  await browser.close();
  console.log('shots -> ' + OUT);
})();
