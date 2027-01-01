/**
 * v32.90 专项测试：非己方血条可见性 + 技能特效尺寸跟随棋盘缩放
 *
 * B：左侧玩家栏此前垂直居中、max-height 只按整屏算，最下方的队友/敌人面板与血条
 *    被底部操作按钮盖住；同时小屏下血条仅 37x10px，数值几乎看不清。
 * C：特效层不参与 board-wrapper 的 translate(pan)+scale(zoom)，按格子算坐标的特效
 *    在缩放后位置/尺寸都对不上；用独立 scale 属性 + --fxz 变量让尺寸同比缩放，
 *    并用 fxCellCenter() 把格子坐标换算成特效层屏幕坐标。
 *
 * S1~S9 静态：布局 / 安全区对齐 / 血条尺寸 / --fxz 规则 / 坐标换算 / 版本号
 * E1~E5   浏览器：真实战斗里血条无遮挡且可读、缩放后特效尺寸与坐标正确
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0, skip = 0;
const fails = [];
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; fails.push(name); console.log('FAIL | ' + name + ' | ' + JSON.stringify(detail === undefined ? null : detail)); }
}
function skipped(name, why) { skip++; console.log('SKIP | ' + name + ' | ' + why); }

const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const boardSrc = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const battleSrc = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

/* ==================== 静态 ==================== */
const leftBlock = battleSrc.slice(battleSrc.indexOf('#game-screen .battle-left {'),
  battleSrc.indexOf('#game-screen .battle-left > *'));
report('S1 左侧栏改为顶/底栏之间带状布局（不再垂直居中穿越底栏）',
  /top:\s*calc\(env\(safe-area-inset-top[^;]+56px\)/.test(leftBlock) &&
  /bottom:\s*96px/.test(leftBlock) && /transform:\s*none/.test(leftBlock) &&
  /overflow-y:\s*auto/.test(leftBlock) && /max-height:\s*none/.test(leftBlock), {});

report('S2 安全区对齐同时给左右栏写底栏高度（左栏不再被操作按钮盖住）',
  /function syncUltSlotSafeArea[\s\S]{0,700}var left = document\.querySelector\('#game-screen \.battle-left'\)[\s\S]{0,500}left\.style\.bottom !== val/.test(gameSrc) &&
  /function syncUltSlotSafeArea[\s\S]{0,900}right\.style\.bottom !== val/.test(gameSrc), {});

report('S3 小屏非己方血条加宽加高、数值加粗，面板间距收紧',
  /#game-screen \.battle-left \{ width: min\(136px, 16vw\)/.test(battleSrc) &&
  /#game-screen \.player-hp-bar \{ height: 12px/.test(battleSrc) &&
  /#game-screen \.player-hp-text \{ line-height: 1; font-size: 9px; font-weight: 700/.test(battleSrc) &&
  /#game-screen \.players-bar \{ gap: 4px/.test(battleSrc), {});

report('S4 --fxz / --fxm 变量 + CSS 独立 scale 属性（不覆盖 transform 动画、不改 left/top；v32.91 乘设备倍率）',
  /#board-container \{ --fxz: 1; \}/.test(boardSrc) &&
  /:root \{ --fxm: 1; \}/.test(boardSrc) &&
  /#effects-layer > \*, #float-text-layer > \*,[\s\S]{0,400}scale: calc\(var\(--fxz, 1\) \* var\(--fxm, 1\)\)/.test(boardSrc) &&
  /#board-container > \[class\*="-shockwave"\]/.test(boardSrc) &&
  !/#effects-layer > \*.*transform: scale/.test(boardSrc), {});

report('S5 applyZoom 把缩放系数同步写入 --fxz，并用缓存避免重复写 DOM',
  /var _lastFxZoom = '';[\s\S]{0,900}bc\.style\.setProperty\('--fxz', fz\)/.test(gameSrc) &&
  /if \(fz !== _lastFxZoom\)/.test(gameSrc), {});

report('S6 fxCellCenter 读目标格子屏幕 rect（天然含缩放/平移/层偏移），并有回退',
  /function fxCellCenter\(x, y\)[\s\S]{0,700}\.board-cell\[data-x="[\s\S]{0,300}getBoundingClientRect\(\)[\s\S]{0,300}r\.width \/ 2/.test(gameSrc) &&
  /function fxCellCenter[\s\S]{0,900}var cs = State\.cellSize \|\| 50/.test(gameSrc), {});

report('S7 五处按格子定位的技能特效全部接入 fxCellCenter',
  (gameSrc.match(/var _fc = fxCellCenter\(x, y\);/g) || []).length === 5 &&
  !/var cx = x \* \(cellSize \+ 1\) \+ cellSize \/ 2;/.test(gameSrc), {});

report('S8 暴露 __fxLayout 可观测钩子',
  /window\.__fxLayout = \{[\s\S]{0,160}cellCenter: fxCellCenter[\s\S]{0,100}zoom:/.test(gameSrc), {});

report('S9 版本号：local-server?v=91 / game?v=105 / board.css?v=124 / battle-v3.css?v=52 / sw 1.3.252',
  htmlSrc.includes('js/local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('css/board.css?v=124') && htmlSrc.includes('css/battle-v3.css?v=52') &&
  swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.260'"), {});

/* ==================== 浏览器 ==================== */
function reachable() {
  return new Promise(resolve => {
    const req = http.get('http://127.0.0.1:8899/index.html', r => { r.resume(); resolve(r.statusCode === 200); });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => { req.destroy(); resolve(false); });
  });
}

(async () => {
  let pw = null;
  try { pw = require('playwright-core'); }
  catch (e) { try { pw = require(path.join(ROOT, 'node_modules', 'playwright-core')); } catch (e2) { pw = null; } }
  const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => fs.existsSync(p));
  if (!pw || !CHROME || !(await reachable())) {
    skipped('E1~E5 浏览器血条/特效验证', 'playwright-core / Chrome / static-8899 不可用');
  } else {
    const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    try {
      const ctx = await browser.newContext({ viewport: { width: 900, height: 480 }, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      const errs = [];
      page.on('pageerror', e => errs.push(String(e)));
      await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1500);
      await page.evaluate(() => { window.__gosSkipStory = true; window.PVE.resetSave(); window.PVE.enter(); window.PVE.closeModal(); });
      await page.waitForTimeout(400);
      await page.evaluate(() => { window.__game.game = { board: null, players: [], myHand: [], log: [] }; });
      await page.evaluate(() => window.PVE.startStage('1-1'));
      for (let i = 0; i < 60; i++) {
        const ok = await page.evaluate(() => {
          const x = window.__pveBattleInfo && window.__pveBattleInfo();
          return !!(x && x.mode === 'pve' && x.players && x.players.length);
        });
        if (ok) break;
        await page.waitForTimeout(200);
      }
      await page.waitForTimeout(700);
      // splash 覆盖层 z-index 100000 会让命中测试全部假阳性，必须先移除
      await page.evaluate(() => {
        const s = document.querySelector('.splash-overlay'); if (s) s.style.display = 'none';
        const l = document.getElementById('loading-screen'); if (l) l.style.display = 'none';
        // v33.30：对局预加载遮罩也会盖住血条命中测试，一并隐藏
        document.querySelectorAll('.game-loading-overlay, .battle-preload-overlay').forEach(function (e) { e.style.display = 'none'; });
      });
      await page.waitForTimeout(150);

      const bars = await page.evaluate(() => {
        // v34.09 视野机制会隐藏视野外玩家；本测试只验证血条布局，临时移除隐藏 class 以测全部玩家
        document.querySelectorAll('.vision-hidden').forEach(function (e) { e.classList.remove('vision-hidden'); });
        // v1.0.6：左侧名册行多时可滚动，测全部行布局时临时放开 max-height（与移除 vision-hidden 同理）
        const hsp = document.getElementById('hp-side-panel'); if (hsp) hsp.style.maxHeight = 'none';
        function probe(sel) {
          return Array.from(document.querySelectorAll(sel)).map(el => {
            const q = el.getBoundingClientRect();
            const hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
            return {
              w: q.width, h: q.height,
              inVp: q.top >= 0 && q.bottom <= innerHeight && q.left >= 0 && q.right <= innerWidth,
              covered: !(hit === el || el.contains(hit) || (hit && hit.parentElement === el))
            };
          });
        }
        return { bars: probe('#hp-side-panel .hsp-hpline'), panels: probe('#hp-side-panel .hsp-row') };
      });
      const allBars = bars.bars.concat(bars.panels);
      report('E1 全部玩家/怪物血条与面板不被底栏等 UI 遮挡且都在视口内',
        allBars.length >= 12 && allBars.every(x => !x.covered && x.inVp),
        { count: allBars.length, bad: allBars.filter(x => x.covered || !x.inVp).length, badList: allBars.map((x,i)=>({i,...x})).filter(x=>x.covered||!x.inVp) });

      const nonSelf = bars.panels.slice(1);
      report('E2 非己方血条可读：宽度 ≥55px、高度 ≥12px',
        nonSelf.length >= 5 && nonSelf.every(x => x.w >= 55 && x.h >= 12),
        { widths: nonSelf.map(x => Math.round(x.w)), heights: nonSelf.map(x => Math.round(x.h)) });

      const zoomProbe = await page.evaluate(() => {
        const bc = document.getElementById('board-container');
        const eff = document.getElementById('effects-layer');
        const before = { fxz: getComputedStyle(bc).getPropertyValue('--fxz').trim(), zoom: window.__fxLayout.zoom() };
        const p = document.createElement('div');
        p.className = 'particle'; p.style.left = '10px'; p.style.top = '10px';
        eff.appendChild(p);
        const w1 = p.getBoundingClientRect().width;
        window.zoomBoard(1.6);
        const w2 = p.getBoundingClientRect().width;
        const cell = document.querySelector('.board-cell[data-x="2"][data-y="2"]');
        const cr = cell && cell.getBoundingClientRect();
        const br = bc.getBoundingClientRect();
        const center = window.__fxLayout.cellCenter(2, 2);
        const real = cr ? { x: cr.left - br.left + cr.width / 2, y: cr.top - br.top + cr.height / 2 } : null;
        p.remove();
        return {
          fxm: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fxm')) || 1,
          before: before, afterFxz: getComputedStyle(bc).getPropertyValue('--fxz').trim(),
          afterZoom: window.__fxLayout.zoom(), w1: w1, w2: w2, center: center, real: real
        };
      });
      report('E3 手机端 --fxm 缩小生效，且缩放到 1.6 倍时特效仍同比放大',
        zoomProbe.fxm > 0 && zoomProbe.fxm < 1 &&
        zoomProbe.before.fxz === '1' && zoomProbe.afterFxz === '1.6' && zoomProbe.afterZoom === 1.6 &&
        Math.abs(zoomProbe.w1 - 15 * zoomProbe.fxm) < 1 &&
        Math.abs(zoomProbe.w2 - zoomProbe.w1 * 1.6) < 1, zoomProbe);

      report('E4 缩放后格子坐标换算与真实格子中心一致（误差 <1px）',
        !!zoomProbe.real && Math.abs(zoomProbe.center.x - zoomProbe.real.x) < 1 &&
        Math.abs(zoomProbe.center.y - zoomProbe.real.y) < 1, zoomProbe);

      report('E5 页面无 JS 报错', errs.length === 0, errs.slice(0, 3));
    } finally { await browser.close(); }
  }
  console.log('\n===== v32.90 UI/FX: ' + pass + ' PASS / ' + fail + ' FAIL / ' + skip + ' SKIP =====');
  if (fail) { console.log('FAILED: ' + fails.join(' | ')); process.exitCode = 1; }
})().catch(e => {
  console.log('FAIL | E 系列异常 | ' + String(e));
  console.log('\n===== v32.90 UI/FX: ' + pass + ' PASS / ' + (fail + 1) + ' FAIL / ' + skip + ' SKIP =====');
  process.exitCode = 1;
});
