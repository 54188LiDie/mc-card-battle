// v32.58 截图：GOS 顶栏兑换入口 / 兑换弹窗 / 兑换成功 / 战斗选目标高亮
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const OUT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/_shots';

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 480 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);

  await page.evaluate(() => {
    const sp = document.getElementById('splash-overlay');
    if (sp) sp.style.display = 'none';
    window.PVE.resetSave();
    window.PVE.enter();
    window.PVE.closeModal();
  });
  await page.waitForTimeout(600);
  await page.evaluate(() => window.PVE.closeModal());
  await page.waitForTimeout(200);
  await page.screenshot({ path: OUT + '/gos_r1_header.png' });

  await page.evaluate(() => window.PVE.openRedeem());
  await page.waitForTimeout(350);
  await page.evaluate(() => { const i = document.getElementById('pve-redeem-input'); if (i) i.value = 'GOS群星璀璨'; });
  await page.waitForTimeout(150);
  await page.screenshot({ path: OUT + '/gos_r2_input.png' });

  await page.evaluate(() => window.PVE.doRedeem());
  await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + '/gos_r3_success.png' });

  // 战斗选目标
  await page.evaluate(() => { window.PVE.closeModal(); window.PVE.startStage('1-1'); });
  await page.waitForTimeout(9000);
  const info = await page.evaluate(() => {
    const g = window.__game && window.__game.game;
    if (!g || g.mode !== 'pve') return { ready: false };
    if (g.currentPlayerId !== g.myId) return { ready: false, waiting: true };
    const me = g.players.find(p => p.id === g.myId);
    const foes = g.players.filter(p => p.team !== me.team && p.alive);
    // 把最近的一只怪挪到相邻，方便截「可选目标」高亮
    if (foes[0]) foes[0].position = { x: Math.min(7, me.position.x + 1), y: me.position.y };
    if (typeof window.setActionMode === 'function') window.setActionMode('attack');
    return { ready: true, foes: foes.length };
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: OUT + '/gos_r4_attack_hl.png' });
  console.log('info=' + JSON.stringify(info));
  await browser.close();
})();
