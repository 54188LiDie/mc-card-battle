const pw = require('playwright-core');
const { openBattle } = require('./_bench_ui');
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => require('fs').existsSync(p));
(async () => {
  const browser = await pw.chromium.launch({ headless: true, executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 590 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await openBattle(page);
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    document.querySelectorAll('.redeem-overlay, .modal-overlay, #pve-gift-modal, .pve-gift-box, .pve-modal').forEach(el => { el.style.display = 'none'; });
    const g = window.__game.game;
    g.players.forEach((p, i) => {
      p.effects = p.effects || [];
      if (i > 0) {
        p.effects.push({ type: 'demon_mark', duration: 3 }, { type: 'guardian_mark', duration: 2 }, { type: 'burn', duration: 3 }, { type: 'wither', stacks: 3, duration: 3 }, { type: 'poison', duration: 2 }, { type: 'bleed', stacks: 2, duration: 2 });
        p.armor = 8;
        p.shield = 15;
      }
    });
    if (window.__uiRenderChain) window.__uiRenderChain();
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'outputs/_shot_v106_battle.png' });
  const info = await page.evaluate(() => {
    const ss = document.getElementById('self-slot');
    const bl = document.querySelector('#game-screen .battle-left');
    const hsp = document.getElementById('hp-side-panel');
    const fx = hsp ? hsp.querySelectorAll('.hfx') : [];
    const svg = hsp ? hsp.querySelectorAll('.hfx svg.hfi') : [];
    return {
      selfDisplay: ss ? getComputedStyle(ss).display : 'none',
      battleLeftDisplay: bl ? getComputedStyle(bl).display : 'none',
      hspRows: hsp ? hsp.querySelectorAll('.hsp-row').length : 0,
      hspFxCount: fx.length,
      hspSvgCount: svg.length,
      fxTextSample: fx.length ? Array.from(fx).slice(0, 8).map(e => e.textContent) : [],
      icons: fx.length ? Array.from(fx).slice(0, 8).map(e => e.dataset.k) : []
    };
  });
  await page.evaluate(() => { window.showRules(); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'outputs/_shot_v106_rules.png', fullPage: true });
  await page.evaluate(() => { const el = document.getElementById('rules-icon-legend'); if (el) el.scrollIntoView({ block: 'start' }); });
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'outputs/_shot_v106_legend.png' });
  const rules = await page.evaluate(() => ({
    legendItems: document.querySelectorAll('#rules-icon-legend .ril-item').length,
    bad: document.querySelectorAll('#rules-icon-legend .ril-bad').length,
    good: document.querySelectorAll('#rules-icon-legend .ril-good').length,
    svg: document.querySelectorAll('#rules-icon-legend svg.hfi').length,
    text: document.getElementById('rules-screen').innerText.slice(0, 320)
  }));
  console.log(JSON.stringify({ info, rules, errs }, null, 2));
  await browser.close();
})();
