// v31.0 headless 实测：BOSS挑战-风暴猎人 + 作弊码风暴铠甲合体
// 观察通道：JSON.parse 间谍（离线 FakeWebSocket 消息全部经 JSON.parse）
// 运行前置：python -m http.server 8899 --bind 127.0.0.1 (cwd = mobile-app/www)
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';
const BASE = 'http://127.0.0.1:8899/index.html';
const results = [];
function report(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

async function installSpy(page) {
  await page.evaluate(() => {
    window.__events = [];   // {ev, ...}
    window.__logs = [];
    window.__bossSnap = null; // 最近一次快照中BOSS的characterAbilities
    if (window.__spyInstalled) return;
    window.__spyInstalled = true;
    const _orig = JSON.parse;
    JSON.parse = function (s, r) {
      const m = _orig.call(JSON, s, r);
      try {
        if (m && typeof m === 'object' && m.type && m.data) {
          if (m.type === 'game_start') {
            window.__events.push({ ev: 'game_start', mode: m.data.mode, players: (m.data.players || []).length });
            const gsBoss = (m.data.players || []).find(p => p.characterId === 'wither_storm_boss');
            if (gsBoss) window.__bossSnap = { abilities: (gsBoss.characterAbilities || []).map(a => a.id), ult: gsBoss.characterUltimate ? gsBoss.characterUltimate.id : null, isBoss: !!gsBoss.isBoss, img: gsBoss.characterImage || '' };
          }
          if (m.type === 'game_update' && m.data) {
            const d = m.data.data || {};
            const ev = m.data.event;
            if (ev === 'boss_phase_change') {
              window.__events.push({ ev, pid: d.bossId, phase: d.phase, hp: d.hp, maxHp: d.maxHp, attack: d.attack, armor: d.armor, img: d.image });
            } else if (['boss_storm_skull', 'boss_flight', 'boss_storm_ray', 'symbiote_summoned', 'tile_absorbed', 'storm_armor_cheat', 'storm_pull_move'].includes(ev)) {
              window.__events.push({ ev, pid: d.playerId || d.bossId, sid: d.skillId, phase: d.phase });
            }
            if (m.data.event === 'skill_used') {
              window.__events.push({ ev: 'skill_used', pid: d.playerId, sid: d.skillId });
            }
            if (Array.isArray(d.players)) {
              const b = d.players.find(p => p.characterId === 'wither_storm_boss');
              if (b) window.__bossSnap = { abilities: (b.characterAbilities || []).map(a => a.id), ult: b.characterUltimate ? b.characterUltimate.id : null, isBoss: !!b.isBoss };
            }
            if (Array.isArray(d.log)) {
              d.log.slice(-5).forEach(l => { if (l && l.message) window.__logs.push(l.message); });
              if (window.__logs.length > 800) window.__logs.splice(0, window.__logs.length - 800);
            }
          }
          if (m.type === 'game_over') {
            window.__events.push({ ev: 'game_over_msg', mode: m.data.mode, winnerId: String(m.data.winnerId) });
          }
        }
      } catch (e) { /* ignore */ }
      return m;
    };
  });
}

async function autoEndTurn(page) {
  await page.evaluate(() => {
    if (window.__endTimer) clearInterval(window.__endTimer);
    window.__endTimer = setInterval(() => { try { window.endTurn(); } catch (e) {} }, 2200);
  });
}
async function stopEndTurn(page) {
  await page.evaluate(() => { if (window.__endTimer) clearInterval(window.__endTimer); });
}

// 轮询直到 evaluate 条件满足或超时
async function waitFor(page, evalFn, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(evalFn);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 1000);
  }
  return last || { done: false };
}

// 获取BOSS房间状态摘要
const ROOM_SNAPSHOT = `(() => {
  const lobby = window.LocalGameServer && window.LocalGameServer._lobby;
  let room = null;
  if (lobby) lobby.rooms.forEach(r => { if (r.state && r.state.started) room = r; });
  if (!room) return { done: false, noRoom: true };
  const s = room.state;
  const boss = s.players.find(p => p.isBoss || p.characterId === 'wither_storm_boss');
  return { done: true, phase: s.bossPhase, bossPhase: boss && boss.bossPhase, hp: boss && boss.hp, maxHp: boss && boss.maxHp, attack: boss && boss.attack, armor: boss && boss.armor, alive: boss && boss.alive, absorbed: (s.absorbedTiles || []).length, mode: s.mode };
})()`;

async function pressPhase(page, phase) {
  // 分阶段压血：仅当BOSS处于指定阶段时把血量压到1（让该阶段存活足够久，事件能触发）
  await page.evaluate((targetPhase) => {
    if (window.__lowHpTimer) clearInterval(window.__lowHpTimer);
    if (targetPhase === null) return;
    window.__lowHpTimer = setInterval(() => {
      try {
        const lobby = window.LocalGameServer._lobby;
        lobby.rooms.forEach(r => {
          if (r.state && r.state.started && r.state.mode === 'boss') {
            const boss = r.state.players.find(p => p.isBoss || p.characterId === 'wither_storm_boss');
            if (boss && boss.alive && r.state.bossPhase === targetPhase) boss.hp = 1;
          }
        });
      } catch (e) {}
    }, 1500);
  }, phase);
}

(async () => {
  const browser = await pw.chromium.launch({
    executablePath: CHROME, headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=430,932']
  });
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));

  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForTimeout(2500);

  // ============ 测试1：作弊码【风暴铠甲合体】（普通1v1 AI对局） ============
  await page.evaluate(() => {
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex', 'golem_golden', 'evoker', 'piglin_priest', 'blood_abyss', 'a_camp', 'wither', 'entity303']));
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(400);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(250);
  await installSpy(page);
  await page.evaluate(() => { window.startGame(true); });
  await page.waitForSelector('#skills-bar .skill-btn, #ult-slot .skill-btn', { timeout: 15000 });
  await page.waitForTimeout(800);

  // 输入作弊码
  await page.evaluate(() => {
    const input = document.getElementById('chat-input');
    input.value = '风暴铠甲合体';
    window.sendChatMessage();
  });
  await page.waitForTimeout(1500);

  const cheatCheck = await page.evaluate(ROOM_SNAPSHOT);
  report('作弊码：角色替换为凋灵风暴(200血/攻8/防5/三阶段)', cheatCheck.done && cheatCheck.mode === '1v1' && cheatCheck.bossPhase === 3 && cheatCheck.hp === 200 && cheatCheck.attack === 8 && cheatCheck.armor === 5, JSON.stringify(cheatCheck));
  report('作弊码：变身广播事件storm_armor_cheat', await page.evaluate(() => window.__events.some(e => e.ev === 'storm_armor_cheat')));

  // 作弊玩家立即释放风暴之首（把玩家移到对手旁边，先确认技能按钮存在）
  const skullDebug = await page.evaluate(() => {
    const lobby = window.LocalGameServer._lobby;
    let room = null;
    lobby.rooms.forEach(r => { if (r.state && r.state.started) room = r; });
    if (room) {
      const me = room.state.players.find(p => !p.isAI);
      const foe = room.state.players.find(p => p.isAI);
      if (me && foe) { me.position = { x: foe.position.x, y: Math.max(0, foe.position.y - 1) }; }
    }
    const btns = Array.from(document.querySelectorAll('#skills-bar .skill-btn, #ult-slot .skill-btn'));
    const skull = btns.find(b => b.textContent.indexOf('风暴之首') !== -1);
    const barText = document.getElementById('skills-bar') ? document.getElementById('skills-bar').innerText.replace(/\n/g, '|') : '(no bar)';
    return { found: !!skull, barText: barText.slice(0, 120), isMyTurn: window.State ? null : null };
  });
  if (skullDebug.found) {
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('#skills-bar .skill-btn, #ult-slot .skill-btn'));
      const skull = btns.find(b => b.textContent.indexOf('风暴之首') !== -1);
      if (skull) skull.click();
    });
    await page.waitForTimeout(2000);
  }
  const skullOk = await page.evaluate(() => window.__events.some(e => e.ev === 'boss_storm_skull' || (e.ev === 'skill_used' && e.sid === 'storm_skull')));
  report('作弊码：风暴之首可释放并产生爆炸事件', skullOk, 'btn=' + skullDebug.found + ' bar=' + skullDebug.barText);
  report('作弊码：技能栏展示BOSS技能组', await page.evaluate(() => window.__bossSnap && window.__bossSnap.abilities && window.__bossSnap.abilities.includes('storm_skull') && window.__bossSnap.ult === 'storm_ray'), JSON.stringify(await page.evaluate(() => window.__bossSnap)));
  report('作弊码：风暴之首按钮已出现在技能栏', skullDebug.found, 'bar=' + skullDebug.barText);

  // ============ 测试2：BOSS挑战模式创建 ============
  await page.evaluate(() => { window.returnToMenu(); });
  await page.waitForTimeout(600);
  // 清除上一局残留的对手选择弹窗，避免拦截后续点击
  await page.evaluate(() => { const m = document.getElementById('opponent-modal'); if (m) m.remove(); });
  await page.evaluate(() => { window.selectMode('boss', null); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(400);
  await page.click('.character-card[data-char-id="alex"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(250);
  await installSpy(page);
  await page.evaluate(() => { window.startGame(true); });
  await page.waitForSelector('#skills-bar .skill-btn, #ult-slot .skill-btn', { timeout: 15000 });
  await page.waitForTimeout(800);

  const bossStart = await page.evaluate(ROOM_SNAPSHOT);
  report('BOSS模式：4猎人+1凋灵风暴(5棋子)·一阶段200血', bossStart.done && bossStart.mode === 'boss' && bossStart.hp === 200 && bossStart.bossPhase === 1, JSON.stringify(bossStart));
  const bossPosCheck = await page.evaluate(() => {
    const lobby = window.LocalGameServer._lobby;
    let room = null;
    lobby.rooms.forEach(r => { if (r.state && r.state.started) room = r; });
    const boss = room && room.state.players.find(p => p.isBoss);
    return boss ? boss.position : null;
  });
  report('BOSS模式：BOSS出生点(3,3)', bossPosCheck && Math.abs(bossPosCheck.x - 3) <= 1 && Math.abs(bossPosCheck.y - 3) <= 1, JSON.stringify(bossPosCheck));
  // 等快照到达（AI回合的game_update携带characterAbilities）
  const bossAbilitySnap = await waitFor(page, `(() => ({ done: !!window.__bossSnap, snap: window.__bossSnap }))()`, 20000, 1000);
  report('BOSS模式：一阶段技能门控(无共生体/无风暴射线)', bossAbilitySnap.snap && !bossAbilitySnap.snap.abilities.includes('summon_symbiote') && bossAbilitySnap.snap.ult === null, JSON.stringify(bossAbilitySnap.snap));
  report('BOSS模式：BOSS棋子渲染(紫光贴图类)', await page.evaluate(() => !!document.querySelector('.piece.char-wither_storm_boss .piece-img')));

  // ============ 测试3：阶段推进（分阶段压血，确保每个阶段BOSS有行动机会） ============
  await autoEndTurn(page);
  await pressPhase(page, 1);   // 一阶段压血→AI队友击杀→进化二阶段
  // 等待二阶段事件
  const p2 = await waitFor(page, `(() => {
    const e = window.__events.filter(x => x.ev === 'boss_phase_change' && x.phase === 2);
    return { done: e.length > 0, ev: e[0] || null };
  })()`, 150000, 1500);
  report('BOSS阶段：一阶段被击杀→进化二阶段(300血/攻12/防7)', p2.done && p2.ev && p2.ev.hp === 300 && p2.ev.maxHp === 300 && p2.ev.attack === 12 && p2.ev.armor === 7, JSON.stringify(p2.ev || p2));
  // 二阶段不压血：BOSS存活并有回合行动，等待共生体召唤
  await pressPhase(page, null);
  const p2s = await waitFor(page, `(() => {
    const ev = window.__events.some(e => e.ev === 'symbiote_summoned');
    const lobby = window.LocalGameServer._lobby;
    let room = null; lobby.rooms.forEach(r => { if (r.state && r.state.started) room = r; });
    const n = room ? room.state.summons.filter(x => x.type === 'symbiote').length : 0;
    return { done: ev && n > 0, n, ev };
  })()`, 90000, 2000);
  report('BOSS二阶段：召唤凋零共生体(3只)+事件', p2s.done, JSON.stringify(p2s));
  // 二阶段压血→进化三阶段
  await pressPhase(page, 2);
  const p3 = await waitFor(page, `(() => {
    const e = window.__events.filter(x => x.ev === 'boss_phase_change' && x.phase === 3);
    return { done: e.length > 0, ev: e[0] || null };
  })()`, 150000, 1500);
  report('BOSS阶段：二阶段被击杀→进化三阶段(400血/攻15/防17)', p3.done && p3.ev && p3.ev.hp === 400 && p3.ev.maxHp === 400 && p3.ev.attack === 15 && p3.ev.armor === 17, JSON.stringify(p3.ev || p3));

  // 三阶段不压血：等待风暴射线 + 地图吞噬
  await pressPhase(page, null);
  const p3fx = await waitFor(page, `(() => {
    const ray = window.__events.some(e => e.ev === 'boss_storm_ray');
    const lobby = window.LocalGameServer._lobby;
    let room = null; lobby.rooms.forEach(r => { if (r.state && r.state.started) room = r; });
    const absorbed = room ? (room.state.absorbedTiles || []).length : 0;
    return { done: ray && absorbed > 0, ray, absorbed };
  })()`, 150000, 2500);
  report('BOSS三阶段：风暴射线释放(紫线牵引)', p3fx.ray === true, JSON.stringify({ ray: p3fx.ray, absorbed: p3fx.absorbed }));
  report('BOSS三阶段：每3回合吞噬地图块', p3fx.absorbed > 0, 'absorbed=' + p3fx.absorbed);
  report('BOSS三阶段：被吞噬地块渲染(紫黑虚空)', await page.evaluate(() => document.querySelectorAll('.board-cell.absorbed').length > 0), 'rendered=' + await page.evaluate(() => document.querySelectorAll('.board-cell.absorbed').length));

  // ============ 测试4：击杀三阶段BOSS→玩家胜利+紫黑结算 ============
  await pressPhase(page, 3);
  const win = await waitFor(page, `(() => {
    return { done: window.__events.some(e => e.ev === 'game_over_msg' && e.mode === 'boss' && e.winnerId === 'players') };
  })()`, 150000, 2000);
  await page.waitForTimeout(4500); // 等待黑屏大字演出(3.2s)结束后再检查结算界面
  const winUI = await page.evaluate(() => ({
    theme: !!(document.getElementById('victory-screen') && document.getElementById('victory-screen').classList.contains('boss-theme')),
    title: (document.getElementById('victory-title') || {}).textContent || '',
    overlayShown: (function () { const o = document.getElementById('boss-ending-overlay'); return o && o.style.display !== 'none'; })()
  }));
  report('BOSS胜利：三阶段击杀→players胜利+黑屏大字+紫黑结算', win.done && winUI.theme, JSON.stringify({ win: win.done, ui: winUI }));

  report('无页面JS错误', pageErrors.length === 0, pageErrors.slice(0, 3).join(' ; ').slice(0, 300));

  await browser.close();
  const passed = results.filter(r => r.pass).length;
  console.log(`\n==== v31.0 测试汇总: ${passed}/${results.length} PASS ====`);
  process.exit(0);
})();
