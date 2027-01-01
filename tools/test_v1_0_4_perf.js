/**
 * test_v1_0_4_perf.js —— v1.0.4 专项测试：局内卡顿 / 延迟优化
 *   S1~S10 前端渲染性能改造（视野帧缓存 / 引用与状态缓存 / CSS 去 backdrop-filter）
 *   S11 服务端 AI 回合节奏压缩
 *   S12 性能基准钩子
 *   E 真实浏览器稳态 DOM 调用次数断言（需先启 node tools/static-8899.js；DOM 调用次数为确定性指标，不断言墙钟耗时）
 * 运行：node tools/test_v1_0_4_perf.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const W = p => fs.readFileSync(path.join(ROOT, 'mobile-app', 'www', p), 'utf8');

const gameJs = W('js/game.js');
const boardCss = W('css/board.css');
const battleCss = W('css/battle-v3.css');
const serverJs = W('js/local-server.js');

let pass = 0, fail = 0;
const fails = [];
function ok(cond, label) {
  if (cond) { pass++; console.log('  PASS ' + label); }
  else { fail++; fails.push(label); console.log('  FAIL ' + label); }
}
function cssBlock(css, selector) {
  const i = css.indexOf(selector);
  if (i < 0) return '';
  const open = css.indexOf('{', i);
  let depth = 0, j = open;
  for (; j < css.length; j++) {
    if (css[j] === '{') depth++;
    else if (css[j] === '}') { depth--; if (depth === 0) break; }
  }
  return css.slice(open, j + 1);
}

console.log('== S1 视野帧级缓存 ==');
ok(gameJs.includes('var _visionFrame = null;'), 'S1.1 _visionFrame 单槽缓存声明');
ok(/function visionFrameBegin\(\)/.test(gameJs) && /function visionFrameEnd\(prev\)/.test(gameJs), 'S1.2 visionFrameBegin/End 存在');
ok(/visionFrameBegin\(\)[\s\S]{0,200}obsList: null, cells: Object\.create\(null\), players: Object\.create\(null\), block: Object\.create\(null\)/.test(gameJs), 'S1.3 帧缓存分槽（obsList/cells/players/block）');
ok(gameJs.includes('if (_visionFrame && _visionFrame.obsList) return _visionFrame.obsList;'), 'S1.4 visionObservers 帧内复用观察点');
ok(gameJs.includes('if (_vf && _bk in _vf.block) return _vf.block[_bk];'), 'S1.5 视线遮挡射线结果帧内缓存');
ok(gameJs.includes("var _pk = (_vf && p.id != null) ? ('p' + p.id) : null;") && gameJs.includes('if (_vf && _pk && _pk in _vf.players) return _vf.players[_pk];'), 'S1.6 单位视野帧内缓存');
ok(gameJs.includes("var _vk = _vf ? (x + ',' + y) : null;") && gameJs.includes('if (_vf && _vk in _vf.cells) return _vf.cells[_vk];'), 'S1.7 地块视野帧内缓存');
ok(gameJs.includes('var _vfPrev = visionFrameBegin();') && /finally \{\s*\n\s*visionFrameEnd\(_vfPrev\);/.test(gameJs), 'S1.8 renderBoard 整条渲染链共用一个视野帧');
ok(gameJs.includes('window.visionFrameBegin = visionFrameBegin;') && gameJs.includes('window.visionFrameEnd = visionFrameEnd;'), 'S1.9 帧缓存钩子导出');
ok(gameJs.includes('var origin = (fromPos && typeof fromPos.x === \'number\') ? fromPos : null;'), 'S1.10 指定观察点时不再 players.find');

console.log('== S2 pieces-layer 原点缓存 ==');
ok(gameJs.includes('var _pLayerPos = null;'), 'S2.1 _pLayerPos 声明');
ok(gameJs.includes('if (!_pLayerPos || _boardStyleDirty || _cellsResized) {'), 'S2.2 仅布局失效时读 offsetLeft/offsetTop');
ok(/function invalidateBoardLayout\(\) \{[\s\S]{0,400}_pLayerPos = null;/.test(gameJs), 'S2.3 invalidateBoardLayout 清原点缓存');
ok(gameJs.includes('var _cellsResized = (cellSize !== _lastCellSize);'), 'S2.4 尺寸变化捕获在覆盖 _lastCellSize 之前');

console.log('== S3 棋盘地形逐格状态缓存 ==');
ok(gameJs.includes('el._tc = {'), 'S3.1 逐格状态缓存 el._tc');
ok(/var tc = el\._tc \|\| \(el\._tc = \{/.test(gameJs), 'S3.2 取值复用 el._tc');
ok(gameJs.includes("el.classList.toggle('vision-dark', !isCellInMyVision(x, y))"), 'S3.3 vision-dark 改为 toggle（仅变化时写 class）');
ok(gameJs.includes('renderTerrainStates'), 'S3.4 renderTerrainStates 仍挂在渲染链');

console.log('== S4 棋子渲染增量缓存 ==');
ok(gameJs.includes('piece._posSig ='), 'S4.1 位置/尺寸签名缓存 _posSig');
ok(gameJs.includes('if (piece._posSig !== _posSig) {'), 'S4.2 仅签名变化时写样式（_posSig 比对）');
ok(gameJs.includes('piece._refs = {') && gameJs.includes('var _refs = piece._refs;'), 'S4.3 子节点引用缓存 _refs');
ok(gameJs.includes('var _mk = el._mk || (el._mk = {'), 'S4.4 状态标记节点缓存 _mk');
ok(/const _playerById = Object\.create\(null\);\s*\n\s*State\.game\.players\.forEach\(pp => \{ _playerById\[pp\.id\] = pp; \}\);/.test(gameJs), 'S4.5 玩家索引 _playerById 去掉每棋子 players.find');

console.log('== S5 左侧状态栏重写 ==');
ok(gameJs.includes('var _hspRows = Object.create(null);'), 'S5.1 行节点 Map 复用');
ok(gameJs.includes('_hspOrderSig'), 'S5.2 排序签名（未变不重排）');
ok(gameJs.includes('structSig') && gameJs.includes('valSig'), 'S5.3 结构签名 / 数值签名双签名');
ok(gameJs.includes('_hspP = {') || gameJs.includes('_hspP={'), 'S5.4 行内子节点引用缓存 _hspP');

console.log('== S6 玩家面板 / 技能栏 / 文本节点缓存 ==');
ok(gameJs.includes('panel._refs = {'), 'S6.1 面板节点引用缓存 panel._refs');
ok(gameJs.includes('panel._statusBar'), 'S6.2 状态条节点缓存 panel._statusBar');
ok(gameJs.includes('function setNodeText('), 'S6.3 setNodeText 比后写辅助');
ok(gameJs.includes('btn._srefs = {'), 'S6.4 技能按钮引用缓存 btn._srefs');
ok(gameJs.includes('_abilitiesNow') && gameJs.includes('_ultimateNow'), 'S6.5 技能栏循环外求值（不再每按钮重算）');

console.log('== S7 手牌与字幕快速返回 ==');
ok(gameJs.includes('var _handSelSig = \'\';'), 'S7.1 手牌选中态签名 _handSelSig');
ok(gameJs.includes('if (_selSig === _handSelSig) return;'), 'S7.2 选中态未变跳过 querySelectorAll 遍历');
ok(/const _sb = \(dim\.bh \+ 6\) \+ 'px';\s*\n\s*if \(box\.style\.bottom !== _sb\) box\.style\.bottom = _sb;/.test(gameJs), 'S7.3 字幕 bottom 比后写');

console.log('== S8 CSS 去掉热路径 backdrop-filter ==');
const stripCss = t => t.replace(/\/\*[\s\S]*?\*\//g, '');
ok(!/backdrop-filter/.test(stripCss(cssBlock(boardCss, '.hsp-row {'))), 'S8.1 .hsp-row 无 backdrop-filter');
ok(!/backdrop-filter/.test(stripCss(cssBlock(battleCss, '#game-screen .card-info-dock'))), 'S8.2 .card-info-dock 无 backdrop-filter');
ok(!/backdrop-filter/.test(stripCss(cssBlock(battleCss, '#game-screen .hand-area'))), 'S8.3 .hand-area 无 backdrop-filter');
ok(cssBlock(battleCss, '#game-screen .card-info-dock').includes('rgba('), 'S8.4 .card-info-dock 改为不透明背景补偿');

console.log('== S9 服务端 AI 节奏压缩 ==');
ok(/function pveAiSuggestedDelay\(room, aiPlayer, ms\)/.test(serverJs) && serverJs.includes('pveAiSuggestedDelay: pveAiSuggestedDelay'), 'S9.1 pveAiSuggestedDelay 保留（PVE 怪物 ÷3 规则不变）');
ok(/return Math\.max\(120, Math\.round\(ms \/ 3\)\);/.test(serverJs), 'S9.2 PVE 怪物延迟下限 120ms / ÷3 未变');
ok((serverJs.match(/pveAiSuggestedDelay\(room, aiPlayer, \d+\)/g) || []).length >= 36, 'S9.3 AI 续接调用点数量未减少（>=36）');
ok(!serverJs.includes('pveAiSuggestedDelay(room, aiPlayer, 900)') && !serverJs.includes('pveAiSuggestedDelay(room, aiPlayer, 700)'), 'S9.4 AI 续接延迟不再有 900/700 档');
ok(serverJs.includes('pveAiSuggestedDelay(room, aiPlayer, 400)') && serverJs.includes('pveAiSuggestedDelay(room, aiPlayer, 450)') && serverJs.includes('pveAiSuggestedDelay(room, aiPlayer, 350)'), 'S9.5 AI 续接延迟压缩为 400/450/350 档');
ok(serverJs.includes('pveAiSuggestedDelay(room, me, 500)') && serverJs.includes('pveAiSuggestedDelay(room, me, 700)') && serverJs.includes('pveAiSuggestedDelay(room, me, 350)'), 'S9.6 自动结束回合延迟压缩为 500/700/350');
ok(serverJs.includes('}, pveAiSuggestedDelay(room, current, aiDiffOf(room).thinkMs));'), 'S9.7 AI 首步思考延迟仍走难度 thinkMs');

console.log('== S10 性能基准钩子 ==');
ok(gameJs.includes('window.__uiRenderChain = function () {'), 'S10.1 __uiRenderChain 钩子');
ok(gameJs.includes('window.__uiRenderTimings = function (n) {'), 'S10.2 __uiRenderTimings 分段计时钩子');

console.log('== E 真实浏览器稳态 DOM 调用次数 ==');
(async () => {
  let browser = null;
  try {
    const pw = require('playwright-core');
    const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
    const { openBattle } = require('./_bench_ui');
    browser = await pw.chromium.launch({ headless: true, executablePath: CHROME });
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', e => pageErrors.push(String(e)));
    await openBattle(page);
    const r = await page.evaluate(() => {
      const g = window.__game.game;
      const cols = g.board[0].length, rows = g.board.length;
      const base = g.players[0];
      for (let i = 0; i < 6; i++) {
        const p = JSON.parse(JSON.stringify(base));
        p.id = 'perf_p' + i; p.team = i % 2; p.isAI = true; p.name = 'Perf' + i;
        p.position = { x: Math.min(cols - 1, (i * 2 + 3) % cols), y: Math.min(rows - 1, (i + 2) % rows) };
        p.hp = Math.max(1, Math.round(p.maxHp * (0.4 + 0.1 * i)));
        g.players.push(p);
      }
      // 进稳态：先跑一遍完整链，让所有缓存建立
      for (let i = 0; i < 4; i++) window.__uiRenderChain();
      const cnt = { appendChild: 0, querySelector: 0, removeAttribute: 0, setAttribute: 0, offset: 0, gBCR: 0 };
      const wrap = (proto, name, key) => {
        const orig = proto[name];
        if (!orig) return;
        proto[name] = function () { cnt[key]++; return orig.apply(this, arguments); };
      };
      wrap(Element.prototype, 'appendChild', 'appendChild');
      wrap(Element.prototype, 'querySelector', 'querySelector');
      wrap(Element.prototype, 'removeAttribute', 'removeAttribute');
      wrap(Element.prototype, 'setAttribute', 'setAttribute');
      wrap(Element.prototype, 'getBoundingClientRect', 'gBCR');
      const ol = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft');
      const ot = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop');
      if (ol && ol.get) Object.defineProperty(HTMLElement.prototype, 'offsetLeft', { configurable: true, get() { cnt.offset++; return ol.get.call(this); } });
      if (ot && ot.get) Object.defineProperty(HTMLElement.prototype, 'offsetTop', { configurable: true, get() { cnt.offset++; return ot.get.call(this); } });
      // 稳态单次 renderBoard 的 DOM 调用次数
      window.renderBoard();
      const one = { ...cnt };
      for (const k in cnt) cnt[k] = 0;
      const N = 40;
      const t0 = performance.now();
      for (let i = 0; i < N; i++) window.renderBoard();
      const avgMs = (performance.now() - t0) / N;
      const perCall = {};
      for (const k in cnt) perCall[k] = +(cnt[k] / N).toFixed(2);
      const tms = window.__uiRenderTimings(20);
      return { one, perCall, avgMs: +avgMs.toFixed(3), timings: tms, players: g.players.length };
    });
    console.log('  info 稳态 renderBoard 均耗时(桌面 headless): ' + r.avgMs + 'ms，链分段: ' + JSON.stringify(r.timings));
    ok(r.perCall.appendChild === 0, 'E1 稳态 renderBoard 零 appendChild（实测 ' + r.perCall.appendChild + '）');
    ok(r.perCall.removeAttribute === 0, 'E2 稳态 renderBoard 零 removeAttribute（实测 ' + r.perCall.removeAttribute + '）');
    ok(r.perCall.offset === 0, 'E3 稳态 renderBoard 零 offsetLeft/offsetTop 强制布局读（实测 ' + r.perCall.offset + '）');
    ok(r.perCall.querySelector <= 40, 'E4 稳态 renderBoard querySelector 大幅收敛（实测 ' + r.perCall.querySelector + '，改造前首遍 122）');
    ok(r.perCall.setAttribute <= 2, 'E5 稳态 renderBoard setAttribute 收敛（实测 ' + r.perCall.setAttribute + '）');
    ok(pageErrors.length === 0, 'E6 渲染链无页面异常（' + pageErrors.slice(0, 2).join(' | ') + '）');
  } catch (e) {
    ok(false, 'E 浏览器稳态断言异常：' + String(e && e.message || e).slice(0, 160));
  } finally {
    if (browser) { try { await browser.close(); } catch (e) {} }
  }
  console.log('\n==== v1.0.4 性能专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
  if (fails.length) console.log('FAILED:\n  - ' + fails.join('\n  - '));
  process.exit(fail ? 1 : 0);
})();
