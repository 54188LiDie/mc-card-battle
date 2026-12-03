/** 截取 v32.98 每日任务弹窗（PVE / PVP 两个 tab） */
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
  const ctx = await browser.newContext({ viewport: { width: 900, height: 640 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const sp = document.querySelector('.splash-overlay'); if (sp) sp.style.display = 'none';
    window.__gosSkipStory = true;
    // 造些进度与勋章，便于看到完整 UI 状态
    if (window.DailyQuest) {
      window.DailyQuest.resetSave();
      ['pve_battle','pve_win','pve_skill'].forEach(e => window.DailyQuest.report(e, 20));
      ['pvp_battle','pvp_win','pvp_kill'].forEach(e => window.DailyQuest.report(e, 20));
      window.DailyQuest._test._grantMedals(6);
    }
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => { if (window.DailyQuestUI) window.DailyQuestUI.open('pve'); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/v3298_daily_pve.png' });
  await page.evaluate(() => { if (window.DailyQuestUI) window.DailyQuestUI.switchTab('pvp'); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/v3298_daily_pvp.png' });
  await browser.close();
  console.log('daily shots saved');
})();
