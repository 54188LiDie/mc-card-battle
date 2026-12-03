/** v32.44 横屏UI重构：截图验证（PC 1280x720 + 手机横屏 844x390） */
const fs = require('fs');

let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  const cand = [
    'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core',
    'C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core'
  ];
  for (const c of cand) { try { playwright = require(c); break; } catch (e2) {} }
  if (!playwright) { console.error('playwright-core not found'); process.exit(1); }
}

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
];
const chromePath = CHROME_CANDIDATES.find(p => fs.existsSync(p));
if (!chromePath) { console.error('chrome not found'); process.exit(1); }

const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';
const OUT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/tools/shots';
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

async function waitFor(page, expr, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(expr);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 350);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

const HELPERS = `
window.__t = {
  room() { let f = null; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started && r.state.mode === '1v1') f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI && p.alive); }
};
`;

async function makeGame(page) {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['sha', 'steve', 'alex', 'illusionist'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(HELPERS);
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
  });
  await page.waitForTimeout(200);
  await page.click('.character-card[data-char-id="sha"]');
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room();
    return { done: !!r && r.state.started };
  })()`, 25000, 500);
  if (!ready.done) throw new Error('game not started');
  await page.waitForTimeout(2200);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(400);
}

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: chromePath, headless: true });
  const sizes = [
    { name: 'pc-1280x720', width: 1280, height: 720 },
    { name: 'phone-landscape-844x390', width: 844, height: 390 }
  ];
  for (const sz of sizes) {
    const ctx = await browser.newContext({ viewport: { width: sz.width, height: sz.height } });
    const page = await ctx.newPage();
    page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)));
    try {
      await makeGame(page);
      await page.screenshot({ path: OUT + '/v3244_' + sz.name + '_battle.png' });
      // 打开日志面板截图
      await page.evaluate(() => { window.toggleLog(); });
      await page.waitForTimeout(400);
      await page.screenshot({ path: OUT + '/v3244_' + sz.name + '_log.png' });
      await page.evaluate(() => { window.toggleLog(); window.toggleChat(); });
      await page.waitForTimeout(400);
      await page.screenshot({ path: OUT + '/v3244_' + sz.name + '_chat.png' });
      await page.evaluate(() => { window.toggleChat(); });
      // 布局体检
      const check = await page.evaluate(() => {
        const q = s => document.querySelector(s);
        const r = el => el ? el.getBoundingClientRect() : null;
        const gs = q('#game-screen');
        const vis = gs && gs.classList.contains('active');
        const board = r(q('#board-container'));
        const top = r(q('.battle-top'));
        const bottom = r(q('.battle-bottom'));
        const left = r(q('.players-bar'));
        const right = r(q('.battle-right'));
        const self = r(q('#self-slot .player-panel'));
        const hand = r(q('#hand-area'));
        const skills = r(q('#skills-bar'));
        const attack = r(q('#btn-attack'));
        const overlap = (a, b) => a && b && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
        return {
          vis,
          boardVisible: board && board.width > 200 && board.height > 150,
          topH: top ? Math.round(top.height) : null,
          bottomH: bottom ? Math.round(bottom.height) : null,
          selfPanelTopLeft: self ? (self.top < 90 && self.left < 330) : false,
          othersLeft: left ? left.left < 230 : false,
          rightDock: right ? right.right > window.innerWidth - 240 : false,
          handBottom: hand ? hand.bottom > window.innerHeight - 160 : false,
          attackBottomRight: attack ? (attack.right > window.innerWidth - 200 && attack.bottom > window.innerHeight - 150) : false,
          noOverlapBoardSelf: !overlap(board, self),
          noOverlapBoardHand: !overlap(board, hand),
          rotateHintHidden: (() => { const rh = q('#rotate-hint'); return rh ? getComputedStyle(rh).display === 'none' : true; })()
        };
      });
      console.log(sz.name, JSON.stringify(check));
    } catch (e) {
      console.log(sz.name, 'ERROR:', String(e).slice(0, 300));
    }
    await ctx.close();
  }
  await browser.close();
  console.log('done');
})();
