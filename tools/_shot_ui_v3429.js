/* 局内 UI 布局基线/优化对比截图：node tools/_shot_ui_v3429.js <tag> [stage] */
const fs = require('fs');
const path = require('path');
const pw = require('playwright-core');
const ROOT = path.join(__dirname, '..');
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const TAG = process.argv[2] || 'before';
const STAGE = process.argv[3] || '1-1';
const VPS = [
  { name: 'landscape_860x420', w: 860, h: 420 },
  { name: 'landscape_1024x640', w: 1024, h: 640 },
  { name: 'portrait_390x844', w: 390, h: 844 }
];
(async () => {
  const browser = await pw.chromium.launch({ headless: true, executablePath: CHROME });
  for (const vp of VPS) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      try { Object.defineProperty(navigator, 'webdriver', { get: () => false, configurable: true }); } catch (e) {}
      window.__gosSkipStory = true;
    });
    await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(700);
    await page.evaluate(() => {
      const sp = document.getElementById('splash-overlay');
      const ld = document.getElementById('loading-screen');
      if (sp) { sp.classList.add('force-hidden'); sp.style.display = 'none'; }
      if (ld) ld.classList.add('hidden');
      window.__uiClean = setInterval(() => {
        const hw = document.querySelector('.health-warning-overlay');
        if (hw) hw.remove();
        const gift = document.querySelector('.pve-gift-box');
        if (gift) { try { window.PVE.closeModal(); } catch (e) {} }
      }, 60);
      window.PVE.resetSave();
      window.PVE.enter();
      window.PVE.closeModal();
    });
    await page.waitForTimeout(200);
    await page.evaluate(() => { window.__game.game = { board: null, players: [], myHand: [], log: [] }; });
    await page.evaluate((st) => window.PVE.startStage(st), STAGE);
    for (let i = 0; i < 60; i++) {
      const ok = await page.evaluate(() => {
        const x = window.__pveBattleInfo && window.__pveBattleInfo();
        return !!(x && x.mode === 'pve' && x.players && x.players.length);
      });
      if (ok) break;
      await page.waitForTimeout(200);
    }
    await page.waitForTimeout(1600);
    if (process.env.WITH_BOSS === '1') {
      await page.evaluate(() => {
        let bar = document.getElementById('gos-boss-bar');
        if (!bar) {
          bar = document.createElement('div');
          bar.id = 'gos-boss-bar';
          bar.className = 'gos-boss-bar bb-magma';
          bar.innerHTML = '<div class="gos-boss-emblem"></div><div class="gos-boss-body"><div class="gos-boss-line"><span class="gos-boss-icon">👑</span><span class="gos-boss-name">测试首领</span><span class="gos-boss-tag">首领</span><span class="gos-boss-num">999 / 999</span></div><div class="gos-boss-track"><i style="width:80%"></i></div></div>';
          document.body.appendChild(bar);
        }
        if (window.__syncBossLayout) window.__syncBossLayout();
      });
      await page.waitForTimeout(600);
    }
    await page.evaluate(() => {
      clearInterval(window.__uiClean);
      const hw = document.querySelector('.health-warning-overlay');
      if (hw) hw.remove();
      const gift = document.querySelector('.pve-gift-box');
      if (gift) try { window.PVE.closeModal(); } catch (e) {}
    });
    const out = path.join(ROOT, '_shots', 'ui_' + TAG + '_' + STAGE.replace('-', '_') + '_' + vp.name + '.png');
    await page.screenshot({ path: out });
    const geo = await page.evaluate(() => {
      const pick = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
      return { board: pick('#game-board'), left: pick('.battle-left'), right: pick('.battle-right'), top: pick('.battle-top'),
        bottom: pick('.battle-bottom'), rotate: pick('#rotate-hint'), dock: pick('.card-info-dock'),
        turnInfo: pick('.turn-info'), endTurn: pick('#end-turn-btn'), boss: pick('#boss-slot'),
        gosBoss: pick('#gos-boss-bar'), hint: pick('#action-hint') };
    });
    console.log(vp.name, JSON.stringify(geo));
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
