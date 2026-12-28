/* 探针：v34.15 特效坐标现场诊断 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pw;
try { pw = require('playwright-core'); } catch (e) { pw = require(path.join(ROOT, 'node_modules', 'playwright-core')); }
const CHROME = [
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(p => p && fs.existsSync(p));

(async () => {
  const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 480 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('PAGEERROR', String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    document.querySelectorAll('.splash-overlay, #loading-screen, .game-loading-overlay, .battle-preload-overlay')
      .forEach(e => { if (e) e.style.display = 'none'; });
    window.__gosSkipStory = true; window.PVE.resetSave(); window.PVE.enter(); window.PVE.closeModal();
  });
  await page.evaluate(() => { window.__game.game = { board: null, players: [], myHand: [], log: [] }; });
  await page.evaluate(() => window.PVE.startStage('1-1'));
  for (let i = 0; i < 60; i++) {
    const ok = await page.evaluate(() => {
      const x = window.__pveBattleInfo && window.__pveBattleInfo();
      return !!(x && x.mode === 'pve' && x.players && x.players.length);
    });
    if (ok) break;
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(700);
  const out = await page.evaluate(() => {
    const bc = document.getElementById('board-container');
    const eff = document.getElementById('effects-layer');
    const br = bc.getBoundingClientRect();
    const er = eff.getBoundingClientRect();
    const orig = window.FX.minimal;
    const calls = [];
    window.FX.minimal = function (o) { calls.push(o); return orig(o); };
    const g = window.__game.game;
    const me = g.players.find(p => p.id === g.myId) || g.players[0];
    const foe = g.players.find(p => p.id !== g.myId);
    const probe = { event: 'attack', from: { x: 2, y: 2 }, to: { x: 4, y: 4 } };
    window.playMinimalFx(probe);
    const c22 = window.__fxLayout.cellCenter(2, 2);
    const c44 = window.__fxLayout.cellCenter(4, 4);
    const clamp = window.fxClampBoardPoint({ x: 2, y: 2 });
    const unitPos = foe ? foe.position : null;
    window.zoomBoard(1.6);
    const zCalls = [];
    window.FX.minimal = function (o) { zCalls.push(o); return orig(o); };
    window.playMinimalFx(probe);
    const cz22 = window.__fxLayout.cellCenter(2, 2);
    const cz44 = window.__fxLayout.cellCenter(4, 4);
    return {
      zoomed: { calls: zCalls, cz22, cz44, fxz: getComputedStyle(bc).getPropertyValue("--fxz") },
      bc: { clientWidth: bc.clientWidth, clientHeight: bc.clientHeight, rect: { l: br.left, t: br.top, w: br.width, h: br.height } },
      eff: { l: er.left, t: er.top, w: er.width, h: er.height },
      zoom: window.__fxLayout.zoom(),
      me: me && { id: me.id, pos: me.position }, foe: foe && { id: foe.id, pos: foe.position },
      dayNight: g.dayNight, visionRadius: window.myVisionRadius && window.myVisionRadius(),
      visFrom: window.fxPosInVision(probe.from), visTo: window.fxPosInVision(probe.to),
      visEvent: window.fxEventInVision(probe),
      c22, c44, clamp, calls
    };
  });
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})();
