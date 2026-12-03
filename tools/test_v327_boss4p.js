/**
 * v32.7 boss 4真人匹配 bug 复现（headless playwright）
 *  T1: 4个不同id的ws → matchmaking boss → 4人都收到 match_found + game_start，房间5人含BOSS
 *  T2: 同一player.id的4个ws（同一浏览器多窗口场景）→ 是否互相顶替导致只有部分进入
 */
const fs = require('fs');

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

const results = [];
function report(name, ok, detail) { results.push({ name, ok }); console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : '')); }

const HELPERS = `
window.__t = {
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  mkPlayer() { return window.LocalGameServer.createWebSocket(); },
  sendRaw(ws, t, d) { ws.send(JSON.stringify({ type: t, data: d })); },
  // 抓取 ws 上之后收到的消息类型
  tap(ws, arr) {
    const orig = ws.onmessage;
    ws.onmessage = function(ev) { try { arr.push(JSON.parse(ev.data).type); } catch (e) {} if (orig) orig.call(this, ev); };
  }
};
`;

async function boot(page) {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['lidie4', 'twilight_lich', 'a_camp', 'entity303'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(HELPERS);
}

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.on('pageerror', e => console.log('PAGE_ERROR:', String(e).slice(0, 200)));

  // ============ T1: 4个不同 id 的 ws ============
  await boot(page);
  const t1 = await page.evaluate(async () => {
    const T = window.__t;
    const socks = [];
    const seen = [];
    for (let i = 0; i < 4; i++) {
      const ws = T.mkPlayer();
      socks.push(ws);
      seen.push([]);
      T.tap(ws, seen[i]);
    }
    const chars = ['steve', 'alex', 'evoker', 'lidie4'];
    socks.forEach((ws, i) => T.sendRaw(ws, 'matchmaking', { mode: 'boss', character: chars[i], mapId: 'random' }));
    // 等待开局
    await new Promise(res => setTimeout(res, 2500));
    const room = T.rooms().find(r => r.mode === 'boss');
    return {
      seen: seen.map(s => ({ match_found: s.includes('match_found'), game_start: s.includes('game_start'), error: s.filter(x => x === 'error').length })),
      roomPlayers: room ? room.players.length : 0,
      hasBoss: room ? !!room.players.find(p => p.isBoss) : false,
      bossIdx: room ? room.players.findIndex(p => p.isBoss) : -1,
      realCount: room ? room.players.filter(p => !p.isAI).length : 0,
      gameStarted: room ? !!room.state.started : false,
      ids: room ? room.players.map(p => p.id) : []
    };
  });
  console.log('T1:', JSON.stringify(t1, null, 1));
  report('T1a 4真人匹配 → 房间5人', t1.roomPlayers === 5);
  report('T1b 4人都收到 match_found', t1.seen.every(s => s.match_found), JSON.stringify(t1.seen));
  report('T1c 4人都收到 game_start', t1.seen.every(s => s.game_start));
  report('T1d BOSS在位（末位AI）', t1.hasBoss && t1.bossIdx === 4);
  report('T1e 无error消息', t1.seen.every(s => s.error === 0));

  // ============ T2: 同一 player.id 4个 ws（同浏览器多窗口） ============
  await boot(page);
  const t2 = await page.evaluate(async () => {
    const T = window.__t;
    const socks = [];
    const seen = [];
    const myId = window.LocalGameServer._lobby.players ? Object.keys(window.LocalGameServer._lobby.players)[0] : 'P1';
    for (let i = 0; i < 4; i++) {
      const ws = T.mkPlayer();
      socks.push(ws);
      seen.push([]);
      T.tap(ws, seen[i]);
    }
    // 查看默认 login 行为：FakeWebSocket 是否共用同一 id
    const ids = socks.map(ws => ws.playerId || (ws.player && ws.player.id) || null);
    const chars = ['steve', 'alex', 'evoker', 'lidie4'];
    socks.forEach((ws, i) => T.sendRaw(ws, 'matchmaking', { mode: 'boss', character: chars[i], mapId: 'random' }));
    await new Promise(res => setTimeout(res, 2500));
    const rooms = T.rooms().filter(r => r.mode === 'boss');
    const room = rooms[rooms.length - 1];
    const lobby = window.LocalGameServer._lobby;
    return {
      wsIds: ids,
      lobbyPlayerIds: lobby.players ? Object.keys(lobby.players) : [],
      queueAfter: (lobby.matchmaking && lobby.matchmaking.boss ? lobby.matchmaking.boss.length : 'n/a'),
      roomCount: rooms.length,
      roomPlayers: room ? room.players.length : 0,
      hasBoss: room ? !!room.players.find(p => p.isBoss) : false,
      seen: seen.map(s => ({ mf: s.includes('match_found'), gs: s.includes('game_start'), err: s.filter(x => x === 'error').length })),
      dupIds: room ? (function(){ const c = {}; room.players.forEach(p => { c[p.id] = (c[p.id]||0)+1; }); return Object.entries(c).filter(([k,v])=>v>1).map(([k])=>k); })() : []
    };
  });
  console.log('T2:', JSON.stringify(t2, null, 1));
  report('T2a 同id4窗口 → 仅1个房间且5人(同id去重后)', t2.roomCount === 1 && t2.roomPlayers === 5, 'rooms=' + t2.roomCount + ' players=' + t2.roomPlayers);
  report('T2b BOSS在位', t2.hasBoss);
  report('T2c 房间无重复玩家id', t2.dupIds.length === 0, 'dup=' + JSON.stringify(t2.dupIds));
  report('T2d 无error', t2.seen.every(s => s.err === 0), JSON.stringify(t2.seen));

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.n));
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
