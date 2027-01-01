/* 记录稳态单次 renderBoard 的 querySelector 选择器分布 */
const fs = require('fs');
const pw = require('playwright-core');
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const bench = require('./_bench_ui.js');
(async () => {
  const browser = await pw.chromium.launch({ headless: true, executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await bench.openBattle(page);
  const out = await page.evaluate(() => {
    const g = window.__game.game;
    const cols = g.board[0].length, rows = g.board.length;
    const base = g.players[0];
    for (let i = 0; i < 6; i++) {
      const p = JSON.parse(JSON.stringify(base));
      p.id = 'bench_p' + i; p.team = i % 2; p.isAI = true; p.name = 'Bench' + i;
      p.position = { x: (i * 2 + 3) % cols, y: (i + 2) % rows };
      p.hp = Math.max(1, Math.round(p.maxHp * 0.6)); p.shield = i % 3 === 0 ? 12 : 0;
      g.players.push(p);
    }
    window.renderBoard();
    const sel = {};
    const orig = Element.prototype.querySelector;
    Element.prototype.querySelector = function (s) { sel[s] = (sel[s] || 0) + 1; return orig.call(this, s); };
    const origAll = Element.prototype.querySelectorAll;
    const selAll = {};
    Element.prototype.querySelectorAll = function (s) { selAll[s] = (selAll[s] || 0) + 1; return origAll.call(this, s); };
    window.renderBoard();
    Element.prototype.querySelector = orig;
    Element.prototype.querySelectorAll = origAll;
    return { sel, selAll };
  });
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})();
