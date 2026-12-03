// 布局诊断：手机横屏下截图 + 量棋盘/容器尺寸
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core');

const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const ROOT = path.resolve(__dirname, '..');
const BASE = 'http://127.0.0.1:8899';
const OUT = process.argv[2] || 'shot.png';
const W = parseInt(process.argv[3] || '844', 10);
const H = parseInt(process.argv[4] || '390', 10);

(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, 'tools', 'static-8899.js')], { cwd: ROOT, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1200));
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['steve', 'sha', 'zui_ye'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(350);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(280);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(180);
  await page.click('.character-card[data-char-id="sha"]');
  await page.waitForTimeout(240);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.startGame(true); });
  await page.waitForTimeout(6000);

  const info = await page.evaluate(() => {
    const r = el => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
    return {
      vw: innerWidth, vh: innerHeight,
      top: r(document.getElementById('battle-top')),
      main: r(document.getElementById('battle-main')),
      bottom: r(document.getElementById('battle-bottom')),
      container: r(document.getElementById('board-container')),
      board: r(document.getElementById('game-board')),
      cell: window.__getState ? window.__getState().cellSize : null,
      rows: window.__getState && window.__getState().game ? window.__getState().game.board.length : null,
      cols: window.__getState && window.__getState().game ? window.__getState().game.board[0].length : null,
      zoom: window.__getState ? window.__getState().zoomLevel : null,
      cw: (document.getElementById('board-container') || {}).clientWidth,
      ch: (document.getElementById('board-container') || {}).clientHeight,
      bw: (document.getElementById('game-board') || {}).clientWidth,
      bh: (document.getElementById('game-board') || {}).clientHeight,
      boardOffset: (() => { const b = document.getElementById('game-board'); return b ? { ol: b.offsetLeft, ot: b.offsetTop, cl: b.clientLeft, ct: b.clientTop } : null; })(),
      errs: []
    };
  });
  console.log(JSON.stringify(info, null, 1));
  await page.screenshot({ path: path.join(ROOT, OUT) });
  console.log('shot ->', OUT, 'errors:', errs.slice(0, 3));
  await browser.close(); srv.kill();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
