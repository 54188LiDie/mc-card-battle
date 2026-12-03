// 探针：test_v3228_cards U2 锋利附魔书 handleAttack 拒绝原因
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

const BASE = 'http://127.0.0.1:8899';

const HELPERS = `
window.__t = {
  T() { return window.LocalGameServer._test; },
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  room(mode) { let f = null; window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI); },
  resetAction(room) { room.state.actionUsed = { move:false, attack:false, card:false, charge:false }; },
  give(cardObj) { cardObj.uid = 'card_' + Math.random().toString(36).substr(2, 9); return cardObj; },
  setCell(room, x, y, id) {
    const st = room.state;
    st.board[y][x] = Object.assign({}, st.board[y][x], { id: id, passable: id !== 'mountain' });
    return st.board[y][x];
  },
  cleanup(room) {
    const st = room.state;
    const me = window.__t.me(room), foe = window.__t.foe(room);
    me.effects = []; foe.effects = [];
    me.shield = 0; foe.shield = 0; me.armor = 0; foe.armor = 0;
    me.hand = []; foe.hand = [];
    foe.isAI = true;
    st.groundTraps = {}; st.blockedTiles = {};
    st.weather = { id: 'clear', name: '晴天', icon: '☀️', color: '#ffd24a', desc: '', tip: '', turnsLeft: 3, startTurn: 1 };
    me.alive = true; foe.alive = true;
    me.position = { x: 1, y: 1 }; foe.position = { x: 2, y: 1 };
    st.board[1][1] = Object.assign({}, st.board[1][1], { id: 'plain', passable: true });
    st.board[1][2] = Object.assign({}, st.board[1][2], { id: 'plain', passable: true });
    st.currentPlayerIndex = st.players.indexOf(me);
    window.__t.resetAction(room);
  }
};
`;

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)));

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

  // 开局
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(350);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(150);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(160);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(160);
  await page.evaluate(() => { window.startGame(true); });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });

  const probe = await page.evaluate(() => {
    const out = {};
    const T = window.__t.T(); const r = window.__t.room('1v1');
    // ===== U1 复刻 =====
    window.__t.cleanup(r);
    const me1 = window.__t.me(r), foe1 = window.__t.foe(r);
    me1.attack = 5; foe1.hp = 100; foe1.maxHp = 100;
    me1.hp = 30; me1.maxHp = 45;
    const card = window.__t.give({ id: 'mending', name: '经验修补', type: 'buff', range: 3, duration: 3, rarity: 'rare', description: '' });
    me1.hand.push(card);
    const errs1 = [];
    const ws1 = me1.ws || r.players.find(p => p.id === me1.id).ws;
    const orig1 = ws1.onmessage;
    ws1.onmessage = function(ev) { try { const m = JSON.parse(ev.data); if (m.type === 'error') errs1.push(m.data && m.data.message); } catch (e) {} if (orig1) orig1.call(ws1, ev); };
    T.handleUseCard(r, me1, { cardUid: card.uid, targetId: me1.id });
    out.u1 = {
      hasMending: me1.effects.some(e => e.type === 'mending'),
      errsCard: errs1.slice(),
      useCardErrSeen: null
    };
    window.__t.resetAction(r);
    const hpBefore = me1.hp;
    T.handleAttack(r, me1, { targetId: foe1.id });
    out.u1.healed = me1.hp - hpBefore;
    out.u1.foeHurt = foe1.hp < 100;
    out.u1.errsAfterAttack = errs1.slice();
    out.u1.dur = (me1.effects.find(e => e.type === 'mending') || {}).duration;
    // ===== U2 复刻 =====
    window.__t.cleanup(r);
    const me = window.__t.me(r), foe = window.__t.foe(r);
    me.attack = 10; foe.hp = 100; foe.maxHp = 100;
    me.effects = [{ type: 'sharpness', stacks: 3, bonus: 5 }];
    window.__t.resetAction(r);
    const errs2 = [];
    const msgs2 = [];
    const ws2 = me.ws || r.players.find(p => p.id === me.id).ws;
    const orig2 = ws2.onmessage;
    ws2.onmessage = function(ev) { try { const m = JSON.parse(ev.data); if (m.type === 'error') errs2.push(m.data && m.data.message); msgs2.push(m.type + ':' + JSON.stringify(m.data || {}).slice(0, 200)); } catch (e) {} if (orig2) orig2.call(ws2, ev); };
    T.handleAttack(r, me, { targetId: foe.id });
    out.u2 = { loss1: 100 - foe.hp, stacksAfter: (me.effects.find(e => e.type === 'sharpness') || {}).stacks, errs: errs2.slice(),
      foeCounters: JSON.parse(JSON.stringify(foe.elemHitCounters || {})), foeElemTurn: foe._elemBurstTurn, turn: r.state.turn,
      meAttack: me.attack, meCharge: me.chargeLevel, foeArmor: foe.armor, foeShield: foe.shield,
      msgs: msgs2.slice(-12) };
    return out;
  });
  console.log('PROBE:', JSON.stringify(probe, null, 2));
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
