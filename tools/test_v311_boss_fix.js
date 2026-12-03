/**
 * v31.1 BOSS挑战修复验证（headless playwright）· v2
 * 覆盖：
 *  1. 卡组：无生命之灵；信标>=5张；力量药水>=3张
 *  2. 玩家作弊变身凋灵风暴后【飞行】技能可用（选点+确认+位移）
 *  3. BOSS一阶段门控：技能1/飞行正常用，不召唤共生体、不放风暴射线
 *  4. 共生体可被普攻消灭，击杀后BOSS扣50血
 *  5. 聊天栏无作弊码提示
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

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok, detail: detail || '' });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const SPY = `(() => {
  if (window.__spyInstalled) return;
  window.__spyInstalled = true;
  window.__events = [];
  // 捕获客户端WebSocket实例（用于直发消息）
  const _WS = window.WebSocket;
  const _send = _WS.prototype.send;
  _WS.prototype.send = function (msg) { if (!window.__ws) window.__ws = this; return _send.call(this, msg); };
  // 挂JSON.parse抓事件
  const _orig = JSON.parse;
  JSON.parse = function (s, r) {
    const m = _orig.call(JSON, s, r);
    try {
      if (m && typeof m === 'object' && m.type === 'game_update' && m.data) {
        const d = m.data.data || {};
        const ev = m.data.event;
        if (['boss_storm_skull','boss_flight','boss_storm_ray','boss_phase_change','symbiote_summoned','symbiote_killed','tile_absorbed','storm_armor_cheat'].includes(ev)) {
          window.__events.push({ ev, pid: d.playerId || d.bossId, sid: d.skillId });
        }
      }
    } catch (e) {}
    return m;
  };
})();`;

// 只认BOSS房间的快照
const BOSS_SNAPSHOT = `(() => {
  const lobby = window.LocalGameServer && window.LocalGameServer._lobby;
  let room = null;
  if (lobby) lobby.rooms.forEach(r => { if (r.state && r.state.started && r.state.mode === 'boss' && !r.state._gameOver) room = r; });
  if (!room) return { done: false, mode: null };
  const s = room.state;
  const boss = s.players.find(p => p.isBoss || p.characterId === 'wither_storm_boss');
  return {
    done: true,
    mode: s.mode,
    bossPhase: s.bossPhase,
    bossAlive: boss ? boss.alive : null,
    symbiotes: (s.summons || []).filter(x => x.type === 'symbiote').length
  };
})()`;

async function waitFor(page, exprFn, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(exprFn);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 1200);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

async function startBossGame(page) {
  await page.goto('http://127.0.0.1:8899/index.html?v=20', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await page.evaluate(SPY);
  await page.evaluate(() => { window.selectMode('boss', null); });
  await page.waitForTimeout(600);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(400);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.startGame(true); });
  return waitFor(page, BOSS_SNAPSHOT, 25000, 800);
}

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.on('pageerror', e => console.log('PAGE_ERROR:', String(e).slice(0, 200)));

  // ============ 第一部分：1v1对局（卡组 + 作弊飞行） ============
  await page.goto('http://127.0.0.1:8899/index.html?v=20', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await page.evaluate(SPY);

  const ph = await page.evaluate(() => {
    const input = document.getElementById('chat-input');
    return input ? input.placeholder : null;
  });
  report('聊天栏：placeholder无作弊码提示', ph !== null && ph.indexOf('风暴铠甲合体') === -1, 'placeholder=' + ph);

  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(400);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.startGame(true); });
  await page.waitForTimeout(1500);

  const deckCheck = await page.evaluate(() => {
    const lobby = window.LocalGameServer._lobby;
    let room = null; lobby.rooms.forEach(r => { if (r.state && r.state.started) room = r; });
    if (!room) return null;
    const me = room.state.players.find(p => !p.isAI);
    const all = [...(me.deck || []), ...(me.hand || [])];
    const count = id => all.filter(c => c.id === id).length;
    return { total: all.length, lifeSpirit: count('life_spirit'), beacon: count('beacon'), strengthPotion: count('strength_potion') };
  });
  report('卡组：不含生命之灵', deckCheck && deckCheck.lifeSpirit === 0, JSON.stringify(deckCheck));
  report('卡组：信标>=5张', deckCheck && deckCheck.beacon >= 5, 'beacon=' + (deckCheck ? deckCheck.beacon : '?'));
  report('卡组：力量药水>=3张', deckCheck && deckCheck.strengthPotion >= 3, 'strength_potion=' + (deckCheck ? deckCheck.strengthPotion : '?'));

  // 作弊变身
  await page.evaluate(() => {
    const input = document.getElementById('chat-input');
    input.value = '风暴铠甲合体';
    window.sendChatMessage();
  });
  await page.waitForTimeout(1200);
  const cheatEv = await page.evaluate(() => window.__events.some(e => e.ev === 'storm_armor_cheat'));
  report('作弊码：变身事件广播', cheatEv);

  // 等到我的回合后使用飞行
  const myTurn = await page.evaluate(() => {
    const lobby = window.LocalGameServer._lobby;
    let room = null; lobby.rooms.forEach(r => { if (r.state && r.state.started) room = r; });
    const s = room.state;
    const me = s.players.find(p => !p.isAI);
    s.currentPlayerIndex = s.players.indexOf(me);
    s.actionUsed = { move: false, attack: false, card: false, charge: false };
    return true;
  });
  await page.waitForTimeout(600);
  const flyResult = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('#skills-bar .skill-btn, #ult-slot .skill-btn'));
    const fly = btns.find(b => b.textContent.indexOf('飞行') !== -1 && !b.disabled && !b.classList.contains('disabled'));
    if (!fly) return { ok: false, reason: 'btn-not-found', btns: btns.map(b => b.textContent.slice(0, 12)) };
    fly.click();
    return { ok: true };
  });
  await page.waitForTimeout(400);
  const cellClicked = await page.evaluate(() => {
    const lobby = window.LocalGameServer._lobby;
    let room = null; lobby.rooms.forEach(r => { if (r.state && r.state.started) room = r; });
    const me = room.state.players.find(p => !p.isAI);
    let tx = me.position.x - 2, ty = me.position.y;
    if (tx < 0) tx = me.position.x + 2;
    const cell = document.querySelector(`.board-cell[data-x="${tx}"][data-y="${ty}"]`);
    if (!cell) return { ok: false };
    cell.click();
    return { ok: true, tx, ty };
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => { if (window.confirmSkill) window.confirmSkill(); });
  await page.waitForTimeout(1500);
  const flyCheck = await page.evaluate((want) => {
    const lobby = window.LocalGameServer._lobby;
    let room = null; lobby.rooms.forEach(r => { if (r.state && r.state.started) room = r; });
    const me = room.state.players.find(p => !p.isAI);
    const ev = window.__events.some(e => e.ev === 'boss_flight');
    return { ev, pos: me.position, want };
  }, cellClicked.ok ? { x: cellClicked.tx, y: cellClicked.ty } : { x: -1, y: -1 });
  report('玩家凋灵风暴：飞行按钮存在且可点击', flyResult.ok, JSON.stringify(flyResult).slice(0, 200));
  report('玩家凋灵风暴：飞行位移成功(boss_flight事件+位置变化)', flyCheck.ev && cellClicked.ok && flyCheck.pos.x === flyCheck.want.x && flyCheck.pos.y === flyCheck.want.y, JSON.stringify(flyCheck));

  // ============ 第二部分：全新页面进入BOSS模式 ============
  const g3 = await startBossGame(page);
  report('BOSS模式创建(一阶段)', g3.done && g3.mode === 'boss' && g3.bossPhase === 1, JSON.stringify({ mode: g3.mode, phase: g3.bossPhase }));

  // 自动结束我的回合，让BOSS多行动几轮（验证一阶段门控）
  await page.evaluate(() => {
    if (window.__autoEnd) clearInterval(window.__autoEnd);
    window.__autoEnd = setInterval(() => { try { window.endTurn(); } catch (e) {} }, 2200);
  });

  const phase1Check = await waitFor(page, `(() => {
    const lobby = window.LocalGameServer._lobby;
    let room = null; lobby.rooms.forEach(r => { if (r.state && r.state.started && r.state.mode === 'boss') room = r; });
    if (!room) return { done: false };
    const s = room.state;
    const symb = (s.summons || []).filter(x => x.type === 'symbiote').length;
    const ray = window.__events.some(e => e.ev === 'boss_storm_ray');
    const skull = window.__events.some(e => e.ev === 'boss_storm_skull');
    const flight = window.__events.some(e => e.ev === 'boss_flight');
    return { done: (skull || flight), symb, ray, skull, flight, phase: s.bossPhase, turns: s.turn };
  })()`, 100000, 2500);
  await page.evaluate(() => { if (window.__autoEnd) { clearInterval(window.__autoEnd); window.__autoEnd = null; } });
  report('BOSS一阶段：技能1/飞行正常使用', !!(phase1Check.skull || phase1Check.flight), JSON.stringify(phase1Check));
  report('BOSS一阶段：未召唤共生体/未放射线(门控)', phase1Check.symb === 0 && !phase1Check.ray, 'symbiotes=' + phase1Check.symb + ' ray=' + phase1Check.ray + ' turns=' + phase1Check.turns);

  // ============ 测试4：共生体可被普攻消灭，BOSS扣50血 ============
  const setup = await page.evaluate(() => {
    const lobby = window.LocalGameServer._lobby;
    let room = null; lobby.rooms.forEach(r => { if (r.state && r.state.started && r.state.mode === 'boss') room = r; });
    const s = room.state;
    const boss = s.players.find(p => p.isBoss || p.characterId === 'wither_storm_boss');
    const me = s.players.find(p => !p.isAI);
    if (!boss || !me) return { ok: false };
    // 强制我的回合 + 行动可用
    s.currentPlayerIndex = s.players.indexOf(me);
    s.actionUsed = { move: false, attack: false, card: false, charge: false };
    // 放一个低血共生体到我旁边
    const sx = Math.max(0, me.position.x - 1), sy = me.position.y;
    const symb = {
      id: 'summon_test_symb', ownerId: boss.id, type: 'symbiote',
      name: '测试共生体', attack: 7, hp: 1, maxHp: 40,
      position: { x: sx, y: sy }, movesLeft: 0
    };
    s.summons.push(symb);
    return { ok: true, symbId: symb.id, bossHpBefore: boss.hp, dist: Math.abs(me.position.x - sx) + Math.abs(me.position.y - sy) };
  });
  report('测试环境：注入低血共生体到玩家旁', setup.ok, JSON.stringify(setup));

  // 通过本地FakeWebSocket直发普攻指令（ws实例 = lobby.players 的键）
  const atkResult = await page.evaluate((symbId) => {
    return new Promise((resolve) => {
      const lobby = window.LocalGameServer._lobby;
      let ws = null;
      lobby.players.forEach((info, w) => { if (!ws) ws = w; });
      if (!ws || ws.readyState !== 1) { resolve({ ok: false, reason: 'no-ws', players: lobby.players.size }); return; }
      ws.send(JSON.stringify({ type: 'game_action', data: { action: 'attack', targetId: symbId } }));
      setTimeout(() => {
        let room = null; lobby.rooms.forEach(r => { if (r.state && r.state.started && r.state.mode === 'boss') room = r; });
        const s = room.state;
        const boss = s.players.find(p => p.isBoss || p.characterId === 'wither_storm_boss');
        const symbGone = !(s.summons || []).some(x => x.id === symbId);
        resolve({ ok: true, symbGone, bossHp: boss.hp });
      }, 1200);
    });
  }, setup.symbId);
  const killCheck = await page.evaluate((before) => {
    const lobby = window.LocalGameServer._lobby;
    let room = null; lobby.rooms.forEach(r => { if (r.state && r.state.started && r.state.mode === 'boss') room = r; });
    const s = room.state;
    const boss = s.players.find(p => p.isBoss || p.characterId === 'wither_storm_boss');
    const symbGone = !(s.summons || []).some(x => x.id === 'summon_test_symb');
    return { symbGone, bossHp: boss.hp, diff: before - boss.hp, ev: window.__events.some(e => e.ev === 'symbiote_killed') };
  }, setup.bossHpBefore);
  report('共生体：普攻指令送达', atkResult.ok, JSON.stringify(atkResult));
  report('共生体：被消灭后BOSS扣50血+事件', killCheck.symbGone && killCheck.diff === 50 && killCheck.ev, JSON.stringify(killCheck));

  // ============ 汇总 ============
  await browser.close();
  const pass = results.filter(r => r.ok).length;
  console.log('\n===== 结果: ' + pass + '/' + results.length + ' =====');
  results.filter(r => !r.ok).forEach(r => console.log('FAIL: ' + r.name + ' | ' + r.detail));
  process.exit(0);
})().catch(e => { console.error('FATAL:', e); process.exit(1); });
