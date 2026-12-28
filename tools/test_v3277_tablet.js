/**
 * v32.77 专项测试：平板兼容性（真实触屏 e2e）
 *
 * 根因：mobile-v2.css 的整套 v2 布局类（.screen-content / .character-grid-v2 /
 * .primary-btn / .screen-header / .screen-footer / :root 设计令牌）原本全包在
 *   @media (max-width:768px), (orientation:landscape) and (max-width:1100px) and (max-height:600px)
 * 里。平板（iPad 768/1024/1366、安卓平板 800/1200/1280）宽度 >768 且高度 >600，
 * 两条分支都不命中 → 落回 PC 裸 DOM：卡片不排网格、内容不能滚动、确认按钮退化，
 * 表现为「无法正常选择角色」。
 *
 * 修复：
 *  ① 主查询增加 (min-width:769px) and (pointer/any-pointer: coarse)，精确覆盖触屏平板，
 *     桌面鼠标 PC（pointer:fine）仍走原布局；
 *  ② .screen-header/.screen-content/.screen-footer 设 align-self:stretch + width:100%，
 *     解决基础 .screen 的 align-items:center 在宽屏上把三段压成 164px 的问题；
 *  ③ 平板宽屏网格 3 列 / 超宽 4 列，并放大 primary-btn / screen-back 触控目标。
 *
 * 依赖：外部常驻 127.0.0.1:8899 静态服务（tools/static-8899.js）。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pw;
try { pw = require('playwright-core'); } catch (e) { pw = require(path.join(ROOT, 'node_modules/playwright-core')); }
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : ''));
}

const mv2 = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/mobile-v2.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');

/* ============ S 系列：静态 ============ */
report('S1 版本 bump（mobile-v2.css?v=21 / sw 1.3.246）',
  htmlSrc.includes('mobile-v2.css?v=21') && swSrc.includes('1.3.246'));

report('S2 主查询扩展为覆盖触屏平板（pointer/any-pointer: coarse，min-width:769px）',
  /@media \(max-width: 768px\),[\s\S]{0,400}\(min-width: 769px\) and \(pointer: coarse\)/.test(mv2) &&
  mv2.includes('(min-width: 769px) and (any-pointer: coarse)'));

report('S3 三段式屏撑满宽度（align-self:stretch + width:100%，不用 :has 兼容旧 WebView）',
  /\.screen-header,\s*\.screen-content,\s*\.screen-footer\s*\{[^}]*align-self:\s*stretch;[^}]*width:\s*100%;/s.test(mv2));

report('S4 平板宽屏 3 列 / 超宽 4 列 + 触控目标放大',
  mv2.includes('grid-template-columns: repeat(3, minmax(0, 1fr))') &&
  mv2.includes('grid-template-columns: repeat(4, minmax(0, 1fr))') &&
  /\.primary-btn\s*\{[^}]*min-height:\s*54px/s.test(mv2) &&
  /\.screen-back\s*\{[^}]*width:\s*44px/s.test(mv2));

/* ============ E 系列：真实触屏 e2e ============ */
const VPS = [
  { name: 'iPad竖 768x1024', w: 768, h: 1024 },
  { name: 'iPad横 1024x768', w: 1024, h: 768 },
  { name: 'iPadPro竖 1024x1366', w: 1024, h: 1366 },
  { name: '安卓平板竖 800x1280', w: 800, h: 1280 },
  { name: '安卓平板横 1280x800', w: 1280, h: 800 },
];

async function run() {
  if (!CHROME) { report('E0 浏览器可用', false, '未找到 Chrome'); return; }
  let browser;
  try { browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] }); }
  catch (e) { report('E0 浏览器可启动', false, e.message.slice(0, 120)); return; }

  for (const vp of VPS) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    const errs = [];
    p.on('console', m => {
      if (m.type() !== 'error') return;
      const t = m.text();
      if (/WebSocket|\[WS\]/.test(t)) return;
      // 外链字体（fonts.googleapis.com）在离线/内网环境必然连接失败，与布局无关，忽略
      if (/Failed to load resource|net::ERR_CONNECTION_RESET|net::ERR_NAME_NOT_RESOLVED/.test(t)) return;
      errs.push(t.slice(0, 100));
    });
    try {
      await p.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded', timeout: 15000 });
      await p.waitForFunction(() => {
        const s = document.getElementById('splash-overlay');
        return !s || s.classList.contains('force-hidden') || getComputedStyle(s).display === 'none';
      }, { timeout: 12000 }).catch(() => {});
      await p.waitForTimeout(350);
      // 真实用户路径进入选角屏
      await p.evaluate(() => { try { showModeSelect(); } catch (e) {} });
      await p.waitForTimeout(150);
      await p.evaluate(() => {
        const c = document.querySelector('#mode-select .select-card[data-mode="1v1"]') ||
                  document.querySelector('.select-card[data-mode="1v1"]');
        if (c) c.click();
      });
      await p.waitForTimeout(350);
      await p.evaluate(() => {
        const m = document.querySelector('#map-select .select-card') || document.querySelector('.select-card[data-map]');
        if (m) m.click();
      });
      await p.waitForTimeout(450);

      const r = await p.evaluate(() => {
        const scr = document.getElementById('character-select');
        const content = scr ? scr.querySelector('.screen-content') : null;
        const cards = [...document.querySelectorAll('#character-grid .character-card')];
        const first = cards.find(c => !c.classList.contains('locked')) || cards[0];
        const rect = e => { if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
        let hit = null;
        if (first) {
          const b = first.getBoundingClientRect();
          const el = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
          hit = el ? (el.className || '').toString().slice(0, 40) : null;
        }
        const grid = document.getElementById('character-grid');
        return {
          active: !!(scr && scr.classList.contains('active')),
          contentW: rect(content) ? rect(content).w : 0,
          overflowY: content ? getComputedStyle(content).overflowY : '',
          cards: cards.length,
          card0: rect(first), hit: hit,
          cols: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0,
          docW: document.documentElement.scrollWidth, inner: innerWidth,
          btnH: rect(document.getElementById('confirm-character')).h
        };
      });

      report('E1 ' + vp.name + ' 选角屏可用（卡片渲染/内容撑满/可滚动/网格/按钮）',
        r.active && r.cards >= 10 && r.contentW >= vp.w - 80 && r.overflowY === 'auto' &&
        r.cols >= 2 && r.btnH >= 44 && r.docW <= r.inner + 2,
        r);

      // 真实触屏 tap 第一张已解锁卡片 → 应选中且确认按钮解禁
      let tap = { selected: null, btnDisabled: true };
      if (r.card0 && r.card0.w > 0) {
        await p.touchscreen.tap(r.card0.x + r.card0.w / 2, r.card0.y + r.card0.h / 2);
        await p.waitForTimeout(250);
        tap = await p.evaluate(() => {
          const sel = document.querySelector('#character-grid .character-card.selected');
          const btn = document.getElementById('confirm-character');
          return { selected: sel ? sel.dataset.charId : null, btnDisabled: btn ? btn.disabled : true };
        });
      }
      report('E2 ' + vp.name + ' 触屏点选角色成功（selected + 确认按钮解禁）',
        !!tap.selected && tap.btnDisabled === false && errs.length === 0,
        { tap, errs: errs.slice(0, 2) });
    } catch (e) {
      report('E ' + vp.name + ' 流程异常', false, e.message.slice(0, 140));
    }
    await ctx.close();
  }
  await browser.close();
}

(async () => {
  await run();
  const pass = results.filter(r => r.ok).length;
  console.log('\n==== ' + pass + '/' + results.length + ' 通过 ====');
  if (pass !== results.length) {
    console.log('FAILED: ' + results.filter(r => !r.ok).map(r => r.name).join(' | '));
    process.exit(1);
  }
})();
