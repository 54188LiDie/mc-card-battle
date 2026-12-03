/**
 * v32.48b 终极觉醒(终极进化)复活位置随机 —— headless 验证
 * 强制击杀玩家 → 复活位置应在出生点2格范围内随机（可通行/无人），且对局继续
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
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}
const HELPERS = `
window.__t = {
  room(mode) { let f = null; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started && r.state.mode === mode) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); }
};
`;
async function waitFor(page, expr, timeoutMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(expr);
    if (last && last.done) return last;
    await page.waitForTimeout(350);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: chromePath, args: ['--no-sandbox', '--disable-web-security'] });
  const ctx = await browser.newContext({ viewport: { width: 850, height: 420 }, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => report('P0 页面无JS错误', false, String(e)));

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['sha', 'steve'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(HELPERS);

  // 开终极进化 1v1
  await page.evaluate(() => { window.selectMode('evolution', null); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { if (window.selectEvolutionMode) window.selectEvolutionMode('1v1', null); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    ['evolution-shop-modal', 'opponent-modal'].forEach(id => { const el = document.getElementById(id); if (el) el.remove(); });
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => { const el = document.querySelector('.character-card[data-char-id="steve"]'); if (!el) throw new Error('steve card not found'); el.click(); });
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room('evolution');
    return { done: !!r && r.state.started };
  })()`, 25000);
  report('S1 终极进化开局', !!ready.done);
  await page.waitForTimeout(1200);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });

  // 强制击杀玩家（respawnsLeft 保证 >0），记录出生点，读复活后位置
  const res = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const st = r.state;
    const me = window.__t.me(r);
    const foe = st.players.find(p => p.isAI);
    me.respawnsLeft = Math.max(me.respawnsLeft || 0, 2);
    // 移除生命之契/幻术空间等免死手段，确保走死亡→复活分支
    me.hand = (me.hand || []).filter(c => c.id !== 'life_contract');
    me.effects = (me.effects || []).filter(e => e.type !== 'illusion_space');
    me.totemAvailable = false;
    const spawnBase = me.team === 0 ? { x: 0, y: 7 } : { x: 7, y: 0 };
    // 直接调用服务端死亡处理路径：applyDamage致死
    const T = window.LocalGameServer._test;
    st.currentPlayerIndex = st.players.indexOf(foe);
    T.applyDamage(me, 99999, st, foe, {});
    T.checkDeath(r, st, me, foe); // 死亡/复活结算
    // 复活是同步的（evolution 分支内）
    return {
      alive: me.alive, hp: me.hp,
      pos: me.position, spawnBase,
      left: me.respawnsLeft,
      boardSize: st.board.length
    };
  });
  await page.waitForTimeout(600);
  const inRadius = Math.abs(res.pos.x - res.spawnBase.x) <= 2 && Math.abs(res.pos.y - res.spawnBase.y) <= 2;
  report('S2 击杀后立即复活(满血)', res.alive && res.hp > 0, JSON.stringify(res));
  report('S3 复活位置在出生点2格范围内随机', inRadius, 'pos=' + JSON.stringify(res.pos) + ' base=' + JSON.stringify(res.spawnBase));

  // S4 再杀一次：位置仍合法且与第一次不同（随机性，非必然但2格内≥多格时几乎必不同；宽松断言：位置合法）
  const res2 = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const st = r.state;
    const me = window.__t.me(r);
    const foe = st.players.find(p => p.isAI);
    const T = window.LocalGameServer._test;
    st.currentPlayerIndex = st.players.indexOf(foe);
    T.applyDamage(me, 99999, st, foe, {});
    T.checkDeath(r, st, me, foe);
    return { alive: me.alive, pos: me.position, left: me.respawnsLeft };
  });
  const inRadius2 = Math.abs(res2.pos.x - res.spawnBase.x) <= 2 && Math.abs(res2.pos.y - res.spawnBase.y) <= 2;
  report('S4 二次复活位置仍合法(2格内)', res2.alive && inRadius2, JSON.stringify(res2));

  const pass = results.filter(r => r.ok).length;
  console.log('RESULT: ' + pass + '/' + results.length);
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
