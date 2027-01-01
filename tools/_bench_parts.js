const pw = require('playwright-core');
const { openBattle } = require('./_bench_ui');
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => require('fs').existsSync(p));
(async () => {
  const browser = await pw.chromium.launch({ headless: true, executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await openBattle(page);
  await page.evaluate(() => {
    const g = window.__game.game;
    const cols = g.board[0].length, rows = g.board.length;
    const base = g.players[0];
    for (let i = 0; i < 6; i++) {
      const p = JSON.parse(JSON.stringify(base));
      p.id = 'bench_p' + i; p.team = i % 2; p.isAI = true; p.name = 'Bench' + i;
      p.position = { x: Math.min(cols - 1, (i * 2 + 3) % cols), y: Math.min(rows - 1, (i + 2) % rows) };
      p.hp = Math.max(1, Math.round(p.maxHp * (0.4 + 0.1 * i)));
      g.players.push(p);
    }
  });
  const t = await page.evaluate(() => window.__uiRenderTimings(60));
  console.log(JSON.stringify(t, null, 2));
  await browser.close();
})();
