/* 补拍：干净的角色详情 / 图鉴 / 皮肤商店（独立页面，避开抽卡动画残留） */
const fs = require('fs');
const path = require('path');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const OUT = path.resolve(__dirname, '..', '_promo_shots');
(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('PAGEERROR', String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  const shot = async (name, note) => { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); console.log('SHOT', name, note || ''); };
  const clear = async () => { await page.evaluate(() => {
    window.__gosSkipStory = true;
    ['pve-cine','ult-cinematic','pve-modal'].forEach(id=>{var e=document.getElementById(id);if(e)e.remove();});
    document.querySelectorAll('.pve-cine,.ult-cinematic,.cinematic,.dlg-overlay').forEach(e=>{if(e.parentNode)e.parentNode.removeChild(e);});
  }); await page.waitForTimeout(120); };

  // 全新进入 PVE，先清干净
  await page.evaluate(() => { window.__gosSkipStory = true; window.PVE.enter(); });
  await page.waitForTimeout(700);
  await clear();

  // 角色列表
  await page.evaluate(() => window.PVE.tab('char'));
  await page.waitForTimeout(500);
  await shot('06_chars', '角色列表');

  // 角色详情（四格装备）
  await page.evaluate(() => {
    try { var s=window.PVE.state(); var cid=s.roster&&Object.keys(s.roster)[0]; if(cid&&window.PVE.openChar) window.PVE.openChar(cid); } catch(e){}
  });
  await page.waitForTimeout(400);
  await shot('07_char_detail', '角色四格装备');

  // 四格替换面板（20件一页）
  await page.evaluate(() => { try { window.PVE.openEquipPicker && window.PVE.openEquipPicker(window.PVE.state().roster&&Object.keys(window.PVE.state().roster)[0], 'weapon', 0); } catch(e){} });
  await page.waitForTimeout(400);
  await shot('07b_equip_picker', '装备替换面板');

  // 关卡地图
  await clear();
  await page.evaluate(() => window.PVE.tab('stage'));
  await page.waitForTimeout(500);
  await shot('08_stage', '关卡地图');

  // 图鉴
  await clear();
  await page.evaluate(() => window.PVE.tab('dex'));
  await page.waitForTimeout(500);
  await shot('11_dex', '图鉴');

  // 皮肤商店（水墨破阵）
  await clear();
  await page.evaluate(() => { try { window.showScreen('skin-shop-screen'); } catch(e){} });
  await page.waitForTimeout(600);
  await shot('12_skin_shop', '皮肤商店');

  await browser.close();
  console.log('DONE');
})().catch(e => { console.error('FATAL', e); process.exit(1); });
