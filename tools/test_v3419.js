/* v34.19 专项测试：修复恐惧魔王大招进入地狱空间时玩家视角未切换
 * 根因：服务端 broadcastGameState 下发 hellDuel，前端 onGameUpdate 未写入 State.game.hellDuel
 * 用法: node tools/test_v3419.js（需先启动 8899 静态服务器）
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

const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const pts = fs.readFileSync(path.join(WWW, 'js', 'points.js'), 'utf8');
const pve = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');

/* ===================== A. 静态断言 ===================== */
report('A1 前端 onGameUpdate 同步 hellDuel + 新局清空',
  /if \(d\.hellDuel !== undefined\) State\.game\.hellDuel = d\.hellDuel;/.test(gm) &&
  /hellDuel: null,/.test(gm) &&
  /hellDuel: 1,/.test(gm));

report('A2 仅地狱决斗参与者切换视角（旁观者保留主地图）',
  /var inHell = !!\(\s*hell && hell\.active && \(hell\.dreadId === myId \|\| hell\.targetId === myId\)\);/.test(gm) &&
  /if \(!inHell\) \{\s*if \(root\) root\.remove\(\);\s*if \(screen\) screen\.classList\.remove\('in-hell-duel'\);/.test(gm));

report('A3 服务端广播下发 hellDuel 与 dread_hell_enter / dread_hell_end',
  /hellDuel: hellPublic\(state\.hellDuel\),/.test(ls) &&
  /event: 'dread_hell_enter', playerId: dread\.id, targetId: target\.id/.test(ls) &&
  /event: 'dread_hell_end', winnerId: winner\.id, loserId: loser\.id/.test(ls));

report('A4 点券可购买 PVE 全部 6 种突破材料（与 MAT_DEFS 对齐）+ 资源串',
  ['iron1', 'iron2', 'gold', 'diamond', 'tpl1', 'tpl2'].every(id =>
    new RegExp("matId: '" + id + "'").test(pts) &&
    new RegExp("^\\s*" + id + ": \\{ id: '" + id + "'", 'm').test(pve)) &&
  /js\/points\.js\?v=10/.test(html) &&
  /matIron1/.test(pts) && /matIron2/.test(pts) && /matGold/.test(pts) &&
  /matDiamond/.test(pts) && /matTpl1/.test(pts) && /matTpl2/.test(pts));

/* ===================== B. E2E 真实 game_update 链路 ===================== */
let playwright, chromePath, BASE;
try {
  playwright = require('playwright-core');
  BASE = 'http://127.0.0.1:8899';
  const cands = [
    process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe'
  ];
  chromePath = cands.find(p => fs.existsSync(p));
} catch (e) {}

(async () => {
  if (!playwright || !chromePath) { report('B0 浏览器环境', false, 'missing playwright/chrome'); return finish(); }
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 220)));
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelectorAll('.splash-overlay').forEach(el => el.style.display = 'none'));

  await page.evaluate(() => {
    window.__setupV3419 = function () {
    window.showScreen('game-screen');
    const S = window.__getState();
    const mkP = (id, name, x, y, inHell) => ({
      id, name, characterId: id === 1 ? 'dread_lord' : 'steve', alive: true,
      hp: 60, maxHp: 60, position: { x, y }, inHellDuel: !!inHell,
      team: id === 3 ? 1 : 0, effects: [], skillCooldowns: {}, handCount: 0
    });
    const board = Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 8 }, (_, x) => ({ id: 'plain', x, y, passable: true, effect: null })));
    const players = [mkP(1, '恐惧魔王', 3, 3, false), mkP(2, '目标', 5, 5, false), mkP(3, '旁观', 1, 1, false)];
    S.game = {
      myId: 2, players, board, turn: 1, currentPlayerId: 1, log: [],
      myHand: [], hellDuel: null, portals: [], timeSnapshots: [],
      actionUsed: { move: false, attack: false, card: false, charge: false }
    };
    window.__handleNetMessage({ type: 'game_update', data: { event: 'state_update' } });
    return {
      mkP,
      hell: {
        active: true, dreadId: 1, targetId: 2, currentPlayerId: 1, turn: 1,
        dreadMainPos: { x: 3, y: 3 }, targetMainPos: { x: 5, y: 5 },
        players: [
          { id: 1, name: '恐惧魔王', hp: 60, maxHp: 60, icon: '👁️', image: 'images/dread_lord.jpg', position: { x: 0, y: 0 }, effects: [], cooldowns: {}, alive: true },
          { id: 2, name: '目标', hp: 50, maxHp: 50, icon: '⚔️', image: 'images/steve.jpg', position: { x: 5, y: 5 }, effects: [], cooldowns: {}, alive: true }
        ]
      }
    };
    };
  });

  // B1：被命中玩家（targetId=2）经真实 game_update 进入地狱视角
  const enter = await page.evaluate(async () => {
    const { mkP, hell } = window.__setupV3419();
    const players = [mkP(1, '恐惧魔王', 3, 3, true), mkP(2, '目标', 5, 5, true), mkP(3, '旁观', 1, 1, false)];
    window.__handleNetMessage({
      type: 'game_update',
      data: { event: 'dread_hell_enter', playerId: 1, targetId: 2, hellDuel: hell, players }
    });
    await new Promise(r => setTimeout(r, 450));
    const root = document.getElementById('hell-duel-overlay');
    return {
      hellStored: !!window.__getState().game.hellDuel,
      inClass: document.getElementById('game-screen').classList.contains('in-hell-duel'),
      hasRoot: !!root,
      grid: root ? root.querySelectorAll('.hell-duel-cell').length : 0,
      avatars: root ? root.querySelectorAll('.hell-duel-avatar').length : 0,
      bwVis: getComputedStyle(document.getElementById('board-wrapper')).visibility,
      piece1: !!document.getElementById('piece-1'),
      piece2: !!document.getElementById('piece-2'),
      piece3: !!document.getElementById('piece-3'),
      panel1: !!document.getElementById('panel-1'),
      panel2: !!document.getElementById('panel-2')
    };
  });
  report('B1 真实 game_update 触发被命中玩家视角进入地狱空间',
    enter.hellStored && enter.inClass && enter.hasRoot && enter.grid === 36 &&
    enter.avatars === 2 && enter.bwVis === 'hidden' &&
    !enter.piece1 && !enter.piece2 && !!enter.piece3 && !enter.panel1 && !enter.panel2, enter);

  // B2：决斗结束恢复主地图视角
  const leave = await page.evaluate(async () => {
    const { mkP } = window.__setupV3419();
    const players = [mkP(1, '恐惧魔王', 3, 3, false), mkP(2, '目标', 5, 5, false), mkP(3, '旁观', 1, 1, false)];
    window.__handleNetMessage({
      type: 'game_update',
      data: { event: 'dread_hell_end', winnerId: 1, loserId: 2, hellDuel: null, players }
    });
    await new Promise(r => setTimeout(r, 450));
    return {
      hellStored: !!window.__getState().game.hellDuel,
      inClass: document.getElementById('game-screen').classList.contains('in-hell-duel'),
      hasRoot: !!document.getElementById('hell-duel-overlay'),
      piece1: !!document.getElementById('piece-1'),
      piece2: !!document.getElementById('piece-2')
    };
  });
  report('B2 决斗结束恢复主地图视角',
    !leave.hellStored && !leave.inClass && !leave.hasRoot && leave.piece1 && leave.piece2, leave);

  // B3：恐惧魔王本人（dreadId=1）作为 myId 也能进入地狱视角
  const dread = await page.evaluate(async () => {
    const { mkP, hell } = window.__setupV3419();
    window.__getState().game.myId = 1;
    const players = [mkP(1, '恐惧魔王', 3, 3, true), mkP(2, '目标', 5, 5, true), mkP(3, '旁观', 1, 1, false)];
    window.__handleNetMessage({
      type: 'game_update',
      data: { event: 'dread_hell_enter', playerId: 1, targetId: 2, hellDuel: hell, players }
    });
    await new Promise(r => setTimeout(r, 450));
    const root = document.getElementById('hell-duel-overlay');
    return {
      inClass: document.getElementById('game-screen').classList.contains('in-hell-duel'),
      grid: root ? root.querySelectorAll('.hell-duel-cell').length : 0,
      hasMoveBtn: root ? !![...root.querySelectorAll('button')].find(b => b.getAttribute('data-hact') === 'move') : false
    };
  });
  report('B3 恐惧魔王本人视角同步进入地狱空间', dread.inClass && dread.grid === 36 && dread.hasMoveBtn, dread);

  // B4：旁观玩家（myId=3）保留主地图视角，主地图移除双方棋子
  const spectator = await page.evaluate(async () => {
    const { mkP, hell } = window.__setupV3419();
    window.__getState().game.myId = 3;
    const players = [mkP(1, '恐惧魔王', 3, 3, true), mkP(2, '目标', 5, 5, true), mkP(3, '旁观', 1, 1, false)];
    window.__handleNetMessage({
      type: 'game_update',
      data: { event: 'dread_hell_enter', playerId: 1, targetId: 2, hellDuel: hell, players }
    });
    await new Promise(r => setTimeout(r, 450));
    return {
      inClass: document.getElementById('game-screen').classList.contains('in-hell-duel'),
      hasRoot: !!document.getElementById('hell-duel-overlay'),
      piece1: !!document.getElementById('piece-1'),
      piece2: !!document.getElementById('piece-2'),
      piece3: !!document.getElementById('piece-3')
    };
  });
  report('B4 旁观玩家保留主地图视角且双方棋子已移除',
    !spectator.inClass && !spectator.hasRoot && !spectator.piece1 && !spectator.piece2 && !!spectator.piece3, spectator);

  // B5：点券 PVE 商店实际渲染全部 6 种突破材料
  const shop = await page.evaluate(() => {
    window.PointsUI.open('shop', 'pve');
    const labels = [...document.querySelectorAll('.pts-ex b')].map(b => b.textContent);
    const exs = window.PointsSystem.EXCHANGES.filter(e => e.target === 'pveMat');
    window.PointsUI.close();
    return { labels, matIds: exs.map(e => e.matId), ids: exs.map(e => e.id) };
  });
  const needMats = ['iron1', 'iron2', 'gold', 'diamond', 'tpl1', 'tpl2'];
  report('B5 点券商店展示全部 6 种突破材料',
    needMats.every(m => shop.matIds.includes(m)) &&
    ['1阶铁锭 ×3', '2阶铁锭 ×3', '金锭 ×3', '钻石 ×2', '锻造模板 ×2', '2阶锻造模板 ×2']
      .every(l => shop.labels.includes(l)), shop);

  report('B6 全程无前端运行时异常', errs.length === 0, errs);
  await browser.close();
  finish();
})();

function finish() {
  console.log('\n==== v34.19 专项：' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail === 0 ? 0 : 1);
}
