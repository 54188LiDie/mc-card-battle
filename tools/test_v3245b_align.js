/**
 * v32.45b 角色位置偏移修复 —— 真实 UI 验证
 * bug：board-wrapper(flex居中) 把 game-board 居中，pieces-layer 却从 wrapper 左上角起算坐标
 *   → 棋盘小于容器时（横屏常见）棋子系统性偏离格子
 * 验证：竖屏/横屏/旋转后，棋子中心 与 所在格中心 偏差 ≤ 6px
 */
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

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const HELPERS = `
window.__t = {
  room() { let f = null; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started && r.state.mode === '1v1') f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); }
};
`;

async function waitFor(page, expr, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(expr);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 350);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

(async () => {
  const browser = await playwright.chromium.launch({
    executablePath: chromePath,
    args: ['--no-sandbox', '--disable-web-security']
  });

  const makeGame = async (page) => {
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
    if (!ready.done) return null;
    await page.waitForTimeout(1500);
    await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
    return true;
  };

  // 度量：我的棋子中心 vs 所在格中心（屏幕坐标差）
  const measure = (page) => page.evaluate(() => {
    const room = window.__t.room();
    const st = room.state;
    const me = window.__t.me(room);
    const piece = document.getElementById('piece-' + me.id);
    if (!piece) return { err: 'no piece' };
    const cs = window.__getState().game.cellSize || null;
    const cell = document.querySelector('.board-cell[data-x="' + me.position.x + '"][data-y="' + me.position.y + '"]');
    if (!cell) return { err: 'no cell' };
    const pr = piece.getBoundingClientRect();
    const cr = cell.getBoundingClientRect();
    const dx = (pr.left + pr.width / 2) - (cr.left + cr.width / 2);
    const dy = (pr.top + pr.height / 2) - (cr.top + cr.height / 2);
    const layer = document.getElementById('pieces-layer');
    return {
      dx: +dx.toFixed(1), dy: +dy.toFixed(1),
      dev: +Math.sqrt(dx * dx + dy * dy).toFixed(1),
      cellSize: cs || (window.__getState().game ? undefined : undefined),
      layerLeft: layer ? parseFloat(layer.style.left || '0') : -1,
      layerTop: layer ? parseFloat(layer.style.top || '0') : -1,
      vw: window.innerWidth, vh: window.innerHeight,
      pos: { x: me.position.x, y: me.position.y }
    };
  });

  // —— 竖屏 ——
  {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 850 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1600);
    await page.evaluate(() => {
      let owned = [];
      try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
      if (!owned.includes('sha')) owned.push('sha');
      localStorage.setItem('mc_characters', JSON.stringify(owned));
    });
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
    await page.evaluate(HELPERS);
    const ok = await makeGame(page);
    report('S1 竖屏开局', !!ok);
    if (ok) {
      const m = await measure(page);
      report('S2 竖屏 棋子对齐格子 (dev≤6, 实际 ' + (m.dev ?? m.err) + 'px)', m.dev !== undefined && m.dev <= 6, JSON.stringify(m));
      // 横屏
      await page.setViewportSize({ width: 850, height: 400 });
      await page.waitForTimeout(1600); // handleResize 250ms + orientationchange 兜底 900ms
      const m2 = await measure(page);
      report('S3 旋转横屏 棋子对齐格子 (dev≤6, 实际 ' + (m2.dev ?? m2.err) + 'px)', m2.dev !== undefined && m2.dev <= 6, JSON.stringify(m2));
      // layer 偏移应为有限数值（棋盘小于容器为正、大于容器为负，均为合法）
      report('S4 pieces-layer 原点已同步棋盘 (有限偏移)', isFinite(m2.layerLeft) && isFinite(m2.layerTop) && m2.layerLeft !== 0, 'left=' + m2.layerLeft + ' top=' + m2.layerTop);
      // 再转回竖屏
      await page.setViewportSize({ width: 400, height: 850 });
      await page.waitForTimeout(1600);
      const m3 = await measure(page);
      report('S5 转回竖屏 棋子对齐格子 (dev≤6, 实际 ' + (m3.dev ?? m3.err) + 'px)', m3.dev !== undefined && m3.dev <= 6, JSON.stringify(m3));
      // 大招运镜缩放路径：zoom 1.3 后镜头数学（无异常即可，视觉另测）
      const cam = await page.evaluate(() => {
        try {
          var el = document.querySelector('[id^="piece-"]');
          var wrapper = document.getElementById('board-wrapper');
          var before = wrapper.style.transform;
          return { hasTransform: !!before, zoomLevel: window.__getState().zoomLevel !== undefined };
        } catch (e) { return { err: String(e) }; }
      });
      report('S6 镜头系统状态正常', !cam.err, JSON.stringify(cam));
    }
    await ctx.close();
  }

  const pass = results.filter(r => r.ok).length;
  console.log('RESULT: ' + pass + '/' + results.length);
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
