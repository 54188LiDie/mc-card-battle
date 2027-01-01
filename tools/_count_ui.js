/* 统计单次 renderBoard 的 DOM 调用次数（定位热源） */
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
    const counts = {};
    const bump = k => { counts[k] = (counts[k] || 0) + 1; };
    const wrap = (proto, name) => {
      const orig = proto[name];
      proto[name] = function () { bump(name); return orig.apply(this, arguments); };
    };
    ['appendChild', 'removeChild', 'insertBefore', 'remove', 'querySelector', 'querySelectorAll', 'getBoundingClientRect', 'setAttribute', 'removeAttribute'].forEach(n => wrap(Element.prototype, n));
    const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft');
    const wrapGetter = (proto, prop) => {
      const desc = Object.getOwnPropertyDescriptor(proto, prop);
      if (!desc || !desc.get) return;
      Object.defineProperty(proto, prop, { ...desc, get: function () { bump('get:' + prop); return desc.get.call(this); } });
    };
    ['offsetLeft', 'offsetTop', 'offsetWidth', 'offsetHeight'].forEach(p => wrapGetter(HTMLElement.prototype, p));
    ['clientWidth', 'clientHeight'].forEach(p => wrapGetter(Element.prototype, p));
    const gcs = window.getComputedStyle;
    window.getComputedStyle = function () { bump('getComputedStyle'); return gcs.apply(window, arguments); };
    // 先跑一遍进入稳定态，再统计第二次 renderBoard（稳态）
    window.renderBoard();
    for (const k in counts) delete counts[k];
    window.renderBoard();
    const r = {};
    for (const k in counts) r[k] = counts[k];
    return { calls: r, players: g.players.length, board: rows + 'x' + cols };
  });
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})();
