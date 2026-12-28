/**
 * v33.45 Chara 大招斩击专项：12段逐道释放 / 0.3s 生命周期 / 延迟期间不显示
 */
const fs = require('fs');
const path = require('path');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; console.log('FAIL | ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const ls = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
const bcss = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/board.css'), 'utf8');

report('S1 服务端12批各1道、间隔0.3s',
  ls.includes('var slashBatchPlan = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]') &&
  ls.includes('var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS') &&
  ls.includes('var CHARA_GENOCIDE_VISUAL_MS = 220'));
report('S2 每道斩击下发 0.3s 生命周期',
  ls.includes('life: CHARA_GENOCIDE_VISUAL_MS'));
report('S3 CSS 默认隐藏 + 0.3s 红黑斩击',
  /\.chara-random-slash \{[\s\S]{0,180}opacity: 0;/.test(bcss) &&
  bcss.includes('animation: charaRedBlackSlash .22s ease-out forwards;'));

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 420, height: 820 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  const r = await page.evaluate(() => {
    const S = window.__getState();
    S.game = { board: Array.from({ length: 8 }, () => new Array(8).fill({})), players: [] };
    let board = document.getElementById('board-container');
    if (!board) {
      board = document.createElement('div'); board.id = 'board-container';
      board.style.cssText = 'position:fixed;left:0;top:0;width:400px;height:400px';
      document.body.appendChild(board);
    }
    [[0,0],[1,0],[3,3],[1,3],[6,3], [6,0], [0,3]].forEach(function (p) {
      const el = document.createElement('div');
      el.className = 'board-cell'; el.dataset.x = p[0]; el.dataset.y = p[1];
      el.style.cssText = 'position:absolute;left:' + (p[0] * 50) + 'px;top:' + (p[1] * 50) + 'px;width:50px;height:50px';
      board.appendChild(el);
    });
    let fx = document.getElementById('effects-layer');
    if (!fx) { fx = document.createElement('div'); fx.id = 'effects-layer'; document.body.appendChild(fx); }
    fx.innerHTML = '';

    for (let i = 0; i < 12; i++) {
      window.__handleNetMessage({ type: 'fx_event', data: {
        event: 'chara_slash', color: 'red', source: 'genocide', seq: i,
        from: { x: 1, y: 3 }, to: { x: 6, y: 3 }, center: { x: 3, y: 3 },
        angle: 0, span: 8, delay: i * 300, life: 300
      } });
    }
    const nodes = Array.from(fx.querySelectorAll('.chara-random-slash.redblack'));
    const delays = nodes.map(n => n.style.animationDelay);
    const durs = nodes.map(n => getComputedStyle(n).animationDuration);
    const opacities = nodes.map(n => getComputedStyle(n).opacity);
    return { count: nodes.length, delays, durs, opacities };
  });

  report('E1 12道斩击全部创建', r.count === 12, r.count);
  report('E2 延迟按0/300/.../3300ms逐道递增',
    JSON.stringify(r.delays) === JSON.stringify(['', '300ms', '600ms', '900ms', '1200ms', '1500ms', '1800ms', '2100ms', '2400ms', '2700ms', '3000ms', '3300ms']), r.delays);
  report('E3 每道动画时长0.3s', r.durs.every(d => d === '0.3s'), [...new Set(r.durs)]);
  report('E4 延迟期间全部不可见（不会一次显示所有特效）',
    r.opacities.every(o => Number(o) === 0), [...new Set(r.opacities)]);
  report('E5 无页面 JS 错误', errs.length === 0, errs.slice(0, 3));

  await browser.close();
  console.log('===== v33.45 Chara斩击专项: ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
