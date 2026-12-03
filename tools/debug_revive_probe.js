const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); } catch (e) {
  playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core');
}
const BASE = 'http://127.0.0.1:8899';
(async () => {
  const browser = await playwright.chromium.launch({ executablePath: process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe', args: ['--no-sandbox'] });
  const page = await (await browser.newContext({ viewport: { width: 1100, height: 800 }, hasTouch: true })).newPage();
  page.on('pageerror', e => console.log('PAGEERROR', String(e)));
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    let owned = JSON.parse(localStorage.getItem('mc_characters') || '[]');
    ['sha', 'steve'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    window.selectMode('evolution', null); window.selectEvolutionMode && window.selectEvolutionMode('1v1', null);
    window.selectMap('random', null);
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    const c = document.querySelector('.character-card[data-char-id="steve"]'); if (c) c.click();
    window.confirmCharacter && window.confirmCharacter();
    window.startGame(true);
  });
  await page.waitForTimeout(2500);
  const dbg = await page.evaluate(() => {
    let room = null;
    window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started && r.state.mode === 'evolution') room = r; });
    if (!room) return { err: 'no room' };
    const st = room.state;
    const me = st.players.find(p => !p.isAI);
    const foe = st.players.find(p => p.isAI);
    me.respawnsLeft = Math.max(me.respawnsLeft || 0, 2);
    st.currentPlayerIndex = st.players.indexOf(foe);
    const T = window.LocalGameServer._test;
    const ret = T.applyDamage(me, 99999, st, foe, {});
    const hasCd = typeof T.checkDeath;
    let cdErr = null;
    try { T.checkDeath(room, st, me, foe); } catch (e) { cdErr = String(e && e.stack || e).slice(0, 400); }
    return {
      hasCd, cdErr, mode: st.mode, hp: me.hp, alive: me.alive, left: me.respawnsLeft, pos: me.position,
      handIds: (me.hand || []).map(c => c.id),
      effTypes: (me.effects || []).map(e => e.type),
      totem: me.totemAvailable, charId: me.characterId, isAI: me.isAI,
      retType: typeof ret, ret: ret && JSON.stringify(ret).slice(0, 200),
      pending: !!st.dodgePending || !!st._dodgePending,
      lastLogs: st.logs ? st.logs.slice(-6) : null
    };
  });
  console.log(JSON.stringify(dbg, null, 2));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
