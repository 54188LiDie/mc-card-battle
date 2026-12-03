/** v32.14 探针：局4(召唤并自动进入分身操控) → 局5(新一局) 跨局残留排查 */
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
const chromePath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
].find(p => fs.existsSync(p));
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';

const HELPERS = `
window.__t = {
  room() { let f = null; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started && r.state.mode === '1v1') f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI && p.alive); },
  cloneOf(room, pid) { return (room.state.summons || []).find(s => s.type === 'illusion_clone' && s.ownerId === pid); },
  clearArea(room, x0, y0, x1, y1) { const st = room.state; for (let y = y0; y <= Math.min(y1, st.board.length - 1); y++) { for (let x = x0; x <= Math.min(x1, st.board[0].length - 1); x++) { st.board[y][x].passable = true; } } }
};
`;

const snap = (page) => page.evaluate(() => {
  const sb = document.getElementById('skills-bar');
  const s = window.__getState();
  return {
    barDisplay: sb ? getComputedStyle(sb).display : null,
    barClass: sb ? sb.className : null,
    barSig: sb ? sb.dataset.skillSig : null,
    names: sb ? Array.from(sb.querySelectorAll('.skill-btn .skill-name')).map(e => e.textContent.trim()) : [],
    cloneControlIdSet: !!(s && s.game && s.game.summons || []).length,
    actionMode: s.actionMode,
    skillsBarCloneMode: sb ? sb.classList.contains('clone-mode') : false,
    moveLabel: (document.querySelector('#btn-move .action-label') || {}).textContent || '',
    hint: (document.getElementById('hint-text') || {}).textContent || '',
    gameActive: !!s._gameActive,
    playersLen: (s.game.players || []).length,
    myId: s.game.myId,
    roomId: s.game.roomId,
    screen: (document.querySelector('.screen.active') || {}).id || null,
    barHTML: sb ? sb.innerHTML.length : null,
    msgs: (window.__msgs || []).slice(-14),
    gsTrace: (window.__gsTrace || []).slice(-6)
  };
});

const srv = (page) => page.evaluate(() => {
  const r = window.__t.room(); if (!r) return null;
  const me = window.__t.me(r);
  return { meId: me.id, cur: r.state.currentPlayerId, clones: (r.state.summons || []).filter(s => s.type === 'illusion_clone').map(s => ({ id: s.id, owner: s.ownerId, pos: s.position, hp: s.hp })) };
});

async function makeGame(page, mp, fp) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); const cb = document.getElementById('clone-control-bar'); if (cb) cb.remove(); });
  await page.waitForTimeout(200);
  await page.click('.character-card[data-char-id="illusionist"]');
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.startGame(true); });
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    const ok = await page.evaluate(() => { const r = window.__t.room(); return !!(r && r.state.players.length >= 2 && r.state.players.some(p => p.characterId === 'illusionist' && !p.isAI)); });
    if (ok) break;
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(200);
  await page.evaluate(([a, b]) => {
    const room = window.__t.room(); const st = room.state;
    window.__t.clearArea(room, 1, 1, 6, 6);
    const me = window.__t.me(room); const foe = window.__t.foe(room);
    me.position = { x: a.x, y: a.y }; me.hp = me.maxHp; me.shield = 0;
    foe.position = { x: b.x, y: b.y }; foe.hp = foe.maxHp; foe.armor = 0; foe.shield = 0; foe.effects = []; foe.alive = true;
    st.actionUsed = { move: false, attack: false, card: false, charge: false };
    const cme = window.__getState().game.players.find(p => p.id === me.id); if (cme) cme.position = { x: a.x, y: a.y };
    const cfoe = window.__getState().game.players.find(p => p.id === foe.id); if (cfoe) { cfoe.position = { x: b.x, y: b.y }; cfoe.hp = foe.maxHp; cfoe.alive = true; }
  }, [mp, fp]);
}
const clickSkill = (page, n) => page.evaluate((name) => {
  const b = Array.from(document.querySelectorAll('.skill-btn')).find(x => { const s = x.querySelector('.skill-name'); return s && s.textContent.trim() === name; });
  if (b) { b.click(); return true; } return false;
}, n);
const clickCell = (page, x, y) => page.evaluate(([a, b]) => { const c = document.querySelector('.board-cell[data-x="' + a + '"][data-y="' + b + '"]'); if (c) { c.click(); return true; } return false; }, [x, y]);
const clickConfirm = (page) => page.evaluate(() => { const b = document.getElementById('btn-skill-confirm'); if (b) { b.click(); return true; } return false; });

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 430, height: 900 } });
  page.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 200)));
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' || /Parse error|error/i.test(t)) console.log('CONSOLE[' + m.type() + ']', t.slice(0, 500)); });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.evaluate(() => { let o = []; try { o = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {} ['illusionist', 'steve', 'alex', 'twilight_lich', 'a_camp'].forEach(i => { if (!o.includes(i)) o.push(i); }); localStorage.setItem('mc_characters', JSON.stringify(o)); });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(HELPERS);
  await page.evaluate(() => {
    window.__msgs = [];
    window.__gsTrace = [];
    const _p = JSON.parse;
    JSON.parse = function (s, r) {
      const m = _p.call(JSON, s, r);
      try { if (m && m.type) window.__msgs.push(m.type); } catch (e) {}
      return m;
    };
  });

  console.log('--- 局A：召唤分身（应自动进入操控） ---');
  await makeGame(page, { x: 4, y: 4 }, { x: 1, y: 1 });
  console.log('A after start:', JSON.stringify(await snap(page)));
  console.log('A click skill:', await clickSkill(page, '幻术分身'));
  await page.waitForTimeout(300);
  await clickCell(page, 4, 3);
  await page.waitForTimeout(300);
  console.log('A confirm:', await clickConfirm(page));
  await page.waitForTimeout(1000);
  console.log('A after summon:', JSON.stringify(await snap(page)));
  console.log('A srv:', JSON.stringify(await srv(page)));

  console.log('--- 局B：立刻开新局（复现跨局残留） ---');
  await makeGame(page, { x: 4, y: 4 }, { x: 3, y: 5 });
  console.log('B after start:', JSON.stringify(await snap(page)));
  console.log('B srv:', JSON.stringify(await srv(page)));
  console.log('B click skill:', await clickSkill(page, '幻术分身'));
  await page.waitForTimeout(400);
  console.log('B after click:', JSON.stringify(await snap(page)));
  await clickCell(page, 4, 3);
  await page.waitForTimeout(300);
  console.log('B confirm:', await clickConfirm(page));
  await page.waitForTimeout(1200);
  console.log('B after summon:', JSON.stringify(await snap(page)));
  console.log('B srv:', JSON.stringify(await srv(page)));

  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
