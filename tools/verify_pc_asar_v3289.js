// v32.89 PC asar 验证：手机端基础计算架构优化（增量快照 / 按需执行 / 对象池 / 减少分配）
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3289-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');

const gm = read('www/js/game.js');
const ls = read('www/js/local-server.js');
const pv = read('www/js/pve.js');
const sw = read('www/sw.js');
const idx = read('www/index.html');
const st = read('www/css/style.css');
const bt = read('www/css/battle-v3.css');
const pkg = JSON.parse(read('package.json'));

// --- 版本 ---
check('版本 package.json 32.89.0', pkg.version === '32.89.0');
check('版本 SW v1.3.100', sw.includes('mc-card-battle-v1.3.100'));
check('版本 local-server?v=90 / game?v=103 / style.css?v=8 / pve?v=18 / battle-v3?v=18',
  idx.includes('js/local-server.js?v=90') && idx.includes('js/game.js?v=103') &&
  idx.includes('css/style.css?v=8') && idx.includes('js/pve.js?v=21') &&
  idx.includes('css/pve.css?v=21') && idx.includes('css/battle-v3.css?v=18'));

// --- 增量快照 ---
check('N1 服务端字段级 + 玩家级差分', ls.includes('function buildStatePatch(room, next, boardChanged)') && ls.includes('patch.playersPartial = true'));
check('N2 广播只下发 patch + 私有字段按连接 diff', ls.includes('data: Object.assign({}, event, patch, priv)') && ls.includes('p.ws.__ss'));
check('N3 game_start 重置基线缓存', ls.includes('room._ssCache = null;'));
check('N4 前端 players 补丁按 id 合并', gm.includes('if (d.playersPartial) {') && gm.includes('State.game.players[_idx] = _np'));

// --- 事件驱动 ---
check('U1 浮层尺寸 ResizeObserver 缓存', gm.includes('function getChromeDims()') && gm.includes('new ResizeObserver(') && gm.includes('const dims = getChromeDims();'));
check('U2 隐藏态切断加载层动画（无 :has 反噬）',
  st.includes('.loading-overlay.hidden *') && st.includes('.loading-overlay.splash-hidden *') &&
  !st.includes('body:has(.splash-overlay:not(.force-hidden)) #loading-screen *'));
check('U3 纯特效事件跳过全量渲染', gm.includes('var UI_RENDER_KEYS = {') && gm.includes('if (_needUI) scheduleUIRender();'));
check('U4 计时器幂等 + 500ms', gm.includes('if (txt !== _lastTimerText)') && gm.includes('}, 500); // v32.89'));
check('U5 远距离装饰粒子休眠', gm.includes('var FX_FAR_DIST = 9;') && gm.includes('function fxFarPenalty(x, y, targetId)'));

// --- 对象池 ---
check('P1 对象池工具 + 可观测钩子',
  gm.includes('function fxTake(layer)') && gm.includes('function fxPark(el)') &&
  gm.includes('function fxTrimLayer(layer, max)') && gm.includes('window.__fxPoolStats = function ()'));
check('P2 高频特效已接入池（>=20 处）',
  gm.split('fxTake(').length - 1 >= 20 && gm.split('fxPark(').length - 1 >= 20 && gm.includes("fxTake($('float-text-layer'))"));

// --- 减少分配 ---
check('M1 棋盘签名数值哈希', ls.includes('var h = 2166136261;') && ls.includes('Math.imul(h, 16777619)') && !ls.includes('sig += (c.passable'));
check('M2 渲染集合双缓冲复用', gm.includes('function pickFxBuf(cur, a, b)') && gm.split('const activeIds = pickFxBuf(').length - 1 === 4 && !gm.includes('const activeIds = new Set();'));

// --- 防回退 ---
check('R1 100 抽兑换码 + 上线送 100 经验', pv.includes("'李蝶100米': { pulls: 100") && pv.includes('welcomeExp') && pv.includes('exp: 100,'));
check('R2 队友托管开关', ls.includes('function handlePveSetAllyAuto') && idx.includes('id="btn-ally-auto"'));
check('R3 大招防遮挡布局', bt.includes('bottom: calc(96px + env(safe-area-inset-bottom, 0px));') && gm.includes('function syncUltSlotSafeArea()'));

fs.rmSync(tmp, { recursive: true, force: true });
const total = results.length, passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v32.89 TOTAL ${total} | PASS ${passed} | FAIL ${total - passed}`);
process.exit(passed === total ? 0 : 1);
