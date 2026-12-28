/* 宣传片现场实机拍摄：playwright 驱动 Chrome，实操游戏截取真实画面
 * 输出：_promo_shots/*.png（横屏 4:3 画布 1024x768，游戏自适应铺满）
 */
const fs = require('fs');
const path = require('path');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const OUT = path.resolve(__dirname, '..', '_promo_shots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('PAGEERROR', String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  // 清理所有过场遮罩（抽卡动画/剧情 CG/对话/弹窗）
  const clearOverlays = async () => {
    await page.evaluate(() => {
      window.__gosSkipStory = true;
      ['pve-cine', 'ult-cinematic', 'story-dialogue', 'pve-modal'].forEach(function (id) {
        var el = document.getElementById(id); if (el) el.remove();
      });
      document.querySelectorAll('.pve-cine,.ult-cinematic,.story-dialogue,.dlg-overlay,.cinematic').forEach(function (el) {
        if (el.parentNode) el.parentNode.removeChild(el);
      });
    });
    await page.waitForTimeout(150);
  };
  const shot = async (name, note) => {
    await clearOverlays();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, name + '.png') });
    console.log('SHOT', name, note || '');
  };

  // ---------- 1. 主菜单 ----------
  await page.evaluate(() => {
    const sp = document.getElementById('splash-overlay'); if (sp) sp.style.display = 'none';
    try { window.showScreen('main-menu'); } catch (e) {}
  });
  await page.waitForTimeout(600);
  await shot('01_mainmenu', '主菜单');

  // ---------- 2. 模式选择 ----------
  await page.evaluate(() => { try { window.showScreen('playmode-select'); } catch (e) {} });
  await page.waitForTimeout(500);
  await shot('02_mode', '模式选择');

  // ---------- 3. PVE 主页 ----------
  await page.evaluate(() => { window.__gosSkipStory = true; window.PVE.enter(); });
  await page.waitForTimeout(800);
  await shot('03_pve_home', 'PVE主页');

  // ---------- 4. 抽卡界面 ----------
  await page.evaluate(() => { window.PVE.tab('gacha'); });
  await page.waitForTimeout(500);
  await shot('04_gacha', '抽卡界面');

  // ---------- 5. 十连抽卡动画（截取其中的高光帧作为宣传动画素材）----------
  await page.evaluate(() => { window.__gosSkipStory = false; try { window.PVE.claimGiftTen(); } catch (e) {} });
  await page.waitForTimeout(1600);
  await page.screenshot({ path: path.join(OUT, '05_pull_cine.png') });
  console.log('SHOT 05_pull_cine 抽卡动画高光');

  // ---------- 6. 角色列表 ----------
  await clearOverlays();
  await page.evaluate(() => { window.PVE.tab('char'); });
  await page.waitForTimeout(500);
  await shot('06_chars', '角色列表');

  // ---------- 7. 角色详情（四格装备栏 v34.07）----------
  await page.evaluate(() => {
    try {
      var s = window.PVE.state(); var cid = s.roster && Object.keys(s.roster)[0];
      if (cid && window.PVE.openChar) window.PVE.openChar(cid);
    } catch (e) {}
  });
  await page.waitForTimeout(400);
  await shot('07_char_detail', '角色详情四格装备');

  // ---------- 8. 关卡地图 ----------
  await clearOverlays();
  await page.evaluate(() => { window.PVE.tab('stage'); });
  await page.waitForTimeout(500);
  await shot('08_stage', '关卡地图');

  // ---------- 9. 战斗画面（跳过剧情CG）----------
  await page.evaluate(() => { window.__gosSkipStory = true; });
  await page.evaluate(() => { try { window.PVE.startStage('1-1'); } catch (e) {} });
  await page.waitForTimeout(1500);
  await clearOverlays();
  // 确认棋盘已渲染
  await page.waitForTimeout(600);
  await shot('09_battle', 'PVE战斗棋盘');

  // ---------- 10. 战斗交互：普攻/技能 ----------
  await page.evaluate(() => {
    try {
      var st = window.PVE.state();
      // 尝试自动结束回合推进战斗
      if (window.PVE.endTurn) window.PVE.endTurn();
    } catch (e) {}
  });
  await page.waitForTimeout(700);
  await shot('10_battle_action', '战斗行动');

  // ---------- 11. 图鉴 ----------
  await page.evaluate(() => { try { window.PVE.leaveBattle(); } catch (e) {} window.PVE.tab('dex'); });
  await page.waitForTimeout(500);
  await shot('11_dex', '图鉴');

  await browser.close();
  console.log('DONE -> ' + OUT);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
