/**
 * 诊断2：真实 AI vs AI 对局，统计每回合「AI 是否移动」+ 超时率
 */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core'); }
const chromePath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
].find(p => fs.existsSync(p));

const BASE = 'http://127.0.0.1:8899';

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
  await page.waitForTimeout(400);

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
  await page.waitForTimeout(5000);

  // 把人类也转成 AI，让整局自动跑
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    const rooms = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) rooms.push(r); });
    const room = rooms[0];
    room.state.players.forEach(p => { p.isAI = true; });
    window.__diagRoom = room;
    window.__diagLog = [];
    window.__diag = { lastIdx: -1, lastStart: null, lastTimedOut: false };

    const snapshot = () => {
      const st = room.state;
      const idx = st.currentPlayerIndex;
      if (idx !== window.__diag.lastIdx) {
        // 结算上一回合
        if (window.__diag.lastStart) {
          const p = window.__diag.lastStart;
          const now = st.players.find(q => q.id === p.id);
          if (now) {
            const moved = now.position.x !== p.x || now.position.y !== p.y;
            const enemies = st.players.filter(q => q.alive && q.id !== now.id);
            const ed = enemies.length ? Math.min(...enemies.map(q => Math.abs(q.position.x - p.x) + Math.abs(q.position.y - p.y))) : -1;
            window.__diagLog.push({ pid: p.id, name: p.name, moved, from: p, to: { x: now.position.x, y: now.position.y }, enemyDistAtStart: ed, moveRange: now.moveRange, hpBefore: p.hp, hpAfter: now.hp, timedOut: window.__diag.lastTimedOut, hadSlow: p.hadSlow });
          }
        }
        const cur = st.players[idx];
        if (cur && cur.alive) {
          window.__diag.lastStart = { id: cur.id, name: cur.name, x: cur.position.x, y: cur.position.y, hp: cur.hp, hadSlow: !!(cur.effects && cur.effects.some(e => e.type === 'move_restricted')) };
          window.__diag.lastTimedOut = false;
        } else {
          window.__diag.lastStart = null;
        }
        window.__diag.lastIdx = idx;
      }
      if (st.aiTimedOut) window.__diag.lastTimedOut = true;
    };
    window.__diagTimer = setInterval(snapshot, 60);
  });

  await page.waitForTimeout(75000);

  const log = await page.evaluate(() => {
    clearInterval(window.__diagTimer);
    return window.__diagLog.slice();
  });
  console.log('\n=== 真实对局 AI 回合统计 ===');
  log.forEach((r, i) => {
    console.log(`#${i + 1} ${r.name} moved=${r.moved} ${JSON.stringify(r.from)}->${JSON.stringify(r.to)} 敌距=${r.enemyDistAtStart} moveRange=${r.moveRange} hp=${r.hpBefore}->${r.hpAfter} timedOut=${r.timedOut} slow=${r.hadSlow}`);
  });
  const total = log.length;
  const notMoved = log.filter(r => !r.moved);
  console.log(`\n回合数=${total} 未移动=${notMoved.length} (${total ? Math.round(notMoved.length / total * 100) : 0}%) 超时=${log.filter(r => r.timedOut).length}`);
  console.log('未移动明细:', JSON.stringify(notMoved));

  await browser.close();
})();
