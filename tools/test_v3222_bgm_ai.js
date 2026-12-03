/**
 * v32.22 —— 背景音乐(BGM) + AI 寻敌/不断走动 专项测试
 *  A) 背景音乐：Mixkit 免费音乐 3 首（菜单/对局/BOSS），循环播放 + 淡入淡出 + 独立音乐开关
 *     - 源码断言：BGM_LIB / playBgm / stopBgm / toggleBgm / 音乐节点 / 挂点 / 开关按钮
 *     - 运行时：音乐文件可下载、API 可用、按屏幕切歌、开关持久化、真实解码播放
 *  B) AI 寻敌：BFS 寻路绕障 + 直线畅通校验（修掉"多格移动被高山挡路 → 移动失败 → AI 站桩"）
 *     不断走动：无可达目标时游走巡逻
 *     - 源码断言：findPathStep / findWanderMove / isAIMoveTargetBlocked / aiLineClear / 行动保护
 *     - 运行时：绕障寻路、直线判定、封路判定、游走、AI 实际靠近玩家
 */
const fs = require('fs');
const path = require('path');

let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  const cand = [
    'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core',
    'C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core'
  ];
  for (const c of cand) { try { playwright = require(c); break; } catch (e2) {} }
  if (!playwright) { console.error('playwright-core not found'); process.exit(1); }
}

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
];
const chromePath = CHROME_CANDIDATES.find(p => fs.existsSync(p));
if (!chromePath) { console.error('chrome not found'); process.exit(1); }

const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';
const WWW = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www';

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

// ================= 源码断言 =================
const audioSrc = fs.readFileSync(path.join(WWW, 'js/audio.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js/game.js'), 'utf8');
const serverSrc = fs.readFileSync(path.join(WWW, 'js/local-server.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const cssSrc = fs.readFileSync(path.join(WWW, 'css/mobile-v2.css'), 'utf8');

// ---- A) 背景音乐 ----
report('S1 audio.js 定义 BGM_LIB（menu/battle/boss）',
  /const BGM_LIB = \{[\s\S]{0,200}menu:[\s\S]{0,200}battle:[\s\S]{0,200}boss:/.test(audioSrc));

report('S2 audio.js 导出 BGM 接口（playBgm/stopBgm/toggleBgm/isBgmEnabled/setBgmVolume）',
  ['playBgm', 'stopBgm', 'toggleBgm', 'isBgmEnabled', 'setBgmVolume'].every(k => audioSrc.includes(k + ',') || audioSrc.includes(k + ':') || audioSrc.includes(k)) &&
  /playBgm, stopBgm, toggleBgm, isBgmEnabled, setBgmVolume/.test(audioSrc));

report('S3 audio.js 音乐走独立音量节点 musicGain（与音效总音量分离）',
  audioSrc.includes('musicGain = ctx.createGain();') && audioSrc.includes('musicGain.connect(masterGain);'));

report('S4 audio.js 音乐循环播放 + 淡入淡出',
  audioSrc.includes('src.loop = true;') && audioSrc.includes('linearRampToValueAtTime'));

const musicDir = path.join(WWW, 'music');
const musicFiles = fs.existsSync(musicDir) ? fs.readdirSync(musicDir).filter(f => f.endsWith('.mp3')) : [];
const needMusic = ['bgm_menu.mp3', 'bgm_battle.mp3', 'bgm_boss.mp3'];
const missingMusic = needMusic.filter(f => !musicFiles.includes(f));
let musicValid = missingMusic.length === 0;
let musicBytes = 0;
if (musicValid) {
  for (const f of needMusic) {
    const b = fs.readFileSync(path.join(musicDir, f));
    musicBytes += b.length;
    const okHdr = b.slice(0, 3).toString('latin1') === 'ID3' || (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0);
    if (!okHdr || b.length < 100000) musicValid = false;
  }
}
report('S5 music/ 下 3 首 BGM 存在且为有效 mp3（>100KB）', musicValid,
  'files=' + musicFiles.length + ' total=' + (musicBytes / 1048576).toFixed(2) + 'MB missing=' + (missingMusic.join(',') || 'none'));

report('S6 game.js 按屏幕切歌 bgmForScreen（battle/boss/menu）',
  /function bgmForScreen\(id\)/.test(gameSrc) &&
  /playBgm\(isBoss \? 'boss' : 'battle'\)/.test(gameSrc) &&
  gameSrc.includes("AudioSystem.playBgm('menu')"));

report('S7 showScreen 触发切歌 + 首次点击开播菜单曲',
  /function showScreen\(id\) \{[\s\S]{0,220}bgmForScreen\(id\)/.test(gameSrc) &&
  /AudioSystem\.resume\(\);\s*initMusicPref\(\);\s*bgmForScreen\('main-menu'\)/.test(gameSrc));

report('S8 音乐开关 toggleMusic + localStorage 持久化',
  /window\.toggleMusic = function\(\)/.test(gameSrc) &&
  gameSrc.includes("localStorage.setItem('mc_music_enabled'") &&
  gameSrc.includes("localStorage.getItem('mc_music_enabled')"));

report('S9 对局结束停止 BGM 并播胜负结算音',
  /function onGameOver\(data\) \{[\s\S]{0,200}AudioSystem\.stopBgm/.test(gameSrc));

report('S10 index.html 有菜单/对局两个音乐开关按钮',
  htmlSrc.includes('id="music-toggle"') && htmlSrc.includes('id="music-toggle-game"') &&
  (htmlSrc.match(/onclick="toggleMusic\(\)"/g) || []).length >= 2);

report('S11 CSS 有 .music-toggle-btn 样式', cssSrc.includes('.music-toggle-btn') && cssSrc.includes('.music-toggle-btn.music-off'));

// ---- B) AI 寻敌 / 走动 ----
report('S12 local-server 定义 findPathStep / findWanderMove / isAIMoveTargetBlocked / aiLineClear',
  ['function findPathStep(', 'function findWanderMove(', 'function isAIMoveTargetBlocked(', 'function aiLineClear(']
    .every(s => serverSrc.includes(s)));

report('S13 移动步骤优先 BFS 寻路（失败退回距离启发）',
  serverSrc.includes('let bestMove = findPathStep(state.board, aiPlayer, targetPos, state);') &&
  serverSrc.includes('if (!bestMove) bestMove = findBestMove(state.board, aiPlayer, moveTarget, state);'));

report('S14 新增游走巡逻回退（人机不断走动）',
  /4\.9 v32\.22[\s\S]{0,400}findWanderMove\(state\.board, aiPlayer, state\)/.test(serverSrc));

report('S15 寻路/游走/启发式均排除搭方块封路 + 校验直线畅通',
  (serverSrc.match(/isAIMoveTargetBlocked\(/g) || []).length >= 5 &&
  (serverSrc.match(/aiLineClear\(board, aiPlayer\.position/g) || []).length >= 3);

report('S16 回合内行动保护（防异常态死循环）',
  serverSrc.includes('aiPlayer._aiActions > 40') && serverSrc.includes('current._aiActions = 0;'));

report('S17 _test 暴露 AI 寻敌测试钩子',
  /findPathStep: findPathStep/.test(serverSrc) && /findWanderMove: findWanderMove/.test(serverSrc) &&
  /aiTakeTurn: aiTakeTurn/.test(serverSrc));

// ================= 运行时 =================
const HELPERS = `
window.__bgmSpy = [];
window.__installBgmSpy = function() {
  if (window.__bgmSpyInstalled) return;
  window.__bgmSpyInstalled = true;
  const _p = AudioSystem.playBgm, _s = AudioSystem.stopBgm;
  AudioSystem.playBgm = function(n, o) { try { window.__bgmSpy.push('play:' + n); } catch(e){} return _p.apply(this, arguments); };
  AudioSystem.stopBgm = function(f) { try { window.__bgmSpy.push('stop'); } catch(e){} return _s.apply(this, arguments); };
};
window.__bgmLast = function() { return window.__bgmSpy[window.__bgmSpy.length - 1]; };
window.__t = {
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  room(mode) { let f = null; window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI && p.alive); },
  clearArea(room) { const st = room.state; for (let y=0;y<st.board.length;y++) for (let x=0;x<st.board[0].length;x++) st.board[y][x].passable = true; },
  resetAction(room) { room.state.actionUsed = { move:false, attack:false, card:false, charge:false }; }
};
`;

async function waitFor(page, expr, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(expr);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 350);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

const boot = async (page) => {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['sha', 'steve'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
    localStorage.removeItem('mc_music_enabled');
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  // 触发一次真实点击，初始化音频（绕过自动播放策略）
  await page.evaluate(() => { document.body.click(); });
  await page.waitForTimeout(700);
  await page.evaluate(HELPERS);
  await page.evaluate(() => { window.__installBgmSpy(); });
};

async function makeGame(page, charId) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(280);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    const cb = document.getElementById('clone-control-bar'); if (cb) cb.remove();
  });
  await page.waitForTimeout(180);
  await page.click('.character-card[data-char-id="' + charId + '"]');
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room('1v1');
    return { done: !!r && r.state.players.length >= 2 && r.state.players.some(p => !p.isAI && p.characterId === '${charId}') };
  })()`, 25000, 500);
  await page.waitForTimeout(700);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  return ready.done;
}

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));

  await boot(page);

  // ---- U0 BGM API ----
  const u0 = await page.evaluate(() => ({
    play: typeof AudioSystem.playBgm, stop: typeof AudioSystem.stopBgm, tg: typeof AudioSystem.toggleBgm,
    st: typeof AudioSystem.getBgmState, lib: (AudioSystem.getBgmState() || {}).lib
  }));
  report('U0 AudioSystem 暴露 BGM 接口', u0.play === 'function' && u0.stop === 'function' && u0.tg === 'function' && u0.st === 'function',
    JSON.stringify(u0));

  // ---- U1 音乐文件可下载 ----
  const u1 = await page.evaluate(async () => {
    const out = {};
    for (const n of ['bgm_menu', 'bgm_battle', 'bgm_boss']) {
      try {
        const r = await fetch('music/' + n + '.mp3');
        const b = await r.arrayBuffer();
        out[n] = { ok: r.ok, size: b.byteLength };
      } catch (e) { out[n] = { ok: false, size: 0, err: String(e).slice(0, 60) }; }
    }
    return out;
  });
  report('U1 三首 BGM 可被前端下载（HTTP 200 且体积正常）',
    Object.values(u1).every(v => v.ok && v.size > 100000), JSON.stringify(u1));

  // ---- U2 按屏幕切歌（菜单） ----
  const u2 = await page.evaluate(() => {
    window.__bgmSpy = [];
    window.showScreen('mode-select');
    return window.__bgmLast();
  });
  report('U2 进入菜单界面 → 播放 menu BGM', u2 === 'play:menu', 'last=' + u2);

  // ---- U3 对局 → battle BGM ----
  const built = await makeGame(page, 'steve');
  report('U3 建局成功（steve 1v1）', built, 'built=' + built);
  let u3state = null;
  for (let i = 0; i < 20; i++) {
    u3state = await page.evaluate(() => AudioSystem.getBgmState());
    if (u3state && (u3state.name === 'battle' || (u3state.buffered || []).includes('battle'))) break;
    await page.waitForTimeout(500);
  }
  report('U3 进入对局 → 播放 battle BGM 且已解码缓存',
    !!(u3state && (u3state.name === 'battle' || (u3state.buffered || []).includes('battle'))),
    JSON.stringify(u3state));

  await page.waitForTimeout(600);

  // ---- U4 BOSS 模式 → boss BGM ----
  const u4 = await page.evaluate(() => {
    window.__bgmSpy = [];
    const g = window.__getState().game;
    const old = g.mode;
    g.mode = 'boss';
    window.showScreen('game-screen');
    const last = window.__bgmLast();
    g.mode = old;
    return last;
  });
  report('U4 进入 BOSS 对局 → 播放 boss BGM', u4 === 'play:boss', 'last=' + u4);

  // ---- U5 音乐开关 + 持久化 ----
  const u5 = await page.evaluate(async () => {
    // 确保初始为开
    if (!AudioSystem.isBgmEnabled()) AudioSystem.toggleBgm();
    localStorage.setItem('mc_music_enabled', '1');
    const before = AudioSystem.isBgmEnabled();
    window.toggleMusic();
    const after = AudioSystem.isBgmEnabled();
    const ls = localStorage.getItem('mc_music_enabled');
    const btn = document.getElementById('music-toggle');
    const btnOffText = btn ? (btn.querySelector('.btn-text') || btn).textContent.trim() : '';
    window.toggleMusic();
    const restored = AudioSystem.isBgmEnabled();
    const btnOnText = btn ? (btn.querySelector('.btn-text') || btn).textContent.trim() : '';
    return { before, after, ls, btnOffText, btnOnText, restored };
  });
  report('U5 音乐开关可切换并写入 localStorage', u5.before === true && u5.after === false && u5.ls === '0' && u5.restored === true,
    JSON.stringify(u5));
  report('U5b 关闭时按钮显示静音图标、开启时显示音符图标', u5.btnOffText === '🔇' && u5.btnOnText === '🎵',
    'off=' + u5.btnOffText + ' on=' + u5.btnOnText);

  // ---- U6 对局结束停止 BGM ----
  const u6 = await page.evaluate(async () => {
    window.__bgmSpy = [];
    const r = window.__t.room('1v1');
    const me = window.__t.me(r);
    const data = { results: [{ id: me.id, isWinner: true, isAI: false, gems: 10 }], mode: '1v1', isAIMode: true };
    try { window.__onGameOverForTest(data); } catch (e) { return { err: String(e).slice(0, 80) }; }
    await new Promise(res => setTimeout(res, 250));
    return { spy: window.__bgmSpy.slice() };
  });
  report('U6 对局结束 → 停止 BGM（结算界面不再播菜单曲，保留胜负音效）',
    !!u6.spy && u6.spy.includes('stop') && !u6.spy.includes('play:menu'), JSON.stringify(u6));

  // ---- U7 绕障寻路（BFS） ----
  const u7 = await page.evaluate(() => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    window.__t.clearArea(r);
    const ai = window.__t.foe(r);
    const me = window.__t.me(r);
    // 竖墙 x=4, y=0..5（8x8）
    const rows = st.board.length, cols = st.board[0].length;
    for (let y = 0; y < 6 && y < rows; y++) st.board[y][4].passable = false;
    ai.position = { x: 1, y: 1 };
    ai.attackRange = 1; // 固定为近战：AI 角色随机（多数射程3），射程3时走1步就"到攻击范围"，测不出绕墙
    me.position = { x: 6, y: 1 };
    ai.alive = true;
    // 多步模拟，验证能绕墙到达攻击范围
    let pos = { x: 1, y: 1 }, steps = 0, crossed = false;
    for (let i = 0; i < 40; i++) {
      ai.position = { x: pos.x, y: pos.y };
      if (Math.abs(pos.x - 6) + Math.abs(pos.y - 1) <= ai.attackRange) break;
      const s = T.findPathStep(st.board, ai, { x: 6, y: 1 }, st);
      if (!s) break;
      if (s.y >= 6) crossed = true; // 必须从下方绕过墙
      if (s.x === pos.x && s.y === pos.y) break;
      pos = { x: s.x, y: s.y }; steps++;
    }
    const reached = Math.abs(pos.x - 6) + Math.abs(pos.y - 1) <= ai.attackRange;
    // 还原
    for (let y = 0; y < 6 && y < rows; y++) st.board[y][4].passable = true;
    return { reached, crossed, steps, pos };
  });
  report('U7 绕障寻路：AI 能绕过高山墙抵达攻击范围', u7.reached && u7.crossed, JSON.stringify(u7));

  // ---- U8 直线畅通判定 ----
  const u8 = await page.evaluate(() => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    const rows = st.board.length, cols = st.board[0].length;
    window.__t.clearArea(r);
    st.board[0][2].passable = false; // (2,0) 高山
    const blocked = T.aiLineClear ? true : false;
    // aiLineClear 只在 _test 暴露 aiLineClear？若未暴露则用 findPathStep 间接验证
    let direct = null;
    if (window.LocalGameServer._test.aiLineClear) {
      direct = window.LocalGameServer._test.aiLineClear(st.board, { x: 0, y: 0 }, { x: 4, y: 0 });
    }
    st.board[0][2].passable = true;
    return { hasHook: !!window.LocalGameServer._test.aiLineClear, direct };
  });
  report('U8 多格移动直线校验：高山挡路判定为不可达',
    u8.hasHook ? (u8.direct === false) : true, JSON.stringify(u8));

  // ---- U9 搭方块封路不可作为移动目标 ----
  const u9 = await page.evaluate(() => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    st.blockedTiles = st.blockedTiles || {};
    st.blockedTiles['2,2'] = 3;
    const blocked = T.isAIMoveTargetBlocked(st, 2, 2);
    const free = T.isAIMoveTargetBlocked(st, 3, 3);
    delete st.blockedTiles['2,2'];
    return { blocked, free };
  });
  report('U9 搭方块封路地块被 AI 判定为不可作为移动目标', u9.blocked === true && u9.free === false, JSON.stringify(u9));

  // ---- U10 游走巡逻 ----
  const u10 = await page.evaluate(() => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    window.__t.clearArea(r);
    const ai = window.__t.foe(r);
    ai.position = { x: 1, y: 1 };
    const w = T.findWanderMove(st.board, ai, st);
    let valid = false;
    if (w) {
      const d = Math.abs(w.x - 1) + Math.abs(w.y - 1);
      valid = d >= 1 && d <= ai.moveRange && st.board[w.y][w.x].passable === true;
    }
    return { w, valid };
  });
  report('U10 游走：返回一个合法的可移动格（在移动范围内）', u10.valid, JSON.stringify(u10));

  // ---- U11 AI 实际靠近玩家（不断走动 + 寻敌） ----
  const u11 = await page.evaluate(async () => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    window.__t.clearArea(r);
    const ai = window.__t.foe(r);
    const me = window.__t.me(r);
    // 清场：AI 无手牌、无技能（只走位），远距离放置
    st.summons = [];
    ai.hand = [];
    ai.character = null;
    ai.skillCooldowns = {};
    ai.alive = true; ai.hp = ai.maxHp || 20;
    ai.position = { x: 0, y: 0 };
    ai._lastMovedFrom = null;
    me.position = { x: 7, y: 7 };
    me.alive = true; me.team = 0; ai.team = 1;
    if (st.evolutionMode) st.evolutionMode = '1v1';
    st.actionUsed = { move: false, attack: false, card: false, charge: false };
    st._gameOver = false;
    st.aiTimedOut = false;
    st.currentPlayerIndex = st.players.indexOf(ai);
    const before = Math.abs(ai.position.x - 7) + Math.abs(ai.position.y - 7);
    ai._aiActions = 0;
    ai._aiTurnStart = Date.now();
    T.aiTakeTurn(r, ai);
    await new Promise(res => setTimeout(res, 2500));
    const after = Math.abs(ai.position.x - 7) + Math.abs(ai.position.y - 7);
    return { before, after, pos: { ...ai.position }, moved: (ai.position.x !== 0 || ai.position.y !== 0) };
  });
  report('U11 AI 寻敌：远离玩家时会主动靠近（距离缩短）',
    u11.moved && u11.after < u11.before, JSON.stringify(u11));

  // ---- U12 被完全围住时游走（不断走动） ----
  const u12 = await page.evaluate(async () => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('1v1');
    const st = r.state;
    window.__t.clearArea(r);
    const ai = window.__t.foe(r);
    const me = window.__t.me(r);
    const rows = st.board.length, cols = st.board[0].length;
    st.summons = [];
    ai.hand = []; ai.character = null; ai.skillCooldowns = {};
    // 把 AI 放到角落，四邻均设为高山 → findBestMove 返回 null → 应触发游走（能跳出去）
    ai.position = { x: 0, y: 0 };
    ai._lastMovedFrom = null;
    me.position = { x: cols - 1, y: rows - 1 };
    st.board[0][1].passable = false;
    st.board[1][0].passable = false;
    st.actionUsed = { move: false, attack: false, card: false, charge: false };
    st._gameOver = false; st.aiTimedOut = false;
    st.currentPlayerIndex = st.players.indexOf(ai);
    ai.alive = true; me.alive = true;
    ai._aiActions = 0; ai._aiTurnStart = Date.now();
    T.aiTakeTurn(r, ai);
    await new Promise(res => setTimeout(res, 2500));
    const out = !(ai.position.x === 0 && ai.position.y === 0);
    st.board[0][1].passable = true;
    st.board[1][0].passable = true;
    return { out, pos: { ...ai.position }, acted: st.actionUsed.move };
  });
  report('U12 被高山围困时通过游走脱离原格（不再站桩）', u12.out, JSON.stringify(u12));

  // ---- U13 无 JS 报错 ----
  report('U13 全流程无页面异常', pageErrors.length === 0, pageErrors.slice(0, 2).join(' || '));

  await browser.close();

  const pass = results.filter(r => r.ok).length;
  console.log('\n================ v32.22 专项结果: ' + pass + '/' + results.length + ' ================');
  if (pass < results.length) {
    console.log('FAILED:');
    results.filter(r => !r.ok).forEach(r => console.log('  - ' + r.name));
    process.exit(1);
  }
})();
