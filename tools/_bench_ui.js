/* v1.0.4 性能基准探针：测量局内单次 UI 渲染各段耗时（ms）
 * 用法（先启 node tools/static-8899.js）: node tools/_bench_ui.js
 */
const fs = require('fs');
const path = require('path');
const pw = require('playwright-core');
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));

async function openBattle(page) {
  await page.addInitScript(() => {
    try { Object.defineProperty(navigator, 'webdriver', { get: () => false, configurable: true }); } catch (e) {}
    window.__gosSkipStory = true;
  });
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    const sp = document.getElementById('splash-overlay');
    const ld = document.getElementById('loading-screen');
    if (sp) { sp.classList.add('force-hidden'); sp.style.display = 'none'; }
    if (ld) ld.classList.add('hidden');
    window.__uiClean = setInterval(() => {
      const hw = document.querySelector('.health-warning-overlay');
      if (hw) hw.remove();
      const gift = document.querySelector('.pve-gift-box');
      if (gift) { try { window.PVE.closeModal(); } catch (e) {} }
    }, 60);
    window.PVE.resetSave();
    window.__uiClean && clearInterval(window.__uiClean);
    window.PVE.enter();
    window.PVE.closeModal();
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.__game.game = { board: null, players: [], myHand: [], log: [] }; });
  await page.evaluate(() => window.PVE.startStage('1-1'));
  for (let i = 0; i < 60; i++) {
    const ok = await page.evaluate(() => {
      const x = window.__pveBattleInfo && window.__pveBattleInfo();
      return !!(x && x.mode === 'pve' && x.players && x.players.length && x.myHand && x.myHand.length);
    });
    if (ok) break;
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(100);
}

async function main() {
  const browser = await pw.chromium.launch({ headless: true, executablePath: CHROME });
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await openBattle(page);

  const res = await page.evaluate(async () => {
    const g = window.__game.game;
    const board = g.board || [];
    const rows = board.length, cols = board[0] ? board[0].length : 0;
    // 补 6 个额外单位模拟 5v5 的 8~10 人棋盘
    const base = g.players[0];
    let added = 0;
    for (let i = 0; i < 6; i++) {
      const p = JSON.parse(JSON.stringify(base));
      p.id = 'bench_p' + i;
      p.team = i % 2;
      p.isAI = true;
      p.name = 'Bench' + i;
      const x = Math.min(cols - 1, (i * 2 + 3) % cols);
      const y = Math.min(rows - 1, (i + 2) % rows);
      p.position = { x, y };
      p.hp = Math.max(1, Math.round(p.maxHp * (0.4 + 0.1 * i)));
      p.shield = i % 3 === 0 ? 12 : 0;
      if (window.__game.game.players.every(q => q.id !== p.id)) {
        window.__game.game.players.push(p);
        added++;
      }
    }
    const N = 60;
    function bench(name, fn) {
      for (let i = 0; i < 5; i++) fn(); // warmup
      const t0 = performance.now();
      for (let i = 0; i < N; i++) fn();
      const dt = (performance.now() - t0) / N;
      return { name, ms: +dt.toFixed(3) };
    }
    const out = [];
    out.push(bench('renderBoard', () => window.renderBoard()));
    out.push(bench('renderPlayers', () => { try { window.__game && null; } catch (e) {} }));
    window.__bench = {};
    return {
      board: rows + 'x' + cols, players: window.__game.game.players.length, added,
      renderBoard: out[0].ms
    };
  });

  // 细分各函数（需在页面里直接引用，game.js 内部函数未全导出）
  const detail = await page.evaluate(async () => {
    const g = window.__game.game;
    const N = 60;
    const ids = ['renderHpSidePanel', 'renderBoard', 'renderPieces'];
    const out = {};
    if (window.renderHpSidePanel) {
      for (let i = 0; i < 5; i++) window.renderHpSidePanel();
      let t0 = performance.now();
      for (let i = 0; i < N; i++) window.renderHpSidePanel();
      out.renderHpSidePanel = +((performance.now() - t0) / N).toFixed(3);
    }
    // isCellInMyVision 全棋盘循环（renderTerrainStates 的核心开销）
    if (window.isCellInMyVision) {
      let t0 = performance.now();
      for (let i = 0; i < N; i++) {
        for (let y = 0; y < g.board.length; y++) {
          for (let x = 0; x < g.board[y].length; x++) window.isCellInMyVision(x, y);
        }
      }
      out.visionFullBoard = +((performance.now() - t0) / N).toFixed(3);
    }
    if (window.isPlayerInMyVision) {
      let t0 = performance.now();
      for (let i = 0; i < N; i++) {
        for (const p of g.players) window.isPlayerInMyVision(p);
      }
      out.visionAllPlayers = +((performance.now() - t0) / N).toFixed(3);
    }
    // rAF 全链路（scheduleUIRender 走 window 暴露? 无则跳过）
    return out;
  });

  console.log('== bench ==');
  console.log(JSON.stringify({ summary: res, detail }, null, 2));
  if (errors.length) console.log('PAGE ERRORS:', errors.slice(0, 5));
  await browser.close();
}

if (require.main === module) main();
module.exports = { openBattle };
