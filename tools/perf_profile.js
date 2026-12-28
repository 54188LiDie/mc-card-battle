/** CPU 采样剖析：录制战斗期间 CPU 热点函数，数据驱动定位 */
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
  const cdp = await p.context().newCDPSession(p);
  await p.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !!window.PVE && !!window.FX, { timeout: 15000 });
  await p.evaluate(() => {
    const sp = document.getElementById('splash-overlay'); if (sp) sp.style.display = 'none';
    window.PVE.resetSave(); const s = window.PVE.state(); s.giftTen = 0; window.PVE.save();
    window.PVE.enter(); window.PVE.closeModal();
  });
  await p.waitForTimeout(300);
  await p.evaluate(() => window.PVE.startStage('1-1'));
  await p.waitForTimeout(1200);
  for (let i = 0; i < 14; i++) {
    await p.evaluate(() => { const btn = document.querySelector('.gos-dlg-skip'); if (btn) btn.click(); });
    await p.waitForTimeout(100);
  }
  await p.waitForTimeout(1000);

  // CPU Profiler 采样 4 秒，期间持续触发特效+渲染
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 100 });
  await cdp.send('Profiler.start');
  await p.evaluate(async () => {
    for (let i = 0; i < 60; i++) {
      try { window.FX.burst(400 + (i % 100), 200, ['fire','lightning','physical'][i % 3], 15); } catch (e) {}
      await new Promise(r => requestAnimationFrame(r));
    }
  });
  await p.waitForTimeout(1500);
  const { profile } = await cdp.send('Profiler.stop');

  // 聚合自身耗时（self time）
  const nodes = profile.nodes;
  const idToNode = new Map();
  nodes.forEach(n => idToNode.set(n.id, n));
  const selfTicks = new Map();
  const totalSamples = profile.samples.length;
  profile.samples.forEach(id => selfTicks.set(id, (selfTicks.get(id) || 0) + 1));
  const top = [];
  selfTicks.forEach((ticks, id) => {
    const n = idToNode.get(id);
    if (!n) return;
    const f = n.callFrame;
    top.push({ fn: f.functionName || '(anonymous)', url: (f.url || '').split('/').pop(), line: f.lineNumber + 1, ticks, pct: +(ticks / totalSamples * 100).toFixed(1) });
  });
  top.sort((a, b) => b.ticks - a.ticks);
  console.log('=== CPU 采样剖析（4秒, 总样本', totalSamples, '）===');
  console.log('热点函数 Top 20 (self time):');
  top.slice(0, 20).forEach((x, i) => console.log(`  ${i + 1}. ${x.pct}%\t${x.fn}\t${x.url}:${x.line}`));
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
