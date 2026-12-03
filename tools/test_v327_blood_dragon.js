/**
 * v32.7 验证（headless playwright / 离线 LocalGameServer）
 *  A. blood(血袭突刺)大招修复：沿途命中法则能量不再 ReferenceError；能量被消灭 → onLawEnergyKilled（BOSS-50/爆炸）
 *  B. 执行之龙无敌新机制：法则能量存在时无敌；消灭全部法则能量后可直接受伤（与 domain 无关）
 *  C. applyDamage 集成：有能量打龙=0；无能量打龙>0；反噬50保留
 *  D. 源码级：规则页新机制描述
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
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  room(mode) { let f = null; window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) f = r; }); return f; },
  mkPlayer() { return window.LocalGameServer.createWebSocket(); },
  sendRaw(ws, t, d) { ws.send(JSON.stringify({ type: t, data: d })); }
};
`;

async function waitFor(page, exprFn, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(exprFn);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 400);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

const boot = async (page) => {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['blood_abyss', 'steve', 'twilight_lich', 'a_camp'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(HELPERS);
};

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 300)));

  // ============================================================
  // 起 end 模式 BOSS 局（2真人 + AI补齐 + 执行之龙）
  // ============================================================
  await boot(page);
  await page.evaluate(() => {
    window.__socks = [window.__t.mkPlayer()];
    window.__socks[0].__isLeader = true;
  });
  await page.evaluate(() => {
    window.__socks.forEach((ws) => {
      window.__t.sendRaw(ws, 'matchmaking', { mode: 'end', character: 'blood_abyss', mapId: 'random' });
    });
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => { window.__t.sendRaw(window.__socks[0], 'force_start', { mode: 'end' }); });
  const ready = await waitFor(page, `(() => { const r = window.__t.rooms()[0]; return { done: !!r && r.state.players.length === 5, n: r ? r.state.players.length : 0 }; })()`, 20000, 400);
  if (!ready.done) {
    const dbg = await page.evaluate(() => {
      const lobby = window.LocalGameServer._lobby;
      const rooms = [];
      lobby.rooms.forEach((r, k) => rooms.push({ key: String(k), mode: r.mode, started: !!(r.state && r.state.started), players: r.players ? r.players.length : 0 }));
      return { rooms, players: lobby.players ? lobby.players.length : 'n/a', queue: lobby.matchmaking ? Object.keys(lobby.matchmaking).map(k => k + '=' + (lobby.matchmaking[k] || []).length).join(',') : 'n/a' };
    });
    console.log('LOBBY DEBUG:', JSON.stringify(dbg));
  }
  report('R0 end 模式开局（1真人+3AI补齐+龙=5人）', ready.done, 'players=' + (ready.n || 0));

  // ============================================================
  // B. isDragonInvulnerable 新判定
  // ============================================================
  const inv = await page.evaluate(() => {
    const r = window.__t.rooms()[0]; const st = r.state;
    const T = window.LocalGameServer._test;
    const boss = st.players.find(p => p.isBoss);
    const blood = st.players.find(p => p.characterId === 'blood_abyss');
    const hunter = st.players.find(p => !p.isBoss && p.characterId !== 'blood_abyss');
    const fakeStorm = Object.assign({}, boss, { characterId: 'wither_storm_boss' });
    // 展开 domain + 注入1个法则能量（模拟大招展开后状态）
    st.domain = { ownerId: boss.id, turnsLeft: 5 };
    st.bossType = 'dragon';
    st.summons = (st.summons || []).filter(s => s.type !== 'law_energy');
    const e1 = { id: 'le_1', ownerId: boss.id, type: 'law_energy', name: '法则能量', position: { x: 0, y: 0 }, hp: 30, maxHp: 30, attack: 0 };
    st.summons.push(e1);
    return {
      withEnergy: T.isDragonInvulnerable(st, boss),            // 有能量 → true
      hunter: T.isDragonInvulnerable(st, hunter),              // 非龙 → false
      fakeStorm: T.isDragonInvulnerable(st, fakeStorm),        // 风暴BOSS → false
      noEnergy: (function () { e1.hp = 0; const v = T.isDragonInvulnerable(st, boss); e1.hp = 30; return v; })(), // 能量死亡 → false
      removed: (function () { st.summons = st.summons.filter(s => s !== e1); const v = T.isDragonInvulnerable(st, boss); st.summons.push(e1); return v; })() // 移除 → false
    };
  });
  report('B1 法则能量存在 → 龙无敌', inv.withEnergy === true, JSON.stringify(inv));
  report('B2 能量 hp=0 → 不无敌', inv.noEnergy === false);
  report('B3 能量被移除 → 不无敌', inv.removed === false);
  report('B4 非龙目标 / 风暴BOSS → false', inv.hunter === false && inv.fakeStorm === false);

  // ============================================================
  // C. applyDamage 集成 + 反噬50
  // ============================================================
  const dmg = await page.evaluate(() => {
    const r = window.__t.rooms()[0]; const st = r.state;
    const T = window.LocalGameServer._test;
    const boss = st.players.find(p => p.isBoss);
    const res = {};
    // C1 有能量：打龙 = 0
    boss.hp = 300;
    const r1 = T.applyDamage(boss, 25, st, null);
    res.withEnergy = { total: r1.totalDamage || 0, hp: boss.hp };
    // C2 无能量：打龙 > 0
    st.summons = (st.summons || []).filter(s => s.type !== 'law_energy');
    const r2 = T.applyDamage(boss, 25, st, null);
    res.noEnergy = { total: r2.totalDamage || 0, hp: boss.hp };
    // C3 反噬：能量被消灭 → BOSS -50（直接走 onLawEnergyKilled，不经过 applyDamage）
    boss.hp = 300;
    const e2 = { id: 'le_2', ownerId: boss.id, type: 'law_energy', name: '法则能量', position: { x: 1, y: 1 }, hp: 30, maxHp: 30, attack: 0 };
    st.summons.push(e2);
    T.onLawEnergyKilled(r, st, e2, null);
    st.summons = (st.summons || []).filter(s => s !== e2);
    res.recoil = { hp: boss.hp };
    return res;
  });
  report('C1 有能量时对龙伤害=0', dmg.withEnergy.total === 0 && dmg.withEnergy.hp === 300, JSON.stringify(dmg.withEnergy));
  report('C2 消灭能量后可直接对龙造成伤害(25伤，扣血25-甲7=18)', dmg.noEnergy.total === 25 && dmg.noEnergy.hp === 282, JSON.stringify(dmg.noEnergy));
  report('C3 击败法则能量反噬BOSS 50点', dmg.recoil.hp === 250, JSON.stringify(dmg.recoil));

  // ============================================================
  // A. blood 血袭突刺命中法则能量不崩溃（旧代码 ReferenceError）
  // ============================================================
  const baResult = await page.evaluate(() => {
    const r = window.__t.rooms()[0]; const st = r.state;
    const T = window.LocalGameServer._test;
    const blood = st.players.find(p => p.characterId === 'blood_abyss');
    const boss = st.players.find(p => p.isBoss);
    // 找突刺路径：沿某方向 dist1 放能量、dist2 为落点
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    let plan = null;
    for (const [dx, dy] of dirs) {
      const p1 = { x: blood.position.x + dx, y: blood.position.y + dy };
      const p2 = { x: blood.position.x + dx * 2, y: blood.position.y + dy * 2 };
      const c1 = st.board[p1.y] && st.board[p1.y][p1.x];
      const c2 = st.board[p2.y] && st.board[p2.y][p2.x];
      if (!c1 || !c2 || !c1.passable || !c2.passable) continue;
      const occupied = st.players.some(p => p.alive && (p.position.x === p1.x && p.position.y === p1.y || p.position.x === p2.x && p.position.y === p2.y));
      if (occupied) continue;
      plan = { p1, p2 }; break;
    }
    if (!plan) return { fatal: 'no path found' };
    // 展开领域并放置法则能量
    st.domain = { ownerId: boss.id, turnsLeft: 5 };
    st.bossType = 'dragon';
    st.summons = (st.summons || []).filter(s => s.type !== 'law_energy');
    const e1 = { id: 'le_ba', ownerId: boss.id, type: 'law_energy', name: '法则能量', position: plan.p1, hp: 30, maxHp: 30, attack: 0 };
    st.summons.push(e1);
    // 让 blood 行动：充能1（5段×8=40 > 30 可击杀）、清CD、轮到它
    st.currentPlayerIndex = st.players.findIndex(p => p.id === blood.id);
    blood.skillCooldowns = blood.skillCooldowns || {};
    blood.skillCooldowns['blood_assault'] = 0;
    blood.bloodAssaultCharges = 1;
    blood.hp = Math.min(blood.maxHp, blood.hp);
    boss.hp = 300;
    const bossBefore = boss.hp;
    let err = null;
    try {
      T.handleUseSkill(r, blood, { skillId: 'blood_assault', targetX: plan.p2.x, targetY: plan.p2.y });
    } catch (e) { err = String(e).slice(0, 200); }
    const eAfter = st.summons.find(s => s.id === 'le_ba');
    return {
      err,
      energyGone: !eAfter || eAfter.hp <= 0,
      bossDelta: bossBefore - boss.hp,
      moved: blood.position.x === plan.p2.x && blood.position.y === plan.p2.y,
      logTail: st.log.slice(-2)
    };
  });
  report('A1 血袭突刺命中法则能量无异常', !!baResult && !baResult.err && !baResult.fatal, JSON.stringify(baResult && (baResult.err || baResult.fatal || '')));
  report('A2 法则能量被突刺消灭', !!baResult && baResult.energyGone === true);
  report('A3 击杀能量触发反噬 BOSS-50', !!baResult && baResult.bossDelta === 50, 'delta=' + (baResult && baResult.bossDelta));
  report('A4 突刺位移到目标点', !!baResult && baResult.moved === true);
  report('A5 全程无 pageerror', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | '));

  // ============================================================
  // D. 规则页新机制描述
  // ============================================================
  await page.evaluate(() => { const s = document.getElementById('splash-screen'); if (s) s.style.display = 'none'; window.showRules(); });
  await page.waitForTimeout(400);
  const rules = await page.evaluate(() => {
    const scr = document.getElementById('rules-screen');
    const txt = scr ? scr.innerText : '';
    return {
      newMech: txt.indexOf('消灭全部法则能量后即可直接对龙造成伤害') !== -1,
      hasLawInv: txt.indexOf('只要场上有法则能量，执行之龙完全无敌') !== -1,
      has50: txt.indexOf('50') !== -1
    };
  });
  report('D1 规则页：能量存在→完全无敌', rules.hasLawInv, JSON.stringify(rules));
  report('D2 规则页：消灭全部能量后可直接伤害', rules.newMech);

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.n));
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
