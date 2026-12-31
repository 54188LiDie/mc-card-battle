/**
 * v33.10 预加载专项：进局前提前加载 + 经验条加载动画
 *  静态：模块接线 / 资源版本 / 经验条结构
 *  运行时：预热任务真实完成、FX 对象池、加载条推进与收起
 * 前置: node tools/static-8899.js
 * 用法: node tools/test_v3310_preload.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require(path.join(ROOT, 'node_modules', 'playwright-core')); }
const CHROME = [
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
].find(p => p && fs.existsSync(p));

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const game = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const fx = fs.readFileSync(path.join(WWW, 'js', 'fx-engine.js'), 'utf8');
const pre = fs.readFileSync(path.join(WWW, 'js', 'battle-preload.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');

/* ================= 静态 ================= */
report('S1 预加载模块已引入 / 版本 bump',
  html.includes('js/battle-preload.js?v=2') && html.includes('js/game.js?v=227') &&
  html.includes('fx-engine.js?v=9') && html.includes('css/style.css?v=27') &&
  sw.includes('mc-card-battle-v1.3.255') && sw.includes('/public/js/battle-preload.js'));
report('S2 进局加载层使用经验条结构',
  ['battle-xp-fill', 'battle-xp-num', 'battle-status', 'loading-xp-shimmer', 'xp-fill-seg']
    .every(id => html.includes(id)) && !html.includes('game-loading-spinner'));
report('S3 FX 引擎提供 warmup 预热接口',
  fx.includes('function warmup()') && fx.includes('warmup: warmup') &&
  fx.includes('glowSprite(COLORS[k])') && fx.includes('pool.length < 120'));
report('S4 预热任务覆盖引擎/音频/贴图/棋盘/字体',
  ['warmFx', 'warmAudio', 'warmImages', 'warmBoard', 'warmFonts'].every(n => pre.includes('function ' + n)) &&
  pre.includes('AudioSystem.preload()') && pre.includes('document.fonts.ready') &&
  pre.includes("className = 'board-cell plain'"));
report('S5 菜单意图与空闲时机触发预热',
  game.includes("window.BattlePreload.warm('idle')") &&
  game.includes("window.BattlePreload.warm('intent:' + id)") &&
  game.includes("window.BattlePreload.warm('battle')"));
report('S6 进局显示经验条、开局冲满再收起',
  game.includes('window.BattleLoading.show(text)') && game.includes('window.BattleLoading.complete()') &&
  pre.includes('function tick()') && pre.includes('L.completing') && pre.includes('S.progress'));
report('S7 加载条不被 CSS 过渡拖慢',
  css.includes('#battle-xp-fill { transition: none; }'));

/* ================= 浏览器运行时 ================= */
(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://127.0.0.1:8899/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.BattlePreload && !!window.BattleLoading && !!window.FX, { timeout: 15000 });

  await page.waitForTimeout(1600);
  const init = await page.evaluate(() => window.BattlePreload.state());
  report('R1 预热已在菜单空闲自动启动', init.started === true, init);

  await page.waitForFunction(() => window.BattlePreload.state().done, { timeout: 20000 });
  const done = await page.evaluate(() => ({ bp: window.BattlePreload.state(), fx: window.FX.stats() }));
  report('R2 预热任务全部完成且进度 100%', done.bp.done && done.bp.progress === 100, done.bp);
  report('R3 粒子对象池/发光贴图已提前建好', done.fx.pooled >= 120 && done.fx.colors >= 14, done.fx);

  await page.evaluate(() => window.BattleLoading.show('正在加载战场...'));
  const s0 = await page.evaluate(() => ({
    display: document.getElementById('game-loading-overlay').style.display,
    text: document.getElementById('game-loading-text').textContent,
    w: parseFloat(document.getElementById('battle-xp-fill').style.width) || 0
  }));
  report('R4 经验条加载层正常显示', s0.display === 'flex' && s0.text === '正在加载战场...', s0);
  await page.waitForTimeout(420);
  const s1 = await page.evaluate(() => ({
    w: parseFloat(document.getElementById('battle-xp-fill').style.width) || 0,
    lv: document.getElementById('battle-xp-num').textContent,
    status: document.getElementById('battle-status').textContent
  }));
  report('R5 经验条随预热进度真实推进', s1.w > s0.w && s1.w > 20 && Number(s1.lv) > 0, { s0, s1 });
  report('R6 状态文字可见', !!s1.status && s1.status.length > 0, s1.status);

  await page.evaluate(() => window.BattleLoading.complete());
  await page.waitForFunction(() => document.getElementById('game-loading-overlay').style.display === 'none', { timeout: 5000 });
  const finW = await page.evaluate(() => parseFloat(document.getElementById('battle-xp-fill').style.width) || 0);
  report('R7 开局时经验条冲满后收起', finW >= 99, { finW });
  report('R8 无脚本错误', errors.length === 0, errors.slice(0, 3));

  await browser.close();
  console.log('----');
  console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
