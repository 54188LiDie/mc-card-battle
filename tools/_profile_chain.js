/* 对 renderBoard 做 V8 CPU 采样，按自身耗时排序热函数 */
const fs = require('fs');
const path = require('path');
const pw = require('playwright-core');
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const bench = require('./_bench_ui.js');

(async () => {
  const browser = await pw.chromium.launch({ headless: true, executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await bench.openBattle(page);
  await page.evaluate(() => {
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
  });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
  await page.evaluate(() => { for (let i = 0; i < 150; i++) window.__uiRenderChain(); });
  const { profile } = await cdp.send('Profiler.stop');
  const nodes = new Map(profile.nodes.map(n => [n.id, n]));
  const selfHits = new Map();
  for (const h of profile.samples || []) {
    const n = nodes.get(h);
    if (!n) continue;
    const cf = n.callFrame;
    const key = (cf.functionName || '(anon)') + ' @' + (cf.url || '').split('/').pop() + ':' + cf.lineNumber;
    selfHits.set(key, (selfHits.get(key) || 0) + 1);
  }
  const total = profile.samples.length;
  const top = [...selfHits.entries()].sort((a, b) => b[1] - a[1]).slice(0, 22);
  console.log('samples', total);
  for (const [k, v] of top) console.log((v * 100 / total).toFixed(1).padStart(5) + '%  ' + k);
  await browser.close();
})();
