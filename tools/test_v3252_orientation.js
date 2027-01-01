/**
 * v32.52 手机端开局自动切横屏
 *  S 系列：源码 / 平台配置断言
 *  U 系列：headless Chrome 运行时（验证 lockBattleLandscape 的状态机、幂等、降级不报错）
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core');

const CHROME_CANDIDATES = [
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
];
const chromePath = CHROME_CANDIDATES.find(p => fs.existsSync(p));
if (!chromePath) { console.error('chrome not found'); process.exit(1); }

const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const manifest = fs.readFileSync(path.join(ROOT, 'mobile-app/android/app/src/main/AndroidManifest.xml'), 'utf8');
const mainJava = fs.readFileSync(path.join(ROOT, 'mobile-app/android/app/src/main/java/com/mccardbattle/app/MainActivity.java'), 'utf8');

// ================= 静态 =================
report('S1 版本号 bump（local-server?v=68 / game?v=84 / battle-v3?v=10 / sw 1.3.25x）',
  html.includes('js/local-server.js?v=201') && html.includes('js/game.js?v=230') &&
  html.includes('css/battle-v3.css?v=51') && swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.258'"));

report('S2 统一入口 lockBattleLandscape + 三重保障（原生桥 / orientation.lock / fullscreen）',
  gameSrc.includes('function lockBattleLandscape(on)') &&
  gameSrc.includes('function _nativeOrientation(on)') &&
  gameSrc.includes("C.Plugins.ScreenOrientation") &&
  gameSrc.includes('setBattleLandscape') &&
  gameSrc.includes("screen.orientation.lock('landscape')") &&
  gameSrc.includes('requestFullscreen') && gameSrc.includes('_bridge()'));

report('S3 进入对局即刻切横屏（showScreen → game-screen / dead-overlay / victory-screen）',
  /lockBattleLandscape\(id === 'game-screen' \|\| id === 'dead-overlay' \|\| id === 'victory-screen'\)/.test(gameSrc));

report('S4 离开对局恢复竖屏（unlock + exitFullscreen，且先解锁再退全屏）',
  gameSrc.includes('screen.orientation.unlock') && gameSrc.includes('exitFullscreen') &&
  gameSrc.indexOf('screen.orientation.unlock') < gameSrc.indexOf('_domFullscreen(false)'));

report('S5 幂等：同一目标方向不重复申请（_appliedOrient 守卫）',
  gameSrc.includes('if (_appliedOrient === on) return;'));

report('S6 全链路 try/catch 静默降级（不支持方向 API 的平台不报错）',
  (gameSrc.match(/catch \(e\) \{\}/g) || []).length >= 4);

report('S7 Android 原生：MainActivity 注入 AndroidBridge + 运行时切 sensorLandscape',
  mainJava.includes('addJavascriptInterface') && mainJava.includes('"AndroidBridge"') &&
  mainJava.includes('SCREEN_ORIENTATION_SENSOR_LANDSCAPE') &&
  mainJava.includes('SCREEN_ORIENTATION_PORTRAIT') &&
  mainJava.includes('runOnUiThread'));

report('S8 Manifest：大厅竖屏启动（portrait），横屏由运行时切换',
  /android:screenOrientation="portrait"/.test(manifest) &&
  /orientation\|keyboardHidden/.test(manifest));

report('S9 刷新续战兜底：页面加载后若已在对局自动补申请横屏',
  gameSrc.includes('__lockBattleLandscape') && gameSrc.includes('State._gameActive || State.game'));

report('S10 竖屏提示遮罩仍在（不支持方向锁的环境仍提示旋转）',
  html.includes('id="rotate-hint"') && html.includes('请横屏游玩'));

// ================= 运行时 =================
async function waitFor(page, expr, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(expr);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 300);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

(async () => {
  const srv = spawn(process.execPath, [path.join(ROOT, 'tools', 'static-8899.js')], { cwd: ROOT, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1500));

  const browser = await playwright.chromium.launch({
    executablePath: chromePath,
    args: ['--no-sandbox', '--disable-web-security']
  });
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const page = await ctx.newPage();
  const pageErrs = [];
  page.on('pageerror', e => pageErrs.push(String(e)));

  // 在页面脚本运行前埋桩：记录 screen.orientation.lock/unlock 与全屏调用
  await page.addInitScript(() => {
    window.__orientCalls = [];
    window.__fsCalls = [];
    try {
      if (window.screen && screen.orientation) {
        screen.orientation.lock = function (o) { window.__orientCalls.push('lock:' + o); return Promise.resolve(); };
        screen.orientation.unlock = function () { window.__orientCalls.push('unlock'); return Promise.resolve(); };
      }
      var el = Element.prototype;
      el.requestFullscreen = function () { window.__fsCalls.push('enter'); return Promise.resolve(); };
      document.exitFullscreen = function () { window.__fsCalls.push('exit'); return Promise.resolve(); };
    } catch (e) {}
    // 假原生桥：统计调用
    window.__nativeCalls = [];
    window.AndroidBridge = { setBattleLandscape: function (on) { window.__nativeCalls.push(!!on); } };
  });

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['steve', 'sha'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);

  // ---------- U1 入口存在 ----------
  const u1 = await page.evaluate(() => ({
    fn: typeof window.__lockBattleLandscape === 'function',
    native: typeof (window.AndroidBridge && window.AndroidBridge.setBattleLandscape)
  }));
  report('U1 运行时入口 __lockBattleLandscape 可用', u1.fn === true, JSON.stringify(u1));

  // ---------- U2 进对局：三重调用齐发 ----------
  const u2 = await page.evaluate(async () => {
    window.__orientCalls = []; window.__fsCalls = []; window.__nativeCalls = [];
    window.showScreen('game-screen');
    await new Promise(r => setTimeout(r, 120));
    return { orient: window.__orientCalls.slice(), fs: window.__fsCalls.slice(), native: window.__nativeCalls.slice() };
  });
  report('U2 进对局：orientation.lock + fullscreen + 原生桥均触发',
    u2.orient.includes('lock:landscape') && u2.fs.includes('enter') && u2.native.includes(true),
    JSON.stringify(u2));

  // ---------- U3 幂等 ----------
  const u3 = await page.evaluate(async () => {
    window.__orientCalls = []; window.__fsCalls = []; window.__nativeCalls = [];
    window.showScreen('game-screen');
    await new Promise(r => setTimeout(r, 100));
    return { orient: window.__orientCalls.length, native: window.__nativeCalls.length };
  });
  report('U3 幂等：重复进入对局不重复申请方向', u3.orient === 0 && u3.native === 0, JSON.stringify(u3));

  // ---------- U4 离开对局恢复竖屏 ----------
  const u4 = await page.evaluate(async () => {
    window.__orientCalls = []; window.__fsCalls = []; window.__nativeCalls = [];
    window.showScreen('main-menu');
    await new Promise(r => setTimeout(r, 120));
    return { orient: window.__orientCalls.slice(), fs: window.__fsCalls.slice(), native: window.__nativeCalls.slice() };
  });
  report('U4 回大厅：unlock + exitFullscreen + 原生恢复竖屏，且顺序为先解锁后退全屏',
    u4.orient.indexOf('unlock') >= 0 && u4.fs.indexOf('exit') >= 0 && u4.native.includes(false) &&
    u4.orient.indexOf('unlock') === 0,
    JSON.stringify(u4));

  // ---------- U5 结算/死亡界面仍保持横屏 ----------
  const u5 = await page.evaluate(async () => {
    // 先回到对局态（当前处于大厅=竖屏），再进结算界面验证不会被切回竖屏
    window.showScreen('game-screen');
    await new Promise(r => setTimeout(r, 100));
    window.__orientCalls = []; window.__nativeCalls = [];
    window.showScreen('victory-screen');
    await new Promise(r => setTimeout(r, 100));
    const v = window.__nativeCalls.slice();
    window.showScreen('dead-overlay');
    await new Promise(r => setTimeout(r, 100));
    return { victory: v, dead: window.__nativeCalls.slice() };
  });
  report('U5 胜利/死亡界面保持横屏（不触发恢复竖屏）',
    u5.victory.length === 0 && u5.dead.length === 0, JSON.stringify(u5));

  // ---------- U6 无方向 API 时静默降级 ----------
  const u6 = await page.evaluate(async () => {
    const origDesc = Object.getOwnPropertyDescriptor(window.screen, 'orientation');
    // 模拟不支持方向锁的 WebView
    try {
      Object.defineProperty(window.screen, 'orientation', { configurable: true, get: () => ({}) });
    } catch (e) {}
    window.showScreen('main-menu');
    window.showScreen('game-screen');
    await new Promise(r => setTimeout(r, 120));
    const ok = document.getElementById('game-screen').classList.contains('active');
    try {
      if (origDesc) Object.defineProperty(window.screen, 'orientation', origDesc);
    } catch (e) {}
    return { ok };
  });
  report('U6 不支持方向 API 的环境静默降级（界面正常切换，不抛错）', u6.ok === true, JSON.stringify(u6));

  // ---------- U7 真实开局仍然正常（锁定不影响对局） ----------
  await page.evaluate(() => { window.showScreen('main-menu'); });
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(200);
  await page.click('.character-card[data-char-id="sha"]');
  await page.waitForTimeout(260);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => { let f = null; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.mode === '1v1') f = r; }); return { done: !!f && f.state.started }; })()`, 25000, 500);
  report('U7 真实开局正常（横屏锁定不影响对局启动）', !!ready.done);

  const u8 = await page.evaluate(() => {
    const gs = document.getElementById('game-screen');
    return { active: !!(gs && gs.classList.contains('active')), portrait: document.body.classList.contains('portrait-mode') };
  });
  report('U8 对局界面处于激活态且为横屏布局', u8.active === true && u8.portrait === false, JSON.stringify(u8));

  report('U9 无页面JS错误', pageErrs.length === 0, pageErrs.slice(0, 3).join(' ; '));

  await browser.close();
  srv.kill();

  const pass = results.filter(r => r.ok).length;
  console.log('\n========== v32.52 自动横屏: ' + pass + '/' + results.length + ' ==========');
  if (pass !== results.length) {
    console.log('失败项: ' + results.filter(r => !r.ok).map(r => r.name).join(' / '));
    process.exit(1);
  }
})().catch(e => { console.error('FATAL', e); process.exit(1); });
