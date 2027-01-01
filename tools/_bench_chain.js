/* v1.0.4 性能基准探针 2：测量完整 UI 渲染链（window.__uiRenderChain）单次耗时
 * 用法（先启 node tools/static-8899.js）: node tools/_bench_chain.js
 */
const pw = require('playwright-core');
const { openBattle } = require('./_bench_ui');
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => require('fs').existsSync(p));

async function main() {
  const browser = await pw.chromium.launch({ headless: true, executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await openBattle(page);
  const res = await page.evaluate(() => {
    const g = window.__game.game;
    const board = g.board || [];
    const rows = board.length, cols = board[0] ? board[0].length : 0;
    const base = g.players[0];
    for (let i = 0; i < 6; i++) {
      const p = JSON.parse(JSON.stringify(base));
      p.id = 'bench_p' + i;
      p.team = i % 2;
      p.isAI = true;
      p.name = 'Bench' + i;
      p.position = { x: Math.min(cols - 1, (i * 2 + 3) % cols), y: Math.min(rows - 1, (i + 2) % rows) };
      p.hp = Math.max(1, Math.round(p.maxHp * (0.4 + 0.1 * i)));
      if (g.players.every(q => q.id !== p.id)) g.players.push(p);
    }
    const N = 60;
    const bench = (fn) => {
      for (let i = 0; i < 5; i++) fn();
      const t0 = performance.now();
      for (let i = 0; i < N; i++) fn();
      return +((performance.now() - t0) / N).toFixed(3);
    };
    const out = {};
    out.chain = bench(() => window.__uiRenderChain());
    out.renderBoard = bench(() => window.renderBoard());
    out.renderHand = bench(() => window.renderHand());
    if (window.renderHpSidePanel) out.renderHpSidePanel = bench(() => window.renderHpSidePanel());
    return { players: g.players.length, board: rows + 'x' + cols, ...out };
  });
  console.log('== chain bench ==');
  console.log(JSON.stringify(res, null, 2));
  if (errors.length) console.log('PAGE ERRORS:', errors.slice(0, 5));
  await browser.close();
}
main();
