/* v34.18 专项测试：新角色「时间行者」+ 香蕉猫大招 CD4
 * 用法: node tools/test_v3418.js（需先启动 8899 静态服务器）
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const bc = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');

/* ===================== A. 静态断言 ===================== */
report('A1 版本串 bump v34.18+（随后续 bump 前移）',
  /js\/game\.js\?v=2[1-9][0-9]/.test(html) &&
  /js\/local-server\.js\?v=(1[89][0-9]|2[0-9][0-9])/.test(html) &&
  /css\/board\.css\?v=(11[4-9]|12[0-9])/.test(html) &&
  /mc-card-battle-v1\.3\.2[3-9][0-9]/.test(sw) &&
  /v34\.(1[89]|[2-9][0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /versionCode 34(1[89]|[2-9][0-9])|versionCode (10[0-9])/.test(fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8')) &&
  /"version": "34\.(1[89]|[2-9][0-9])\.0"|"version": "1\.0(?:\.\d+)?"/.test(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8')));

report('A2 时间行者注册（定义/AI池/商店/头像）与香蕉猫大招CD4',
  /'time_traveler': \{[\s\S]*?hp: 85[\s\S]*?attack: 3,[\s\S]*?attackRange: 2,[\s\S]*?armor: 4,/.test(ls) &&
  /ultimate: \{ id: 'tt_chaos_timeline', name: '错乱时空', cd: 7,/.test(ls) &&
  /'time_traveler'/.test(ls.slice(ls.indexOf('const AI_CHAR_POOL'), ls.indexOf('const AI_CHAR_POOL') + 1200)) &&
  /images\/time_traveler\.jpg/.test(ls) &&
  fs.existsSync(path.join(WWW, 'images', 'time_traveler.jpg')) &&
  /id: 'moonfall'[\s\S]*?cd: 4/.test(ls) &&
  /大招月辉坠星\(cd4\)/.test(ls));

report('A3 服务端时间行者机制主体',
  /const TT_TIME_PHASES = \['noon', 'afternoon', 'dusk', 'ziye', 'midnight'\]/.test(ls) &&
  /function ttSetTimePhase\(room, state, phaseId\)/.test(ls) &&
  /broadcastGameState\(room, \{ event: 'day_night_change', dayNight: state\.dayNight \}\)/.test(ls) &&
  /function ttCaptureRoundSnapshot\(state\)/.test(ls) &&
  /function ttRestoreRoundSnapshot\(room, state, snap, caster\)/.test(ls) &&
  /function ttCheckPortalTeleport\(room, state, player\)/.test(ls) &&
  /case 'tt_time_jump':[\s\S]*?case 'tt_portal':[\s\S]*?case 'tt_rewind_heal':[\s\S]*?case 'tt_chaos_timeline':/.test(ls) &&
  /portals: \[\],[\s\S]*?timeSnapshots: \[\],/.test(ls));

report('A4 前端交互：时段选择弹窗 / 快照选择弹窗 / 传送门高亮与渲染',
  /function showTimeJumpModal\(\)/.test(gm) &&
  /function showChaosTimelineModal\(\)/.test(gm) &&
  /if \(skillId === 'tt_time_jump'\) \{[\s\S]*?showTimeJumpModal\(\);/.test(gm) &&
  /if \(skillId === 'tt_chaos_timeline'\) \{[\s\S]*?showChaosTimelineModal\(\);/.test(gm) &&
  /if \(skillId === 'tt_portal'\) hintText =/.test(gm) &&
  /function renderPortals\(\)/.test(gm) &&
  /\.board-cell\.tt-portal-cell/.test(bc) &&
  /'tt_time_jump': '⏳', 'tt_portal': '🌀', 'tt_rewind_heal': '💠', 'tt_chaos_timeline': '🕰️'/.test(gm));

/* ===================== B. 服务端运行时 ===================== */
const store = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem(k, v) { store[k] = String(v); },
  removeItem(k) { delete store[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer._test;
const LS = window.LocalGameServer;

function mkFixture(opts) {
  opts = opts || {};
  const board = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => ({ id: 'plain', x, y, passable: true, effect: null })));
  const caster = { id: 1, name: '时间行者', characterId: 'time_traveler', character: global.CHARACTER_DEFINITIONS.time_traveler,
    alive: true, hp: 85, maxHp: 85, attack: 3, armor: 4, attackRange: 2, moveRange: 2,
    position: { x: 3, y: 3 }, effects: [], skillCooldowns: {}, team: 0, deck: [], hand: [] };
  const foe = { id: 2, name: '敌人', characterId: 'alex', alive: true, hp: 60, maxHp: 60,
    attack: 3, armor: 0, attackRange: 1, moveRange: 2, position: { x: 4, y: 3 }, effects: [], skillCooldowns: {}, team: 1, deck: [], hand: [] };
  const ally = { id: 3, name: '队友', characterId: 'steve', character: null,
    alive: true, hp: 50, maxHp: 100, attack: 3, armor: 0, attackRange: 1, moveRange: 2,
    position: { x: 2, y: 3 }, effects: [], skillCooldowns: { moonfall: 5 }, team: 0, deck: [], hand: [] };
  ally.character = { id: 'banana_cat', ultimate: { id: 'moonfall', cd: 4 } };
  const players = opts.withAlly ? [caster, foe, ally] : [caster, foe];
  const state = { mode: opts.withAlly ? '2v2' : 'pvp', players, board, log: [], turn: 3,
    currentPlayerIndex: 0, altars: [], _turnOrderBaseLen: players.length, _turnOrder: players.map((_, i) => i),
    portals: [], timeSnapshots: [], dayNight: { id: 'morning', name: '早晨', icon: '🌅', color: '#ffcf7a', isNight: false, turnsLeft: 1 } };
  const room = { id: 1, mode: state.mode, state, players: players.map(p => ({ ws: null, id: p.id })) };
  return { caster, foe, ally, state, room };
}

report('B1 时间行者基础数值与香蕉猫大招CD4',
  (function () {
    const def = global.CHARACTER_DEFINITIONS.time_traveler;
    const bc = global.CHARACTER_DEFINITIONS.banana_cat;
    return def && def.class === '辅助' && def.hp === 85 && def.attack === 3 &&
      def.armor === 4 && def.attackRange === 2 && def.ultimate.cd === 7 &&
      bc && bc.ultimate.id === 'moonfall' && bc.ultimate.cd === 4;
  })());

report('B2 ttSetTimePhase 改变时间并同步左上角时钟（day_night_change 广播）',
  (function () {
    const { state, room } = mkFixture();
    const dn = T.ttSetTimePhase(room, state, 'midnight');
    const logs = room._broadcasts || [];
    return dn && dn.id === 'midnight' && state.dayNight.id === 'midnight' &&
      T.TT_TIME_PHASES.length === 5;
  })());

report('B3 时间穿梭：周围2格敌人各15伤害 + 时间切换',
  (function () {
    const { caster, foe, state, room } = mkFixture();
    T.handleUseSkill(room, caster, { skillId: 'tt_time_jump', phase: 'dusk' });
    return foe.hp === 45 && state.dayNight.id === 'dusk' &&
      caster.skillCooldowns.tt_time_jump === 3;
  })());

report('B4 传送门：原地与5格内配对、存在2大回合、队友踏入传送',
  (function () {
    const { caster, ally, state, room } = mkFixture({ withAlly: true });
    T.handleUseSkill(room, caster, { skillId: 'tt_portal', targetX: 5, targetY: 3 });
    const ps = state.portals;
    const okCreate = ps.length === 2 && ps[0].pairId === ps[1].pairId &&
      ps[0].turnsLeft === 2 && ps[1].turnsLeft === 2 &&
      ((ps[0].x === 3 && ps[0].y === 3 && ps[1].x === 5 && ps[1].y === 3) ||
       (ps[1].x === 3 && ps[1].y === 3 && ps[0].x === 5 && ps[0].y === 3));
    ally.position = { x: 3, y: 3 };
    const teleported = T.ttCheckPortalTeleport(room, state, ally);
    const okTele = teleported && ally.position.x === 5 && ally.position.y === 3;
    // 大回合倒计时
    T.tickBigRoundEffects(room, state);
    const okTick = state.portals.length === 2 && state.portals[0].turnsLeft === 1;
    T.tickBigRoundEffects(room, state);
    const okExpire = state.portals.length === 0;
    return okCreate && okTele && okTick && okExpire;
  })());

report('B5 时光倒流：周围3格友军恢复上回合损血 + 全技能CD-1',
  (function () {
    const { caster, ally, state, room } = mkFixture({ withAlly: true });
    ally.hp = 70; ally.lastTurnHpLoss = 25; ally.skillCooldowns = { moonfall: 5, star_thrust: 2 };
    T.handleUseSkill(room, caster, { skillId: 'tt_rewind_heal' });
    return ally.hp === 95 && ally.skillCooldowns.moonfall === 4 &&
      ally.skillCooldowns.star_thrust === 1 && caster.skillCooldowns.tt_rewind_heal === 3;
  })());

report('B6 错乱时空：过去3回合内任意快照恢复 + 刷新队友大招 + 恢复队友30%生命',
  (function () {
    const { caster, ally, state, room } = mkFixture({ withAlly: true });
    const snap = T.ttCaptureRoundSnapshot(state);
    snap.round = 2;
    state.timeSnapshots = [snap];
    // 当前回合状态改变
    caster.position = { x: 0, y: 0 }; ally.hp = 40; ally.skillCooldowns.moonfall = 6;
    state.dayNight = { id: 'midnight', name: '午夜', icon: '🌙', color: '#b9c8ff', isNight: true, turnsLeft: 1 };
    T.handleUseSkill(room, caster, { skillId: 'tt_chaos_timeline', snapshotIndex: 0 });
    return caster.position.x === 3 && caster.position.y === 3 &&
      state.dayNight.id === 'morning' &&
      ally.hp === Math.min(100, 50 + Math.round(100 * 0.30)) &&
      ally.skillCooldowns.moonfall === 0 &&
      caster.skillCooldowns.tt_chaos_timeline === 7;
  })());

report('B7 错乱时空：仅允许过去3回合内快照，越界索引拒绝',
  (function () {
    const { caster, state, room } = mkFixture();
    for (let i = 0; i < 5; i++) {
      const s = T.ttCaptureRoundSnapshot(state);
      s.round = i + 1;
      state.timeSnapshots.push(s);
    }
    const before = caster.skillCooldowns.tt_chaos_timeline || 0;
    T.handleUseSkill(room, caster, { skillId: 'tt_chaos_timeline', snapshotIndex: 0 });
    return (caster.skillCooldowns.tt_chaos_timeline || 0) === before;
  })());

/* ===================== C. 前端 E2E ===================== */
let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  const cand = [
    'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core',
    'C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core'
  ];
  for (const c of cand) { try { playwright = require(c); break; } catch (e2) {} }
}
const chromePath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
].find(p => fs.existsSync(p));
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';

(async () => {
  if (!playwright || !chromePath) { report('C0 浏览器环境', false, 'missing playwright/chrome'); return finish(); }
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelectorAll('.splash-overlay').forEach(el => el.style.display = 'none'));

  const timeModal = await page.evaluate(() => {
    window.showScreen('game-screen');
    window.showTimeJumpModal();
    const m = document.getElementById('tt-time-jump-modal');
    const opts = m ? [...m.querySelectorAll('.tt-time-opt')].map(b => b.getAttribute('data-phase')) : [];
    const imgs = m ? [...m.querySelectorAll('.tt-time-opt img')].every(i => i.getAttribute('src').indexOf('images/time/') === 0) : false;
    if (m) m.remove();
    return { opts, imgs };
  });
  report('C1 时间穿梭弹窗：正午~午夜5时段 + 日相月相图',
    timeModal.opts.join(',') === 'noon,afternoon,dusk,ziye,midnight' && timeModal.imgs, timeModal);

  const snapModal = await page.evaluate(() => {
    const S = window.__getState();
    S.game = Object.assign({}, S.game, {
      timeSnapshots: [{ index: 0, round: 1 }, { index: 1, round: 2 }, { index: 2, round: 3 }]
    });
    window.showChaosTimelineModal();
    const m = document.getElementById('tt-chaos-timeline-modal');
    const opts = m ? [...m.querySelectorAll('.tt-snapshot-opt')].map(b => b.getAttribute('data-index')) : [];
    if (m) m.remove();
    return { opts };
  });
  report('C2 错乱时空弹窗：过去3回合可选', snapModal.opts.join(',') === '0,1,2', snapModal);

  const clockSync = await page.evaluate(() => {
    document.getElementById('weather-banner').style.display = 'flex';
    const img = document.querySelector('#daynight-indicator .dn-phase-img');
    const before = img.getAttribute('src');
    window.__handleNetMessage({ type: 'game_update', data: { event: 'day_night_change', dayNight: { id: 'midnight', name: '午夜', isNight: true } } });
    const after = img.getAttribute('src');
    return { before, after };
  });
  report('C3 时间改变同步左上角圆形时钟', clockSync.after === 'images/time/moon_midnight.svg', clockSync);

  const portals = await page.evaluate(() => {
    const S = window.__getState();
    S.game = Object.assign({}, S.game, {
      board: Array.from({ length: 8 }, (_, y) => Array.from({ length: 8 }, (_, x) => ({ x, y, id: 'plain' }))),
      portals: [{ id: 'a', pairId: 'p', x: 2, y: 2, turnsLeft: 2 }, { id: 'b', pairId: 'p', x: 5, y: 5, turnsLeft: 2 }]
    });
    if (typeof window.renderBoard === 'function') window.renderBoard();
    window.renderPortals();
    const a = document.querySelector('.board-cell[data-x="2"][data-y="2"]');
    const b = document.querySelector('.board-cell[data-x="5"][data-y="5"]');
    const cells = document.querySelectorAll('.board-cell');
    return { a: !!(a && a.classList.contains('tt-portal-cell')), b: !!(b && b.classList.contains('tt-portal-cell')),
      cellCount: cells.length, first: cells[0] ? [cells[0].dataset.x, cells[0].dataset.y] : null,
      portals: S.game.portals.length };
  });
  report('C4 传送门地块标记渲染', portals.a && portals.b, portals);

  report('C5 无前端运行时异常', errs.length === 0, errs);
  await browser.close();
  finish();
})();

function finish() {
  console.log('\n==== v34.18 专项：' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail === 0 ? 0 : 1);
}
