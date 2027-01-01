/* v34.21 专项测试：
 * 1) 左上角圆形时间标志放大（比血条大，不遮挡）
 * 2) 火属性 / 电磁属性攻击击中地图块获得该地块周围 1 格视野
 * 用法: node tools/test_v3421.js（需先启动 8899 静态服务器）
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
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');
const pcPkg = fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8');

/* ===================== A. 静态断言 ===================== */
report('A1 v34.21+ 版本串与资源串',
  /v34\.(2[1-9]|[3-9][0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /css\/battle-v3\.css\?v=([4-9][0-9])/.test(html) &&
  /js\/local-server\.js\?v=(189|19[0-9]|[2-9][0-9][0-9])/.test(html) &&
  /js\/game\.js\?v=(212|21[3-9]|[2-9][0-9][0-9])/.test(html) &&
  /mc-card-battle-v1\.3\.(235|23[6-9]|2[4-9][0-9]|[3-9][0-9][0-9])/.test(sw) &&
  /versionCode 34(2[1-9]|[3-9][0-9])|versionCode (10[0-9])/.test(gradle) && /versionName "34\.(2[1-9]|[3-9][0-9])"|versionName "1\.0(?:\.\d+)?"/.test(gradle) &&
  /"version": "34\.(2[1-9]|[3-9][0-9])\.0"|"version": "1\.0(?:\.\d+)?"/.test(pcPkg));

report('A2 时间圆形盘放大且左上血条避让',
  /\.daynight-indicator \{[\s\S]*?--dn-size: clamp\(56px, 9vh, 76px\);/.test(bvCss) &&
  /@media \(orientation: portrait\) \{\s*\.daynight-indicator \{ --dn-size: 68px; \}\s*\}/.test(bvCss) &&
  /\.dn-dot \{[\s\S]*?width: 4px; height: 4px;/.test(bvCss) &&
  /\.dn-dot\.active \{[\s\S]*?width: 7px; height: 7px;/.test(bvCss) &&
  /#game-screen \.battle-top-left #self-slot \{ max-width: calc\(100% - 98px\); \}/.test(bvCss));

report('A3 服务端：terrainHit / applyDamage 火与电磁广播 vision_reveal',
  /if \(\(element === 'fire' \|\| element === 'lightning'\) && room && !\(opts && opts\.envOnly\)\) \{[\s\S]*?broadcastVisionReveal\(room, x, y, element, attacker\);/.test(ls) &&
  /if \(damage > 0 && \(dmgElement === 'fire' \|\| dmgElement === 'lightning'\)[\s\S]*?broadcastVisionReveal\(vrRoom, target\.position\.x, target\.position\.y, dmgElement, attacker\);/.test(ls) &&
  /function broadcastVisionReveal\(room, x, y, element, attacker\)/.test(ls));

report('A4 前端：revealVisionAround 3×3 / 视野判定 / 事件接入 / 新局清空',
  /function revealVisionAround\(x, y, r\) \{[\s\S]*?for \(var dx = -r; dx <= r; dx\+\+\)[\s\S]*?for \(var dy = -r; dy <= r; dy\+\+\)/.test(gm) &&
  /isCellRevealed\(p\.position\.x, p\.position\.y\)/.test(gm) &&
  /isCellRevealed\(x, y\)/.test(gm) &&
  /if \(event === 'vision_reveal'/.test(gm) &&
  /vision_reveal: 1/.test(gm) &&
  (gm.match(/State\.visionRevealed = \{\};/g) || []).length >= 3);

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
  const me = { id: 1, name: '我方', characterId: 'steve', alive: true, hp: 60, maxHp: 60,
    attack: 3, armor: 0, attackRange: 3, moveRange: 2, position: { x: 1, y: 1 }, effects: [], skillCooldowns: {},
    team: 0, deck: [], hand: [] };
  const foe = { id: 2, name: '敌方', characterId: 'alex', alive: true, hp: 50, maxHp: 50,
    attack: 3, armor: 0, attackRange: 3, moveRange: 2, position: { x: 6, y: 6 }, effects: [], skillCooldowns: {},
    team: 1, deck: [], hand: [] };
  const state = { mode: 'pvp', players: [me, foe], board, log: [], turn: 1,
    currentPlayerIndex: 0, altars: [], _turnOrderBaseLen: 2, _turnOrder: [0, 1] };
  const events = [];
  const ws = { readyState: 1, onmessage(ev) { events.push(JSON.parse(ev.data)); } };
  const room = { id: 1, mode: 'pvp', state, players: [{ ws }, { ws }] };
  return { me, foe, state, room, events };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
function reveals(events) {
  return events.filter(e => e.type === 'game_update' && e.data && e.data.event === 'vision_reveal')
    .map(e => e.data.data || e.data);
}

(async () => {
  {
    const { me, state, room, events } = mkFixture();
    T.terrainHit(room, state, 5, 4, 'fire', me, '【火矢】');
    await sleep(30);
    const r = reveals(events);
    report('B1 terrainHit 火属性击中地块广播 vision_reveal',
      r.length >= 1 && r[0].x === 5 && r[0].y === 4 && r[0].r === 1 &&
      r[0].element === 'fire' && r[0].ownerId === me.id, r);
  }
  {
    const { me, state, room, events } = mkFixture();
    T.terrainHit(room, state, 4, 3, 'lightning', me, '【引雷】');
    await sleep(30);
    const r = reveals(events);
    report('B2 terrainHit 电磁属性击中地块广播 vision_reveal',
      r.length >= 1 && r[0].x === 4 && r[0].y === 3 && r[0].r === 1 &&
      r[0].element === 'lightning' && r[0].ownerId === me.id, r);
  }
  {
    const { me, state, room, events } = mkFixture();
    ['ice', 'water', 'nature', null].forEach(el => T.terrainHit(room, state, 3, 3, el, me, '【测试】'));
    T.terrainHit(room, state, 3, 3, 'fire', null, '【酷暑】', { envOnly: true, silent: true });
    await sleep(30);
    report('B3 非火/电磁及天候侵蚀不点亮视野', reveals(events).length === 0, reveals(events));
  }
  {
    const { me, foe, state, room, events } = mkFixture();
    T.applyDamage(foe, 8, state, me, { element: 'fire', room });
    await sleep(30);
    const r = reveals(events);
    report('B4 applyDamage 火属性命中单位所在格广播 vision_reveal',
      r.length >= 1 && r[0].x === 6 && r[0].y === 6 && r[0].r === 1 && r[0].element === 'fire', r);
  }
  {
    const { me, foe, state, room, events } = mkFixture();
    T.applyDamage(foe, 8, state, me, { element: 'lightning', room });
    await sleep(30);
    const r = reveals(events);
    report('B5 applyDamage 电磁属性命中广播 vision_reveal',
      r.length >= 1 && r[0].x === 6 && r[0].y === 6 && r[0].r === 1 && r[0].element === 'lightning', r);
  }
  {
    const { me, foe, state, room, events } = mkFixture();
    T.applyDamage(foe, 8, state, me, { element: 'ice', room });
    T.applyDamage(foe, 8, state, me, { element: 'fire', room, noVisionReveal: true });
    await sleep(30);
    report('B6 冰属性与 noVisionReveal 不点亮视野', reveals(events).length === 0, reveals(events));
  }

  /* ===================== C. E2E 浏览器 ===================== */
  let playwright, chromePath;
  try {
    playwright = require('playwright-core');
    const cands = [
      process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
      'C:/Program Files/Google/Chrome/Application/chrome.exe'
    ];
    chromePath = cands.find(p => fs.existsSync(p));
  } catch (e) {}
  if (!playwright || !chromePath) { report('C0 浏览器环境', false, 'missing playwright/chrome'); return finish(); }

  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 220)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelectorAll('.splash-overlay').forEach(el => el.style.display = 'none'));

  const setup = () => {
    window.showScreen('game-screen');
    const S = window.__getState();
    S.visionRevealed = {};
    const board = Array.from({ length: 10 }, (_, y) =>
      Array.from({ length: 10 }, (_, x) => ({ id: 'plain', x, y, passable: true, effect: null })));
    S.game = {
      myId: 1, players: [
        { id: 1, name: '我方', alive: true, team: 0, hp: 60, maxHp: 60, position: { x: 1, y: 1 }, effects: [], skillCooldowns: {} },
        { id: 2, name: '队友', alive: true, team: 0, hp: 60, maxHp: 60, position: { x: 7, y: 7 }, effects: [], skillCooldowns: {} },
        { id: 3, name: '敌方', alive: true, team: 1, hp: 60, maxHp: 60, position: { x: 7, y: 7 }, effects: [], skillCooldowns: {} }
      ],
      board, turn: 1, currentPlayerId: 1, log: [], myHand: [],
      dayNight: { id: 'midnight' }, weather: null, hellDuel: null,
      actionUsed: { move: false, attack: false, card: false, charge: false }
    };
    window.renderBoard();
  };

  const landscape = await page.evaluate(() => {
    window.__setupV3421 = function () {
      window.showScreen('game-screen');
      const S = window.__getState();
      S.visionRevealed = {};
      const board = Array.from({ length: 10 }, (_, y) =>
        Array.from({ length: 10 }, (_, x) => ({ id: 'plain', x, y, passable: true, effect: null })));
      S.game = {
        myId: 1, players: [
          { id: 1, name: '我方', alive: true, team: 0, hp: 60, maxHp: 60, position: { x: 1, y: 1 }, effects: [], skillCooldowns: {} },
          { id: 2, name: '队友', alive: true, team: 0, hp: 60, maxHp: 60, position: { x: 7, y: 7 }, effects: [], skillCooldowns: {} },
          { id: 3, name: '敌方', alive: true, team: 1, hp: 60, maxHp: 60, position: { x: 7, y: 7 }, effects: [], skillCooldowns: {} }
        ],
        board, turn: 1, currentPlayerId: 1, log: [], myHand: [],
        dayNight: { id: 'midnight' }, weather: null, hellDuel: null,
        actionUsed: { move: false, attack: false, card: false, charge: false }
      };
      window.renderBoard();
      const el = document.getElementById('daynight-indicator');
      const self = document.getElementById('self-slot').getBoundingClientRect().toJSON();
      const hsp = document.getElementById('hp-side-panel').getBoundingClientRect().toJSON();
      const r = el.getBoundingClientRect().toJSON();
      return { r, self, hsp, overlap: r.left < self.right && r.right > self.left && r.top < self.bottom && r.bottom > self.top };
    };
    return window.__setupV3421();
  });
  await page.screenshot({ path: path.join(ROOT, '_shots', 'v3421_clock_landscape.png') });
  report('C1 横屏时间圆盘直径大于血条且不遮挡',
    landscape.r.width >= 56 && landscape.r.width > landscape.self.height &&
    Math.abs(landscape.r.width - landscape.r.height) <= 1 && !landscape.overlap, landscape);

  const vision = await page.evaluate(() => {
    const S = window.__getState();
    const ally = S.game.players[1], foe = S.game.players[2];
    const before = {
      cell77: window.isCellInMyVision(7, 7),
      cell66: window.isCellInMyVision(6, 6),
      ally: window.isPlayerInMyVision(ally),
      foe: window.isPlayerInMyVision(foe),
      radius: window.myVisionRadius()
    };
    // 真实 game_update：敌方火攻不点亮我方视野
    window.__handleNetMessage({ type: 'game_update', data: {
      event: 'vision_reveal', x: 7, y: 7, r: 1, element: 'fire', ownerId: 3
    }});
    const afterEnemy = {
      cell77: window.isCellInMyVision(7, 7),
      revealed: Object.keys(S.visionRevealed || {}).length
    };
    // 我方电磁攻击点亮 (7,7) 周围 1 格
    window.__handleNetMessage({ type: 'game_update', data: {
      event: 'vision_reveal', x: 7, y: 7, r: 1, element: 'lightning', ownerId: 1
    }});
    window.renderBoard();
    const cell77 = document.querySelector('.board-cell[data-x="7"][data-y="7"]');
    const cell65 = document.querySelector('.board-cell[data-x="6"][data-y="5"]');
    const afterMine = {
      cell77: window.isCellInMyVision(7, 7),
      cell66: window.isCellInMyVision(6, 6),
      cell65: window.isCellInMyVision(6, 5),
      ally: window.isPlayerInMyVision(ally),
      foe: window.isPlayerInMyVision(foe),
      revealed: Object.keys(S.visionRevealed || {}).length,
      cell77Dark: cell77 ? cell77.classList.contains('vision-dark') : null,
      cell65Dark: cell65 ? cell65.classList.contains('vision-dark') : null
    };
    return { before, afterEnemy, afterMine };
  });
  report('C2 火/电磁 game_update 点亮 3×3 视野（地块/队友/敌人均可见）',
    vision.before.radius === 2 && !vision.before.cell77 && !vision.before.ally && !vision.before.foe &&
    !vision.afterEnemy.cell77 && vision.afterEnemy.revealed === 0 &&
    vision.afterMine.cell77 && vision.afterMine.cell66 && !vision.afterMine.cell65 &&
    vision.afterMine.ally && vision.afterMine.foe && vision.afterMine.revealed === 9 &&
    vision.afterMine.cell77Dark === false && vision.afterMine.cell65Dark === true, vision);

  const clear = await page.evaluate(() => {
    window.__setupV3421();
    const S = window.__getState();
    return { revealed: Object.keys(S.visionRevealed || {}).length, cell77: window.isCellInMyVision(7, 7) };
  });
  report('C3 新局清空已点亮视野', clear.revealed === 0 && !clear.cell77, clear);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const portrait = await page.evaluate(() => window.__setupV3421());
  await page.screenshot({ path: path.join(ROOT, '_shots', 'v3421_clock_portrait.png') });
  // v34.23：时间界面与血条左部嵌合，允许圆盘压入血条左端 12px（不遮挡头像与数值）
  report('C4 v1.0.6 竖屏时间圆盘不遮挡左侧名册且直径大于名册行高',
    portrait.r.width >= 60 && portrait.r.width > 34 &&
    Math.abs(portrait.r.width - portrait.r.height) <= 1 &&
    portrait.hsp.top >= portrait.r.bottom - 2, portrait);

  report('C5 无前端运行时异常', errs.length === 0, errs);
  await browser.close();
  finish();
})().catch(e => { console.error(e); fail++; finish(); });

function finish() {
  console.log('\n==== v34.21 专项：' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail === 0 ? 0 : 1);
}
