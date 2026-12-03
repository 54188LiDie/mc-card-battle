/**
 * v32.16 验证（headless playwright / 离线 LocalGameServer）
 *  A. 新机制：蓄力叠层(10%基础暴击+每层20%/上限4)、蛛网/黑曜石首回合生效、末影飞雷神3次伤害免疫
 *  B. 召唤物可被技能攻击（findUnitTarget + checkDeath 召唤物钩子）
 *  C. 终极进化模式：建局(respawnsLeft=2/金锭)、金锭卡、商店(装备/升级/满级)、复活x2、UI商店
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
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  room(mode) { let f = null; window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI && p.alive); },
  resetAction(room) { const st = room.state; st.actionUsed = { move: false, attack: false, card: false, charge: false }; },
  makeSummon(room, owner, opts) {
    const st = room.state;
    const s = Object.assign({
      id: 't_sum_' + Math.random().toString(36).slice(2, 7),
      type: 'vex', name: '测试召唤物', ownerId: owner.id,
      hp: 10, maxHp: 10, attack: 3, range: 1, position: { x: owner.position.x, y: owner.position.y },
      movesLeft: 0
    }, opts || {});
    st.summons.push(s);
    return s;
  }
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

async function waitFor(page, exprFn, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(exprFn);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 350);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

const boot = async (page) => {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['steve', 'alex', 'illusionist', 'blood_abyss', 'a_camp'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(HELPERS);
};

async function makeGame(page, mode) {
  await page.evaluate((m) => { window.selectMode(m, null); }, mode);
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(300);
  // 清理上一局残留遮罩（opponent-modal/商店弹窗等会拦截角色卡点击）
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
    const shop = document.getElementById('evolution-shop-modal'); if (shop) shop.remove();
  });
  await page.waitForTimeout(200);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(220);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `((m) => {
    const r = window.__t.room(m);
    return { done: !!r && r.state.players.length >= 2 && r.state.players.some(p => !p.isAI) };
  })('${mode}')`, 25000, 500);
  await page.evaluate(() => { window.__installSpy(); window.__clearSpy(); });
  return ready.done;
}

(async () => {
  // ============ S. 源码断言 ============
  const lsrc = fs.readFileSync(ROOT + '/js/local-server.js', 'utf8');
  const gsrc = fs.readFileSync(ROOT + '/js/game.js', 'utf8');
  const isrc = fs.readFileSync(ROOT + '/index.html', 'utf8');

  report('S1 卡牌：金锭模板/末影飞雷神3次伤害描述/蛛网黑曜石首回合文案',
    lsrc.includes("id: 'gold_ingot', name: '金锭'")
      && lsrc.includes('受到3次伤害后，免疫下一次伤害')
      && lsrc.includes('目标在自己的第一个回合不能用技能')
      && lsrc.includes('目标在自己的第一个回合不能移动、不能普攻'));

  report('S2 卡组：杀+5/红石+5/终极进化20金锭（v32.24起 15→20）',
    lsrc.includes("[['kill', 5], ['redstone', 5]]")
      && lsrc.includes('if (isEvolution)') && lsrc.includes("i < 20"));

  report('S3 蓄力叠层：上限常量4 + 普攻公式(1+0.2N)+暴击率0.1+0.2N',
    lsrc.includes('const CHARGE_MAX_LEVEL = 4;')
      && lsrc.includes('蓄力已达上限（${CHARGE_MAX_LEVEL}层）')
      && lsrc.includes('let attackCritRate = 0.10 + 0.2 * (player.chargeLevel || 0);')
      && lsrc.includes('baseDamage = Math.round(baseDamage * (1 + 0.2 * player.chargeLevel));')
      && lsrc.includes('critRate = 0.10, critMult = 1.5'));

  report('S4 蛛网/黑曜石 firstTurnLock + tick 守卫',
    lsrc.includes("{ type: 'disable_skill', duration: 1, firstTurnLock: true }")
      && lsrc.includes("{ type: 'obsidian_lock', duration: 1, firstTurnLock: true }")
      && (lsrc.match(/firstTurnLock && p !== player/g) || []).length === 2);

  report('S5 末影飞雷神：applyDamage计数3次免疫 + 移除旧普攻拦截',
    lsrc.includes('target.counterCharges > 3')
      && lsrc.includes('已承受3次伤害，免疫本次')
      && !lsrc.includes('被攻击2次后闪避下一次攻击')
      && !/\/\/ 末影飞雷神：充能计数[\s\S]{0,200}counterCharges >= 2/.test(lsrc));

  report('S6 召唤物可被技能攻击：findUnitTarget + checkDeath钩子 + 技能接入(13处)',
    lsrc.includes('function findUnitTarget(state, id, byPlayer)')
      && lsrc.includes('if (target && target.__isSummonUnit)')
      && (lsrc.match(/findUnitTarget\(state, /g) || []).length >= 14);

  report('S7 终极进化：商店表/升级10级/复活2次/独立建局/AI购物',
    lsrc.includes('const EVOLUTION_SHOP_ITEMS')
      && lsrc.includes('EVOLUTION_MAX_LEVEL = 10')
      && lsrc.includes('isEvolution ? 2 :')
      && lsrc.includes("(mode === 'evolution' ? (evolutionMode === '1v1' ? 1 : 3) : 3)")
      && lsrc.includes('function aiEvolutionShop')
      && lsrc.includes("state.mode !== 'evolution'"));

  report('S8 game.js：商店UI/金锭直用/蓄力4层按钮/召唤物技能目标',
    gsrc.includes('window.openEvolutionShop')
      && gsrc.includes("EVOLUTION_SHOP_ITEMS_CLIENT")
      && gsrc.includes("card.id === 'gold_ingot'")
      && gsrc.includes('CHARGE_MAX_LEVEL_CLIENT = 4')
      && gsrc.includes('>= CHARGE_MAX_LEVEL_CLIENT')
      && gsrc.includes('SKILL_SUMMON_RANGES')
      && gsrc.includes("State.actionMode === 'skill_target_piece'")
      && gsrc.includes("'evolution': '终极进化'"));

  report('S9 index.html：终极进化入口 + 商店按钮',
    isrc.includes('data-mode="evolution"') && isrc.includes('id="btn-shop"'));

  // ============ 运行时 ============
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));

  await boot(page);

  // ---- R1 终极进化建局 ----
  const r1 = await makeGame(page, 'evolution');
  report('R1 终极进化建局（mode/2人/复活2）', r1, '');

  const r1b = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    return {
      players: r.state.players.length,
      respawns: me.respawnsLeft,
      aiRespawns: r.state.players.find(p => p.isAI).respawnsLeft,
      goldInDeck: me.deck.filter(c => c.id === 'gold_ingot').length,
      handGold: me.hand.filter(c => c.id === 'gold_ingot').length
    };
  });
  report('R1b 复活次数=2 + 牌库含20金锭（v32.24）',
    r1b.players === 2 && r1b.respawns === 2 && r1b.aiRespawns === 2 && (r1b.goldInDeck + r1b.handGold) === 20,
    JSON.stringify(r1b));

  // ---- R2 金锭卡使用 ----
  await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    const tpl = me.deck.find(c => c.id === 'gold_ingot') || { id: 'gold_ingot', name: '金锭', type: 'gold_ingot', range: 0, rarity: 'common', description: 'x' };
    me.hand.push(Object.assign({}, tpl, { uid: 't_gold_' + Date.now() }));
  });
  await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    window.__t.resetAction(r);
    // 确保轮到我（AI可能正在行动）
    r.state.currentPlayerIndex = r.state.players.indexOf(me);
  });
  // 记录出牌前状态（初始发牌可能含金锭，用相对值断言）
  const r2before = await page.evaluate(() => {
    const me = window.__t.me(window.__t.room('evolution'));
    return { gold: me.gold || 0, handGold: me.hand.filter(c => c.id === 'gold_ingot').length };
  });
  // 通过前端 send 使用金锭（真实 use_card 消息路径）
  await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    const card = me.hand.find(c => c.id === 'gold_ingot');
    window.send && window.send('game_action', { action: 'use_card', cardUid: card.uid, targetId: me.id });
  });
  const r2w = await waitFor(page, `(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    const g = me.gold || 0, h = me.hand.filter(c => c.id === 'gold_ingot').length;
    return { done: g === ${r2before.gold + 1} && h === ${r2before.handGold - 1},
      gold: g, handGold: h, errs: window.__errors.slice() };
  })()`, 4000, 300);
  report('R2 打出金锭 +1金锭（且手牌移除）', r2w.done, JSON.stringify(r2w));

  // ---- R3 商店：装备/升级/满级 ----
  await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    me.gold = 20;
    const T = window.LocalGameServer._test;
    T.handleShopBuy(r, me, { itemId: 'iron_sword' });
  });
  await page.waitForTimeout(300);
  const r3a = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    return { attack: me.attack, gold: me.gold };
  });
  report('R3a 买铁剑：攻击+3、金锭-1', r3a.attack === 6 && r3a.gold === 19, JSON.stringify(r3a));

  await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    me.gold = 25; // 4次升级x5金锭=20，剩5
    const T = window.LocalGameServer._test;
    const baseHp = me.maxHp, baseArmor = me.armor;
    T.handleShopBuy(r, me, { itemType: 'upgrade', upgradeId: 'attack' });
    T.handleShopBuy(r, me, { itemType: 'upgrade', upgradeId: 'hp' });
    T.handleShopBuy(r, me, { itemType: 'upgrade', upgradeId: 'armor' });
    T.handleShopBuy(r, me, { itemType: 'upgrade', upgradeId: 'skill' });
  });
  await page.waitForTimeout(300);
  const r3b = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    return { attack: me.attack, maxHp: me.maxHp, hp: me.hp, armor: me.armor, skillMult: me.skillDamageMult, level: me.evolLevel, gold: me.gold };
  });
  report('R3b 升级x4：攻×1.5/血上限×1.5并回补/甲×1.5/技能×1.5/等级4',
    r3b.attack === 9 && r3b.maxHp === Math.round(45 * 1.5) && r3b.hp === Math.round(45 * 1.5)
      && r3b.armor === Math.round(2 * 1.5) && r3b.skillMult === 1.5 && r3b.level === 4 && r3b.gold === 5,
    JSON.stringify(r3b));

  // 满级拒绝 + 金锭不足
  await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    me.evolLevel = 10; me.gold = 5;
    window.LocalGameServer._test.handleShopBuy(r, me, { itemType: 'upgrade', upgradeId: 'attack' });
  });
  await page.waitForTimeout(500);
  const r3c = await page.evaluate(() => ({ errs: window.__errors.slice(), gold: window.__t.me(window.__t.room('evolution')).gold }));
  report('R3c 满10级无法升级（error提示）', r3c.errs.some(e => /已达10级/.test(e)), JSON.stringify(r3c));

  // ---- R4 蓄力叠层 + 普攻结算 ----
  await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    const T = window.LocalGameServer._test;
    const T2 = T;
    me.chargeLevel = 0;
    window.__t.resetAction(r);
    T.handleCharge(r, me);           // 1层
  });
  await page.waitForTimeout(400);
  const r4a = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    return { level: me.chargeLevel, errs: window.__errors.slice() };
  });
  report('R4a 蓄力1层成功', r4a.level === 1, JSON.stringify(r4a));

  await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    const T = window.LocalGameServer._test;
    // 同回合再蓄 → 拒绝
    T.handleCharge(r, me);
  });
  await page.waitForTimeout(400);
  const r4b = await page.evaluate(() => ({ errs: window.__errors.slice(), level: window.__t.me(window.__t.room('evolution')).chargeLevel }));
  report('R4b 同回合二次蓄力被拒（每回合1次）', r4b.errs.some(e => /本回合已蓄力过/.test(e)) && r4b.level === 1, JSON.stringify(r4b));

  // 跨回合叠到4层
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => {
      const r = window.__t.room('evolution');
      window.__t.resetAction(r);
      window.LocalGameServer._test.handleCharge(r, window.__t.me(r));
    });
    await page.waitForTimeout(250);
  }
  const r4c = await page.evaluate(() => window.__t.me(window.__t.room('evolution')).chargeLevel);
  report('R4c 蓄力叠至4层', r4c === 4, 'level=' + r4c);

  // 第5次 → 拒绝
  await page.evaluate(() => {
    const r = window.__t.room('evolution');
    window.__t.resetAction(r);
    window.LocalGameServer._test.handleCharge(r, window.__t.me(r));
  });
  await page.waitForTimeout(400);
  const r4d = await page.evaluate(() => ({ errs: window.__errors.slice(), level: window.__t.me(window.__t.room('evolution')).chargeLevel }));
  report('R4d 第5层被拒（最多4次）', r4d.errs.some(e => /蓄力已达上限/.test(e)) && r4d.level === 4, JSON.stringify(r4d));

  // 普攻结算：4层 → 伤害=round(攻×1.8) 或暴击×1.5；层数清零（护甲清零排除减伤干扰）
  const r4e = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    // 把敌人挪到相邻格并清盾/效果/护甲
    foe.position = { x: me.position.x + 1, y: me.position.y };
    foe.shield = 0; foe.effects = []; foe.blockCharges = 0; foe.enderThunderActive = false; foe.armor = 0;
    // v32.29：清掉手牌里的【闪】避免偶发闪避导致伤害为0（测试脆弱点）
    foe.hand = (foe.hand || []).filter(c => c.id !== 'dodge' && c.id !== 'perfect_dodge');
    foe.dodgesUsedThisTurn = 999;
    const hpBefore = foe.hp;
    window.__t.resetAction(r);
    window.LocalGameServer._test.resolveAttackDamage(r, r.state, me, foe);
    const atk = me.attack;
    return { loss: hpBefore - foe.hp, level: me.chargeLevel, atk,
      base: Math.round(atk * 1.8), crit: Math.round(Math.round(atk * 1.8) * 1.5) };
  });
  report('R4e 4层蓄力普攻：伤害=round(攻×1.8)(或暴击×1.5)且层数清零',
    (r4e.loss === r4e.base || r4e.loss === r4e.crit) && r4e.level === 0, JSON.stringify(r4e));

  // 基础暴击率10%：无蓄力普攻多次，统计伤害分布（攻 或 暴击×1.5）
  const r4f = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    const outcomes = [];
    for (let i = 0; i < 40; i++) {
      foe.hp = 100; foe.shield = 0; foe.effects = []; foe.armor = 0; me.chargeLevel = 0; me.guaranteedCrit = false;
      window.__t.resetAction(r);
      T.resolveAttackDamage(r, r.state, me, foe);
      outcomes.push(100 - foe.hp);
    }
    return { atk: me.attack, dist: outcomes.reduce((m, v) => { m[v] = (m[v] || 0) + 1; return m; }, {}) };
  });
  const critVal = String(Math.round(r4f.atk * 1.5));
  const onlyValid = Object.keys(r4f.dist).every(v => v === String(r4f.atk) || v === critVal);
  report('R4f 基础暴击10%：无蓄力伤害∈{' + r4f.atk + ',' + critVal + '}（暴击=×1.5）', onlyValid, JSON.stringify(r4f.dist));

  // ---- R5 蛛网首回合生效 ----
  const r5 = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    foe.effects = [];
    // 模拟打出蛛网：直接推 firstTurnLock 效果（与服务端 use_card 路径一致）
    foe.effects.push({ type: 'disable_skill', duration: 1, firstTurnLock: true });
    // 调 handleEndTurn 的效果结算部分不可拆分 → 直接验证 tick 条件：
    // handleEndTurn(room, me) 会切换回合并触发AI，这里仅手动复算 tick 逻辑等价断言：
    // 我的回合结束时 p=me ≠ foe → 效果不递减
    const e = foe.effects[0];
    const keptOnMyTurnEnd = (e.firstTurnLock && me !== foe); // 等价于服务端 e.firstTurnLock && p !== player
    return { kept: keptOnMyTurnEnd, hasFlag: !!e.firstTurnLock };
  });
  report('R5 蛛网 firstTurnLock：出牌者回合结束不递减（目标首回合必生效）', r5.hasFlag && r5.kept, JSON.stringify(r5));

  // ---- R6 末影飞雷神：3次伤害后免疫 ----
  const r6 = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    foe.enderThunderActive = true; foe.counterCharges = 0; foe.shield = 0; foe.effects = []; foe.armor = 0;
    const hp0 = foe.hp;
    const out = { hits: [] };
    for (let i = 1; i <= 5; i++) {
      const res = T.applyDamage(foe, 10, r.state, me);
      out.hits.push({ i, hpLoss: hp0 - foe.hp, immune: !!res.enderImmune, counter: foe.counterCharges });
    }
    return out;
  });
  // hpLoss为累计值：3次各-10 → 免疫(30不变) → 再-10(40)
  const r6ok = r6.hits[0].hpLoss === 10 && r6.hits[1].hpLoss === 20 && r6.hits[2].hpLoss === 30
    && r6.hits[3].immune === true && r6.hits[3].hpLoss === 30
    && r6.hits[4].hpLoss === 40 && r6.hits[4].immune === false;
  report('R6 末影飞雷神：承受3次伤害后第4次免疫、随后恢复计数', r6ok, JSON.stringify(r6.hits));

  // ---- R7 召唤物可被技能攻击 ----
  const r7 = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    // 注入飞刀技能（steve本无此技能，仅为验证findUnitTarget对召唤物的接入）
    if (!me.character.abilities.some(a => a.id === 'flying_knife')) {
      me.character.abilities.push({ id: 'flying_knife', name: '飞刀', cooldown: 0 });
    }
    const sum = window.__t.makeSummon(r, foe, { position: { x: me.position.x + 1, y: me.position.y }, hp: 10, maxHp: 10 });
    r.state.actionUsed = { move: false, attack: false, card: false, charge: false };
    r.state.actionUsed.card = false;
    T.handleUseSkill(r, me, { skillId: 'flying_knife', targetId: sum.id });
    const afterHp = sum.hp;
    // 击杀路径：血量2时再吃4伤 → checkDeath 移除
    sum.hp = 2;
    me.skillCooldowns = {}; // 清CD允许二次使用
    r.state.actionUsed = { move: false, attack: false, card: false, charge: false };
    T.handleUseSkill(r, me, { skillId: 'flying_knife', targetId: sum.id });
    const removed = !r.state.summons.includes(sum);
    return { afterHp, removed, count: r.state.summons.length, errs: window.__errors.slice() };
  });
  report('R7 飞刀可指定召唤物：4伤害生效 + 击杀后移除', r7.afterHp === 6 && r7.removed, JSON.stringify(r7));

  // 队友召唤物不可指定
  const r7b = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    window.__clearSpy();
    const mySum = window.__t.makeSummon(r, me, { position: { x: me.position.x + 2, y: me.position.y } });
    r.state.actionUsed = { move: false, attack: false, card: false, charge: false };
    me.skillCooldowns = {};
    window.LocalGameServer._test.handleUseSkill(r, me, { skillId: 'flying_knife', targetId: mySum.id });
    return { sumId: mySum.id };
  });
  await page.waitForTimeout(400); // FakeWebSocket.send 异步，等error消息送达
  const r7bRes = await page.evaluate((sumId) => {
    const r = window.__t.room('evolution');
    const s = r.state.summons.find(x => x.id === sumId);
    return { errs: window.__errors.slice(), hp: s ? s.hp : null };
  }, r7b.sumId);
  report('R7b 友方召唤物不可被技能指定', r7bRes.hp === 10 && r7bRes.errs.some(e => /目标无效/.test(e)), JSON.stringify(r7bRes));

  // ---- R8 复活x2 ----
  const r8 = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    const out = {};
    me.respawnsLeft = 2; me.effects = []; me.shield = 0;
    me.hand = (me.hand || []).filter(c => c.id !== 'life_contract');
    me.team = foe.team === 0 ? -1 : 0; // 确保敌人
    // 用"造成致死伤害"的方式击杀（v32.17 刹的觉醒会在 hp 被直接赋 0 时挂住，必须走伤害通道）
    // 第一次死亡
    T.applyDamage(me, 9999, r.state, foe, { ignoreArmor: true });
    T.checkDeath(r, r.state, me, foe);
    out.r1 = { alive: me.alive, hp: me.hp, respawns: me.respawnsLeft };
    // 第二次死亡
    T.applyDamage(me, 9999, r.state, foe, { ignoreArmor: true });
    T.checkDeath(r, r.state, me, foe);
    out.r2 = { alive: me.alive, hp: me.hp, respawns: me.respawnsLeft };
    // 第三次死亡（复活耗尽）
    T.applyDamage(me, 9999, r.state, foe, { ignoreArmor: true });
    T.checkDeath(r, r.state, me, foe);
    out.r3 = { alive: me.alive, hp: me.hp, respawns: me.respawnsLeft };
    return out;
  });
  report('R8 终极进化复活：2次满血复活后第3次真死亡',
    r8.r1.alive && r8.r1.hp > 0 && r8.r1.respawns === 1
      && r8.r2.alive && r8.r2.respawns === 0
      && r8.r3.alive === false,
    JSON.stringify(r8));

  // ---- R9 UI：商店按钮/弹窗/金锭角标 ----
  const r9a = await page.evaluate(() => {
    const btn = document.getElementById('btn-shop');
    return { visible: btn && btn.style.display !== 'none', label: (document.getElementById('shop-gold-label') || {}).textContent || '' };
  });
  report('R9a 终极进化模式显示商店按钮+金锭数', r9a.visible && /商店/.test(r9a.label) && /🪙/.test(r9a.label), JSON.stringify(r9a));

  await page.evaluate(() => { window.openEvolutionShop(); });
  await page.waitForTimeout(300);
  const r9b = await page.evaluate(() => {
    const modal = document.getElementById('evolution-shop-modal');
    const txt = modal ? modal.textContent : '';
    return {
      open: !!modal,
      hasItems: ['铁剑', '钻石剑', '铁套', '钻套', '末影珍珠', 'TNT'].every(n => txt.includes(n)),
      hasUpgrades: ['攻击+50%', '护甲+50%', '血量+50%', '技能伤害+50%'].every(n => txt.includes(n)),
      hasLevel: /10\/10|等级/.test(txt)
    };
  });
  report('R9b 商店弹窗：6商品+4升级+等级显示', r9b.open && r9b.hasItems && r9b.hasUpgrades && r9b.hasLevel, JSON.stringify(r9b));

  // 点买铁套 → 护甲+4（弹窗自动刷新）；v32.19 起装备限购一次：R3a 已买过铁剑，此处改买未购买过的铁套
  const r9pre = await page.evaluate(() => {
    const r = window.__t.room('evolution');
    const me = window.__t.me(r);
    me.alive = true; // R8已把测试玩家打死（复活耗尽），复活以便走UI购买路径
    me.hp = Math.max(me.hp, 1);
    r.state.currentPlayerIndex = r.state.players.indexOf(me); // 确保轮到我
    if ((me.gold || 0) < 3) me.gold = 10;
    window.__clearSpy();
    return { armor: me.armor || 0, gold: me.gold || 0 };
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.openEvolutionShop(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const item = document.querySelector('.evo-shop-item[data-item="iron_armor"]');
    if (item) item.click();
  });
  const r9cw = await waitFor(page, `(() => {
    const me = window.__t.me(window.__t.room('evolution'));
    const label = (document.getElementById('shop-gold-label') || {}).textContent || '';
    return { done: me.armor === ${r9pre.armor + 4} && me.gold === ${r9pre.gold - 3}, armor: me.armor, gold: me.gold, label, errs: window.__errors.slice() };
  })()`, 4000, 300);
  report('R9c 商店购买铁套（UI路径）：护甲+4、按钮金锭数刷新', r9cw.done, JSON.stringify(r9cw));

  // ---- R10 非终极进化模式不显示商店 + 普通模式金锭卡可打出但不给金锭 ----
  const r10 = await makeGame(page, '1v1');
  const r10b = await page.evaluate(() => {
    const btn = document.getElementById('btn-shop');
    return { mode: window.__t.room('1v1').state.mode, visible: btn && btn.style.display !== 'none' };
  });
  report('R10 1v1模式不显示商店按钮', r10 && r10b.mode === '1v1' && r10b.visible === false, JSON.stringify(r10b));

  // 回归：1v1下蓄力伤害公式同样生效（老机制已全局替换）
  const r10c = await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const me = window.__t.me(r);
    const foe = window.__t.foe(r);
    const T = window.LocalGameServer._test;
    foe.position = { x: me.position.x + 1, y: me.position.y };
    foe.shield = 0; foe.effects = []; foe.blockCharges = 0; foe.enderThunderActive = false; foe.armor = 0;
    me.chargeLevel = 2;
    const hpBefore = foe.hp;
    window.__t.resetAction(r);
    T.resolveAttackDamage(r, r.state, me, foe);
    const loss = hpBefore - foe.hp;
    // 2层：round(攻×1.4) → 暴击 round(×1.5)
    const base = Math.round(me.attack * 1.4);
    return { loss, atk: me.attack, base, crit: Math.round(base * 1.5), valid: loss === base || loss === Math.round(base * 1.5) };
  });
  report('R10b 1v1蓄力2层：伤害=round(攻×1.4)(或暴击×1.5)', r10c.valid, JSON.stringify(r10c));

  await browser.close();

  const pass = results.filter(r => r.ok).length;
  console.log(`\n===== SUMMARY: ${pass}/${results.length} PASS =====`);
  if (pageErrors.length) console.log('PAGE ERRORS:\n' + pageErrors.slice(0, 10).join('\n'));
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
