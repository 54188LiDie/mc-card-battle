/** 压力探针：连续特效爆发 + 渲染，定位掉帧来源 */
const fs = require('fs');
const path = require('path');
let pw;
try { pw = require('playwright-core'); }
catch (e) { pw = require(path.join(process.cwd(), 'node_modules', 'playwright-core')); }
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));

(async () => {
  const b = await pw.chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 900, height: 430 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await p.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !!window.PVE && !!window.FX, { timeout: 15000 });
  await p.evaluate(() => {
    const sp = document.getElementById('splash-overlay'); if (sp) sp.style.display = 'none';
    window.PVE.resetSave();
    const s = window.PVE.state(); s.giftTen = 0; window.PVE.save();
    window.PVE.enter(); window.PVE.closeModal();
  });
  await p.waitForTimeout(300);
  await p.evaluate(() => window.PVE.startStage('1-1'));
  await p.waitForTimeout(1200);
  for (let i = 0; i < 14; i++) {
    await p.evaluate(() => { const btn = document.querySelector('.gos-dlg-skip'); if (btn) btn.click(); });
    await p.waitForTimeout(100);
  }
  await p.waitForTimeout(1200);

  const out = await p.evaluate(async () => {
    const res = { longTasks: [], fxMs: [], frames: [] };
    let po = null;
    try {
      po = new PerformanceObserver(list => { for (const e of list.getEntries()) res.longTasks.push(Math.round(e.duration)); });
      po.observe({ entryTypes: ['longtask'] });
    } catch (e) {}
    const fxKeys = Object.keys(window.FX);

    // 压力：同一帧内爆发大量粒子（模拟大招+连招同时命中）
    const t0 = performance.now();
    let burstCount = 0;
    for (let i = 0; i < 200; i++) {
      const t = performance.now();
      try { window.FX.burst(400 + (i % 100), 200 + (i % 50), ['fire','lightning','physical','ice'][i % 4], 20); burstCount++; }
      catch (e) {}
      res.fxMs.push(+(performance.now() - t).toFixed(3));
    }
    // 爆发后立即采样帧率
    let last = performance.now(); const f0 = last;
    await new Promise(resolve => {
      function tick(ts) { res.frames.push(ts - last); last = ts; if (ts - f0 < 2500) requestAnimationFrame(tick); else resolve(); }
      requestAnimationFrame(tick);
    });
    if (po) po.disconnect();
    const poolStats = typeof window.__fxPoolStats === 'function' ? window.__fxPoolStats() : null;
    return { ...res, fxKeys, burstCount, poolStats, domNodes: document.querySelectorAll('*').length };
  });

  const avg = a => a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : 0;
  const mx = a => a.length ? Math.max(...a) : 0;
  const frames = out.frames.slice(2).filter(x => x > 0);
  const long = out.longTasks.filter(x => x >= 50);
  const slow = frames.filter(x => x > 25).length;
  console.log('=== 压力探针结果 ===');
  console.log('FX keys:', JSON.stringify(out.fxKeys));
  console.log('burst 调用:', out.burstCount, '次, 单次耗时 平均', avg(out.fxMs) + 'ms', '最大', mx(out.fxMs) + 'ms');
  console.log('爆发后帧率: 平均', avg(frames) + 'ms', '≈', frames.length && avg(frames) ? Math.round(1000 / avg(frames)) : 0, 'FPS', ' 慢帧(>25ms):', slow, '/', frames.length);
  console.log('长任务(>=50ms):', long.length, '最长', long.length ? Math.max(...long) + 'ms' : '0ms');
  console.log('FX 池状态:', JSON.stringify(out.poolStats));
  console.log('DOM 节点:', out.domNodes);
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
