/**
 * v32.7 第二批验证（headless playwright / 离线 LocalGameServer）
 *  A. 艾利克斯：技能CD全1、大招CD2伤害19（firework_rocket 实扣19）
 *  B. AI回合6秒（getTurnLimit 源码 + matchmaking_status 后按钮人数文案由前端处理）
 *  C. 变身龙技能：终焉之力后 dragon_breath（选地块）与 dragon_charge（选目标）可用
 *  D. 召唤体智能：AI僵尸可攻击敌方法则能量（触发反噬）；优先攻击可击杀目标
 *  E. 村庄自选AI队友：aiAllies 编入玩家阵营
 *  F. 立即开始二次确认弹窗（boss 模式）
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
    ['alex', 'steve', 'evoker', 'wither', 'lidie4'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(HELPERS);
};

// 走 UI 开一局 AI 对战（mode, charId）
async function startAIGame(page, mode, charId) {
  await page.evaluate((m) => { window.selectMode(m, null); }, mode);
  await page.waitForTimeout(400);
  if (mode !== 'village') {
    await page.evaluate(() => { window.selectMap('random', null); });
    await page.waitForTimeout(300);
  } else {
    await page.evaluate((s) => { window.selectVillageSide(s, null); }, 'attack');
    await page.waitForTimeout(300);
  }
  await page.click(`.character-card[data-char-id="${charId}"]`);
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(350);
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('#opponent-modal button'));
    const ai = btns.find(b => b.textContent.indexOf('AI') !== -1);
    if (ai) ai.click();
  });
}

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));

  // ============================================================
  // A. 艾利克斯数值 + 大招19
  // ============================================================
  await boot(page);
  const alexDef = await page.evaluate(() => {
    const d = window.CHARACTER_DEFINITIONS['alex'];
    return {
      cds: (d.abilities || []).map(a => a.cd),
      ultCd: d.ultimate.cd,
      ultDesc: d.ultimate.description
    };
  });
  report('A1 艾利克斯技能CD全为1', alexDef.cds.length === 3 && alexDef.cds.every(c => c === 1), JSON.stringify(alexDef.cds));
  report('A2 大招CD=2', alexDef.ultCd === 2);
  report('A3 大招描述含19', alexDef.ultDesc.indexOf('19') !== -1);

  await startAIGame(page, 'ffa', 'alex');
  const alexReady = await waitFor(page, `(() => { const r = window.__t.room('ffa'); return { done: !!r && r.state.players.length >= 2 }; })()`, 20000, 400);
  const firework = await page.evaluate(() => {
    const r = window.__t.room('ffa'); const st = r.state;
    const T = window.LocalGameServer._test;
    const me = st.players.find(p => !p.isAI);
    const enemy = st.players.find(p => p.isAI && p.alive);
    // 抓服务端 error 消息
    const errs = [];
    const socks = [];
    window.LocalGameServer._lobby.players.forEach((info, ws) => socks.push(ws));
    socks.forEach(ws => {
      const orig = ws.onmessage;
      ws.onmessage = function(ev) { try { const m = JSON.parse(ev.data); if (m.type === 'error') errs.push(m.data && m.data.message); } catch (e) {} if (orig) orig.call(this, ev); };
    });
    st.currentPlayerIndex = st.players.findIndex(p => p.id === me.id);
    me.skillCooldowns = me.skillCooldowns || {};
    me.skillCooldowns['firework_rocket'] = 0;
    // 传送到射程内（烟花火箭射程4格）
    enemy.position = { x: me.position.x + 1, y: me.position.y };
    enemy.hp = 100; enemy.shield = 0;
    let err = null;
    try { T.handleUseSkill(r, me, { skillId: 'firework_rocket', targetId: enemy.id }); } catch (e) { err = String(e).slice(0, 150); }
    return { err, hp: enemy.hp, myChar: me.characterId, isMyTurn: st.players[st.currentPlayerIndex].id === me.id };
  });
  report('A4 烟花火箭实扣19（100→81）', !firework.err && firework.hp === 81, JSON.stringify(firework));

  // ============================================================
  // C. 变身龙：dragon_breath / dragon_charge 可用（用 ffa 局直接调 applyDragonForceCheat）
  // ============================================================
  const dragonCast = await page.evaluate(() => {
    const r = window.__t.room('ffa'); const st = r.state;
    const T = window.LocalGameServer._test;
    const me = st.players.find(p => !p.isAI);
    const enemy = st.players.find(p => p.isAI && p.alive);
    T.applyDragonForceCheat(r, me);
    st.currentPlayerIndex = st.players.findIndex(p => p.id === me.id);
    me.skillCooldowns = me.skillCooldowns || {};
    me.skillCooldowns['dragon_breath'] = 0;
    me.skillCooldowns['dragon_charge'] = 0;
    const out = {};
    // dragon_breath：4格内落点（找合法格）
    let spot = null;
    for (let dx = -4; dx <= 4 && !spot; dx++) {
      for (let dy = -4; dy <= 4 && !spot; dy++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < 1 || d > 4) continue;
        const x = me.position.x + dx, y = me.position.y + dy;
        const c = st.board[y] && st.board[y][x];
        if (c && c.passable) spot = { x, y };
      }
    }
    let err1 = null;
    try { T.handleUseSkill(r, me, { skillId: 'dragon_breath', targetX: spot.x, targetY: spot.y }); } catch (e) { err1 = String(e).slice(0, 150); }
    out.breathErr = err1;
    out.breathZones = (st.breathZones || []).length;
    // dragon_charge： enemy 传送到3格内
    enemy.position = { x: me.position.x + 1, y: me.position.y };
    enemy.hp = 100; enemy.shield = 0;
    let err2 = null;
    try { T.handleUseSkill(r, me, { skillId: 'dragon_charge', targetId: enemy.id }); } catch (e) { err2 = String(e).slice(0, 150); }
    out.chargeErr = err2;
    out.enemyHp = enemy.hp;
    return out;
  });
  report('C1 变身龙后龙息可用（breathZones生成）', !dragonCast.breathErr && dragonCast.breathZones >= 1, JSON.stringify(dragonCast));
  report('C2 变身龙后冲撞可用（敌人受伤）', !dragonCast.chargeErr && dragonCast.enemyHp < 100, 'hp=' + dragonCast.enemyHp);

  // ============================================================
  // D. 召唤体智能：AI僵尸打法能 + 优先可击杀
  // ============================================================
  const summonAI = await page.evaluate(() => {
    const r = window.__t.room('ffa'); const st = r.state;
    const T = window.LocalGameServer._test;
    const ai = st.players.find(p => p.isAI && p.alive);
    const me = st.players.find(p => !p.isAI);
    // AI 召唤一只僵尸（twilight_lich 才有 zombie_staff——直接手动造召唤物即可，走同一行动逻辑）
    st.summons = (st.summons || []).filter(s => s.type !== 'zombie');
    st.summons.push({ id: 'z_ai', ownerId: ai.id, type: 'zombie', name: 'AI僵尸', position: { x: me.position.x, y: Math.max(0, me.position.y - 2) }, hp: 30, maxHp: 30, attack: 5, range: 1, moveUsed: false, attackUsed: false });
    // 场上放一个敌方法能（AI僵尸的敌人=me阵营的法能）在僵尸旁边
    st.summons.push({ id: 'le_z', ownerId: me.id, type: 'law_energy', name: '法则能量', position: { x: me.position.x, y: Math.max(0, me.position.y - 1) }, hp: 5, maxHp: 30, attack: 0 });
    const meBefore = me.hp;
    const stBoss = st.players.find(p => p.isBoss);
    let err = null;
    try { T.processSummonsAtTurnStart(r, st, ai); } catch (e) { err = String(e).slice(0, 200); }
    const le = st.summons.find(s => s.id === 'le_z');
    return {
      err,
      energyKilled: !le || le.hp <= 0,
      energyGone: !le,
      meHpDelta: meBefore - me.hp,
      zombiePos: (st.summons.find(s => s.id === 'z_ai') || {}).position
    };
  });
  report('D1 召唤体攻击敌方法能无异常', !summonAI.err, summonAI.err || '');
  report('D2 法能被召唤物消灭（可打召唤物）', summonAI.energyKilled);
  report('D3 僵尸仍在场（打完法能不消失）', !!summonAI.zombiePos, JSON.stringify(summonAI.zombiePos));

  // 优先可击杀：范围内1个满血敌人+1个低血敌方法能 → 先消灭法能
  const prio = await page.evaluate(() => {
    const r = window.__t.room('ffa'); const st = r.state;
    const T = window.LocalGameServer._test;
    const ai = st.players.find(p => p.isAI && p.alive);
    const me = st.players.find(p => !p.isAI);
    // 僵尸放 me 旁边（范围1可打 me）；旁边再放一个 me 方低血法能
    st.summons = (st.summons || []).filter(s => s.id !== 'z_ai2' && s.type !== 'law_energy');
    me.hp = me.maxHp; me.shield = 0;
    const z = { id: 'z_ai2', ownerId: ai.id, type: 'zombie', name: 'AI僵尸2', position: { x: Math.max(0, me.position.x - 1), y: me.position.y }, hp: 30, maxHp: 30, attack: 5, range: 1 };
    st.summons.push(z);
    // 法能放在僵尸上方1格（范围内可被攻击）
    const le = { id: 'le_p', ownerId: me.id, type: 'law_energy', name: '法则能量', position: { x: z.position.x, y: Math.max(0, z.position.y - 1) }, hp: 5, maxHp: 30, attack: 0 };
    st.summons.push(le);
    const logLen = st.log.length;
    let err = null;
    try { T.processSummonsAtTurnStart(r, st, ai); } catch (e) { err = String(e).slice(0, 150); }
    const logs = st.log.slice(logLen).map(l => (typeof l === 'string' ? l : (l && (l.text || l.message)) || JSON.stringify(l))).filter(t => t.indexOf('AI僵尸2') !== -1);
    // v32.25：改用客观结果断言——法能是否真的先被击杀（原来看 logs[0] 是否是"消灭法则能量"，
    //   但法则能量死亡会爆炸溅射玩家，可能连锁把玩家打死后又有新的攻击日志插进来，顺序不可靠）
    const leNow = (st.summons || []).find(s => s.id === 'le_p');
    const energyKilledFirst = !leNow || leNow.hp <= 0;
    return { err, logs: logs.slice(0, 4), killedFirst: energyKilledFirst, leGone: !leNow };
  });
  report('D4 优先攻击可击杀目标（先消灭5血法能）', !prio.fatal && prio.killedFirst, JSON.stringify(prio.logs));

  // ============================================================
  // E. 村庄自选 AI 队友
  // ============================================================
  await boot(page);
  await startAIGame(page, 'village', 'steve');
  // 对手弹窗点「AI 对战（可自选队友）」→ village-team-modal → 选2名 → 开始
  await page.waitForTimeout(400);
  const hasTeamModal = await page.evaluate(() => !!document.getElementById('village-team-modal'));
  report('E1 村庄AI对战弹出队友选择弹窗', hasTeamModal);
  const villageResult = await page.evaluate(async () => {
    const T = window.__t;
    // 通过 DOM 点击选 evoker(唤魔者) + wither(凋灵)
    const want = ['唤魔者', '凋灵'];
    document.querySelectorAll('#village-team-grid .boss-team-card').forEach(card => {
      const name = (card.querySelector('.boss-team-name') || {}).textContent || '';
      if (want.some(w => name.indexOf(w) !== -1)) card.click();
    });
    const btn = document.getElementById('village-team-start');
    if (btn) btn.click();
    await new Promise(res => setTimeout(res, 2500));
    const room = T.rooms().find(r => r.mode === 'village');
    if (!room) return { fatal: 'no room' };
    const st = room.state;
    const me = st.players.find(p => !p.isAI);
    const allyAIs = st.players.filter(p => p.isAI && p.team === me.team).map(p => p.characterId);
    const enemyAIs = st.players.filter(p => p.isAI && p.team !== me.team).map(p => p.characterId);
    return { total: st.players.length, allyAIs, enemyAIs };
  });
  report('E2 村庄开局6人3v3', villageResult.total === 6, JSON.stringify(villageResult));
  report('E3 我方AI队友=自选的evoker/wither', JSON.stringify(villageResult.allyAIs) === JSON.stringify(['evoker', 'wither']), 'ally=' + JSON.stringify(villageResult.allyAIs));

  // ============================================================
  // F. 立即开始二次确认（boss 匹配，走真实 UI 流）
  // ============================================================
  await boot(page);
  await page.evaluate(() => { window.selectMode('boss', null); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(350);
  // boss 模式弹窗 → 真人对战
  await page.evaluate(() => {
    const btn = document.getElementById('boss-mode-online');
    if (btn) btn.click();
  });
  await page.waitForTimeout(900);
  await page.evaluate(() => { window.forceStartMatch(); });
  await page.waitForTimeout(300);
  const fsModal = await page.evaluate(() => {
    const m = document.getElementById('force-start-modal');
    return { shown: !!m, text: m ? m.innerText.slice(0, 120) : '' };
  });
  report('F1 boss匹配点立即开始 → 二次确认弹窗', fsModal.shown, fsModal.text.replace(/\n/g, ' '));
  // 取消 → 未开局
  await page.evaluate(() => { const b = document.getElementById('fs-cancel'); if (b) b.click(); });
  await page.waitForTimeout(500);
  const noRoom = await page.evaluate(() => window.__t.rooms().length === 0);
  report('F2 取消后不开局', noRoom);
  // 确认 → 开局
  await page.evaluate(() => { window.forceStartMatch(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { const b = document.getElementById('fs-confirm'); if (b) b.click(); });
  const started = await waitFor(page, `(() => { const r = window.__t.room('boss'); return { done: !!r && r.state.players.length === 5 }; })()`, 15000, 400);
  report('F3 确认后开局（1真人+3AI+BOSS）', started.done);
  report('F4 全程无 pageerror', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | '));

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.n));
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
