/**
 * v32.6 修复验证（headless playwright / 离线 LocalGameServer）
 *  A. 僵尸可被普攻指定：highlightAttackRange 白名单含 zombie/law_energy；敌方僵尸高亮 targetable、友方不高亮
 *  B. 多人结算：真人+AI 补齐队友时，单个真人阵亡不结算；唯一真人局阵亡立即结算
 *  C. 真人阵亡通知：boss 真人模式(含AI队友)真人阵亡收到 player_dead
 *  D. 终末之诗(end)联机：走 buildBossRoom（mode boss / bossType dragon / 5人参战）
 *  E. 性能：棋盘未变化时 game_update 不下发 board（减小快照体积）
 *  F. 阵亡观战按钮存在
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
    ['lidie4', 'twilight_lich', 'a_camp', 'entity303', 'evoker'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(HELPERS);
};

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.on('pageerror', e => console.log('PAGE_ERROR:', String(e).slice(0, 200)));

  // ============================================================
  // A. 僵尸可被普攻指定（源码 + UI）
  // ============================================================
  await boot(page);

  // 起一局 AI 四人乱斗：1真人+3AI
  await page.evaluate(() => { window.selectMode('ffa', null); });
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(350);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(350);
  // 对手弹窗 → AI 对战
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('#opponent-modal button'));
    const ai = btns.find(b => b.textContent.indexOf('AI') !== -1);
    if (ai) ai.click();
  });
  const ffaReady = await waitFor(page, `(() => { const r = window.__t.room('ffa'); return { done: !!r && r.state.players.length >= 2 }; })()`, 20000, 400);
  console.log('ffa ready:', ffaReady.done);

  // 注入：我身边一个敌方僵尸 + 一个我方僵尸
  const inj = await page.evaluate(() => {
    const r = window.__t.room('ffa'); const st = r.state;
    const me = st.players.find(p => !p.isAI);
    const enemy = st.players.find(p => p.isAI && p.alive);
    st.currentPlayerIndex = st.players.findIndex(p => p.id === me.id);
    st.actionUsed.attack = false;
    // 找我可通行相邻格
    const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
    let spot = null;
    for (const [dx,dy] of dirs) {
      const nx = me.position.x+dx, ny = me.position.y+dy;
      const c = st.board[ny] && st.board[ny][nx];
      if (c && c.passable) { spot = {x:nx,y:ny}; break; }
    }
    st.summons = st.summons || [];
    st.summons.push({ id:'z_enemy', ownerId: enemy.id, type:'zombie', name:'敌方僵尸', position:{...spot}, hp:50, maxHp:50, attack:5 });
    st.summons.push({ id:'z_ally', ownerId: me.id, type:'zombie', name:'我方僵尸', position:{...me.position}, hp:50, maxHp:50, attack:5 });
    st.actionUsed.attack = false;
    window.LocalGameServer._test.broadcastGameState(r, { event: 'test_inject' });
    return { meId: me.id, enemyId: enemy.id, spot };
  });
  console.log('inject:', JSON.stringify(inj));

  const domReady = await waitFor(page, `(() => ({ done: !!document.getElementById('summon-z_enemy') && !!document.getElementById('summon-z_ally') }))()`, 8000, 300);
  report('A0 召唤物渲染出敌方/我方僵尸两只', domReady.done);

  // 进入攻击模式
  await page.evaluate(() => {
    const st = window.__getState();
    st.game.currentPlayerId = st.game.myId;
    window.setActionMode('attack');
  });
  await page.waitForTimeout(400);

  const hl = await page.evaluate(() => {
    const e = document.getElementById('summon-z_enemy');
    const a = document.getElementById('summon-z_ally');
    return {
      enemyTargetable: !!(e && e.classList.contains('targetable')),
      allyTargetable: !!(a && a.classList.contains('targetable')),
      actionMode: window.__getState().actionMode
    };
  });
  report('A1 敌方僵尸在普攻模式下高亮为可攻击(targetable)', hl.enemyTargetable, JSON.stringify(hl));
  report('A2 我方僵尸在普攻模式下不可被攻击(无友伤)', !hl.allyTargetable, JSON.stringify(hl));

  // 点击敌方僵尸 → 应发出 attack 指令
  const clickResult = await page.evaluate(() => {
    const before = window.__getState().actionMode;
    const e = document.getElementById('summon-z_enemy');
    let sentAttack = null;
    const ws = window.__getState().ws;
    if (ws) { const orig = ws.send.bind(ws); ws.send = function(s){ try{ const m=JSON.parse(s); if(m.type==='game_action'&&m.data&&m.data.action==='attack') sentAttack=m.data; }catch(err){} return orig(s); }; }
    if (e) e.click();
    return { before, sentAttack };
  });
  await page.waitForTimeout(200);
  report('A3 点击敌方僵尸发出 attack 指令(targetId=僵尸)', !!clickResult.sentAttack && clickResult.sentAttack.targetId === 'z_enemy', JSON.stringify(clickResult));

  // 服务端：确认攻击僵尸生效（扣血）
  const atk = await page.evaluate(() => {
    const r = window.__t.room('ffa'); const st = r.state;
    const me = st.players.find(p => !p.isAI);
    const z = st.summons.find(s => s.id === 'z_enemy');
    if (!z) return { missing: true };
    z.hp = 50;
    st.actionUsed.attack = false;
    window.LocalGameServer._test.handleAttackSummon(r, me, z);
    return { hp: z.hp, actionUsed: st.actionUsed.attack };
  });
  report('A4 服务端普攻僵尸造成伤害并可消灭', !!atk.hp && atk.hp < 50, JSON.stringify(atk));

  // B1 唯一真人 AI 局（1真人+3AI 乱斗）：真人阵亡应立即结算（保持原有 AI 模式快速结束）
  const soloEnd = await page.evaluate(() => {
    const r = window.__t.room('ffa'); const st = r.state;
    const me = st.players.find(p => !p.isAI);
    st.players.forEach(p => { if (p.isAI) { p.hp = p.maxHp; p.alive = true; } });
    me.hp = 0;
    window.LocalGameServer._test.checkDeath(r, st, me, st.players.find(p => p.isAI && p.alive));
    return { gameOver: !!st._gameOver, winner: st.winner, humans: st.players.filter(p => !p.isAI).length };
  });
  report('B1 唯一真人AI局：真人阵亡立即结算', soloEnd.gameOver === true, JSON.stringify(soloEnd));

  // ============================================================
  // B/C/D. 联机：boss 真人+AI补齐阵亡通知 + end 路由
  // ============================================================
  await boot(page);
  await page.evaluate(() => {
    window.__socks = [window.__t.mkPlayer(), window.__t.mkPlayer()];
    window.__t.sendRaw(window.__socks[0], 'matchmaking', { mode: 'boss', character: 'steve', mapId: 'random' });
    window.__t.sendRaw(window.__socks[1], 'matchmaking', { mode: 'boss', character: 'alex', mapId: 'random' });
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => { window.__t.sendRaw(window.__socks[0], 'force_start', { mode: 'boss' }); });
  const bossReady = await waitFor(page, `(() => { const r = window.__t.room('boss'); return { done: !!r && r.state.players.length === 5 }; })()`, 15000, 400);
  report('B0 boss 真人(2)+AI补齐 → 5人参战', bossReady.done);

  const c1 = await page.evaluate(() => {
    const r = window.__t.room('boss'); const st = r.state;
    window.__recv = [];
    window.__socks.forEach(ws => { const orig = ws.onmessage; ws.onmessage = function(ev){ try{ const m=JSON.parse(ev.data); window.__recv.push(m.type); }catch(e){} if(orig) return orig.call(this, ev); }; });
    st.players.forEach(p => p.alive = true);
    const victim = st.players.find(p => !p.isAI);
    victim.hp = 0;
    window.LocalGameServer._test.checkDeath(r, st, victim, st.players.find(p => p.isAI));
    return { gameOver: !!st._gameOver, huntersAlive: st.players.filter(p => !p.isBoss && p.alive).length };
  });
  await page.waitForTimeout(350);
  const recvHasDead = await page.evaluate(() => (window.__recv || []).indexOf('player_dead') !== -1);
  report('C1 boss 真人阵亡(AI队友存活)：不结算', c1.gameOver === false && c1.huntersAlive >= 1, JSON.stringify(c1));
  report('C2 boss 真人阵亡：收到 player_dead 通知', recvHasDead);

  // D. end 模式联机 → boss 房间（dragon）
  await boot(page);
  await page.evaluate(() => {
    window.__socks = [window.__t.mkPlayer()];
    window.__t.sendRaw(window.__socks[0], 'matchmaking', { mode: 'end', character: 'steve', mapId: 'random' });
  });
  await page.waitForTimeout(600);
  await page.evaluate(() => { window.__t.sendRaw(window.__socks[0], 'force_start', { mode: 'end' }); });
  const endReady = await waitFor(page, `(() => { const r = window.__t.room('boss'); return { done: !!r && r.state.players.length === 5 }; })()`, 15000, 400);
  const endInfo = await page.evaluate(() => {
    const r = window.__t.room('boss');
    if (!r) return null;
    const boss = r.state.players.find(p => p.isBoss);
    return { mode: r.state.mode, bossType: r.state.bossType, total: r.state.players.length, bossChar: boss && boss.characterId, human: r.state.players.filter(p => !p.isAI).length };
  });
  report('D1 end 联机 → boss 房间(dragon) 5人参战', endReady.done && !!endInfo && endInfo.bossType === 'dragon' && endInfo.total === 5 && endInfo.human === 1, JSON.stringify(endInfo));
  report('D2 end 联机 BOSS 为执行之龙', !!endInfo && endInfo.bossChar === 'execution_dragon', JSON.stringify(endInfo));

  // ============================================================
  // E. 性能：棋盘未变化时不下发 board
  // ============================================================
  const perf = await page.evaluate(() => {
    const r = window.__t.room('boss');
    return new Promise(resolve => {
      const flags = [];
      const ws = window.__socks[0];
      const orig = ws.onmessage;
      ws.onmessage = function(ev){ try{ const m=JSON.parse(ev.data); if(m.type==='game_update') flags.push(Object.prototype.hasOwnProperty.call(m.data.data||{}, 'board')); }catch(e){} if(orig) return orig.call(this, ev); };
      window.LocalGameServer._test.broadcastGameState(r, { event: 'perf_x' });
      setTimeout(() => {
        window.LocalGameServer._test.broadcastGameState(r, { event: 'perf_y' });
        setTimeout(() => resolve(flags), 80);
      }, 80);
    });
  });
  report('E1 棋盘未变化时第二次广播省略 board 字段', Array.isArray(perf) && perf.indexOf(false) !== -1, JSON.stringify(perf));

  // ============================================================
  // F. 阵亡观战按钮
  // ============================================================
  const deadBtn = await page.evaluate(() => {
    const ov = document.getElementById('dead-overlay');
    return { exists: !!ov, spectate: !!ov && ov.innerHTML.indexOf('spectateAfterDeath') !== -1, fn: typeof window.spectateAfterDeath === 'function' };
  });
  report('F1 死亡覆盖层含观战按钮 + spectateAfterDeath', deadBtn.exists && deadBtn.spectate && deadBtn.fn, JSON.stringify(deadBtn));

  await browser.close();
  const pass = results.filter(r => r.ok).length;
  console.log('\nSUMMARY: ' + pass + '/' + results.length + ' PASS');
  if (pass !== results.length) {
    console.log('FAILED: ' + results.filter(r => !r.ok).map(r => r.name).join(' | '));
    process.exit(1);
  }
})().catch(e => { console.error('FATAL', e); process.exit(1); });
