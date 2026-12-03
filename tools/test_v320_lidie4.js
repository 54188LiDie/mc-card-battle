/**
 * v32.0 李蝶4号分身（射手）验证（headless playwright）
 * 覆盖：
 *  A. 角色定义：攻5/距5/血44/甲3、三技能CD2、大招CD5、贴图
 *  B. 火矢：5伤+点燃5回合（每回合2点，带燃烧跳字事件）
 *  C. 冲击：7伤+击退2格
 *  D. 瞬步：移动2格+刷新普攻
 *  E. 大招-自瞄：开启后回合结束自动对射程内所有敌人射火矢，持续3回合
 *  F. 大招-爆炸箭：4格内地块周围2格10伤+点燃
 *  G. 大招-闪光箭：单体眩晕2回合（stun duration 3，同践踏先例）
 *  H. 商店/AI池/AI技能优先级接入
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
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const SPY = `(() => {
  if (window.__spyInstalled) return;
  window.__spyInstalled = true;
  window.__events = [];
  window.__errors = [];
  const _orig = JSON.parse;
  JSON.parse = function (s, r) {
    const m = _orig.call(JSON, s, r);
    try {
      if (m && typeof m === 'object') {
        if (m.type === 'game_update' && m.data) {
          const d = m.data.data || {};
          const ev = m.data.event;
          if (ev === 'turn_change') window.__events.push({ ev, pid: d.currentPlayerId, stunned: !!d.stunned });
          else if (ev === 'fire_arrow_hit') window.__events.push({ ev, target: d.targetId, dmg: d.damage });
          else if (ev === 'dot_tick') window.__events.push({ ev, target: d.targetId, dmg: d.damage, t: d.dotType });
          else if (ev === 'knockback_move') window.__events.push({ ev, target: d.playerId });
          else if (ev === 'heal') window.__events.push({ ev, target: d.targetId, heal: d.heal, src: d.source || '' });
        }
        if (m.type === 'redeem_success') window.__events.push({ ev: 'redeem', character: m.data && m.data.character, desc: m.data && m.data.desc });
        if (m.type === 'redeem_error') window.__errors.push('redeem: ' + (m.data && m.data.message));
        if (m.type === 'error') window.__errors.push(m.data && m.data.message);
      }
    } catch (e) {}
    return m;
  };
})();`;

const HELPERS = `
window.__t = {
  room(mode) {
    const lobby = window.LocalGameServer._lobby;
    let room = null;
    lobby.rooms.forEach(r => { if (r.state && r.state.started && !r.state._gameOver && (!mode || r.state.mode === mode)) room = r; });
    return room;
  },
  me(room) { return room.state.players.find(p => !p.isAI); },
  myWs(room) {
    const me = window.__t.me(room);
    let found = null;
    window.LocalGameServer._lobby.players.forEach((info, ws) => { if (info.id === me.id) found = ws; });
    return found;
  },
  send(room, data) {
    const ws = window.__t.myWs(room);
    if (!ws) return false;
    ws.send(JSON.stringify({ type: 'game_action', data: data }));
    return true;
  }
};
`;

async function waitFor(page, exprFn, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(exprFn);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 1000);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

async function makeGameLidie4(page) {
  await page.goto('http://127.0.0.1:8899/index.html?v=22', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  // 解锁新角色（离线数据存 localStorage）
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    if (!owned.includes('lidie4')) owned.push('lidie4');
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto('http://127.0.0.1:8899/index.html?v=22', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(SPY);
  await page.evaluate(HELPERS);
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(350);
  await page.click('.character-card[data-char-id="lidie4"]');
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.startGame(true); });
  return waitFor(page, `(() => { const r = window.__t.room('1v1'); return { done: !!r && r.state.players.length >= 2 && r.state.currentPlayerIndex === 0 }; })()`, 25000, 500);
}

async function waitForMyTurn(page) {
  return waitFor(page, `(() => {
    const room = window.__t.room('1v1');
    if (!room) return { done: false };
    const me = window.__t.me(room);
    const e = window.__events.filter(x => x.ev === 'turn_change' && x.pid === me.id && !x.stunned);
    return { done: room.state.currentPlayerIndex === room.state.players.indexOf(me) && e.length > 0 };
  })()`, 60000, 800);
}

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.on('pageerror', e => console.log('PAGE_ERROR:', String(e).slice(0, 200)));

  // ============================================================
  // A. 角色定义
  // ============================================================
  await page.goto('http://127.0.0.1:8899/index.html?v=22', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(SPY);
  await page.evaluate(HELPERS);

  const def = await page.evaluate(() => {
    const d = window.CHARACTER_DEFINITIONS['lidie4'];
    if (!d) return null;
    return {
      hp: d.hp, attack: d.attack, range: d.attackRange, armor: d.armor, cls: d.class,
      cds: (d.abilities || []).map(a => a.id + ':' + a.cd).join(','),
      ult: d.ultimate ? d.ultimate.id + ':' + d.ultimate.cd : null,
      image: d.image, name: d.name
    };
  });
  report('定义：李蝶4号分身 存在且为射手', !!def && def.name === '李蝶4号分身' && def.cls === '射手', JSON.stringify(def));
  report('定义：攻5/距5/血44/甲3', !!def && def.attack === 5 && def.range === 5 && def.hp === 44 && def.armor === 3, JSON.stringify(def));
  report('定义：三技能CD均为2', !!def && def.cds === 'fire_arrow:2,impact_shot:2,blink_step:2', def && def.cds);
  report('定义：大招 arrow_ult CD5', !!def && def.ult === 'arrow_ult:5', def && def.ult);
  report('贴图：images/lidie4.jpg 已打包', !!def && def.image === 'images/lidie4.jpg' && fs.existsSync('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www/images/lidie4.jpg'), def && def.image);

  // ============================================================
  // H1. 源码接入检查（商店/AI池/AI优先级）
  // ============================================================
  const src = fs.readFileSync('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www/js/local-server.js', 'utf8');
  report('商店：lidie4 已上架(epic 200)', src.indexOf("id: 'lidie4', name: '李蝶4号分身', rarity: 'epic', icon: '🏹', price: 200") !== -1);
  report('AI池：AI_CHAR_POOL 含 lidie4', /AI_CHAR_POOL = \[.*'lidie4'.*\]/.test(src));
  report('AI：技能范围/优先级/tryUseSkill 已接入', src.indexOf("'fire_arrow': 5, 'impact_shot': 5, 'blink_step': 2, 'arrow_ult': 5") !== -1 && src.indexOf("'impact_shot': 1, 'fire_arrow': 2, 'blink_step': 4,") !== -1 && src.indexOf("case 'arrow_ult':") >= 0);

  // ============================================================
  // B. 创建对局（lidie4 先手）
  // ============================================================
  const ready = await makeGameLidie4(page);
  report('对局创建（lidie4 先手）', ready.done, JSON.stringify(ready).slice(0, 120));

  const charCheck = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    return { cid: me.characterId, hp: me.hp, atk: me.attack, range: me.attackRange, armor: me.armor };
  });
  report('对局内：使用 lidie4 且数值正确', charCheck.cid === 'lidie4' && charCheck.hp === 44 && charCheck.atk === 5 && charCheck.range === 5 && charCheck.armor === 3, JSON.stringify(charCheck));

  // ============================================================
  // D. 瞬步（在对局刚开始、AI 无任何行动定时器的干净时窗测，避免 AI 异步行动链竞争 actionUsed）
  // ============================================================
  let st;
  await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    const foe = room.state.players.find(p => p.isAI);
    me.position = { x: 3, y: 3 };
    foe.position = { x: 8, y: 8 };
    room.state.actionUsed = { move: false, attack: true, card: false, charge: false }; // 模拟已普攻
    if (room.state.board[5] && room.state.board[5][3]) room.state.board[5][3].passable = true;
    window.__t.send(room, { action: 'use_skill', skillId: 'blink_step', targetX: 3, targetY: 5 });
  });
  await page.waitForTimeout(600);
  st = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    return { y: me.position.y, actionUsed: room.state.actionUsed, errs: window.__errors.slice(-3) };
  });
  report('瞬步：移动2格', st.y === 5, 'me.y 3→' + st.y);
  report('瞬步：刷新普攻次数', st.actionUsed && st.actionUsed.attack === false, JSON.stringify(st.actionUsed) + ' errs=' + JSON.stringify(st.errs));

  // 中立化AI对手（排除闪避/干扰），放到火矢射程内
  const setup = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    const foe = room.state.players.find(p => p.isAI);
    me.characterId = 'lidie4';
    me.position = { x: 3, y: 3 };
    foe.characterId = 'steve';
    foe.character = window.CHARACTER_DEFINITIONS['steve'];
    foe.hand = []; foe.effects = []; foe.shield = 0; foe.armor = 0;
    foe.position = { x: 3, y: 4 };
    foe.hp = 45;
    room.state.actionUsed = { move: false, attack: false, card: false, charge: false };
    return { foeId: foe.id, foeHp: foe.hp };
  });

  // ============================================================
  // B. 火矢
  // ============================================================
  await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const foe = room.state.players.find(p => p.isAI);
    window.__t.send(room, { action: 'use_skill', skillId: 'fire_arrow', targetX: foe.position.x, targetY: foe.position.y });
  });
  await page.waitForTimeout(600);
  st = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const foe = room.state.players.find(p => p.isAI);
    const burn = (foe.effects || []).find(e => e.type === 'burn');
    const ev = window.__events.filter(e => e.ev === 'fire_arrow_hit');
    return { hp: foe.hp, burn: burn ? { dmg: burn.damage, dur: burn.duration } : null, ev: ev.length };
  });
  report('火矢：造成5伤害', st.hp === setup.foeHp - 5, 'foeHp ' + setup.foeHp + '→' + st.hp);
  report('火矢：点燃5回合每回合2点', st.burn && st.burn.dmg === 2 && st.burn.dur === 5, JSON.stringify(st.burn));
  report('火矢：fire_arrow_hit 事件广播', st.ev > 0, 'events=' + st.ev);

  // 燃烧跳字：结束回合，燃烧结算
  await page.evaluate(() => { const room = window.__t.room('1v1'); window.__t.send(room, { action: 'end_turn' }); });
  await page.waitForTimeout(1800);
  st = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const foe = room.state.players.find(p => p.isAI);
    const dot = window.__events.filter(e => e.ev === 'dot_tick' && e.target === foe.id);
    return { dot: dot.length, dmg: dot.length ? dot[dot.length - 1].dmg : null };
  });
  report('燃烧结算：dot_tick 跳字事件（2点）', st.dot > 0 && st.dmg === 2, JSON.stringify(st));
  await waitForMyTurn(page);

  // ============================================================
  // C. 冲击（击退2格）
  // ============================================================
  const kb = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    const foe = room.state.players.find(p => p.isAI);
    me.position = { x: 3, y: 3 };
    foe.position = { x: 3, y: 5 };
    foe.hp = 45; foe.shield = 0;
    // 打通击退路径 (3,6) (3,7)
    if (room.state.board[6] && room.state.board[6][3]) room.state.board[6][3].passable = true;
    if (room.state.board[7] && room.state.board[7][3]) room.state.board[7][3].passable = true;
    room.state.actionUsed = { move: false, attack: false, card: false, charge: false };
    window.__t.send(room, { action: 'use_skill', skillId: 'impact_shot', targetId: foe.id });
    return { beforeY: 5, beforeHp: 45 };
  });
  await page.waitForTimeout(600);
  st = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const foe = room.state.players.find(p => p.isAI);
    const kbEv = window.__events.filter(e => e.ev === 'knockback_move');
    return { y: foe.position.y, hp: foe.hp, kbEv: kbEv.length };
  });
  report('冲击：造成7伤害', st.hp === kb.beforeHp - 7, 'foeHp 45→' + st.hp);
  report('冲击：击退2格', st.y === kb.beforeY + 2, 'foe.y 5→' + st.y + ' knockback_events=' + st.kbEv);


  // ============================================================
  // E. 大招-自瞄
  // ============================================================
  await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    const foe = room.state.players.find(p => p.isAI);
    me.skillCooldowns = {};
    me.autoAimTurns = 0;
    me.position = { x: 3, y: 3 };
    foe.position = { x: 3, y: 4 };
    foe.hp = 45; foe.shield = 0; foe.armor = 0;
    room.state.actionUsed = { move: false, attack: false, card: false, charge: false };
    window.__t.send(room, { action: 'use_skill', skillId: 'arrow_ult', mode: 'auto' });
  });
  await page.waitForTimeout(500);
  st = await page.evaluate(() => {
    const me = window.__t.me(window.__t.room('1v1'));
    return { turns: me.autoAimTurns };
  });
  report('大招-自瞄：开启后 autoAimTurns=3', st.turns === 3, 'autoAimTurns=' + st.turns);

  const aimEventsBefore = await page.evaluate(() => window.__events.filter(e => e.ev === 'fire_arrow_hit').length);
  // 同时布置回血跳字验证：食物+信标（我的回合结束时结算）
  await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    me.hp = 40; me.foodRegen = 1; me.beaconActive = true;
    window.__t.send(room, { action: 'end_turn' });
  });
  await page.waitForTimeout(1800);
  st = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    const foe = room.state.players.find(p => p.isAI);
    const aimHits = window.__events.filter(e => e.ev === 'fire_arrow_hit' && e.target === foe.id).length;
    const myHeals = window.__events.filter(e => e.ev === 'heal' && e.target === me.id && (e.src === 'food' || e.src === 'beacon'));
    return { turns: me.autoAimTurns, aimHits: aimHits, heals: myHeals.map(h => h.src + ':' + h.heal) };
  });
  report('大招-自瞄：回合结束自动射中火矢', st.aimHits > aimEventsBefore, 'fire_arrow_hit +' + (st.aimHits - aimEventsBefore));
  report('大招-自瞄：持续递减（3→2）', st.turns === 2, 'autoAimTurns=' + st.turns);
  report('回血跳字：食物+信标广播heal事件', st.heals.indexOf('food:1') !== -1 && st.heals.some(h => h.indexOf('beacon:') === 0), JSON.stringify(st.heals));
  await waitForMyTurn(page);

  // ============================================================
  // F. 大招-爆炸箭
  // ============================================================
  await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    const foe = room.state.players.find(p => p.isAI);
    me.skillCooldowns = {};
    me.autoAimTurns = 0;
    me.position = { x: 3, y: 3 };
    foe.position = { x: 3, y: 5 }; // 距落点0格，距我2格(落点4格内)
    foe.hp = 45; foe.shield = 0; foe.armor = 0;
    foe.effects = [];
    room.state.actionUsed = { move: false, attack: false, card: false, charge: false };
    window.__t.send(room, { action: 'use_skill', skillId: 'arrow_ult', mode: 'explosion', targetX: 3, targetY: 5 });
  });
  await page.waitForTimeout(600);
  st = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const foe = room.state.players.find(p => p.isAI);
    const burn = (foe.effects || []).find(e => e.type === 'burn');
    return { hp: foe.hp, burnDur: burn ? burn.duration : null };
  });
  report('大招-爆炸箭：10伤害+点燃5回合', st.hp === 35 && st.burnDur === 5, 'foeHp 45→' + st.hp + ' burnDur=' + st.burnDur);

  // ============================================================
  // G. 大招-闪光箭
  // ============================================================
  await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    const foe = room.state.players.find(p => p.isAI);
    me.skillCooldowns = {};
    foe.effects = [];
    room.state.actionUsed = { move: false, attack: false, card: false, charge: false };
    window.__t.send(room, { action: 'use_skill', skillId: 'arrow_ult', mode: 'flash', targetId: foe.id });
  });
  await page.waitForTimeout(600);
  st = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const foe = room.state.players.find(p => p.isAI);
    const stun = (foe.effects || []).find(e => e.type === 'stun');
    return { stunDur: stun ? stun.duration : null };
  });
  report('大招-闪光箭：眩晕（duration3≈2回合，同践踏先例）', st.stunDur === 3, 'stunDur=' + st.stunDur);

  // ============================================================
  // I. 兑换码 A营666 → A营角色
  // ============================================================
  await page.evaluate(() => {
    const room = window.__t.room('1v1');
    window.__t.myWs(room).send(JSON.stringify({ type: 'redeem_code', data: { code: 'A营666' } }));
  });
  await page.waitForTimeout(600);
  st = await page.evaluate(() => {
    const ev = window.__events.filter(e => e.ev === 'redeem');
    return { redeem: ev.length ? ev[ev.length - 1] : null, errs: window.__errors.filter(e => String(e).indexOf('redeem') === 0) };
  });
  report('兑换码A营666：redeem_success 且发放a_camp', st.redeem && st.redeem.character === 'a_camp' && st.errs.length === 0, JSON.stringify(st));

  // ============================================================
  // J1. 非BOSS模式不显示顶部血条
  // ============================================================
  st = await page.evaluate(() => ({ bar: !!document.getElementById('boss-hp-bar') }));
  report('BOSS血条：普通对局不显示', st.bar === false, JSON.stringify(st));

  // ============================================================
  // J2. BOSS挑战：凋灵风暴血条显示在屏幕上方中央
  // ============================================================
  await page.goto('http://127.0.0.1:8899/index.html?v=22', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(SPY);
  await page.evaluate(HELPERS);
  await page.evaluate(() => { window.selectMode('boss', null); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(350);
  await page.click('.character-card[data-char-id="lidie4"]');
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(400);
  // v32.2：BOSS 模式新增「真人对战 / AI队友」选择弹窗 → 选 AI队友
  await page.evaluate(() => { const b = document.getElementById('boss-mode-ai'); if (b) b.click(); });
  await page.waitForTimeout(400);
  // 选3名AI队友（随机按钮）
  await page.evaluate(() => { const b = document.getElementById('boss-team-random'); if (b) b.click(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const b = document.getElementById('boss-team-start'); if (b) b.click(); });
  await waitFor(page, `(() => { const r = window.__t.room('boss'); return { done: !!r && r.state.players.length === 5 }; })()`, 25000, 600);
  await page.waitForTimeout(1200);
  st = await page.evaluate(() => {
    const bar = document.getElementById('boss-hp-bar');
    const r = window.__t.room('boss');
    const boss = r ? r.state.players.find(p => p.isBoss) : null;
    const gs = window.__getState ? window.__getState() : null;
    return {
      exists: !!bar,
      text: bar ? bar.textContent : '',
      mode: gs && gs.game ? gs.game.mode : null,
      bossIsBoss: gs && gs.game && gs.game.players ? (gs.game.players.find(p => p.isBoss) || {}).characterName : null,
      active: gs ? gs._gameActive : null,
      bossHp: boss ? boss.hp + '/' + boss.maxHp : null,
      fixed: bar ? getComputedStyle(bar).position : null,
      // v32.3：血条改为文档流内联（players-bar之后），断言其在头像栏下方且不遮挡
      afterPlayersBar: bar && bar.previousElementSibling && bar.previousElementSibling.id === 'players-bar'
    };
  });
  report('BOSS血条：boss对局显示（v32.3起为头像栏下方内联布局，不遮头像/按键）', st.exists && st.text.indexOf('凋灵风暴') !== -1 && st.text.indexOf('200 / 200') !== -1 && st.afterPlayersBar, JSON.stringify(st).slice(0, 260));

  // ============================================================
  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.name));
  await browser.close();
  process.exit(0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
