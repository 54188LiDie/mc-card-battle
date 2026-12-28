/* v34.00 专项：引擎基础架构优化——fx-engine 尺寸热路径去 DOM 读
 * ①新增 ResizeObserver 尺寸观察器，emit 热路径（burst/slash/tornado/beam/ring）不再逐次读 clientWidth/Height
 * ②ensureSize() RO 就绪时直接返回（零 DOM 读），无 RO 老 WebView 保留同步 fallback
 * ③stats() 暴露 sizeRO 供断言；保留所有历史字面量（FX_LITE/PARTICLE_CAP）
 * ④运行时：RO 接管、热路径真零 DOM 读（spy getElementById 计数）、帧率无回退、粒子仍正确发射
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const fx = fs.readFileSync(path.join(WWW, 'js', 'fx-engine.js'), 'utf8');

/* ===== 静态接线 ===== */
report('S1 新增尺寸观察器变量 _sizeRO',
  fx.includes('var _sizeRO = null;') && fx.includes('function installSizeObserver()'));
report('S2 ensureSize 热路径 RO 就绪直接返回（零 DOM 读）',
  /function ensureSize\(\) \{[\s\S]{0,160}if \(_sizeRO\) return;[\s\S]{0,80}热路径不碰 DOM/.test(fx));
report('S3 无 RO 时保留同步 fallback（clientWidth/clientHeight）',
  fx.includes("var bc = document.getElementById('board-container');") &&
  fx.includes('var w = bc.clientWidth, h = bc.clientHeight;') &&
  /if \(_sizeRO\) return;/.test(fx));
report('S4 boot 安装尺寸观察器（installSizeObserver 调用）',
  /function boot\(\)[\s\S]{0,500}installSizeObserver\(\);/.test(fx));
report('S5 ResizeObserver 回调去抖动（仅尺寸变化才 resize）',
  /new ResizeObserver\(function \(\) \{[\s\S]{0,200}Math\.abs\(w - cssW\) > 1 \|\| Math\.abs\(h - cssH\) > 1\) resize\(\);/.test(fx));
report('S6 老环境 RO 不支持时 try/catch 回退',
  fx.includes('} catch (e) { _sizeRO = null; }') && fx.includes('保持同步 fallback'));
report('S7 stats 暴露 sizeRO 测试钩子',
  fx.includes('sizeRO: !!_sizeRO'));
report('S8 保留历史字面量 PARTICLE_CAP/FX_LITE（不误伤旧断言）',
  fx.includes('var PARTICLE_CAP = 260;') &&
  fx.includes('if (live.length >= PARTICLE_CAP) { give(p); return null; }') &&
  fx.includes('var FX_LITE = {') && fx.includes('emission: 0.55') && fx.includes('dpr: 1.25'));
report('S9 5 个 emit API 仍经 ensureSize 入口（热路径统一）',
  (fx.match(/ensureSize\(\);/g) || []).length >= 5);

/* ===== 运行时 e2e ===== */
async function e2e() {
  const pw = require(path.join(ROOT, 'node_modules', 'playwright-core'));
  const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
  const browser = await pw.chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 900, height: 430 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.FX && typeof window.FX.stats === 'function', { timeout: 10000 });
  await page.evaluate(() => { const s = document.querySelector('.splash-overlay'); if (s) s.style.display = 'none'; });

  const st = await page.evaluate(() => window.FX.warmup());
  report('E1 RO 已接管尺寸热路径（sizeRO=true）', st && st.sizeRO === true, st && st.sizeRO);

  // 核心验证：spy document.getElementById('board-container') 计数，emit 时不应再读
  const spy = await page.evaluate(() => {
    window.FX.clear();
    const orig = document.getElementById.bind(document);
    let bcReads = 0;
    document.getElementById = function (id) {
      if (id === 'board-container') bcReads++;
      return orig(id);
    };
    // 连续 50 次 burst（bridge 热路径），RO 就绪时不应触发 board-container 读取
    for (let i = 0; i < 50; i++) window.FX.burst(100 + (i % 50), 100, 'fire', 12);
    document.getElementById = orig;
    return { bcReads, active: window.FX.stats().active };
  });
  report('E2 emit 热路径零 DOM 读（50 次 burst 不读 board-container）',
    spy.bcReads === 0, spy);
  report('E3 粒子仍正确发射（active>0 且 ≤ 上限）',
    spy.active > 0 && spy.active <= 260, spy.active);

  // 帧率无回退：emit 后采样 1 秒
  const fps = await page.evaluate(async () => {
    const frames = [];
    const t0 = performance.now(); let last = t0;
    await new Promise(res => {
      function tick(ts) { frames.push(ts - last); last = ts; if (ts - t0 < 1000) requestAnimationFrame(tick); else res(); }
      requestAnimationFrame(tick);
    });
    const f = frames.slice(2).filter(x => x > 0);
    const avg = f.length ? f.reduce((a, b) => a + b, 0) / f.length : 999;
    return { frames: f.length, avg: +avg.toFixed(1) };
  });
  report('E4 帧率无回退（平均帧间隔 < 22ms）', fps.avg < 22, fps);

  // 尺寸变化后 RO 能异步校准（需进入战斗态，非战斗态 board-container 尺寸为 0）
  await page.evaluate(() => {
    window.PVE.resetSave(); const s = window.PVE.state(); s.giftTen = 0; window.PVE.save();
    window.PVE.enter(); window.PVE.closeModal();
  });
  await page.waitForTimeout(250);
  await page.evaluate(() => window.PVE.startStage('1-1'));
  await page.waitForTimeout(1000);
  for (let i = 0; i < 10; i++) {
    await page.evaluate(() => { const btn = document.querySelector('.gos-dlg-skip'); if (btn) btn.click(); });
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(600);
  const roSync = await page.evaluate(async () => {
    const bc = document.getElementById('board-container');
    const c = document.getElementById('fx-canvas');
    const before = { w: c.width, h: c.height, bcW: bc.clientWidth };
    const oldW = bc.style.width;
    bc.style.width = Math.max(50, bc.clientWidth - 20) + 'px';
    await new Promise(r => setTimeout(r, 200));
    const mid = { w: c.width, h: c.height, bcW: bc.clientWidth };
    bc.style.width = oldW;
    return { before, mid, changed: mid.w !== before.w || mid.h !== before.h };
  });
  report('E5 容器尺寸变化后 RO 异步校准 canvas', roSync.before.bcW > 0 && roSync.changed, roSync);

  report('E6 无页面 JS 错误', errs.length === 0, errs);
  await browser.close();
}

(async () => {
  await e2e();
  console.log('\n========== 结果汇总 ==========');
  console.log((fail === 0 ? 'PASS' : 'FAIL') + ' ' + pass + '/' + (pass + fail));
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
