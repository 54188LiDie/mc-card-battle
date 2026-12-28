'use strict';
const pw = require('playwright-core');
const path = require('path');
const os = require('os');
const CHROME = path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe');
(async () => {
  const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 480 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { window.__gosSkipStory = true; window.PVE.resetSave(); window.PVE.enter(); window.PVE.closeModal(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.__game.game = { board: null, players: [], myHand: [], log: [] }; });
  await page.evaluate(() => window.PVE.startStage('1-1'));
  for (let i = 0; i < 60; i++) {
    const ok = await page.evaluate(() => { const x = window.__pveBattleInfo && window.__pveBattleInfo(); return !!(x && x.mode === 'pve' && x.players && x.players.length); });
    if (ok) break;
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(700);
  const info = await page.evaluate(() => {
    const g = window.__game.game;
    const me = g.players.find(p => p.id === g.myId);
    return {
      myId: g.myId,
      dayNight: g.dayNight,
      visionRadius: window.myVisionRadius(),
      me: me ? { id: me.id, pos: me.position, fogHidden: me.fogHidden } : null,
      players: g.players.map(p => ({
        id: p.id, team: p.team, pos: p.position, fogHidden: p.fogHidden,
        dist: (me && me.position && p.position) ? Math.abs(p.position.x - me.position.x) + Math.abs(p.position.y - me.position.y) : null,
        inVision: window.isPlayerInMyVision(p),
        pieceCls: (document.getElementById('piece-' + p.id) || {}).className,
        panelCls: (document.getElementById('panel-' + p.id) || {}).className
      }))
    };
  });
  console.log(JSON.stringify(info, null, 2));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
