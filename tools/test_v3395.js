/* v33.95 专项：特效轻量化 / 极简表现 / 动态颜色 / 不盖角色 / 减卡顿
 * ①fx-engine.js 集中轻量化档位 FX_LITE（发射数/尺寸/时长/透明度/DPR/刀光分段系数）
 * ②生命周期色阶渐变（phaseSprite，纯 canvas 缓存，零每帧分配）
 * ③不盖角色：.fx-canvas 整体透明度 + reduced-motion 降级；跳字上限 40→24
 * ④版本串同步：fx-engine.js?v=9 / board.css?v=118 / js/game.js?v=225 / sw 1.3.252 / v33.95
 * ⑤e2e：运行时 window.FX.stats().lite 暴露档位、无 JS 错误、实际发射粒子数被削减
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
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const bc = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

/* ===== 静态接线 ===== */
report('S1 FX_LITE 集中档位落地（单变量可调）',
  fx.includes('var FX_LITE = {') &&
  fx.includes('emission: 0.55') && fx.includes('size: 0.72') &&
  fx.includes('life: 0.68') && fx.includes('alpha: 0.72') &&
  fx.includes('dpr: 1.25') && fx.includes('bladeSteps: 8') &&
  fx.includes('colorPhase: true') && fx.includes('phaseSteps: 4'));

report('S2 硬上限 PARTICLE_CAP=260 字面量保留（历史测试兼容）',
  fx.includes('var PARTICLE_CAP = 260;') &&
  fx.includes('if (live.length >= PARTICLE_CAP) { give(p); return null; }') &&
  fx.includes('if (pool.length < PARTICLE_CAP) pool.push(p);'));

report('S3 五个 emit 统一乘 emission 系数',
  fx.includes('count * scale * FX_LITE.emission') &&
  fx.includes('10 * scale * FX_LITE.emission') &&
  fx.includes('22 * scale * FX_LITE.emission') &&
  fx.includes('len / 12)) * scale * FX_LITE.emission') &&
  fx.includes('20 * scale * FX_LITE.emission'));

report('S4 尺寸/时长/透明度系数全链路',
  fx.includes('(opts.sizeMul || 1) * FX_LITE.size') &&
  fx.includes('rand(0.42, 0.78) * FX_LITE.life') &&
  fx.includes('rand(0.3, 0.52) * FX_LITE.life') &&
  fx.includes('rand(0.6, 1.05) * FX_LITE.life') &&
  fx.includes('rand(0.24, 0.42) * FX_LITE.life') &&
  fx.includes('rand(0.38, 0.55) * FX_LITE.life') &&
  fx.includes('* FX_LITE.alpha'));

report('S5 DPR 上限 1.25 + 刀光分段 8',
  fx.includes('FX_LITE.dpr); // v33.95') && fx.includes('var steps = FX_LITE.bladeSteps;'));

report('S6 动态色阶渐变 phaseSprite（4 档缓存，生命周期查表）',
  fx.includes('function phaseSprite(rgb, t)') &&
  fx.includes('var idx = Math.min(steps - 1, Math.max(0, Math.floor(t * steps)))') &&
  fx.includes('glowCache[key]') &&
  fx.includes('phaseSprite(p.rgb, t)') &&
  fx.includes('if (FX_LITE.colorPhase) {'));

report('S7 warmup 预热色阶缓存 + stats/FX 暴露档位',
  fx.includes('for (var s = 0; s < FX_LITE.phaseSteps; s++) phaseSprite') &&
  fx.includes('lite: FX_LITE') &&
  fx.includes('setTint: setTint, stats: stats, colors: COLORS, lite: FX_LITE'));

report('S8 不盖角色：fx-canvas 整体透明度 + reduced-motion',
  bc.includes('.fx-canvas {') && bc.includes('opacity: 0.88;') &&
  bc.includes('@media (prefers-reduced-motion: reduce)') && bc.includes('.fx-canvas { opacity: 0.5; }'));

report('S9 跳字上限 40→24',
  gj.includes('fxTrimLayer(layer, 24);') && gj.includes('fxTrimLayer(_ftLayer, 24);') &&
  !gj.includes('fxTrimLayer(layer, 40);'));

report('S10 版本串同步',
  idx.includes('css/board.css?v=118') && idx.includes('js/fx-engine.js?v=9') &&
  idx.includes('js/game.js?v=225') && idx.includes('v1.0.1 · 点击检查更新') &&
  sw.includes('mc-card-battle-v1.3.252'));

/* ===== e2e ===== */
async function e2e() {
  let chromium;
  try { chromium = require('playwright-core').chromium; }
  catch (e) { report('E0 playwright-core 可用', false); return; }
  const candidates = [
    process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
  ];
  const exe = candidates.find(p => fs.existsSync(p));
  const browser = await chromium.launch({ headless: true, executablePath: exe, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.FX && typeof window.FX.stats === 'function', { timeout: 10000 });
  await page.evaluate(() => { const s = document.querySelector('.splash-overlay'); if (s) s.style.display = 'none'; });

  const st = await page.evaluate(() => window.FX.warmup());
  report('E1 运行时 FX_LITE 档位暴露',
    st && st.lite && st.lite.emission === 0.55 && st.lite.dpr === 1.25 && st.lite.colorPhase === true, st && st.lite);
  report('E2 色阶缓存预热（colors × 多档）', st && st.colors > 16, st && st.colors);

  // 发射数削减：同样 count=100，active 应 ≤ 100*0.55 向上取整附近的量（含粒子上限保护）
  const emit = await page.evaluate(() => {
    window.FX.clear();
    window.FX.burst(100, 100, 'fire', 100, {});
    return window.FX.stats().active;
  });
  report('E3 burst 发射数被 emission 削减（100→约55，≤70）', emit > 0 && emit <= 70, emit);

  const cssOpacity = await page.evaluate(() => {
    const c = document.getElementById('fx-canvas');
    return c ? getComputedStyle(c).opacity : null;
  });
  report('E4 fx-canvas 运行时透明度 < 1（不盖角色）', cssOpacity !== null && parseFloat(cssOpacity) < 1, cssOpacity);

  report('E5 无页面 JS 错误', errs.length === 0, errs);
  await browser.close();
}

(async () => {
  await e2e();
  console.log('\n========== 结果汇总 ==========');
  console.log((fail === 0 ? 'PASS' : 'FAIL') + ' ' + pass + '/' + (pass + fail));
  process.exit(fail === 0 ? 0 : 1);
})();
