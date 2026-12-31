/* v34.17 专项测试：地狱空间视角切换与主地图移除 / 左上角圆形日相月相时钟
 * 用法: node tools/test_v3417.js（需先启动 8899 静态服务器）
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
const bvCss = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const stCss = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');

/* ===================== A. 静态断言 ===================== */
report('A1 版本串 bump v34.17+（随后续 bump 前移）',
  /js\/game\.js\?v=2[0-9][0-9]/.test(html) &&
  /css\/style\.css\?v=2[0-9]/.test(html) &&
  /css\/battle-v3\.css\?v=[4-9][0-9]/.test(html) &&
  /mc-card-battle-v1\.3\.2[0-9][0-9]/.test(sw) &&
  /v34\.(1[7-9]|[2-9][0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /versionCode (10[0-2])/.test(fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8')));

report('A2 服务端：进入地狱标记 inHellDuel / 主战场伤害与死亡跳过 / 胜者回原位',
  /dread\.inHellDuel = true; target\.inHellDuel = true;/.test(ls) &&
  /function isPlayerInHellDuel\(state, player\)/.test(ls) &&
  /if \(target && target\.inHellDuel && isPlayerInHellDuel\(state, target\)\) return/.test(ls) &&
  /if \(target && target\.inHellDuel && isPlayerInHellDuel\(state, target\)\) \{/.test(ls) &&
  /winMain\.inHellDuel = false;/.test(ls) &&
  /loseMain\.inHellDuel = false;/.test(ls) &&
  /inHellDuel: !!gp\.inHellDuel,/.test(ls) &&
  /state\.players\[nextIndex\]\.inHellDuel/.test(ls));

report('A3 前端：主地图移除棋子/面板 + 视角切换地狱空间 + 双方头像',
  /if \(!pp\.inHellDuel\) return;\s*const el = \$\('piece-' \+ pp\.id\);\s*if \(el\) el\.remove\(\);/.test(gm) &&
  /if \(!p\.alive \|\| p\.inHellDuel\) return;/.test(gm) &&
  /if \(p\.inHellDuel\) \{\s*const hp = \$\('panel-' \+ p\.id\);\s*if \(hp\) hp\.remove\(\);/.test(gm) &&
  /if \(screen\) screen\.classList\.add\('in-hell-duel'\);/.test(gm) &&
  /if \(screen\) screen\.classList\.remove\('in-hell-duel'\);/.test(gm) &&
  /hell-duel-avatar piece-img/.test(gm) &&
  /#game-screen\.in-hell-duel \.board-wrapper/.test(stCss));

report('A4 圆形日相/月相时钟：无文字 + 12个点 + 8张图片资源',
  /<div id="daynight-indicator" class="daynight-indicator" data-phase="morning"[^>]*><div class="dn-clock-dots"><\/div><div class="dn-clock-face"><img class="dn-phase-img"/.test(html) &&
  !/🌅 早晨/.test(html) &&
  /var TIME_CLOCK_PHASES = \{/.test(gm) &&
  /dh \+= '<i class="dn-dot" style="--i:' \+ i \+ '"><\/i>';/.test(gm) &&
  /\.dn-dot \{[\s\S]*?transform: rotate\(calc\(var\(--i\) \* 30deg\)\) translateY\(calc\(-1 \* var\(--dn-r\)\)\);/.test(bvCss) &&
  /\.daynight-indicator \{[\s\S]*?border-radius: 50%;[\s\S]*?font-size: 0;/.test(bvCss) &&
  ['sun_dawn', 'sun_morning', 'sun_forenoon', 'sun_noon', 'sun_afternoon', 'sun_dusk', 'moon_ziye', 'moon_midnight']
    .every(n => fs.existsSync(path.join(WWW, 'images', 'time', n + '.svg'))));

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

function mkFixture() {
  const board = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => ({ id: 'plain', x, y, passable: true, effect: null })));
  const dread = { id: 1, name: '恐惧魔王', characterId: 'dread_lord', alive: true, hp: 60, maxHp: 60,
    attack: 3, armor: 4, attackRange: 4, moveRange: 2, position: { x: 1, y: 1 }, effects: [], skillCooldowns: {},
    team: 0, deck: [], hand: [] };
  const target = { id: 2, name: '目标', characterId: 'steve', alive: true, hp: 50, maxHp: 50,
    attack: 3, armor: 0, attackRange: 1, moveRange: 2, position: { x: 6, y: 6 }, effects: [], skillCooldowns: {},
    team: 1, deck: [], hand: [] };
  const state = { mode: 'pvp', players: [dread, target], board, log: [], turn: 1,
    currentPlayerIndex: 0, altars: [], _turnOrderBaseLen: 2, _turnOrder: [0, 1] };
  const room = { id: 1, mode: 'pvp', state, players: [{ ws: null }, { ws: null }] };
  return { dread, target, state, room };
}

report('B1 进入地狱：双方标记缺席并保存主地图原位置',
  (function () {
    const { dread, target, state, room } = mkFixture();
    const hell = T.enterDreadHellDuel(room, state, dread, target);
    const pub = T.hellPublic(hell);
    return !!hell && dread.inHellDuel === true && target.inHellDuel === true &&
      T.isPlayerInHellDuel(state, dread) && T.isPlayerInHellDuel(state, target) &&
      hell.dreadMainPos.x === 1 && hell.dreadMainPos.y === 1 &&
      hell.targetMainPos.x === 6 && hell.targetMainPos.y === 6 &&
      pub.dreadMainPos.x === 1 && pub.targetMainPos.x === 6 &&
      hell.players.length === 2;
  })());

report('B2 主地图伤害/死亡判定对地狱中双方无效',
  (function () {
    const { dread, target, state, room } = mkFixture();
    T.enterDreadHellDuel(room, state, dread, target);
    const r = T.applyDamage(target, 20, state, dread, { room });
    const hpAfter = target.hp;
    target.hp = 0;
    T.checkDeath(room, state, target, dread);
    const stillAlive = target.alive === true;
    target.hp = hpAfter;
    return r.inHellDuel === true && r.hpDamage === 0 && hpAfter === 50 && stillAlive;
  })());

report('B3 决斗结束：胜者传送回主地图对应位置，败者死亡结算',
  (function () {
    const { dread, target, state, room } = mkFixture();
    const hell = T.enterDreadHellDuel(room, state, dread, target);
    hell.players[0].position = { x: 0, y: 0 };
    hell.players[1].position = { x: 1, y: 0 };
    hell.players[1].hp = 1;
    hell.currentIndex = 0;
    T.handleHellAction(room, dread, { action: 'hell_attack', targetId: target.id });
    return state.hellDuel === null &&
      dread.inHellDuel === false && dread.position.x === 1 && dread.position.y === 1 &&
      target.inHellDuel === false && target.alive === false &&
      target.position.x === 6 && target.position.y === 6;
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

  const clock = await page.evaluate(() => {
    window.showScreen('game-screen');
    document.getElementById('weather-banner').style.display = 'flex';
    window.__getState().game = { myId: 1, players: [{ id: 1, position: { x: 3, y: 3 }, alive: true }],
      board: Array.from({ length: 8 }, () => Array(8).fill({ id: 'plain' })),
      dayNight: { id: 'morning', name: '早晨', color: '#ffcf7a' }, hellDuel: null };
    const el = document.getElementById('daynight-indicator');
    const map = window.TIME_CLOCK_PHASES;
    const phases = {};
    for (const id of Object.keys(map)) {
      window.__getState().game.dayNight = { id };
      window.__renderDayNightIndicator(true);
      const dots = [...el.querySelectorAll('.dn-dot')];
      const img = el.querySelector('.dn-phase-img');
      phases[id] = { src: img.getAttribute('src'), active: dots.findIndex(d => d.classList.contains('active')),
        dots: dots.length, text: el.textContent.trim(), nw: img.naturalWidth };
    }
    const r = el.getBoundingClientRect();
    const self = document.getElementById('self-slot').getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { phases, map, rect: r.toJSON(), self: self.toJSON(), radius: cs.borderRadius, fontSize: cs.fontSize,
      overlap: r.left < self.right && r.right > self.left && r.top < self.bottom && r.bottom > self.top };
  });
  const expected = { dawn: 9, morning: 10, forenoon: 11, noon: 0, afternoon: 1, dusk: 3, ziye: 5, midnight: 6 };
  const clockOk = Object.keys(expected).every(id =>
    clock.phases[id].dots === 12 && clock.phases[id].active === expected[id] &&
    clock.phases[id].src === clock.map[id].img && clock.phases[id].text === '' &&
    (clock.phases[id].nw > 0 || id !== 'morning')) &&
    clock.radius === '50%' && parseFloat(clock.fontSize) === 0 &&
    clock.rect.width >= 56 && clock.rect.width <= 80 &&
    clock.rect.width > clock.self.height && // v34.21 时间圆盘比血条容器更大
    Math.abs(clock.rect.width - clock.rect.height) <= 1 &&
    clock.rect.left < 100 && clock.rect.top < 100 && !clock.overlap;
  report('C1 圆形时钟：12点边框/8时段日月相图片/无文字/左上不遮挡', clockOk, clock);

  const hell = await page.evaluate(() => {
    const S = window.__getState();
    S.game.players = [
      { id: 1, name: '恐惧魔王', characterId: 'dread_lord', alive: true, hp: 60, maxHp: 60, position: { x: 3, y: 3 }, inHellDuel: true },
      { id: 2, name: '目标', characterId: 'steve', alive: true, hp: 50, maxHp: 50, position: { x: 5, y: 5 }, inHellDuel: true }
    ];
    S.game.hellDuel = {
      active: true, dreadId: 1, targetId: 2, currentPlayerId: 1, turn: 1,
      dreadMainPos: { x: 3, y: 3 }, targetMainPos: { x: 5, y: 5 },
      players: [
        { id: 1, name: '恐惧魔王', hp: 60, maxHp: 60, icon: '👁️', image: 'images/dread_lord.jpg', position: { x: 0, y: 0 }, effects: [], cooldowns: {}, alive: true },
        { id: 2, name: '目标', hp: 50, maxHp: 50, icon: '⚔️', image: 'images/steve.jpg', position: { x: 5, y: 5 }, effects: [], cooldowns: {}, alive: true }
      ]
    };
    window.renderHellDuel();
    const root = document.getElementById('hell-duel-overlay');
    const screen = document.getElementById('game-screen');
    const inClass = screen.classList.contains('in-hell-duel');
    const avatars = root ? root.querySelectorAll('.hell-duel-avatar').length : 0;
    const grid = root ? root.querySelectorAll('.hell-duel-cell').length : 0;
    const bwVis = getComputedStyle(document.getElementById('board-wrapper')).visibility;
    // 决斗结束
    S.game.hellDuel = null;
    window.renderHellDuel();
    return { inClass, avatars, grid, bwVis,
      afterClass: screen.classList.contains('in-hell-duel'),
      afterRoot: !!document.getElementById('hell-duel-overlay') };
  });
  report('C2 视角切换地狱空间：全屏地狱棋盘/双方头像/主地图隐藏，结束后恢复',
    hell.inClass && hell.avatars === 2 && hell.grid === 36 && hell.bwVis === 'hidden' &&
    !hell.afterClass && !hell.afterRoot, hell);

  const pieces = await page.evaluate(async () => {
    const S = window.__getState();
    S.game.hellDuel = null;
    document.getElementById('game-screen').classList.remove('in-hell-duel');
    S.game.players = [
      { id: 1, name: '恐惧魔王', characterId: 'dread_lord', alive: true, hp: 60, maxHp: 60, position: { x: 3, y: 3 }, inHellDuel: true },
      { id: 2, name: '目标', characterId: 'steve', alive: true, hp: 50, maxHp: 50, position: { x: 5, y: 5 }, inHellDuel: true },
      { id: 3, name: '旁观', characterId: 'alex', alive: true, hp: 50, maxHp: 50, position: { x: 1, y: 1 } }
    ];
    window.__handleNetMessage({ type: 'game_update', data: { event: 'state_update' } });
    await new Promise(r => setTimeout(r, 120));
    return { hasPiece1: !!document.getElementById('piece-1'), hasPiece2: !!document.getElementById('piece-2') };
  });
  report('C3 主地图棋子移除标记', pieces.hasPiece1 === false && pieces.hasPiece2 === false, pieces);

  report('C4 无前端运行时异常', errs.length === 0, errs);
  await browser.close();
  finish();
})();

function finish() {
  console.log('\n==== v34.17 专项：' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail === 0 ? 0 : 1);
}
