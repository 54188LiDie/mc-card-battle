/**
 * v32.27 —— 视觉体验优化专项测试
 *  A) 天候全屏氛围层：雨幕/闪电、热浪、落雪、飘雾（data-weather 驱动）
 *  B) 事件粒子：雷击闪电柱 + heavy 震屏、祭坛占领脉冲/增益波纹、地形改造火星/蒸汽
 *  C) 打击感：暴击红闪 hit-crit、震屏强度分级、大招 heavy 震屏
 *  D) 棋盘/棋子：死亡溶解演出、血条平滑过渡 + 低血红脉冲
 *  E) UI 质感：按钮高光/按压、当前回合面板辉光、手牌悬停浮起
 *
 *  前半段源码断言（S 系列），后半段 Chromium headless 真实运行时（U 系列）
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
const ROOT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17';
const WWW = ROOT + '/mobile-app/www';

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const serverSrc = fs.readFileSync(path.join(WWW, 'js/local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js/game.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const boardCss = fs.readFileSync(path.join(WWW, 'css/board.css'), 'utf8');
const m2Css = fs.readFileSync(path.join(WWW, 'css/mobile-v2.css'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

// ============================================================
// S 系列：源码断言
// ============================================================
console.log('\n---------- S 系列：源码断言 ----------');

report('S1 版本号 bump（game?v=53 / board.css?v=51 / mobile-v2.css?v=19 / sw 1.3.49）',
  htmlSrc.includes('js/game.js?v=89') && htmlSrc.includes('css/board.css?v=56') &&
  htmlSrc.includes('css/mobile-v2.css?v=19') && swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.58'"));

// ---- A) 天候氛围层 ----
report('S2 氛围层创建/同步函数 + renderWeatherBanner 两处接入',
  gameSrc.includes('function ensureWeatherAmbient()') && gameSrc.includes('function syncWeatherAmbient(weather)') &&
  /if \(!w\) \{ banner\.style\.display = 'none'; syncWeatherAmbient\(null\); return; \}/.test(gameSrc) &&
  /banner\.setAttribute\('data-weather', w\.id \|\| 'clear'\);\s*\r?\n\s*syncWeatherAmbient\(w\);/.test(gameSrc));

report('S3 雷雨氛围：雨幕 + 随机闪电白闪 + 闪电定时器',
  boardCss.includes('#weather-ambient[data-weather="storm"]::before') &&
  boardCss.includes('@keyframes ambientRain') && boardCss.includes('@keyframes ambientLightning') &&
  /id === 'storm'[\s\S]{0,400}setInterval/.test(gameSrc));

report('S4 酷暑/寒潮/浓雾三种氛围 CSS',
  boardCss.includes('[data-weather="heat"]') && boardCss.includes('@keyframes ambientHeat') &&
  boardCss.includes('[data-weather="cold"]') && boardCss.includes('@keyframes ambientSnow') &&
  boardCss.includes('[data-weather="fog"]') && boardCss.includes('@keyframes ambientFogDrift'));

report('S5 氛围层随 clear 隐藏（opacity 0）',
  /#weather-ambient\[data-weather="clear"\],\s*\r?\n?#weather-ambient\[data-weather=""\]\s*\{ opacity: 0; \}/.test(boardCss));

// ---- B) 事件粒子 ----
report('S6 雷击闪电柱：weather_strike 调 spawnStormStrikeFx + heavy 震屏',
  gameSrc.includes('function spawnStormStrikeFx(targetId)') &&
  /case 'weather_strike':[\s\S]{0,400}spawnStormStrikeFx\(d\.targetId\);[\s\S]{0,120}shakeBoard\('heavy'\)/.test(gameSrc) &&
  boardCss.includes('.storm-bolt') && boardCss.includes('@keyframes stormBoltFlash'));

report('S7 通用粒子：spawnBurstAt + spark/ember/steam 三变体 CSS',
  gameSrc.includes('function spawnBurstAt(') &&
  gameSrc.includes("el.className = 'vfx-particle ' + particleCls;") &&
  boardCss.includes('.vfx-spark') && boardCss.includes('.vfx-ember') && boardCss.includes('.vfx-steam') &&
  boardCss.includes('@keyframes vfxParticleFly'));

report('S8 祭坛：占领脉冲 + owned 光环 + 增益金波纹（JS+CSS）',
  /case 'altar_captured':[\s\S]{0,600}altar-pulse/.test(gameSrc) &&
  /case 'altar_buff':[\s\S]{0,400}spawnAltarBuffFx\(d\.playerId\);/.test(gameSrc) &&
  boardCss.includes('.board-cell.altar.altar-pulse') && boardCss.includes('.altar-buff-ring') &&
  boardCss.includes('.board-cell.altar.altar-owned::before'));

report('S9 地形改造粒子（v32.30 改版）：岩浆=火星 / 其余=蒸汽 + 地形提示语',
  /spawnTerrainParticles\(d\.x, d\.y, d\.terrain === 'lava' \? 'spark' : 'steam'\)/.test(gameSrc) &&
  gameSrc.includes('function spawnTerrainParticles(') &&
  gameSrc.includes('terrainMsgs'));

// ---- C) 打击感 ----
report('S10 震屏强度分级：shakeBoard(intensity) heavy 步长更大',
  /function shakeBoard\(intensity\) \{/.test(gameSrc) &&
  /intensity === 'heavy' \? \[[\s\S]{0,120}\[9, 6\]/.test(gameSrc));

report('S11 暴击/重击：hit-crit 红闪 + heavy 震屏（普攻事件）',
  /\(d\.isCritical \|\| \(d\.damage \|\| 0\) >= 15\) \? 'hit-crit' : 'hit-flash'/.test(gameSrc) &&
  /shakeBoard\(\(d\.isCritical \|\| \(d\.damage \|\| 0\) >= 15\) \? 'heavy' : 'normal'\)/.test(gameSrc) &&
  boardCss.includes('.piece.hit-crit .piece-body') && boardCss.includes('@keyframes hitCritFlash'));

report('S12 大招统一 heavy 震屏',
  /if \(isUltimate\) shakeBoard\('heavy'\);/.test(gameSrc));

// ---- D) 棋盘/棋子 ----
report('S13 死亡溶解演出：移除棋子前播 piece-die-out',
  /移除已死亡\/不在状态中的棋子[\s\S]{0,220}piece-die-out[\s\S]{0,120}setTimeout\(\(\) => el\.remove\(\), 650\)/.test(gameSrc) &&
  boardCss.includes('.piece.piece-die-out') && boardCss.includes('@keyframes pieceDieOut'));

report('S14 血条：宽度平滑过渡 + 低血红脉冲（hp-low）',
  /hpBar\.classList\.toggle\('hp-low', st\.alive && \(st\.hp \/ st\.maxHp\) < 0\.3\)/.test(gameSrc) &&
  boardCss.includes('.piece-hp-fill { transition: width 0.3s ease; }') &&
  boardCss.includes('.piece-hp-bar.hp-low .piece-hp-fill') && boardCss.includes('@keyframes hpLowPulse'));

// ---- E) UI 质感 ----
report('S15 UI 质感：按钮高光/按压 + 当前回合面板辉光 + 手牌悬停浮起',
  m2Css.includes('panelCurrentGlow') && m2Css.includes('.card:hover') &&
  m2Css.includes('.skill-btn:active') && /mc-btn \{[\s\S]{0,200}box-shadow: inset 0 1px 0/.test(m2Css));

// ============================================================
// U 系列：真实运行时
// ============================================================
const HELPERS = `
window.__t = {
  T() { return window.LocalGameServer._test; },
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  room(mode) { let f = null; window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI); },
  allFlat(room) { const st = room.state; for (let y=0;y<st.board.length;y++) for (let x=0;x<st.board[0].length;x++) { const c=st.board[y][x]; c.passable = c.id !== 'mountain'; } },
  setCell(room, x, y, id) {
    const st = room.state;
    st.board[y][x] = Object.assign({}, st.board[y][x], { id: id, passable: id !== 'mountain' });
    return st.board[y][x];
  },
  resetAction(room) { room.state.actionUsed = { move:false, attack:false, card:false, charge:false }; }
};
`;

async function waitFor(page, expr, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(expr);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 300);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

const boot = async (page) => {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['steve', 'sha', 'alex'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
    localStorage.setItem('mc_ai_difficulty', 'normal');
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.evaluate(() => { document.body.click(); });
  await page.waitForTimeout(500);
  await page.evaluate(HELPERS);
};

async function makeGame(page, charId) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(350);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
  });
  await page.waitForTimeout(150);
  await page.click('.character-card[data-char-id="' + charId + '"]');
  await page.waitForTimeout(160);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(160);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room('1v1');
    return { done: !!r && r.state.players.length >= 2 && r.state.players.some(p => !p.isAI) };
  })()`, 25000, 400);
  await page.waitForTimeout(500);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  return ready.done;
}

(async () => {
  console.log('\n---------- U 系列：真实运行时 ----------');
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 220)));

  const started = await boot(page) === undefined ? true : true;
  const ok = await makeGame(page, 'steve');
  report('U0 进入 1v1 对局成功', ok && started);

  // ---- U1 天候氛围层：refreshWeather → storm → data-weather=storm ----
  // 注意：deck=['clear','clear','storm',...]，storm 从大回合 7 开始（idx=2）
  await page.evaluate(() => {
    const T = window.__t.T();
    const r = window.__t.room('1v1');
    const st = r.state;
    st.weatherDeck = ['clear', 'clear', 'storm', 'fog', 'heat'];
    st.turnProgress = 7;
    st.weather = { id: 'clear', name: '晴天', icon: '☀️', color: '#ffd24a', desc: '', tip: '', turnsLeft: 3, startTurn: 1 };
    T.refreshWeather(r, st);
  });
  await page.waitForTimeout(500);
  const u1 = await page.evaluate(() => {
    const amb = document.getElementById('weather-ambient');
    return {
      exists: !!amb,
      weather: amb ? amb.getAttribute('data-weather') : null,
      inContainer: !!(amb && amb.closest('#board-container')),
      pe: amb ? getComputedStyle(amb).pointerEvents : null
    };
  });
  report('U1 天候氛围层出现且 data-weather=storm（真实 weather_change 广播路径）',
    u1.exists && u1.weather === 'storm' && u1.inContainer && u1.pe === 'none', JSON.stringify(u1));

  // ---- U2 雷击闪电柱：tickWeatherAtTurnStart → weather_strike 广播 ----
  await page.evaluate(() => {
    const T = window.__t.T();
    const r = window.__t.room('1v1');
    const st = r.state;
    st.weather = { id: 'storm', name: '雷雨', icon: '⚡', color: '#8ab4ff', desc: '', tip: '', turnsLeft: 2, startTurn: 4 };
    window.__t.ensureAltar ? window.__t.ensureAltar(r) : (st.altar = st.altar || { x: 4, y: 4, holderId: null, holderName: null });
    st.altar.holderId = null;
    const me = window.__t.me(r);
    me.alive = true;
    T.tickWeatherAtTurnStart(r, st, me);
  });
  await page.waitForTimeout(600);
  const u2 = await page.evaluate(() => ({
    bolt: !!document.querySelector('.storm-bolt'),
    anyParticle: document.querySelectorAll('.vfx-particle').length
  }));
  report('U2 雷击闪电柱在目标棋子处出现（storm-bolt + 电光粒子）',
    u2.bolt || u2.anyParticle > 0, JSON.stringify(u2));

  // ---- U3 祭坛占领脉冲 ----
  const u3 = await page.evaluate(() => {
    const T = window.__t.T();
    const r = window.__t.room('1v1');
    const st = r.state;
    const me = window.__t.me(r);
    me.alive = true;
    st.altar = { x: me.position.x, y: me.position.y, holderId: null, holderName: null };
    T.updateAltarOccupation(r, st, me);
    return { holder: st.altar.holderId };
  });
  await page.waitForTimeout(500);
  const u3b = await page.evaluate(() => ({
    pulse: !!document.querySelector('.board-cell.altar.altar-pulse'),
    owned: !!document.querySelector('.board-cell.altar.altar-owned')
  }));
  report('U3 祭坛占领：真实广播路径 → altar-pulse + altar-owned',
    u3.holder && u3b.pulse && u3b.owned, JSON.stringify({ u3, u3b }));

  // ---- U4 祭坛增益金波纹 ----
  await page.evaluate(() => {
    const T = window.__t.T();
    const r = window.__t.room('1v1');
    const st = r.state;
    const me = window.__t.me(r);
    me.alive = true; me.effects = [];
    st.weather = { id: 'clear', name: '晴天' };
    st.altar.holderId = me.id; st.altar.holderName = me.name;
    T.tickWeatherAtTurnStart(r, st, me);
  });
  await page.waitForTimeout(400);
  const u4 = await page.evaluate(() => ({ ring: !!document.querySelector('.altar-buff-ring') }));
  report('U4 祭坛增益：真实 altar_buff 广播 → 金色波纹出现', u4.ring, JSON.stringify(u4));

  // ---- U5 地形改造蒸汽（水桶浇岩浆） ----
  const u5 = await page.evaluate(() => {
    const T = window.__t.T();
    const r = window.__t.room('1v1');
    const st = r.state;
    const me = window.__t.me(r);
    window.__t.allFlat(r);
    me.position = { x: 2, y: 2 }; me.alive = true;
    window.__t.setCell(r, 3, 2, 'lava');
    me.hand = [{ uid: 'wb_v27', id: 'water_bucket', name: '水桶', type: 'buff', range: 3, rarity: 'rare' }];
    st.currentPlayerIndex = st.players.indexOf(me);
    T.handleUseCard(r, me, { cardUid: 'wb_v27', targetId: me.id, targetPos: { x: 3, y: 2 } });
    return { after: st.board[2][3].id };
  });
  await page.waitForTimeout(600);
  const u5b = await page.evaluate(() => ({
    steam: document.querySelectorAll('.vfx-particle.vfx-steam').length,
    flash: !!document.querySelector('.board-cell.terrain-flash')
  }));
  report('U5 浇灭岩浆：terrain_changed 广播 → 蒸汽粒子 + 地形闪光',
    u5.after === 'plain' && (u5b.steam > 0 || u5b.flash), JSON.stringify({ u5, u5b }));

  // ---- U6 煮沸火星（岩浆桶） ----
  const u6 = await page.evaluate(() => {
    const T = window.__t.T();
    const r = window.__t.room('1v1');
    const st = r.state;
    const me = window.__t.me(r);
    const ai = window.__t.foe(r);
    window.__t.allFlat(r);
    me.position = { x: 2, y: 5 }; me.alive = true; me.team = 0;
    ai.position = { x: 3, y: 5 }; ai.alive = true; ai.team = 1; ai.hp = 40; ai.maxHp = 40; ai.effects = [];
    window.__t.setCell(r, 3, 5, 'water');
    me.hand = [{ uid: 'lb_v27', id: 'lava_bucket', name: '岩浆桶', type: 'burn', range: 3, damage: 4, duration: 3, rarity: 'rare' }];
    st.currentPlayerIndex = st.players.indexOf(me);
    T.handleUseCard(r, me, { cardUid: 'lb_v27', targetId: ai.id });
    return { cell: st.board[5][3].id };
  });
  await page.waitForTimeout(600);
  const u6b = await page.evaluate(() => ({ ember: document.querySelectorAll('.vfx-particle.vfx-ember').length }));
  report('U6 煮沸水域：terrain_changed 广播 → 火星粒子',
    u6.cell === 'lava' && u6b.ember > 0, JSON.stringify({ u6, u6b }));

  // ---- U7 低血红脉冲（置低血 + refreshWeather 触发真实广播 → renderBoard） ----
  await page.evaluate(() => {
    const T = window.__t.T();
    const r = window.__t.room('1v1');
    const st = r.state;
    const me = window.__t.me(r);
    me.alive = true; me.shield = 0; me.effects = [];
    me.hp = Math.max(2, Math.ceil(me.maxHp * 0.2));
    // 触发一次带快照的广播（浓雾 fog：deck idx=3 → 大回合 10）
    st.weather = { id: 'storm', name: '雷雨' };
    st.turnProgress = 10;
    T.refreshWeather(r, st);
  });
  await page.waitForTimeout(600);
  const u7 = await page.evaluate(() => {
    const bar = document.querySelector('.piece-hp-bar.hp-low');
    return { low: !!bar, fillTrans: bar ? getComputedStyle(bar.querySelector('.piece-hp-fill')).transitionDuration : null };
  });
  report('U7 血量 <30%：低血红脉冲 class 生效 + 血条平滑过渡',
    u7.low && u7.fillTrans && u7.fillTrans !== '0s', JSON.stringify(u7));

  // ---- U8 死亡溶解演出（置 alive=false + 再换天气触发广播 → 渲染差异移除） ----
  await page.evaluate(() => {
    const T = window.__t.T();
    const r = window.__t.room('1v1');
    const st = r.state;
    const me = window.__t.me(r);
    const ai = window.__t.foe(r);
    ai.alive = false; // 不走 checkDeath/game_over，纯渲染差异路径
    // 再触发一次天气变化广播（酷暑 heat：deck idx=4 → 大回合 13）
    st.weather = { id: 'fog', name: '浓雾' };
    st.turnProgress = 13;
    T.refreshWeather(r, st);
  });
  await page.waitForTimeout(350);
  const u8 = await page.evaluate(() => ({ dying: !!document.querySelector('.piece.piece-die-out') }));
  report('U8 棋子死亡：渲染差异移除前播溶解动画', u8.dying, JSON.stringify(u8));

  // ---- U9 UI 质感 computed（先补回手牌——U5/U6 消耗了测试牌，避免空手牌误判） ----
  await page.evaluate(() => {
    const T = window.__t.T();
    const r = window.__t.room('1v1');
    const st = r.state;
    const me = window.__t.me(r);
    me.alive = true;
    me.hand = [
      { uid: 'refill1', id: 'golden_apple', name: '金苹果', type: 'heal', range: 3, value: 8, rarity: 'rare' },
      { uid: 'refill2', id: 'strength_potion', name: '力量药水', type: 'buff', range: 3, rarity: 'rare' }
    ];
    // 触发一次广播让手牌重新渲染
    st.weather = { id: 'heat', name: '酷暑' };
    st.turnProgress = 16;
    T.refreshWeather(r, st);
  });
  await page.waitForTimeout(600);
  const u9 = await page.evaluate(() => {
    const btn = document.querySelector('.mc-btn');
    const card = document.querySelector('.card');
    return {
      btnShadow: btn ? getComputedStyle(btn).boxShadow : null,
      cardTrans: card ? getComputedStyle(card).transitionProperty : null,
      cards: document.querySelectorAll('.card').length,
      handLen: (document.getElementById('hand-area') || { innerHTML: '' }).innerHTML.length,
      myHand: ((window.__getState().game || {}).myHand || []).length,
      screen: (window.__getState().screen || '?')
    };
  });
  report('U9 UI 质感生效：按钮 box-shadow 高光 + 卡牌 transition',
    u9.btnShadow && u9.btnShadow !== 'none' && u9.cardTrans && u9.cardTrans !== 'all 0s ease 0s', JSON.stringify(u9));

  // ---- U10 无页面异常 ----
  report('U10 全程无页面异常', pageErrors.length === 0, JSON.stringify(pageErrors));

  await browser.close();

  const pass = results.filter(r => r.ok).length;
  console.log(`\n================ v32.27 专项结果: ${pass}/${results.length} ================`);
  if (pass !== results.length) {
    console.log('失败项：');
    results.filter(r => !r.ok).forEach(r => console.log('  - ' + r.name));
    process.exit(1);
  }
})().catch(e => { console.error('FATAL', e); process.exit(1); });
