// 诊断横屏战斗界面各区域尺寸与棋盘占比（v33.16 地图扩大基线）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pw;
try { pw = require('playwright-core'); } catch (e) { pw = require(path.join(ROOT, 'node_modules', 'playwright-core')); }
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && fs.existsSync(p));

const VIEWPORTS = [
  { name: 'landscape-860x420', width: 860, height: 420 },
  { name: 'landscape-640x360', width: 640, height: 360 },
  { name: 'landscape-960x540', width: 960, height: 540 }
];

const PROBE = `(() => {
  const pick = sel => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return { w: +b.width.toFixed(1), h: +b.height.toFixed(1), top: +b.top.toFixed(1), bottom: +b.bottom.toFixed(1), left: +b.left.toFixed(1), right: +b.right.toFixed(1), display: cs.display, bg: cs.backgroundColor }; };
  const root = document.documentElement;
  const cs = getComputedStyle(root);
  const top = pick('#game-screen .battle-top'), bot = pick('#game-screen .battle-bottom');
  const left = pick('#game-screen .battle-left'), right = pick('#game-screen .battle-right');
  const cont = pick('#board-container'), wrap = pick('#board-wrapper'), board = pick('#game-board');
  const rows = (window.__game && window.__game.game && window.__game.game.board) ? window.__game.game.board.length : 0;
  const cols = rows ? window.__game.game.board[0].length : 0;
  return {
    vp: { W: innerWidth, H: innerHeight },
    cellSize: cs.getPropertyValue('--cell-size').trim(),
    gridCols: board ? getComputedStyle(document.querySelector('#game-board')).gridTemplateColumns.split(' ').length : 0,
    rows, cols,
    top, bot, left, right, cont, wrap, board,
    boardPctH: board ? +(board.h / innerHeight * 100).toFixed(1) : 0,
    boardPctW: board ? +(board.w / innerWidth * 100).toFixed(1) : 0
  };
})()`;

(async () => {
  const out = { viewports: [] };
  const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  try {
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1200);
      await page.evaluate(() => { window.__gosSkipStory = true; window.PVE.resetSave(); window.PVE.enter(); window.PVE.closeModal(); });
      await page.waitForTimeout(300);
      await page.evaluate(() => { window.__game.game = { board: null, players: [], myHand: [], log: [] }; });
      await page.evaluate(() => window.PVE.startStage('1-1'));
      for (let i = 0; i < 60; i++) {
        const ok = await page.evaluate(() => { const x = window.__pveBattleInfo && window.__pveBattleInfo(); return !!(x && x.mode === 'pve' && x.players && x.players.length); });
        if (ok) break;
        await page.waitForTimeout(200);
      }
      await page.waitForTimeout(700);
      await page.evaluate(() => {
        ['.splash-overlay', '#loading-screen', '#game-loading-overlay', '#story-cg-root'].forEach(sel => {
          document.querySelectorAll(sel).forEach(e => { e.style.display = 'none'; e.classList.remove('active'); });
        });
      });
      await page.waitForTimeout(400);
      const r = await page.evaluate(PROBE);
      out.viewports.push(Object.assign({ name: vp.name }, r));
      await page.screenshot({ path: path.join(ROOT, '_shots', 'diag_' + vp.name + '.png') }).catch(() => {});
      console.log('done ' + vp.name + ' cell=' + r.cellSize + ' board=' + (r.board && r.board.w) + 'x' + (r.board && r.board.h) + ' boardPctH=' + r.boardPctH);
      await ctx.close();
    }
  } finally { await browser.close().catch(() => {}); }
  fs.writeFileSync(path.join(ROOT, '_diag_battle_map.json'), JSON.stringify(out, null, 2));
  console.log('\n===== 布局摘要 =====');
  out.viewports.forEach(v => {
    const f = x => x ? `${x.w}x${x.h}@${x.top}` : 'n/a';
    console.log(`${v.name} VP=${v.vp.W}x${v.vp.H} cell=${v.cellSize} rows=${v.rows}x${v.cols}`);
    console.log(`   top=${f(v.top)} bot=${f(v.bot)} left=${f(v.left)} right=${f(v.right)}`);
    console.log(`   cont=${f(v.cont)} wrap=${f(v.wrap)} board=${f(v.board)} 占屏高=${v.boardPctH}% 占屏宽=${v.boardPctW}%`);
  });
})().catch(e => { console.error(e); process.exit(1); });
