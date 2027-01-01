/**
 * v32.89 专项测试：手机端基础计算架构优化
 *
 * 诊断结论（Chrome CDP，CPU x4 模拟手机，PVE 1-1）：
 *   优化前 game_update 平均 14.3KB，其中 20+ 共享字段 0% 变化；
 *   每条消息 11.4 次 getBoundingClientRect，LayoutCount ≈ 64/s，
 *   战斗中仍有 9 个加载层无限动画在后台跑。
 *
 * 本套件覆盖：
 *   S1~S10 静态：增量快照 / 客户端按 id 合并 / 布局缓存 / 幂等写 / 动画冻结 / 版本号
 *   R1~R9   运行时：buildStatePatch 的首帧全量、无变化空补丁、玩家级 diff、
 *                    成员变化全量、board 独立通道、缓存失效
 *   E1~E2   浏览器（可选）：增量快照下客户端状态不漂移、加载层动画已冻结
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0, skip = 0;
const fails = [];
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; fails.push(name); console.log('FAIL | ' + name + ' | ' + JSON.stringify(detail === undefined ? null : detail)); }
}
function skipped(name, why) { skip++; console.log('SKIP | ' + name + ' | ' + why); }

const serverSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const styleSrc = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

/* ==================== 静态 ==================== */
report('S1 服务端：增量快照构造 + 字段级/玩家级 diff',
  serverSrc.includes('function buildStatePatch(room, next, boardChanged)') &&
  serverSrc.includes('function _snapSig(v)') &&
  serverSrc.includes('patch.playersPartial = true') &&
  serverSrc.includes('cache.players[pl.id] !== sig') &&
  serverSrc.includes('const patch = buildStatePatch(room, sharedData, boardChanged)'), {});

report('S2 服务端：广播只发 patch，私有字段按连接单独 diff',
  serverSrc.includes('data: Object.assign({}, event, patch, priv)') &&
  serverSrc.includes("p.ws.__ss || (p.ws.__ss = { hand: null, effId: null })") &&
  serverSrc.includes('if (wsCache.hand !== handSig)'), {});

report('S3 服务端：game_start 重置快照缓存，保证下一条 game_update 发全量基线',
  serverSrc.includes('room._ssCache = null;') &&
  serverSrc.includes('room.players.forEach(p => { if (p.ws) p.ws.__ss = null; });'), {});

report('S4 前端：players 补丁按 id 合并（全量时整体替换）',
  gameSrc.includes('if (d.playersPartial) {') &&
  gameSrc.includes('State.game.players[_idx] = _np') &&
  gameSrc.includes('State.game.players = d.players;'), {});

report('S5 前端：浮层/容器尺寸走 ResizeObserver 缓存，renderBoard 热路径无 rect 读',
  gameSrc.includes('function getChromeDims()') &&
  gameSrc.includes('function installChromeObserver(') &&
  gameSrc.includes('new ResizeObserver(') &&
  gameSrc.includes('const dims = getChromeDims();') &&
  gameSrc.includes('availW = dims.cw - dims.lw - dims.rw - pad;'), {});

report('S6 前端：大招安全区复用缓存 + 值未变不写 DOM（v33.16 左右栏 top/bottom 同时对齐）',
  gameSrc.includes('var dims = getChromeDims();') && gameSrc.includes('var bh = dims.bh;') &&
  /right && right\.style\.bottom !== val\) right\.style\.bottom = val;/.test(gameSrc) &&
  /left && left\.style\.bottom !== val\) left\.style\.bottom = val;/.test(gameSrc) &&
  /right && right\.style\.top !== topVal\) right\.style\.top = topVal;/.test(gameSrc) &&
  /left && left\.style\.top !== topVal\) left\.style\.top = topVal;/.test(gameSrc), {});

report('S7 前端：棋盘校准整局一次 + pieces-layer / 村庄标记幂等写',
  gameSrc.includes('if (!_boardCalibrated && !_boardSettleTimer)') &&
  gameSrc.includes('if (_pLayer.style.left !== _pl)') &&
  gameSrc.includes('if (_vzKey !== _lastVzKey)') &&
  gameSrc.includes('_lastVzKey = null;'), {});

report('S8 前端：日志与回合计时器只在内容变化时写 DOM，计时轮询降到 500ms',
  gameSrc.includes('if (added || removed) content.scrollTop = content.scrollHeight;') &&
  gameSrc.includes('if (txt !== _lastTimerText)') &&
  gameSrc.includes('if (cls !== _lastTimerCls)') &&
  (gameSrc.match(/\}, 500\); \/\/ v32\.89/g) || []).length >= 1 &&
  !/\}, 200\);[\s\S]{0,40}if \(State\.turnTimeLeft <= 0\)/.test(gameSrc), {});

report('S9 CSS/JS：隐藏态切断加载层无限动画，且不用 :has() 全文档选择器',
  styleSrc.includes('.loading-overlay.hidden *') &&
  styleSrc.includes('.loading-overlay.splash-hidden *') &&
  styleSrc.includes('animation: none !important;') &&
  !styleSrc.includes('body:has(.splash-overlay:not(.force-hidden)) #loading-screen *') &&
  gameSrc.includes("loading.classList.add('splash-hidden')") &&
  gameSrc.includes("loading.classList.remove('splash-hidden')"), {});

report('S10 版本号：local-server?v=91 / game?v=105 / style.css?v=13 / sw 1.3.252',
  htmlSrc.includes('js/local-server.js?v=201') &&
  htmlSrc.includes('js/game.js?v=230') &&
  htmlSrc.includes('css/style.css?v=27') &&
  swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.259'"), {});

const fxTakeCount = (gameSrc.match(/fxTake\(/g) || []).length;
// v32.96：fxPark 调用统一改由 parkLater 调度（内部再调 fxPark），两者之和为回收入口总数
const fxParkCount = (gameSrc.match(/fxPark\(/g) || []).length + (gameSrc.match(/parkLater\(/g) || []).length;
report('S11 对象池：跳字/粒子/光束/爆点统一走 fxTake/fxPark，用完隐藏复用',
  gameSrc.includes('function fxTake(layer)') && gameSrc.includes('function fxPark(el)') &&
  gameSrc.includes('function parkLater(el, ms)') &&
  gameSrc.includes('function fxTrimLayer(layer, max)') && gameSrc.includes('function fxClearPools()') &&
  gameSrc.includes("el.style.display = 'none'") && gameSrc.includes('FX_POOL_MAX = 120') &&
  gameSrc.includes("fxTake($('float-text-layer'))") && gameSrc.includes('fxClearPools();') &&
  gameSrc.includes('window.__fxPoolStats = function ()') &&
  fxTakeCount >= 20 && fxParkCount >= 20,
  { take: fxTakeCount, park: fxParkCount });

report('S12 按需执行：纯特效事件不触发全量渲染，状态字段/关键事件才刷新',
  gameSrc.includes('var UI_RENDER_KEYS = {') &&
  gameSrc.includes('var UI_FORCE_RENDER_EVENTS = {') &&
  gameSrc.includes('if (_needUI) scheduleUIRender();') &&
  gameSrc.includes('summonId: 1, from: 1, to: 1'), {});

report('S13 远距离休眠：远处纯装饰粒子降频，跳字/光束不受影响',
  gameSrc.includes('var FX_FAR_DIST = 9;') &&
  gameSrc.includes('function fxFarPenalty(x, y, targetId)') &&
  (gameSrc.match(/fxFarPenalty\(/g) || []).length >= 3 &&
  gameSrc.includes('fxFarPenalty(x, y, null)') &&
  gameSrc.includes('fxFarPenalty(undefined, undefined, targetId)'), {});

report('S14 减少内存分配：棋盘签名数值哈希 + 渲染集合双缓冲复用',
  serverSrc.includes('var h = 2166136261;') &&
  serverSrc.includes('Math.imul(h, 16777619)') &&
  !serverSrc.includes('sig += (c.passable') &&
  gameSrc.includes('function pickFxBuf(cur, a, b)') &&
  gameSrc.includes('const activeIds = pickFxBuf(') &&
  !gameSrc.includes('const activeIds = new Set();'), {});

/* ==================== 运行时：buildStatePatch ==================== */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(serverSrc);
const T = window.LocalGameServer._test;
const board = [[{ passable: true }, { passable: false }]];
const base = {
  players: [{ id: 'p0', hp: 100 }, { id: 'p1', hp: 80 }],
  turn: 1, log: ['开始'], summons: [], weather: null,
  absorbedTiles: [], bossPhase: null, board: board
};

const room = { _ssCache: null };
const p1 = T.buildStatePatch(room, base, true);
report('R1 首帧全量：所有共享字段 + board 都下发，不打 partial 标记',
  p1.players && p1.players.length === 2 && !p1.playersPartial &&
  p1.turn === 1 && p1.log && p1.summons && p1.board === board &&
  p1.absorbedTiles && p1.bossPhase === null, { keys: Object.keys(p1) });

const p2 = T.buildStatePatch(room, base, false);
report('R2 状态未变：共享字段全部被裁掉，board 也不重发',
  !('players' in p2) && !('turn' in p2) && !('log' in p2) &&
  !('summons' in p2) && !('board' in p2) && Object.keys(p2).length === 0,
  { keys: Object.keys(p2) });

const changed = Object.assign({}, base, {
  players: [{ id: 'p0', hp: 90 }, { id: 'p1', hp: 80 }],
  log: ['开始', '命中']
});
const p3 = T.buildStatePatch(room, changed, false);
report('R3 玩家级 diff：只下发 hp 变化的 p0，并打 playersPartial 标记',
  p3.players && p3.players.length === 1 && p3.players[0].id === 'p0' &&
  p3.players[0].hp === 90 && p3.playersPartial === true &&
  p3.log.length === 2 && !('turn' in p3) && !('summons' in p3),
  { keys: Object.keys(p3) });

const p3b = T.buildStatePatch(room, changed, false);
report('R4 同一状态连续广播：不产生重复补丁',
  Object.keys(p3b).length === 0, { keys: Object.keys(p3b) });

const fewer = Object.assign({}, base, { players: [{ id: 'p0', hp: 90 }] });
const p4 = T.buildStatePatch(room, fewer, false);
report('R5 成员集合变化：自动回退全量 players（不打 partial）',
  p4.players && p4.players.length === 1 && !p4.playersPartial, { keys: Object.keys(p4) });

const p5 = T.buildStatePatch(room, fewer, true);
report('R6 board 独立通道：只有 boardSig 变化时才带 board',
  p5.board === board && !('players' in p5), { keys: Object.keys(p5) });

room._ssCache = null;
const p6 = T.buildStatePatch(room, base, false);
report('R7 缓存失效（game_start）：重新下发完整基线',
  p6.players.length === 2 && p6.turn === 1 && p6.log && !('board' in p6), { keys: Object.keys(p6) });

report('R8 _snapSig 对对象/标量都稳定',
  T._snapSig(null) === null && T._snapSig(3) === 3 &&
  T._snapSig({ a: 1 }) === T._snapSig({ a: 1 }) &&
  T._snapSig({ a: 1 }) !== T._snapSig({ a: 2 }), {});

report('R9 测试钩子导出了增量快照函数',
  typeof T.buildStatePatch === 'function' && typeof T.broadcastGameState === 'function', {});

const bd1 = [[{ passable: true }, { passable: false, effect: { type: 'burn', duration: 3 } }]];
const bd2 = [[{ passable: true }, { passable: false, effect: { type: 'burn', duration: 2 } }]];
const sig1 = T.computeBoardSignature(bd1);
report('R10 棋盘签名为数值哈希：稳定、随 effect 变化、零字符串累加',
  typeof sig1 === 'number' && Number.isInteger(sig1) &&
  sig1 === T.computeBoardSignature(bd1) &&
  sig1 !== T.computeBoardSignature(bd2) &&
  T.computeBoardSignature(null) === 0,
  { sig1: sig1, sig2: T.computeBoardSignature(bd2) });

/* ==================== 浏览器一致性（可选，静态服务在线时才跑） ==================== */
function probe() {
  return new Promise(res => {
    const req = http.get('http://127.0.0.1:8899/index.html', r => { r.resume(); res(r.statusCode === 200); });
    req.on('error', () => res(false));
    req.setTimeout(1200, () => { req.destroy(); res(false); });
  });
}

(async () => {
  if (!await probe()) {
    skipped('E1/E2 浏览器一致性', '静态服务 127.0.0.1:8899 未启动');
  } else {
    let pw;
    try { pw = require('playwright-core'); }
    catch (e) { try { pw = require(path.join(ROOT, 'node_modules', 'playwright-core')); } catch (e2) { pw = null; } }
    if (!pw) { skipped('E1/E2 浏览器一致性', 'playwright-core 不可用'); }
    else {
      const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
        process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
      if (!CHROME) skipped('E1/E2 浏览器一致性', '未找到本机 Chrome');
      else {
        const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
        try {
          const ctx = await browser.newContext({ viewport: { width: 900, height: 480 }, hasTouch: true, isMobile: true });
          const page = await ctx.newPage();
          const errs = [];
          page.on('pageerror', e => errs.push(String(e)));
          await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(1500);
          await page.evaluate(() => {
            window.__gosSkipStory = true; window.PVE.resetSave();
            window.PVE.enter(); window.PVE.closeModal();
          });
          await page.waitForTimeout(300);
          await page.evaluate(() => window.PVE.startStage('1-1'));
          await page.waitForTimeout(1800);

          // 隐藏态加载层不应还有常驻动画（加短重试，等进局收尾动画自然结束，避免时序 flaky）
          // 注意：fogCloudPulse 属于战斗棋盘 .piece-fog-cloud（迷雾棋子云朵），是战斗内正常常驻动画，
          // 并非加载层残留；若地图含迷雾格会稳定触发，误列入检测会造成 flaky，故仅检测真正的加载层动画。
          let anims = [];
          for (let k = 0; k < 6; k++) {
            anims = await page.evaluate(() => document.getAnimations()
              .map(a => a.animationName || '').filter(n => /loading|titleBounce|blockFloat|xpShimmer/i.test(n)));
            if (anims.length === 0) break;
            await page.waitForTimeout(300);
          }
          report('E1 战斗期间加载层无限动画已冻结', anims.length === 0, { anims });

          // 连续结束回合 → 客户端 players 与服务端 state 一致（增量快照不漂移）
          for (let i = 0; i < 4; i++) {
            await page.evaluate(() => {
              const b = document.getElementById('end-turn-btn');
              if (b && !b.disabled && b.style.display !== 'none') b.click();
            }).catch(() => {});
            await page.waitForTimeout(500);
          }
          const cmp = await page.evaluate(() => {
            const g = window.__game && window.__game.game;
            const rooms = window.LocalGameServer && window.LocalGameServer._lobby && window.LocalGameServer._lobby.rooms;
            let room = null;
            if (rooms) rooms.forEach(r => { if (r && r.state && !r.state._gameOver) room = r; });
            if (!g || !room) return { err: 'no game/room' };
            const srv = {};
            room.state.players.forEach(p => srv[p.id] = { hp: p.hp, alive: p.alive, x: p.position.x, y: p.position.y });
            const cli = {};
            (g.players || []).forEach(p => cli[p.id] = { hp: p.hp, alive: p.alive, x: p.position.x, y: p.position.y });
            const bad = Object.keys(srv).filter(id => !cli[id] ||
              cli[id].hp !== srv[id].hp || cli[id].alive !== srv[id].alive ||
              cli[id].x !== srv[id].x || cli[id].y !== srv[id].y);
            return { total: Object.keys(srv).length, bad: bad, errs: 0 };
          });
          report('E2 增量快照下客户端 players 与服务端状态一致',
            !cmp.err && cmp.total > 0 && cmp.bad.length === 0 && errs.length === 0,
            { cmp, errs: errs.slice(0, 2) });

          // 等跳字/粒子寿命结束，确认它们被回收进池而不是反复 createElement/remove
          // v33.00 起技能粒子改走 Canvas 引擎(window.FX)，DOM 粒子池只服务跳字；两池任一发生回收即可
          await page.waitForTimeout(2500);
          const pools = await page.evaluate(() => ({
            dom: window.__fxPoolStats ? window.__fxPoolStats() : null,
            fx: window.FX && window.FX.stats ? window.FX.stats() : null
          }));
          const domOk = !!pools.dom && pools.dom.free > 0 && pools.dom.active >= 0 && pools.dom.active <= pools.dom.cap * 2;
          const fxOk = !!pools.fx && pools.fx.pooled > 0 && pools.fx.active >= 0 && pools.fx.active <= pools.fx.cap;
          report('E3 对象池发生回收复用，活跃节点不失控（DOM跳字池 或 Canvas粒子池）',
            domOk || fxOk, pools);
        } finally { await browser.close(); }
      }
    }
  }
  console.log('\n===== v32.89 PERF: ' + pass + ' PASS / ' + fail + ' FAIL / ' + skip + ' SKIP =====');
  if (fail) { console.log('FAILED: ' + fails.join(' | ')); process.exitCode = 1; }
})().catch(e => {
  console.log('FAIL | E 系列异常 | ' + String(e));
  console.log('\n===== v32.89 PERF: ' + pass + ' PASS / ' + (fail + 1) + ' FAIL / ' + skip + ' SKIP =====');
  process.exitCode = 1;
});
