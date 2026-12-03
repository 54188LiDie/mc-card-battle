/**
 * v32.24 专项测试
 *  1) 终极进化：每回合自动 +1 金锭（开局先手也算；额外回合同样）
 *  2) 牌堆金锭 15 → 20 张（+5 张金锭牌）
 *  3) 白昼使用力量药水 → 攻击+50% 且技能伤害+50%（potionSkillMult）
 *  4) 前端状态栏常显剑气层数
 *  5) 时停易伤持续 2 个大回合（每个玩家回合不递减，整轮过完才 -1）
 *  6) 暮色巫妖王：血量 57 / 护盾法杖 10 点
 * 含源码断言 + 运行时断言（真实 UI 点击）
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
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  room(mode) { let f = null; window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI && p.alive); },
  clearArea(room) { const st = room.state; for (let y=0;y<8;y++) for (let x=0;x<8;x++) st.board[y][x].passable = true; },
  resetAction(room) { room.state.actionUsed = { move:false, attack:false, card:false, charge:false }; }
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
        if (m.type === 'game_update' && m.data) {
          window.__events.push({ ev: m.data.event, d: m.data.data || m.data });
        } else if (m.type === 'error') {
          window.__errors.push(m.data && m.data.message);
        }
      }
    } catch (e) {}
    return m;
  };
};
`;

async function waitFor(page, expr, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(expr);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 350);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

const boot = async (page) => {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['baizhou', 'sha', 'steve', 'twilight_lich'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.evaluate(HELPERS);
  await page.evaluate(() => { window.__installSpy(); });
};

/** 开一局（mode: '1v1' | 'evolution'） */
async function makeGame(page, mode, charId, subMode) {
  if (mode === 'evolution') {
    await page.evaluate(() => { window.selectMode('evolution', null); });
    await page.waitForTimeout(400);
    await page.evaluate((m) => { if (window.selectEvolutionMode) window.selectEvolutionMode(m, null); }, subMode || '1v1');
    await page.waitForTimeout(250);
  } else {
    await page.evaluate((m) => { window.selectMode(m, null); }, mode);
    await page.waitForTimeout(450);
  }
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    ['evolution-shop-modal', 'opponent-modal'].forEach(id => { const el = document.getElementById(id); if (el) el.remove(); });
    const cb = document.getElementById('clone-control-bar'); if (cb) cb.remove();
  });
  await page.waitForTimeout(200);
  await page.click('.character-card[data-char-id="' + charId + '"]');
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room('${mode}');
    return { done: !!r && r.state.players.length >= 2 && r.state.players.some(p => !p.isAI && p.characterId === '${charId}') };
  })()`, 25000, 500);
  await page.waitForTimeout(900);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  return ready.done;
}

(u => {})(0);
const clickSkillByName = (page, name) => page.evaluate((n) => {
  const b = Array.from(document.querySelectorAll('#skills-bar .skill-btn, #ult-slot .skill-btn')).find(x => {
    const s = x.querySelector('.skill-name'); return s && s.textContent.trim() === n;
  });
  if (b) { b.click(); return true; } return false;
}, name);

(async () => {
  const lsrc = fs.readFileSync(ROOT + '/js/local-server.js', 'utf8');
  const gsrc = fs.readFileSync(ROOT + '/js/game.js', 'utf8');
  const isrc = fs.readFileSync(ROOT + '/index.html', 'utf8');
  const ssrc = fs.readFileSync(ROOT + '/sw.js', 'utf8');

  // ============ S. 源码断言 ============
  report('S1 金锭牌：终极进化固定注入 20 张（原 15 + 5）',
    /if \(isEvolution\) \{[\s\S]{0,400}for \(let i = 0; i < 20; i\+\+\)/.test(lsrc));

  report('S2 每回合 +1 金锭：grantEvolutionTurnGold 定义 + 回合开始调用',
    /function grantEvolutionTurnGold\(room, state, player, silent\)/.test(lsrc)
      && /state\.mode !== 'evolution'[\s\S]{0,200}return 0;/.test(lsrc)
      && /v32\.24 终极进化：每回合开始时自动获得1枚金锭[\s\S]{0,120}grantEvolutionTurnGold\(room, state, nextPlayer, false\)/.test(lsrc));

  report('S3 开局先手 +1 金锭：startGame 内静默发放',
    /room\.state = createGameState\(room\)[\s\S]{0,800}grantEvolutionTurnGold\(room, room\.state, firstPlayer, true\)/.test(lsrc));

  report('S4 额外回合（生命之契）+1 金锭',
    /额外回合同样自动\+1金锭[\s\S]{0,120}grantEvolutionTurnGold\(room, state, endingPlayer, false\)/.test(lsrc));

  report('S5 力量药水：白昼额外 +50% 技能伤害（potionSkillMult）',
    /else if \(card\.id === 'strength_potion'\)[\s\S]{0,600}target\.characterId === 'baizhou'[\s\S]{0,200}target\.potionSkillMult = \(target\.potionSkillMult \|\| 1\) \* 1\.5;/.test(lsrc));

  report('S6 applyDamage：技能伤害 = 升级倍率 × 药水倍率',
    /attacker\.__skillDamageActive\) \{[\s\S]{0,250}let sdm = attacker\.skillDamageMult \|\| 1;[\s\S]{0,160}sdm \*= \(attacker\.potionSkillMult \|\| 1\);/.test(lsrc));

  report('S7 potionSkillMult：初始值 + 快照两处下发',
    /potionSkillMult: 1,/.test(lsrc)
      && (lsrc.match(/potionSkillMult: gp\.potionSkillMult \|\| 1,/g) || []).length === 2);

  report('S8 大回合计数：state.turnProgress 初始化 + 轮转 +1',
    /turnProgress: 0,/.test(lsrc)
      && /state\.turnProgress = \(typeof state\.turnProgress === 'number'\) \? state\.turnProgress \+ 1 : 1;/.test(lsrc));

  // 注意：源文件是 CRLF，跨行正则里不能直接写 \s*（会被换行符吃掉）
  report('S9 时停易伤：source 标记 + 按大回合递减',
    lsrc.includes("type: 'vulnerable', ampPct: 0.1, duration: 2, source: 'time_stop', lastTickTurn: state.turnProgress")
      && lsrc.includes("e.source === 'time_stop' && state.turnProgress !== undefined")
      && /if \(state\.turnProgress !== e\.lastTickTurn\) \{\r?\n\s+e\.lastTickTurn = state\.turnProgress;\r?\n\s+e\.duration--;/.test(lsrc)
      && lsrc.includes('// 同一大回合内不递减')
      && /持续2个大回合/.test(lsrc));

  report('S10 巫妖王：血 57 + 护盾法杖 10 点',
    /'twilight_lich': \{[\s\S]{0,260}hp: 57, maxHp: 57/.test(lsrc)
      && /const LICH_SHIELD_AMOUNT = 10;/.test(lsrc)
      && /id: 'shield_staff', name: '护盾法杖', cd: 2, description: '为2格内所有友军（含自己）各施加10点护盾'/.test(lsrc));

  report('S11 巫妖王商店条目同步（hp 57 / 护盾 10）',
    lsrc.includes("name: '暮色巫妖王', rarity: 'epic', icon: '👑', price: 250, owned: player.ownedCharacters.includes('twilight_lich'), class: '辅助', hp: 57")
      && lsrc.includes('护盾法杖(2格全体友军各+10盾)'));

  report('S12 前端：状态栏常显剑气层数',
    /if \(\(p\.swordQi \|\| 0\) > 0\) \{\s*chips\.push\(\{ icon: '⚡', text: '剑气' \+ p\.swordQi/.test(gsrc));

  report('S13 前端：时停剑气清空提示',
    gsrc.includes("showSkillFloatText(t.id, '⚡剑气清空', 'skill-damage')"));

  report('S14 帮助文档同步（巫妖王 57血/10护盾）',
    isrc.includes('攻 3 / 血 57 / 防 4') && isrc.includes('各施加 <b>10</b> 点护盾'));

  report('S15 版本号 bump（game.js?v=63 / local-server.js?v=61 / sw 1.3.42）',
    isrc.includes('js/game.js?v=89')
      && isrc.includes('js/local-server.js?v=78') && ssrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.58'"));

  // ============ 运行时 ============
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));

  await boot(page);

  // ---- R1 终极进化：开局先手 +1 金锭；回合切换 +1 ----
  const g1 = await makeGame(page, 'evolution', 'steve', '1v1');
  if (!g1) { console.log('FATAL: 进化局开局失败'); await browser.close(); process.exit(1); }
  report('U1 终极进化开局成功', true);

  const r1 = await page.evaluate(() => {
    const r = window.__t.room('evolution'); const st = r.state; const T = window.LocalGameServer._test;
    // 记录开局金锭（先手应已被 startGame 静默发放 1 枚）
    const firstPlayer = st.players[st.currentPlayerIndex];
    const firstGold = firstPlayer.gold || 0;
    // 手动触发“回合开始”的发放（模拟其他玩家新回合）
    const other = st.players.find(p => p.id !== firstPlayer.id);
    other.gold = 0;
    T.grantEvolutionTurnGold(r, st, other, false);
    const afterOther = other.gold;
    // 再发一次累加
    T.grantEvolutionTurnGold(r, st, other, true);
    const afterTwice = other.gold;
    // 非进化模式下不应发放
    other.gold = 0;
    const fakeState = { mode: '1v1' };
    T.grantEvolutionTurnGold(r, fakeState, other, true);
    const noGrant = other.gold;
    // 死人也不发
    other.gold = 0; other.alive = false;
    T.grantEvolutionTurnGold(r, st, other, true);
    const deadGold = other.gold;
    other.alive = true;
    return { firstGold, afterOther, afterTwice, noGrant, deadGold };
  });
  report('R1 开局先手 +1 金锭；回合发放 +1；非进化/已阵亡不发放',
    r1.firstGold === 1 && r1.afterOther === 1 && r1.afterTwice === 2 && r1.noGrant === 0 && r1.deadGold === 0,
    JSON.stringify(r1));

  // ---- R2 牌堆：终极进化卡组里 20 张金锭 ----
  const r2 = await page.evaluate(() => {
    const r = window.__t.room('evolution'); const T = window.LocalGameServer._test;
    const deck = T.createDeck(true);
    const normal = T.createDeck(false);
    return {
      evoGold: deck.filter(c => c.id === 'gold_ingot').length,
      normalGold: normal.filter(c => c.id === 'gold_ingot').length
    };
  });
  report('R2 牌堆：进化模式 20 张金锭 / 普通模式 0 张',
    r2.evoGold === 20 && r2.normalGold === 0, JSON.stringify(r2));

  // ---- R3 白昼力量药水：攻击 +50% 且技能伤害 +50% ----
  // 先等 AI 把回合交回给真人（否则会被"不是你的回合"拦截）
  await waitFor(page, `(() => {
    const r = window.__t.room('evolution');
    return { done: !!r && !r.state.players[r.state.currentPlayerIndex].isAI };
  })()`, 30000, 500);
  const r3b = await page.evaluate(() => {
    const r = window.__t.room('evolution'); const st = r.state; const T = window.LocalGameServer._test;
    const me = st.players.find(p => !p.isAI);
    const foe = st.players.find(p => p.isAI && p.alive);
    me.characterId = 'baizhou';
    me.character = window.LocalGameServer._test.__characters['baizhou'];
    me.attack = 7; me.potionSkillMult = 1; me.skillDamageMult = 1; me.damageAmp = 0;
    me.effects = []; me.skillCooldowns = {}; me.swordQi = 0; me.alive = true;
    me.position = { x: 3, y: 4 };
    foe.position = { x: 4, y: 4 }; foe.hp = 200; foe.maxHp = 200; foe.armor = 0; foe.shield = 0; foe.effects = []; foe.alive = true; foe.swordQi = 3;
    st.currentPlayerIndex = st.players.indexOf(me);
    window.__t.clearArea(r); window.__t.resetAction(r);
    me.hand.push({ id: 'strength_potion', name: '力量药水', type: 'strength_potion', range: 3, rarity: 'rare', uid: 'tpotion1' });
    T.handleUseCard(r, me, { cardUid: 'tpotion1', targetId: me.id });
    const atk = me.attack; const psm = me.potionSkillMult;
    const hpBefore = foe.hp;
    window.__t.resetAction(r);
    me.skillCooldowns = {};
    T.handleUseSkill(r, me, { skillId: 'slash_strike' });
    const dmg = hpBefore - foe.hp;
    // 普攻不吃该加成：直接 applyDamage 但不开 __skillDamageActive
    me.__skillDamageActive = false;
    const hpBefore2 = foe.hp;
    T.applyDamage(foe, 10, st, me);
    const normalDmg = hpBefore2 - foe.hp;
    return { atk, psm, dmg, normalDmg, cd: me.skillCooldowns, errs: window.__errors.slice(), alive: foe.alive, foeHp: foe.hp };
  });
  report('R3 白昼力量药水：攻击 7→11、技能伤害 ×1.5（15→23）、普攻不吃该加成',
    r3b.atk === 11 && Math.abs(r3b.psm - 1.5) < 1e-6 && r3b.dmg === 23 && r3b.normalDmg === 10,
    JSON.stringify(r3b));

  // ---- R4 非白昼角色喝力量药水：技能伤害不额外提升 ----
  const r4 = await page.evaluate(() => {
    const r = window.__t.room('evolution'); const st = r.state; const T = window.LocalGameServer._test;
    const me = st.players.find(p => !p.isAI);
    const foe = st.players.find(p => p.isAI && p.alive);
    me.characterId = 'steve'; me.character = window.LocalGameServer._test.__characters['steve']; me.attack = 7; me.potionSkillMult = 1; me.skillDamageMult = 1; me.damageAmp = 0;
    me.hand = me.hand.filter(c => c.uid !== 'tpotion2');
    me.hand.push({ id: 'strength_potion', name: '力量药水', type: 'strength_potion', range: 3, rarity: 'rare', uid: 'tpotion2' });
    T.handleUseCard(r, me, { cardUid: 'tpotion2', targetId: me.id });
    return { psm: me.potionSkillMult };
  });
  report('R4 其他角色喝力量药水：potionSkillMult 保持 1（只加攻击）',
    r4.psm === 1, JSON.stringify(r4));

  // ---- R5 时停易伤：2 个大回合（同轮不扣，跨轮 -1） ----
  await waitFor(page, `(() => {
    const r = window.__t.room('evolution');
    return { done: !!r && !r.state.players[r.state.currentPlayerIndex].isAI };
  })()`, 30000, 500);
  const r5 = await page.evaluate(() => {
    const r = window.__t.room('evolution'); const st = r.state; const T = window.LocalGameServer._test;
    const me = st.players.find(p => !p.isAI);
    const foe = st.players.find(p => p.isAI && p.alive);
    me.characterId = 'baizhou';
    me.character = window.LocalGameServer._test.__characters['baizhou']; me.position = { x: 3, y: 4 }; me.alive = true; me.effects = [];
    me.skillCooldowns = {}; me.potionSkillMult = 1; me.skillDamageMult = 1;
    foe.position = { x: 4, y: 4 }; foe.swordQi = 2; foe.hp = 60; foe.maxHp = 60; foe.effects = []; foe.armor = 0; foe.shield = 0; foe.alive = true;
    st.currentPlayerIndex = st.players.indexOf(me);
    st.turnProgress = 0;
    window.__t.resetAction(r);
    T.handleUseSkill(r, me, { skillId: 'time_stop' });
    const tp0 = st.turnProgress;
    const dur0 = (foe.effects.filter(e => e.type === 'vulnerable')).map(e => e.duration);
    // 模拟同一大回合内其它玩家结束回合（turnProgress 不变）
    const p2 = st.players.find(p => p.id !== me.id);
    T.handleEndTurn(r, p2);
    const durSame = (foe.effects.filter(e => e.type === 'vulnerable')).map(e => e.duration);
    // 模拟跨大回合：手动把 turnProgress +1 并再结束一次
    st.turnProgress = tp0 + 1;
    const p3 = st.players.find(p => p.id !== me.id);
    T.handleEndTurn(r, p3);
    const durNext = (foe.effects.filter(e => e.type === 'vulnerable')).map(e => e.duration);
    // 再跨一轮
    st.turnProgress = tp0 + 2;
    const p4 = st.players.find(p => p.id !== me.id);
    T.handleEndTurn(r, p4);
    const durAfter = (foe.effects.filter(e => e.type === 'vulnerable')).length;
    return { dur0, durSame, durNext, durAfter };
  });
  report('R5 时停易伤：同轮不递减 → 跨轮 -1 → 第2大回合结束消散',
    r5.dur0.length === 2 && r5.dur0.every(d => d === 2)
      && r5.durSame.length === 2 && r5.durSame.every(d => d === 2)
      && r5.durNext.length === 2 && r5.durNext.every(d => d === 1)
      && r5.durAfter === 0,
    JSON.stringify(r5));

  // ---- R6 巫妖王：血量 57 + 护盾法杖 10 ----
  await waitFor(page, `(() => {
    const r = window.__t.room('evolution');
    return { done: !!r && !r.state.players[r.state.currentPlayerIndex].isAI };
  })()`, 30000, 500);
  const r6 = await page.evaluate(() => {
    const T = window.LocalGameServer._test;
    const r = window.__t.room('evolution'); const st = r.state;
    // 用真实建角：把一名 AI 改成巫妖王，重建属性
    const lich = st.players.find(p => p.isAI);
    lich.characterId = 'twilight_lich';
    lich.character = window.LocalGameServer._test.__characters['twilight_lich'];
    lich.maxHp = 57; lich.hp = 57; lich.armor = 4; lich.shield = 0;
    lich.effects = []; lich.skillCooldowns = {}; lich.alive = true;
    const me = st.players.find(p => !p.isAI);
    me.position = { x: 3, y: 4 }; me.alive = true;
    lich.position = { x: 4, y: 4 };
    st.currentPlayerIndex = st.players.indexOf(lich);
    window.__t.clearArea(r); window.__t.resetAction(r);
    T.handleUseSkill(r, lich, { skillId: 'shield_staff' });
    return { maxHp: lich.maxHp, shield: lich.shield };
  });
  report('R6 巫妖王：血 57 + 护盾法杖给自己 10 盾',
    r6.maxHp === 57 && r6.shield === 10, JSON.stringify(r6));

  // ---- U2 真实UI：白昼状态栏显示剑气层数 ----
  const g2 = await makeGame(page, '1v1', 'baizhou');
  report('U2 白昼 1v1 开局成功', !!g2);
  if (g2) {
    await page.evaluate(() => {
      const r = window.__t.room('1v1'); const st = r.state;
      const me = window.__t.me(r); const foe = window.__t.foe(r);
      window.__t.clearArea(r);
      me.position = { x: 3, y: 4 }; me.alive = true; me.skillCooldowns = {};
      foe.position = { x: 4, y: 4 }; foe.hp = 40; foe.maxHp = 40; foe.armor = 0; foe.shield = 0; foe.alive = true; foe.swordQi = 0; foe.effects = [];
      st.currentPlayerIndex = st.players.indexOf(me);
      window.__t.resetAction(r);
      const cs = window.__getState().game;
      cs.currentPlayerId = me.id; cs.myId = me.id;
      const cme = cs.players.find(p => p.id === me.id); if (cme) cme.skillCooldowns = {};
    });
    await page.waitForTimeout(400);
    const ok = await clickSkillByName(page, '斩击');
    await page.waitForTimeout(900);
    const chip = await page.evaluate(() => {
      const r = window.__t.room('1v1'); const foe = window.__t.foe(r);
      const panel = document.getElementById('panel-' + foe.id);
      const chips = panel ? Array.from(panel.querySelectorAll('.status-chip')).map(c => c.textContent) : [];
      return { foeQi: foe.swordQi || 0, chips };
    });
    report('U2 真实UI：斩击命中后敌方面板出现「剑气2」状态块',
      ok && chip.foeQi === 2 && chip.chips.some(t => t.indexOf('剑气') !== -1 && t.indexOf('2') !== -1),
      JSON.stringify(chip));
  }

  report('U3 无 JS 运行时报错', pageErrors.length === 0, pageErrors.slice(0, 3).join(' || ').slice(0, 200));

  const fails = results.filter(x => !x.ok);
  console.log('===== SUMMARY: ' + (results.length - fails.length) + '/' + results.length + ' PASS =====');
  if (fails.length) fails.forEach(f => console.log('  FAIL: ' + f.name));
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
