/**
 * v32.19 验证（headless playwright / 离线 LocalGameServer）
 *  A. 终极进化支持 1v1 / 2v2 / 4人乱斗（子模式选择 + 队伍/出生点/胜负判定）
 *  B. 装备（铁剑/钻石剑/铁套/钻套）每局只能购买一次；消耗品卡牌不限购
 *  S. 源码接入断言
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
const ROOT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www';

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const HELPERS = `
window.__t = {
  room(mode) { let f = null; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started && (!mode || r.state.mode === mode)) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  teams(room) { return room.state.players.map(p => ({ id: p.id, team: p.team, isAI: p.isAI, pos: p.position, char: p.characterId })); },
  sameTeam(room, a, b) { return window.LocalGameServer._test.isSameTeam(room.state, a, b); }
};
window.__events = []; window.__errors = [];
window.__clearSpy = function() { window.__events = []; window.__errors = []; };
window.__installSpy = function() {
  if (window.__spyInstalled) return;
  window.__spyInstalled = true;
  const _orig = JSON.parse;
  JSON.parse = function(s, r) {
    const m = _orig.call(JSON, s, r);
    try {
      if (m && typeof m === 'object') {
        if (m.type === 'game_update' && m.data) window.__events.push({ ev: m.data.event, d: m.data.data || m.data });
        else if (m.type === 'error') window.__errors.push(m.data && m.data.message);
      }
    } catch (e) {}
    return m;
  };
};
`;

async function waitFor(page, exprFn, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(exprFn);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 300);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

const boot = async (page) => {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['steve', 'alex', 'illusionist'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(HELPERS);
};

/** 开一局终极进化（subMode: '1v1'|'2v2'|'ffa'），走真实 UI 流程 */
async function makeEvolution(page, subMode) {
  await page.evaluate(() => { window.selectMode('evolution', null); });
  await page.waitForTimeout(400);
  const screenShown = await page.evaluate(() => {
    const s = document.getElementById('evolution-mode-select');
    return s ? getComputedStyle(s).display : null;
  });
  await page.evaluate((m) => { if (window.selectEvolutionMode) window.selectEvolutionMode(m, null); }, subMode);
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    ['evolution-shop-modal', 'opponent-modal'].forEach(id => { const el = document.getElementById(id); if (el) el.remove(); });
  });
  await page.waitForTimeout(150);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room('evolution');
    const n = (${subMode === '1v1' ? 2 : 4});
    return { done: !!r && r.state.evolutionMode === '${subMode}' && r.state.players.length === n && r.state.players.some(p => !p.isAI) };
  })()`, 25000, 400);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    const om = document.getElementById('opponent-modal'); if (om) om.remove();
    window.__installSpy(); window.__clearSpy();
  });
  return { ok: ready.done, screenShown };
}

(async () => {
  const lsrc = fs.readFileSync(ROOT + '/js/local-server.js', 'utf8');
  const gsrc = fs.readFileSync(ROOT + '/js/game.js', 'utf8');
  const isrc = fs.readFileSync(ROOT + '/index.html', 'utf8');

  // ============ S. 源码断言 ============
  report('S1 服务端：evoMode 读取 + 三布局出生点',
    lsrc.includes("const evoMode = isEvolution ? (room.evolutionMode || '1v1') : null;")
      && lsrc.includes("evoMode === '2v2'") && lsrc.includes("evoMode === 'ffa'"));

  report('S2 服务端：队伍分配(进化2v2:i<2?0:1) + state.evolutionMode',
    lsrc.includes("team: isVillage ? vTeam : (isEvolution ? (evoMode === '2v2' ? (i < 2 ? 0 : 1) : i)")
      && lsrc.includes("evolutionMode: isEvolution ? (room.evolutionMode || '1v1') : null,"));

  report('S3 服务端：createAIGame 读取 evolutionMode + aiCount',
    lsrc.includes("const evolutionMode = (mode === 'evolution') ? (data.evolutionMode || '1v1') : null;")
      && lsrc.includes("(mode === 'evolution' ? (evolutionMode === '1v1' ? 1 : 3) : 3)")
      && /(\r?\n)    evolutionMode,(\r?\n)/.test(lsrc));

  report('S4 服务端：isSameTeam 含进化2v2',
    lsrc.includes("|| (state.mode === 'evolution' && state.evolutionMode === '2v2')) return a.team !== undefined && a.team === b.team;"));

  report('S5 服务端：胜负判定含进化2v2（checkGameOver + handleGameOver）',
    (lsrc.match(/state\.mode === '2v2' \|\| \(state\.mode === 'evolution' && state\.evolutionMode === '2v2'\)/g) || []).length >= 2);

  report('S6 服务端：装备 once 标记 + 限购校验 + 记录已购',
    lsrc.includes("cost: 1, desc: '攻击力+3', once: true")
      && lsrc.includes("cost: 5, desc: '护甲+6，且每回合获得10护盾', once: true")
      && lsrc.includes('每局只能购买一次')
      && lsrc.includes('if (!player.evolutionBought.includes(data.itemId)) player.evolutionBought.push(data.itemId);'));

  report('S7 服务端：AI 购物 respect once + 快照含 evolutionBought(2处)',
    lsrc.includes("!owned.includes('diamond_armor')")
      && (lsrc.match(/evolutionBought: gp\.evolutionBought \|\| \[\],/g) || []).length === 2
      && lsrc.includes('evolutionBought: [],')
      && lsrc.includes('isSameTeam: isSameTeam'));

  report('S8 前端：子模式选择（State.evolutionMode / selectMode 路由 / selectEvolutionMode）',
    gsrc.includes("evolutionMode: '1v1', // v32.19")
      && gsrc.includes("showScreen('evolution-mode-select'); // v32.19")
      && gsrc.includes('window.selectEvolutionMode = function')
      && (gsrc.match(/evolutionMode: State\.selectedMode === 'evolution'/g) || []).length >= 2);

  report('S9 前端：队伍模式 feTeamMode + 商店限购 UI',
    gsrc.includes('function feTeamMode()')
      && gsrc.includes("return m === '2v2' || (m === 'evolution' && State.game.evolutionMode === '2v2');")
      && gsrc.includes("cost: 1, desc: '攻击力+3', once: true")
      && gsrc.includes('该装备每局只能购买一次')
      && gsrc.includes('evolutionMode: data.evolutionMode || null'));

  report('S10 index.html：对局规模选择屏 + 三个子模式入口',
    isrc.includes('id="evolution-mode-select"')
      && isrc.includes("selectEvolutionMode('2v2'")
      && isrc.includes("selectEvolutionMode('ffa'")
      && isrc.includes('data-evomode="1v1"'));

  // ============ 运行时 ============
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 430, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));

  await boot(page);

  // ---- R1: 1v1 子模式 ----
  const g1 = await makeEvolution(page, '1v1');
  if (!g1.ok) { report('R1 建局失败(1v1)', false); }
  else {
    const r1 = await page.evaluate(() => {
      const room = window.__t.room('evolution');
      return { n: room.state.players.length, evo: room.state.evolutionMode, teams: window.__t.teams(room) };
    });
    report('R1 终极进化1v1：2人 + 队伍[0,1] + evolutionMode=1v1 + 先选规模屏已出现',
      r1.n === 2 && r1.evo === '1v1' && r1.teams.map(t => t.team).sort().join(',') === '0,1' && g1.screenShown !== 'none',
      JSON.stringify({ n: r1.n, evo: r1.evo, teams: r1.teams.map(t => t.team), screen: g1.screenShown }));
  }

  // ---- R2: 2v2 子模式 ----
  const g2 = await makeEvolution(page, '2v2');
  if (!g2.ok) { report('R2 建局失败(2v2)', false); }
  else {
    const r2 = await page.evaluate(() => {
      const room = window.__t.room('evolution');
      const st = room.state;
      const human = window.__t.me(room);
      const ally = st.players[1], foe = st.players[2];
      return {
        n: st.players.length, evo: st.evolutionMode,
        teams: st.players.map(p => p.team),
        sameAlly: window.__t.sameTeam(room, human, ally),
        sameFoe: window.__t.sameTeam(room, human, foe),
        positions: st.players.map(p => p.position)
      };
    });
    report('R2 终极进化2v2：4人 + 队伍[0,0,1,1] + 队友同队/敌人异队',
      r2.n === 4 && r2.evo === '2v2' && r2.teams.join(',') === '0,0,1,1' && r2.sameAlly === true && r2.sameFoe === false,
      JSON.stringify({ n: r2.n, teams: r2.teams, ally: r2.sameAlly, foe: r2.sameFoe }));
    report('R2b 2v2 出生点布局 (0,7)(1,7)(7,0)(6,0)',
      JSON.stringify(r2.positions) === JSON.stringify([{ x: 0, y: 7 }, { x: 1, y: 7 }, { x: 7, y: 0 }, { x: 6, y: 0 }]),
      JSON.stringify(r2.positions));
  }

  // ---- R3: 4人乱斗 ----
  const g3 = await makeEvolution(page, 'ffa');
  if (!g3.ok) { report('R3 建局失败(ffa)', false); }
  else {
    const r3 = await page.evaluate(() => {
      const room = window.__t.room('evolution');
      const st = room.state;
      const teams = st.players.map(p => p.team);
      return { n: st.players.length, evo: st.evolutionMode, uniqueTeams: new Set(teams).size, teams, positions: st.players.map(p => p.position) };
    });
    report('R3 终极进化4人乱斗：4人 + 4个独立队伍(各自为战)',
      r3.n === 4 && r3.evo === 'ffa' && r3.uniqueTeams === 4,
      JSON.stringify({ n: r3.n, evo: r3.evo, unique: r3.uniqueTeams, teams: r3.teams }));
    report('R3b 乱斗出生点四角 (0,7)(7,0)(0,0)(7,7)',
      JSON.stringify(r3.positions) === JSON.stringify([{ x: 0, y: 7 }, { x: 7, y: 0 }, { x: 0, y: 0 }, { x: 7, y: 7 }]),
      JSON.stringify(r3.positions));
  }

  // ---- R4: 装备每局限购一次（当前局=ffa，4人）----
  const shopSetup = await page.evaluate(() => {
    const room = window.__t.room('evolution');
    const st = room.state;
    const me = window.__t.me(room);
    st.players.forEach(p => { p.gold = 0; });
    me.gold = 20;
    me.attack = 5; me.baseAttack = 5;
    me.evolutionBought = [];
    // 保证是玩家回合
    st.currentPlayerIndex = st.players.indexOf(me);
    me.alive = true;
    window.__clearSpy();
    // 第一次购买铁剑
    window.send('game_action', { action: 'shop_buy', itemId: 'iron_sword' });
    return { startGold: me.gold, startAttack: me.attack };
  });
  const r4a = await waitFor(page, `(() => {
    const room = window.__t.room('evolution');
    const me = window.__t.me(room);
    return { done: (me.evolutionBought || []).includes('iron_sword'), gold: me.gold, attack: me.attack, bought: me.evolutionBought };
  })()`, 4000, 200);
  report('R4 首次购买铁剑成功：攻击+3、金锭-1、记录已购',
    r4a.done && r4a.attack === shopSetup.startAttack + 3 && r4a.gold === shopSetup.startGold - 1,
    JSON.stringify(r4a));

  const r4b = await page.evaluate(() => {
    const room = window.__t.room('evolution');
    const me = window.__t.me(room);
    window.__clearSpy();
    window.send('game_action', { action: 'shop_buy', itemId: 'iron_sword' }); // 第二次
    return { gold: me.gold, attack: me.attack };
  });
  const r4c = await waitFor(page, `(() => {
    const room = window.__t.room('evolution');
    const me = window.__t.me(room);
    return { done: window.__errors.length > 0, errs: window.__errors.slice(), gold: me.gold, attack: me.attack };
  })()`, 4000, 200);
  report('R4b 二次购买铁剑被拒：报"每局只能购买一次"、攻击/金锭不变',
    r4c.done && r4c.errs.some(e => e && e.includes('只能购买一次'))
      && r4c.attack === r4b.attack && r4c.gold === r4b.gold,
    JSON.stringify(r4c));

  // ---- R5: 消耗品（TNT卡牌）不限购 ----
  const r5 = await page.evaluate(() => {
    const room = window.__t.room('evolution');
    const st = room.state;
    const me = window.__t.me(room);
    me.gold = 20; me.hand = [];
    st.currentPlayerIndex = st.players.indexOf(me);
    window.__clearSpy();
    window.send('game_action', { action: 'shop_buy', itemId: 'tnt_card' });
    return { gold: me.gold };
  });
  await waitFor(page, `(() => { const me = window.__t.me(window.__t.room('evolution')); return { done: me.hand.length >= 1 }; })()`, 4000, 200);
  const r5b = await page.evaluate(() => {
    const room = window.__t.room('evolution');
    const me = window.__t.me(room);
    window.__clearSpy();
    window.send('game_action', { action: 'shop_buy', itemId: 'tnt_card' }); // 再买一次
    return { gold: me.gold, hand: me.hand.length };
  });
  const r5c = await waitFor(page, `(() => { const me = window.__t.me(window.__t.room('evolution')); return { done: me.hand.length >= 2 || window.__errors.length > 0, errs: window.__errors.slice(), hand: me.hand.length, gold: me.gold }; })()`, 4000, 200);
  report('R5 TNT卡牌可重复购买(不被限购拦截)',
    !r5c.errs.some(e => e && e.includes('只能购买一次')),
    JSON.stringify(r5c));

  report('R6 无 JS 运行时报错', pageErrors.length === 0, pageErrors.slice(0, 3).join(' || ').slice(0, 200));

  const fails = results.filter(r => !r.ok);
  console.log('===== SUMMARY: ' + (results.length - fails.length) + '/' + results.length + ' PASS =====');
  if (fails.length) fails.forEach(f => console.log('  FAIL: ' + f.name));
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})();
