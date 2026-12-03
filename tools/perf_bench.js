/* 临时：手机端性能诊断 —— 字段变化率 / DOM 累积 / 浏览器指标 */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';
const DURATION = Number(process.env.DIAG_MS || 20000);

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 900, height: 480 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    window.__gosSkipStory = true; window.PVE.resetSave();
    window.PVE.enter(); window.PVE.closeModal();
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => { if (window.__game) window.__game.game = { board: null, players: [], myHand: [], log: [] }; });
  await page.evaluate(() => window.PVE.startStage('1-1'));

  let ok = false;
  for (let i = 0; i < 80; i++) {
    ok = await page.evaluate(() => {
      const g = window.__game && window.__game.game;
      return !!(g && g.mode === 'pve' && g.players && g.players.length);
    });
    if (ok) break;
    await page.waitForTimeout(150);
  }
  console.log('>>> battleReady=' + ok);
  if (!ok) { console.log('errs', errs); await browser.close(); return; }

  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');

  await page.evaluate(() => {
    window.__perf = {
      msgs: 0, bytes: 0, byType: {}, fields: {}, changed: {}, prev: null,
      longTasks: [], frames: [], rectCalls: 0
    };
    const origRect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () { window.__perf.rectCalls++; return origRect.call(this); };
    const rooms = window.LocalGameServer && window.LocalGameServer._lobby && window.LocalGameServer._lobby.rooms;
    if (rooms) rooms.forEach(r => {
      if (!r || !r.players) return;
      r.players.forEach(p => {
        if (!p.ws || !p.ws.onmessage) return;
        const orig = p.ws.onmessage;
        p.ws.onmessage = function (ev) {
          const s = window.__perf;
          s.msgs++; s.bytes += (ev.data ? ev.data.length : 0);
          let m = null; try { m = JSON.parse(ev.data); } catch (e) {}
          const t = m ? m.type : '?';
          s.byType[t] = (s.byType[t] || 0) + 1;
          if (t === 'game_update' && m && m.data) {
            const d = (m.data.data && typeof m.data.data === 'object') ? m.data.data : m.data;
            Object.keys(d).forEach(k => s.fields[k] = (s.fields[k] || 0) + 1);
            if (s.prev) {
              Object.keys(d).forEach(k => {
                if (k === 'event') return;
                let same = false;
                try { same = JSON.stringify(d[k]) === JSON.stringify(s.prev[k]); } catch (e) {}
                if (!same) s.changed[k] = (s.changed[k] || 0) + 1;
              });
            }
            s.prev = d;
          }
          return orig.call(this, ev);
        };
      });
    });
    try {
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) window.__perf.longTasks.push(Math.round(e.duration));
      }).observe({ entryTypes: ['longtask'] });
    } catch (e) {}
    let last = 0;
    function tick(t) { if (last) window.__perf.frames.push(t - last); last = t; if (window.__perf.frames.length < 3000) requestAnimationFrame(tick); }
    requestAnimationFrame(tick);
  });

  const snap = () => page.evaluate(() => ({
    nodes: document.getElementsByTagName('*').length,
    anims: (document.getAnimations ? document.getAnimations().length : -1),
    cells: document.querySelectorAll('.board-cell').length,
    particles: document.querySelectorAll('.particle').length,
    effects: document.querySelectorAll('#effects-layer > *').length
  }));
  const metrics = async () => {
    const { metrics: ms } = await cdp.send('Performance.getMetrics');
    const o = {}; ms.forEach(m => o[m.name] = m.value); return o;
  };

  const before = await snap();
  const m0 = await metrics();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  const t0 = Date.now();
  let ends = 0;
  while (Date.now() - t0 < DURATION) {
    await page.evaluate(() => {
      const b = document.getElementById('end-turn-btn');
      if (b && b.style.display !== 'none' && !b.disabled) b.click();
    }).catch(() => {});
    ends++;
    await page.waitForTimeout(400);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const after = await snap();
  const m1 = await metrics();
  const stats = await page.evaluate(() => {
    const s = window.__perf;
    const f = s.frames.filter(x => x > 0 && x < 3000).slice(10);
    f.sort((a, b) => a - b);
    return {
      msgs: s.msgs, bytes: s.bytes, byType: s.byType, fields: s.fields, changed: s.changed,
      rectCalls: s.rectCalls,
      longTasks: s.longTasks.length, longTaskSum: s.longTasks.reduce((a, b) => a + b, 0),
      longTaskMax: s.longTasks.length ? Math.max.apply(null, s.longTasks) : 0,
      frames: f.length,
      p50: f.length ? Math.round(f[Math.floor(f.length * .5)]) : 0,
      p90: f.length ? Math.round(f[Math.floor(f.length * .9)]) : 0,
      max: f.length ? Math.round(f[f.length - 1]) : 0
    };
  });

  console.log('\n>>> === ' + DURATION + 'ms CPUx4 endTurn=' + ends + ' ===');
  console.log('>>> msgs=' + stats.msgs + ' bytes=' + stats.bytes + ' avg=' + Math.round(stats.bytes / Math.max(1, stats.msgs)) + 'B  ' + JSON.stringify(stats.byType));
  console.log('>>> rectCalls=' + stats.rectCalls + ' (per msg=' + (stats.rectCalls / Math.max(1, stats.msgs)).toFixed(1) + ')');
  console.log('>>> longTasks=' + stats.longTasks + ' sum=' + stats.longTaskSum + 'ms max=' + stats.longTaskMax + 'ms');
  console.log('>>> frames=' + stats.frames + ' p50=' + stats.p50 + ' p90=' + stats.p90 + ' max=' + stats.max);
  console.log('>>> DOM before=' + JSON.stringify(before) + '\n>>> DOM after =' + JSON.stringify(after));
  const keys = ['LayoutDuration', 'RecalcStyleDuration', 'ScriptDuration', 'TaskDuration', 'LayoutCount', 'RecalcStyleCount', 'JSHeapUsedSize', 'Nodes'];
  console.log('>>> metrics delta: ' + keys.map(k => k + '=' + ((m1[k] || 0) - (m0[k] || 0)).toFixed(3)).join('  '));
  console.log('>>> --- game_update 字段：出现次数 / 相对上条变化次数 ---');
  Object.keys(stats.fields).sort((a, b) => stats.fields[b] - stats.fields[a]).forEach(k => {
    console.log('>>>   ' + k.padEnd(24) + String(stats.fields[k]).padStart(4) + ' / ' + String(stats.changed[k] || 0).padStart(4) +
      '  (' + Math.round(100 * (stats.changed[k] || 0) / stats.fields[k]) + '% changed)');
  });
  console.log('>>> pageErrors=' + errs.length + (errs.length ? ' :: ' + errs.slice(0, 2).join(' | ') : ''));
  await browser.close();
})().catch(e => { console.error('DIAG ERR', e); process.exit(1); });
