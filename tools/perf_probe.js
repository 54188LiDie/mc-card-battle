/** 性能探针：实测战斗页帧率/长任务/DOM节点/布局次数，数据驱动优化 */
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
  await p.waitForFunction(() => !!window.PVE && !!window.selectMap, { timeout: 15000 });

  // 进入战斗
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
    await p.waitForTimeout(120);
  }
  await p.waitForTimeout(1500);

  // 注入性能观测：rAF 帧间隔 + PerformanceObserver 长任务 + layout 计数
  const metrics = await p.evaluate(async () => {
    const result = { frames: [], longTasks: [], domNodes: 0, layoutCount: 0 };
    // 长任务观测
    let po = null;
    try {
      po = new PerformanceObserver(list => {
        for (const e of list.getEntries()) result.longTasks.push(Math.round(e.duration));
      });
      po.observe({ entryTypes: ['longtask'] });
    } catch (e) {}
    // rAF 帧间隔采样 3 秒
    const t0 = performance.now();
    let last = t0;
    await new Promise(resolve => {
      function tick(ts) {
        result.frames.push(ts - last); last = ts;
        if (ts - t0 < 3000) requestAnimationFrame(tick); else resolve();
      }
      requestAnimationFrame(tick);
    });
    if (po) po.disconnect();
    result.domNodes = document.querySelectorAll('*').length;
    // 主动触发一次布局，测强制同步布局成本
    const lt = performance.now();
    document.body.getBoundingClientRect();
    result.layoutProbeMs = +(performance.now() - lt).toFixed(2);
    return result;
  });

  const frames = metrics.frames.slice(2).filter(x => x > 0);
  frames.sort((a, b) => a - b);
  const pct = q => frames.length ? Math.round(frames[Math.floor(frames.length * q)]) : 0;
  const avg = frames.length ? Math.round(frames.reduce((a, b) => a + b, 0) / frames.length) : 0;
  const long = metrics.longTasks.filter(x => x >= 50);
  console.log('=== 性能探针结果（战斗页 3 秒采样）===');
  console.log('帧数:', frames.length, ' 平均帧间隔:', avg + 'ms', ' P50:', pct(0.5) + 'ms', ' P95:', pct(0.95) + 'ms', ' P99:', pct(0.99) + 'ms');
  console.log('估算帧率:', frames.length && avg ? Math.round(1000 / avg) : 0, 'FPS');
  console.log('长任务(>=50ms)数量:', long.length, ' 最长:', long.length ? Math.max(...long) + 'ms' : '0ms', ' 全部:', JSON.stringify(long));
  console.log('DOM 节点总数:', metrics.domNodes);
  console.log('强制布局探测耗时:', metrics.layoutProbeMs + 'ms');
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
