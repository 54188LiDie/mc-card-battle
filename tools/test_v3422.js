/* v34.22 专项测试：修复恐惧魔王地狱空间「无法行动」+ 回合制玩法不变
 * 用法: node tools/test_v3422.js（需先启动 8899 静态服务器）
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
const css = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ===================== A. 静态断言 ===================== */
report('A1 v34.22+ 版本串与资源串',
  /css\/style\.css\?v=(2[6-9]|[3-9][0-9])/.test(html) &&
  /js\/local-server\.js\?v=(19[0-9]|[2-9][0-9][0-9])/.test(html) &&
  /js\/game\.js\?v=(21[3-9]|[2-9][0-9][0-9])/.test(html) &&
  /mc-card-battle-v1\.3\.(23[6-9]|2[4-9][0-9]|[3-9][0-9][0-9])/.test(sw) &&
  /v34\.(2[2-9]|[3-9][0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /versionCode 34(2[2-9]|[3-9][0-9])|versionCode (10[0-9])/.test(gradle) && /versionName "34\.(2[2-9]|[3-9][0-9])"|versionName "1\.0(?:\.\d+)?"/.test(gradle));

report('A2 前端修复：overlay 移除后复位 _hellUiBound + 置顶全屏 + 隐藏主战场输入层',
  /_hellUiBound = false;\s*return;/.test(gm) &&
  /container\.appendChild\(root\);\s*_hellUiBound = false;/.test(gm) &&
  /#hell-duel-overlay \{[\s\S]{0,220}position: fixed;[\s\S]{0,120}z-index: 9500;/.test(css) &&
  /#game-screen\.in-hell-duel \.battle-top,/.test(css) &&
  /#game-screen\.in-hell-duel \.battle-bottom,/.test(css) &&
  /#game-screen\.in-hell-duel \.card-info-dock,/.test(css) &&
  /visibility: hidden !important; pointer-events: none !important;/.test(css));

report('A4 恐惧魔王死亡弹反专属特效（爆环 + 双发黑色激光 + 极简模式保留）',
  /event: 'dread_parry_success', playerId: player\.id, targetId: attackerId/.test(ls) &&
  /if \(msg && msg\.type === 'fx_event' && playDreadParryFx\(msg\.data\)\) return;/.test(gm) &&
  /function playDreadParryFx\(d\)/.test(gm) &&
  /function spawnDreadParryBurst\(p\)/.test(gm) &&
  /spawnDreadLaser\(a, b, 620, d\.shot === 1 \? 110 : 0\)/.test(gm) &&
  /\.dread-parry-burst-fx \{/.test(css) &&
  /\.dread-parry-ring-fx \{/.test(css) &&
  /\.dread-parry-origin-fx \{/.test(css) &&
  /--fxdelay, 0ms/.test(css) &&
  /\.sans-miss-btn\.dread-parry \{/.test(css));

report('A3 服务端修复：沿用主战场先手 + 冻结主回合计时 + 下发射程/AI + 主回合守卫',
  /var firstIdx = \(mainCur && mainCur\.id === target\.id\) \? 1 : 0;/.test(ls) &&
  /state\._hellTimerPaused = true;/.test(ls) &&
  /state\._hellTimerPaused = false;/.test(ls) &&
  /if \(state\._hellTimerPaused && state\.hellDuel && state\.hellDuel\.active\)/.test(ls) &&
  /if \(state\.hellDuel && state\.hellDuel\.active\) return;/.test(ls) &&
  /isAI: !!u\.isAI, moveRange: u\.moveRange \|\| 2, attackRange: u\.attackRange \|\| 1,/.test(ls) &&
  /mainVictim\.hp = victim\.hp;/.test(ls));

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

function mkFixture(curIdx) {
  const board = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => ({ id: 'plain', x, y, passable: true, effect: null })));
  const dread = { id: 1, name: '恐惧魔王', characterId: 'dread_lord', alive: true, hp: 60, maxHp: 60,
    attack: 3, armor: 4, attackRange: 4, moveRange: 2, position: { x: 1, y: 1 }, effects: [], skillCooldowns: {},
    team: 0, deck: [], hand: [], isAI: false };
  const target = { id: 2, name: '目标', characterId: 'steve', alive: true, hp: 50, maxHp: 50,
    attack: 3, armor: 0, attackRange: 1, moveRange: 3, position: { x: 6, y: 6 }, effects: [], skillCooldowns: {},
    team: 1, deck: [], hand: [], isAI: true };
  const state = { mode: 'pvp', players: [dread, target], board, log: [], turn: 1,
    currentPlayerIndex: curIdx, altars: [], _turnOrderBaseLen: 2, _turnOrder: [0, 1], started: true };
  const room = { id: 1, mode: 'pvp', state, players: [{ ws: null }, { ws: null }] };
  return { dread, target, state, room };
}

report('B1 主战场当前为目标回合时，地狱先手为目标（不是固定恐惧魔王）',
  (function () {
    const { dread, target, state, room } = mkFixture(1);
    const hell = T.enterDreadHellDuel(room, state, dread, target);
    const pub = T.hellPublic(hell);
    return hell.currentIndex === 1 && pub.currentPlayerId === target.id &&
      hell.players[1].id === target.id && hell.players[0].id === dread.id &&
      pub.players[1].moveRange === 3 && pub.players[1].attackRange === 1 &&
      pub.players[1].isAI === true && pub.players[0].isAI === false;
  })());

report('B2 主战场当前为恐惧魔王回合时，地狱先手为恐惧魔王',
  (function () {
    const { dread, target, state, room } = mkFixture(0);
    const hell = T.enterDreadHellDuel(room, state, dread, target);
    return hell.currentIndex === 0 && T.hellPublic(hell).currentPlayerId === dread.id;
  })());

report('B3 地狱期间冻结主回合计时与推进，结束后恢复',
  (function () {
    const { dread, target, state, room } = mkFixture(0);
    let ended = false;
    state.turnTimer = setTimeout(() => { ended = true; }, 60000);
    const hell = T.enterDreadHellDuel(room, state, dread, target);
    const pausedTimer = state._hellTimerPaused === true && state.turnTimer === null && state.turnTimerPaused === true;
    T.handleEndTurn(room, dread);
    const notAdvanced = state.currentPlayerIndex === 0;
    hell.players[0].position = { x: 0, y: 0 };
    hell.players[1].position = { x: 1, y: 0 };
    hell.players[0].hp = 1; hell.players[1].hp = 1;
    T.handleHellAction(room, dread, { action: 'hell_attack', targetId: target.id });
    const resumed = state._hellTimerPaused === false && state.turnTimerPaused === false && state.hellDuel === null;
    clearTimeout(state.turnTimer);
    return pausedTimer && notAdvanced && resumed && !ended;
  })());

report('B4 地狱内伤害同步主战场玩家血量',
  (function () {
    const { dread, target, state, room } = mkFixture(0);
    const hell = T.enterDreadHellDuel(room, state, dread, target);
    hell.players[0].position = { x: 0, y: 0 };
    hell.players[1].position = { x: 1, y: 0 };
    T.handleHellAction(room, dread, { action: 'hell_attack', targetId: target.id });
    return target.hp === hell.players[1].hp && target.hp < 50 && dread.hp === hell.players[0].hp;
  })());

/* ===================== C. E2E 竖屏二次进入地狱可行动 ===================== */
let playwright, chromePath;
try {
  playwright = require('playwright-core');
  chromePath = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
} catch (e) {}

(async () => {
  if (!playwright || !chromePath) { report('C0 浏览器环境', false, 'missing'); return finish(); }
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 220)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelectorAll('.splash-overlay').forEach(el => el.style.display = 'none'));

  const e2e = await page.evaluate(async () => {
    window.__sent = [];
    window.showScreen('game-screen');
    const S = window.__getState();
    const mkP = (id, name, inHell) => ({ id, name, characterId: id === 1 ? 'dread_lord' : 'steve', alive: true,
      hp: 60, maxHp: 60, position: { x: 2, y: 2 }, inHellDuel: inHell, team: 0, effects: [], skillCooldowns: {}, handCount: 0 });
    const board = Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 8 }, (_, x) => ({ id: 'plain', x, y, passable: true, effect: null })));
    const mkHell = () => ({
      active: true, dreadId: 1, targetId: 2, currentPlayerId: 2, turn: 1,
      dreadMainPos: { x: 2, y: 2 }, targetMainPos: { x: 3, y: 3 },
      players: [
        { id: 1, name: '恐惧魔王', hp: 60, maxHp: 60, icon: '👁️', image: 'images/dread_lord.jpg', moveRange: 2, attackRange: 1, position: { x: 0, y: 0 }, effects: [], cooldowns: {}, moved: false, acted: false, alive: true },
        { id: 2, name: '目标', hp: 50, maxHp: 50, icon: '⚔️', image: 'images/steve.jpg', moveRange: 2, attackRange: 1, position: { x: 5, y: 5 }, effects: [], cooldowns: {}, moved: false, acted: false, alive: true }
      ]
    });
    function enter() {
      const players = [mkP(1, '恐惧魔王', true), mkP(2, '目标', true)];
      S.game = { myId: 2, players, board, turn: 1, currentPlayerId: 2, log: [],
        myHand: [], hellDuel: null, portals: [], timeSnapshots: [], actionUsed: { move: false, attack: false, card: false, charge: false } };
      S.ws = { readyState: 1, send: function (str) { window.__sent.push(JSON.parse(str)); } };
      window.__handleNetMessage({ type: 'game_update', data: { event: 'dread_hell_enter', playerId: 1, targetId: 2, hellDuel: mkHell(), players } });
    }
    function leave() {
      window.__handleNetMessage({ type: 'game_update', data: { event: 'dread_hell_end', hellDuel: null, players: [mkP(1, '恐惧魔王', false), mkP(2, '目标', false)] } });
    }
    function click(sel) {
      const el = document.querySelector(sel);
      if (!el) return false;
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return true;
    }
    function blockedCells() {
      const root = document.getElementById('hell-duel-overlay');
      return [...root.querySelectorAll('.hell-active-target')].filter(c => {
        const r = c.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return top !== c && !c.contains(top);
      }).length;
    }
    enter();
    await new Promise(r => setTimeout(r, 80));
    const firstBlocked = blockedCells();
    click('#hell-duel-overlay [data-hact="end"]');
    leave();
    await new Promise(r => setTimeout(r, 80));
    enter();
    await new Promise(r => setTimeout(r, 80));
    const secondBlocked = blockedCells();
    click('#hell-duel-overlay [data-hact="end"]');
    click('#hell-duel-overlay [data-hx="4"][data-hy="4"]');
    const root = document.getElementById('hell-duel-overlay');
    return {
      firstBlocked, secondBlocked, sent: window.__sent,
      mainBottomVis: getComputedStyle(document.getElementById('battle-bottom')).visibility,
      overlayZ: getComputedStyle(root).zIndex,
      overlayPos: getComputedStyle(root).position
    };
  });
  report('C1 竖屏地狱格子无遮挡、主战场 UI 隐藏且 overlay 置顶',
    e2e.firstBlocked === 0 && e2e.secondBlocked === 0 &&
    e2e.mainBottomVis === 'hidden' && e2e.overlayZ === '9500' && e2e.overlayPos === 'fixed', e2e);
  report('C2 二次进入地狱仍可点击行动（结束回合/移动均可发包）',
    e2e.sent.filter(s => s.type === 'game_action' && s.data.action === 'hell_end_turn').length === 2 &&
    e2e.sent.some(s => s.type === 'game_action' && s.data.action === 'hell_move' && s.data.x === 4 && s.data.y === 4), e2e.sent);

  const fx = await page.evaluate(async () => {
    window.showScreen('game-screen');
    const S = window.__getState();
    const board = Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 8 }, (_, x) => ({ id: 'plain', x, y, passable: true, effect: null })));
    const me = { id: 1, name: '恐惧魔王', characterId: 'dread_lord', alive: true, hp: 60, maxHp: 60,
      position: { x: 3, y: 3 }, team: 0, effects: [], skillCooldowns: {} };
    S.game = { myId: 1, players: [me], board, turn: 1, currentPlayerId: 1, log: [],
      myHand: [], hellDuel: null, portals: [], timeSnapshots: [], actionUsed: {} };
    window.__handleNetMessage({ type: 'game_update', data: { event: 'state_update' } });
    try { window.renderBoard(); } catch (e) {}
    window.__handleNetMessage({ type: 'fx_event', data: { event: 'dread_parry_success', playerId: 1, targetId: 2 } });
    window.__handleNetMessage({ type: 'fx_event', data: { event: 'dread_laser', playerId: 1, shot: 0, from: { x: 3, y: 2 }, to: { x: 5, y: 2 } } });
    window.__handleNetMessage({ type: 'fx_event', data: { event: 'dread_laser', playerId: 1, shot: 1, from: { x: 3, y: 4 }, to: { x: 5, y: 4 } } });
    const layer = document.getElementById('effects-layer');
    return {
      burst: layer.querySelectorAll('.dread-parry-burst-fx').length,
      ring: layer.querySelectorAll('.dread-parry-ring-fx').length,
      origin: layer.querySelectorAll('.dread-parry-origin-fx').length,
      lasers: layer.querySelectorAll('.dread-laser-fx').length,
      delays: [...layer.querySelectorAll('.dread-laser-fx')].map(el => el.style.getPropertyValue('--fxdelay'))
    };
  });
  report('C4 死亡弹反特效在极简模式下正常渲染（爆环 + 双发错峰黑激光）',
    fx.burst >= 1 && fx.ring >= 1 && fx.origin >= 2 && fx.lasers >= 2 &&
    fx.delays.includes('0ms') && fx.delays.includes('110ms'), fx);

  await browser.close();
  report('C3 无前端运行时异常', errs.length === 0, errs);
  finish();
})();

function finish() {
  console.log('==== v34.22 专项：' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail === 0 ? 0 : 1);
}
