/**
 * v33.00 运行时验证 + 截图：Canvas 程序化粒子 / 自绘技能图标 / 击杀重叠收敛
 * 用法: node tools/shot_v3300_fx.js
 */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const OUT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/_shots';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 620 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const sp = document.querySelector('.splash-overlay'); if (sp) sp.style.display = 'none';
    window.__gosSkipStory = true;
  });
  // 进入 PVE 战斗
  await page.evaluate(() => {
    try { window.PVE.resetSave(); } catch (e) {}
    try { window.PVE.enter(); window.PVE.closeModal(); } catch (e) {}
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => { try { window.PVE.startStage('1-1'); } catch (e) {} });
  await page.waitForTimeout(2800);

  /* ---- 断言 1：Canvas 引擎已初始化 ---- */
  const fxInit = await page.evaluate(() => ({
    hasFX: !!window.FX,
    stats: window.FX ? window.FX.stats() : null,
    canvas: (() => { const c = document.getElementById('fx-canvas'); return c ? { w: c.width, h: c.height } : null; })()
  }));
  console.log('FX_INIT:', JSON.stringify(fxInit));

  /* ---- 断言 2：自绘技能图标已渲染（SVG 存在、emoji 文本被替换） ---- */
  const glyphInfo = await page.evaluate(() => {
    const spans = Array.from(document.querySelectorAll('#skills-bar .skill-icon'));
    return {
      count: spans.length,
      svgCount: spans.filter(s => s.querySelector('svg.glyph-glyph')).length,
      glyphKinds: spans.map(s => { const g = s.querySelector('svg.glyph-glyph'); return g ? g.getAttribute('class') : null; })
    };
  });
  console.log('GLYPH:', JSON.stringify(glyphInfo));

  /* ---- 触发大量 Canvas 粒子（模拟多目标技能连招，验证不卡顿/无DOM爆炸） ---- */
  const burstResult = await page.evaluate(() => {
    const FX = window.FX;
    FX.resize(); // 确保画布尺寸就绪（boot 时棋盘可能未布局）
    const cv = document.getElementById('fx-canvas');
    const w = cv ? cv.clientWidth : 400, h = cv ? cv.clientHeight : 400;
    // 8 组爆发 + 斩击 + 龙卷
    for (let i = 0; i < 8; i++) {
      FX.burst(w * (0.2 + 0.6 * Math.random()), h * (0.25 + 0.5 * Math.random()),
        ['fire', 'ice', 'heal', 'purple'][i % 4], 22);
    }
    FX.slash(w * 0.5, h * 0.5, 'fireSlash', { rotate: 35, radius: 60 });
    FX.tornado(w * 0.72, h * 0.6, { hex: 'wither' });
    FX.ring(w * 0.3, h * 0.7, 'energy', { speed: 180 });
    return FX.stats();
  });
  console.log('BURST_STATS:', JSON.stringify(burstResult));
  await page.waitForTimeout(120); // 粒子动画进行中截图
  await page.screenshot({ path: OUT + '/v3300_canvas_particles.png' });

  /* ---- 击杀重叠收敛：触发 4 连杀 ---- */
  await page.evaluate(() => {
    const KF = window.__killFeed;
    const g = window.__game || {};
    let myId = g.game && g.game.myId;
    if (myId == null) { myId = '__shot_killer__'; try { g.game.myId = myId; } catch (e) {} }
    KF.reset();
    ['僵尸', '恼鬼', '精灵射手', '实体303'].forEach((n, i) => KF.show({
      killerId: myId, victimName: n,
      summonType: ['zombie', 'vex', 'spirit_archer', null][i]
    }));
  });
  const feedState = await page.evaluate(() => {
    const heads = Array.from(document.querySelectorAll('#kill-feed-heads .kill-feed-head'));
    const wrap = document.getElementById('kill-feed-heads');
    return {
      headCount: heads.length,
      wrapWidth: wrap ? Math.round(wrap.getBoundingClientRect().width) : 0,
      latestCount: heads.filter(h => h.classList.contains('latest')).length,
      state: window.__killFeed.state().count
    };
  });
  console.log('KILLFEED:', JSON.stringify(feedState));
  await page.waitForTimeout(150);
  await page.screenshot({ path: OUT + '/v3300_killfeed_overlap.png' });

  /* ---- 性能断言：粒子消散后 rAF 停止 ---- */
  await page.waitForTimeout(1600);
  const settled = await page.evaluate(() => window.FX.stats());
  console.log('SETTLED:', JSON.stringify(settled));

  console.log('PAGE_ERRORS:', JSON.stringify(errors));
  await browser.close();

  // 汇总
  const ok = fxInit.hasFX && fxInit.stats.canvas && glyphInfo.count > 0 &&
    glyphInfo.svgCount === glyphInfo.count && burstResult.active > 0 &&
    feedState.headCount === 4 && feedState.latestCount === 1 &&
    settled.active === 0 && settled.running === false && errors.length === 0;
  console.log(ok ? 'RESULT: ALL OK' : 'RESULT: CHECK ABOVE');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
