/**
 * 诊断：AI 回合「不移动」的真实频率与原因
 * 场景1：正常局面，AI 距离敌人较远 → 观察是否移动
 * 场景2：AI 带 move_restricted（雪球/飞刀减速）→ 观察 findBestMove 返回距离是否超范围
 * 场景3：AI 被 stun → 是否仍在尝试移动
 */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  playwright = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
}
const chromePath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
].find(p => fs.existsSync(p));

const BASE = 'http://127.0.0.1:8899';
const HELPERS = `
window.__t = {
  T() { return window.LocalGameServer._test; },
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  room(mode) { let f = null; window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI); }
};
`;

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 200)));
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

  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.startGame(true); });
  await page.waitForTimeout(6000);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });

  // 场景1：正常局面，把两人拉开 6 格，AI 回合反复跑
  const s1 = await page.evaluate(async () => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const me = window.__t.me(room), foe = window.__t.foe(room);
    const st = room.state;
    const out = [];
    for (let i = 0; i < 12; i++) {
      // 全部铲平，摆位：foe 在 (1,1)，me 在 (6,1)，相距5
      for (let y = 0; y < st.board.length; y++) for (let x = 0; x < st.board[0].length; x++) {
        st.board[y][x].passable = true; st.board[y][x].effect = null;
      }
      me.alive = true; foe.alive = true; foe.isAI = true;
      me.position = { x: 6, y: 1 }; foe.position = { x: 1, y: 1 };
      me.hp = 9999; me.maxHp = 9999; foe.hp = 45; foe.maxHp = 45;
      me.hand = []; foe.hand = [];
      st.blockedTiles = {}; st.summons = [];
      st.players.forEach(p => { p.effects = []; });
      st.actionUsed = { move: false, attack: false, card: false, charge: false };
      st.currentPlayerIndex = st.players.indexOf(foe);
      st.aiTimedOut = false;
      st._gameOver = false; st.started = true;
      if (st.turnTimer) { clearTimeout(st.turnTimer); st.turnTimer = null; }
      foe._aiTurnStart = Date.now();
      foe._aiActions = 0;
      const before = { x: foe.position.x, y: foe.position.y };
      T.aiTakeTurn(room, foe);
      let moved = false;
      for (let t = 0; t < 52; t++) {
        await new Promise(r => setTimeout(r, 100));
        if (foe.position.x !== before.x || foe.position.y !== before.y) moved = true;
      }
      out.push({
        from: before, to: { x: foe.position.x, y: foe.position.y },
        moved,
        moveFlag: st.actionUsed.move,
        charge: st.actionUsed.charge,
        card: st.actionUsed.card,
        attack: st.actionUsed.attack,
        timedOut: st.aiTimedOut,
        gameOver: st._gameOver,
        lock: T.aiMoveLockedReason(foe),
        aiActions: foe._aiActions,
        foeHp: foe.hp, meHp: me.hp, foeAlive: foe.alive, meAlive: me.alive,
        moveReject: st._moveReject || null
      });
    }
    return out;
  });
  console.log('\n=== 场景1：正常局面（相距5格，应移动）===');
  s1.forEach((r, i) => console.log(`#${i + 1}`, JSON.stringify(r)));
  console.log('移动率', s1.filter(r => r.moved).length + '/' + s1.length);

  // 场景2：AI 被 move_restricted（雪球/飞刀减速）
  const s2 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const me = window.__t.me(room), foe = window.__t.foe(room);
    const st = room.state;
    for (let y = 0; y < st.board.length; y++) for (let x = 0; x < st.board[0].length; x++) {
      st.board[y][x].passable = true; st.board[y][x].effect = null;
    }
    me.alive = true; foe.alive = true;
    me.position = { x: 6, y: 1 }; foe.position = { x: 1, y: 1 };
    st.summons = []; st.blockedTiles = {};
    foe.effects = [{ type: 'move_restricted', duration: 2 }];
    st.actionUsed = { move: false, attack: false, card: false, charge: false };
    st.currentPlayerIndex = st.players.indexOf(foe);
    const bm = T.findBestMove(st.board, foe, me, st);
    const ps = T.findPathStep(st.board, foe, me.position, st);
    const r1 = bm ? T.handleMove(room, foe, { target: { x: bm.x, y: bm.y } }) : null;
    const movedByBM = foe.position.x !== 1 || foe.position.y !== 1;
    st.actionUsed = { move: false, attack: false, card: false, charge: false };
    foe.position = { x: 1, y: 1 };
    const r2 = ps ? T.handleMove(room, foe, { target: { x: ps.x, y: ps.y } }) : null;
    const movedByPS = foe.position.x !== 1 || foe.position.y !== 1;
    return {
      moveRange: foe.moveRange,
      bestMove: bm, bestMoveDist: bm ? Math.abs(bm.x - 1) + Math.abs(bm.y - 1) : null, movedByBM,
      pathStep: ps, pathStepDist: ps ? Math.abs(ps.x - 1) + Math.abs(ps.y - 1) : null, movedByPS,
      moveReject: st._moveReject || null
    };
  });
  console.log('\n=== 场景2：AI 被减速(move_restricted) ===');
  console.log(JSON.stringify(s2, null, 2));

  // 场景3：AI 被眩晕
  const s3 = await page.evaluate(async () => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const me = window.__t.me(room), foe = window.__t.foe(room);
    const st = room.state;
    for (let y = 0; y < st.board.length; y++) for (let x = 0; x < st.board[0].length; x++) {
      st.board[y][x].passable = true; st.board[y][x].effect = null;
    }
    me.alive = true; foe.alive = true;
    me.position = { x: 6, y: 1 }; foe.position = { x: 1, y: 1 };
    st.summons = []; st.blockedTiles = {};
    foe.effects = [{ type: 'stun', duration: 1 }];
    st.actionUsed = { move: false, attack: false, card: false, charge: false };
    st.currentPlayerIndex = st.players.indexOf(foe);
    st.aiTimedOut = false;
    if (st.turnTimer) { clearTimeout(st.turnTimer); st.turnTimer = null; }
    foe._aiTurnStart = Date.now(); foe._aiActions = 0;
    T.aiTakeTurn(room, foe);
    await new Promise(r => setTimeout(r, 5200));
    return { pos: { x: foe.position.x, y: foe.position.y }, acted: st.actionUsed, aiActions: foe._aiActions, moveReject: st._moveReject || null };
  });
  console.log('\n=== 场景3：AI 被眩晕 ===');
  console.log(JSON.stringify(s3));

  await browser.close();
})();
