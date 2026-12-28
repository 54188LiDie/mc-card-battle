/* 探针：v34.15 特效坐标在不同事件/缩放下是否被夹到左上角 */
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
    const orig = window.FX.minimal;
    const results = [];
    function run(label, d) {
      const calls = [];
      window.FX.minimal = function (o) { calls.push(o); return true; };
      window.playMinimalFx(d);
      window.FX.minimal = orig;
      results.push({ label, vis: window.fxEventInVision(d), calls });
    }
    const g = window.__game.game;
    const me = g.players.find(p => p.id === g.myId) || g.players[0];
    const foe = g.players.find(p => p.id !== g.myId);
    const mp = me.position, fp = foe.position;
    run('normal from/to', { event: 'attack', from: mp, to: fp });
    run('half grid', { event: 'attack', from: { x: 2.5, y: 2.5 }, to: { x: 4.5, y: 4.5 } });
    run('outside from + inside to', { event: 'attack', from: { x: 99, y: 99 }, to: fp });
    run('ids only', { event: 'attack', ownerId: me.id, targetId: foe.id });
    run('xy only', { event: 'attack', x: fp.x, y: fp.y });
    run('no coords', { event: 'global_banner' });

    // 模拟 pan 到左上角外侧
    window.zoomBoard(2.0);
    window.__game.zoomLevel = 2.0;
    window.__game.panX = -260;
    window.__game.panY = -160;
    document.getElementById('board-wrapper').style.transform = 'translate(-260px, -160px) scale(2)';
    const cell = document.querySelector('.board-cell[data-x="2"][data-y="2"]');
    const br = document.getElementById('board-container').getBoundingClientRect();
    const cr = cell.getBoundingClientRect();
    const raw = { x: cr.left - br.left + cr.width / 2, y: cr.top - br.top + cr.height / 2 };
    const clamped = window.fxClampBoardPoint(raw);
    run('pan-left-top raw', { event: 'attack', from: raw, to: { x: raw.x + 40, y: raw.y + 40 } });
    return { me: mp, foe: fp, raw, clamped, results };
  });
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})();
