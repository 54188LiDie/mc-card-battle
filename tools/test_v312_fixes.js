/**
 * v31.2 批量改动验证（headless playwright）
 * 覆盖：
 *  A. 角色/CD/description：史蒂夫门板CD1、末影珍珠CD2、矿车CD2；blood大招3段8伤害
 *  B. 卡组：10金苹果/5治疗药水/5放方块/3TNT；箱子矿车与TNT矿车不在牌库（craftOnly）；起手4张不重复
 *  C. 新卡效果：残骸裹身+4护甲 / 天赐良击5伤+减半护甲 / 附魔金苹果回血5×5回合 / 血刀20%吸血 / 伤害吸收100盾每回合-20
 *  D. 合成：箱子+矿车=箱子矿车；TNT+矿车=TNT矿车
 *  E. 生命之契：死亡瞬间强行回1血不死
 *  F. blood：每次使用技能充能+1
 *  G. 全模式无友伤 + 猪灵祭司大招打队友转化为治疗
 *  H. 箱子矿车每回合多抽1张
 *  I. AI选人不重复
 *  J. 风暴猎人：玩家自选3名AI队友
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
          if (ev === 'turn_change') window.__events.push({ ev, pid: d.currentPlayerId, drawn: d.drawnCards });
          else if (ev === 'heal') window.__events.push({ ev, pid: d.targetId, heal: d.heal, gd: !!d.gloriousDays });
          else if (ev === 'life_contract_save') window.__events.push({ ev, pid: d.playerId });
        }
        if (m.type === 'error') window.__errors.push(m.data && m.data.message);
      }
    } catch (e) {}
    return m;
  };
})();`;

// 页面内工具：取房间 / 取我的ws / 造卡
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
  },
  card(over) {
    return Object.assign({ uid: 'card_t_' + Math.random().toString(36).slice(2, 9), rarity: 'rare', range: 3 }, over);
  },
  C: {
    debris:   { id: 'debris_wrap', name: '残骸裹身', type: 'armor_buff', range: 3, armorGain: 4 },
    divine:   { id: 'divine_strike', name: '天赐良击', type: 'damage', value: 5, range: 3, armorShred: 0.5 },
    apple:    { id: 'enchanted_golden_apple', name: '附魔金苹果', type: 'regen_strong', range: 3, value: 5, duration: 5 },
    blood:    { id: 'blood_blade', name: '血刀', type: 'lifesteal_buff', range: 3, lifesteal: 0.2 },
    absorb:   { id: 'absorption', name: '伤害吸收', type: 'shield_absorb', range: 3, value: 100, decay: 20 },
    chest:    { id: 'chest', name: '箱子', type: 'draw', value: 2, range: 3 },
    cart:     { id: 'minecart', name: '矿车', type: 'disable_draw', range: 3, duration: 1 },
    tnt:      { id: 'tnt', name: 'TNT', type: 'damage', value: 10, range: 3 },
    contract: { id: 'life_contract', name: '生命之契', type: 'life_contract', range: 0 }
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

// 通过UI创建 AI 对局
async function makeGame(page, mode, charId, opt) {
  opt = opt || {};
  await page.goto('http://127.0.0.1:8899/index.html?v=21', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(SPY);
  await page.evaluate(HELPERS);
  await page.evaluate(m => { window.selectMode(m, null); }, mode);
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(350);
  await page.click('.character-card[data-char-id="' + charId + '"]');
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(250);
  return waitFor(page, `(() => { window.__t && (window.__t = window.__t); const r = window.__t.room('${mode}'); return { done: !!r }; })()`, 25000, 500);
}

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.on('pageerror', e => console.log('PAGE_ERROR:', String(e).slice(0, 200)));

  // ============================================================
  // 测试1：定义/CD/卡组（1v1 史蒂夫）
  // ============================================================
  await makeGame(page, '1v1', 'steve');
  await page.evaluate(() => { window.startGame(true); });
  let ready = await waitFor(page, `(() => { const r = window.__t.room('1v1'); return { done: !!r && r.state.players.length >= 2 && r.state.currentPlayerIndex === 0 }; })()`, 25000, 600);
  report('1v1对局创建（史蒂夫先手）', ready.done, JSON.stringify(ready));

  const defCheck = await page.evaluate(() => {
    const d = window.CHARACTER_DEFINITIONS;
    const st = d['steve'].abilities.map(a => a.id + ':' + a.cd);
    const ba = d['blood_abyss'].ultimate.description;
    return { steve: st, baDesc: ba };
  });
  report('史蒂夫CD：门板1 / 末影珍珠2 / 矿车2', defCheck.steve.join(',') === 'door_shield:1,ender_pearl:2,minecart:2', defCheck.steve.join(','));
  report('blood大招描述：3段8伤害', defCheck.baDesc.indexOf('3段8') !== -1, defCheck.baDesc.slice(0, 60));

  const deckCheck = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    const all = me.deck.concat(me.hand);
    const cnt = (id) => all.filter(c => c.id === id).length;
    const handIds = me.hand.map(c => c.id);
    return {
      golden: cnt('golden_apple'), potion: cnt('heal_potion_1'), block: cnt('block'), tnt: cnt('tnt'),
      chestCart: cnt('chest_minecart'), tntCart: cnt('tnt_minecart'), lifeSpirit: cnt('life_spirit'),
      handLen: me.hand.length, handDistinct: new Set(handIds).size
    };
  });
  report('卡组：10金苹果', deckCheck.golden === 10, 'n=' + deckCheck.golden);
  report('卡组：5治疗药水', deckCheck.potion === 5, 'n=' + deckCheck.potion);
  report('卡组：5放方块', deckCheck.block === 5, 'n=' + deckCheck.block);
  report('卡组：3TNT', deckCheck.tnt === 3, 'n=' + deckCheck.tnt);
  report('牌库不含箱子矿车/TNT矿车（只能合成）', deckCheck.chestCart === 0 && deckCheck.tntCart === 0, JSON.stringify(deckCheck));
  report('抽牌优化：起手4张互不相同', deckCheck.handLen === 4 && deckCheck.handDistinct === 4, 'hand=' + deckCheck.handLen + ' distinct=' + deckCheck.handDistinct);

  // ============================================================
  // 测试2：新卡效果（同一局，我的回合内）
  // ============================================================
  const setup = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    const foe = room.state.players.find(p => p.isAI);
    // 布局：贴近对手
    me.position = { x: 1, y: 1 };
    foe.position = { x: 1, y: 2 };
    me.armor = 2; me.hp = 30; me.shield = 0; me.lifesteal = 0;
    me.chestMinecartActive = true;
    foe.armor = 4; foe.hp = 45;
    const C = window.__t.C;
    me.hand = [
      window.__t.card(C.debris), window.__t.card(C.divine), window.__t.card(C.apple),
      window.__t.card(C.blood), window.__t.card(C.absorb),
      window.__t.card(C.chest), window.__t.card(C.cart), window.__t.card(C.tnt), window.__t.card(C.contract)
    ];
    return { meId: me.id, foeId: foe.id, foeHp: foe.hp, foeArmor: foe.armor, armor: me.armor };
  });

  async function useCard(page, cardId, targetId) {
    return page.evaluate(([cid, tid]) => {
      const room = window.__t.room('1v1');
      const me = window.__t.me(room);
      const card = me.hand.find(c => c.id === cid);
      if (!card) return { ok: false, reason: 'no-card' };
      window.__t.send(room, { action: 'use_card', cardUid: card.uid, targetId: tid });
      return { ok: true, uid: card.uid };
    }, [cardId, targetId]);
  }

  // 残骸裹身
  await useCard(page, 'debris_wrap', setup.meId);
  await page.waitForTimeout(350);
  let st = await page.evaluate(() => { const me = window.__t.me(window.__t.room('1v1')); return { armor: me.armor } });
  report('新卡·残骸裹身：+4护甲', st.armor === setup.armor + 4, 'armor ' + setup.armor + '→' + st.armor);

  // 天赐良击
  await useCard(page, 'divine_strike', setup.foeId);
  await page.waitForTimeout(350);
  st = await page.evaluate(() => {
    const r = window.__t.room('1v1');
    const foe = r.state.players.find(p => p.isAI);
    return { armor: foe.armor, hp: foe.hp };
  });
  report('新卡·天赐良击：伤害5 + 护甲减半', st.armor === Math.floor(setup.foeArmor / 2) && st.hp < setup.foeHp, 'foeArmor ' + setup.foeArmor + '→' + st.armor + ', hp ' + setup.foeHp + '→' + st.hp);

  // 附魔金苹果 / 血刀 / 伤害吸收
  await useCard(page, 'enchanted_golden_apple', setup.meId);
  await page.waitForTimeout(250);
  await useCard(page, 'blood_blade', setup.meId);
  await page.waitForTimeout(250);
  await useCard(page, 'absorption', setup.meId);
  await page.waitForTimeout(350);
  st = await page.evaluate(() => {
    const me = window.__t.me(window.__t.room('1v1'));
    const eff = (me.effects || []).find(e => e.type === 'regen_strong');
    return { regen: eff ? eff.duration : null, regenHeal: eff ? eff.heal : null, lifesteal: me.lifesteal, shield: me.shield, abs: me.absorptionShield };
  });
  report('新卡·附魔金苹果：每回合回5血持续5回合', st.regen === 5 && st.regenHeal === 5, JSON.stringify(st));
  report('新卡·血刀：+20%吸血', Math.abs(st.lifesteal - 0.2) < 0.001, 'lifesteal=' + st.lifesteal);
  report('新卡·伤害吸收：100护盾', st.shield === 100 && st.abs === 100, 'shield=' + st.shield + ' abs=' + st.abs);

  // 血刀吸血验证：拉高攻击力后普攻（把对手中立化，排除闪避/弹反/护盾干扰）
  const ls = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    const foe = room.state.players.find(p => p.isAI);
    me.attack = 10; me.hp = 20; me.parryCharges = 0;
    // 强制对手为普通史蒂夫并清空防御资源，保证本次普攻必定命中
    foe.characterId = 'steve';
    foe.character = window.CHARACTER_DEFINITIONS['steve'];
    foe.armor = 0; foe.shield = 0; foe.blockCharges = 0; foe.enderThunderActive = false;
    foe.hand = []; foe.effects = []; foe.hp = 45; foe.alive = true;
    room.state.actionUsed = { move: false, attack: false, card: false, charge: false };
    window.__t.send(room, { action: 'attack', targetId: foe.id });
    return { beforeHp: 20, beforeFoeHp: foe.hp };
  });
  await page.waitForTimeout(400);
  st = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    const foe = room.state.players.find(p => p.isAI);
    return { hp: me.hp, foeHp: foe.hp };
  });
  report('血刀生效：普攻造成伤害并按20%回血', st.foeHp < ls.beforeFoeHp && st.hp > ls.beforeHp, 'me 20→' + st.hp + ', foe ' + ls.beforeFoeHp + '→' + st.foeHp);

  // 血刀/护盾保留：把敌人移远，结束回合验证吸收护盾衰减与苹果回血
  const beforeEnd = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    const foe = room.state.players.find(p => p.isAI);
    foe.position = { x: 7, y: 7 };
    return { hp: me.hp, shield: me.shield, abs: me.absorptionShield, maxHp: me.maxHp };
  });
  await page.evaluate(() => { const room = window.__t.room('1v1'); window.__t.send(room, { action: 'end_turn' }); });
  await page.waitForTimeout(1400);
  st = await page.evaluate(() => {
    const me = window.__t.me(window.__t.room('1v1'));
    return { hp: me.hp, shield: me.shield, abs: me.absorptionShield };
  });
  report('回合结束：伤害吸收护盾-20', st.abs === beforeEnd.abs - 20, 'abs ' + beforeEnd.abs + '→' + st.abs);
  report('回合结束：附魔金苹果回5血', st.hp === Math.min(beforeEnd.maxHp, beforeEnd.hp + 5), 'hp ' + beforeEnd.hp + '→' + st.hp);

  const drawn = await waitFor(page, `(() => {
    const room = window.__t.room('1v1');
    if (!room) return { done: false };
    const me = window.__t.me(room);
    const e = window.__events.filter(x => x.ev === 'turn_change' && x.pid === me.id);
    return { done: e.length > 0, drawn: e.length ? e[e.length - 1].drawn : null };
  })()`, 60000, 1000);
  report('箱子矿车：每回合多抽1张（回合抽牌=2）', drawn.done && drawn.drawn === 2, 'drawnCards=' + drawn.drawn);

  // ============================================================
  // 测试3：合成（箱子+矿车 / TNT+矿车）
  // ============================================================
  await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    me.hand = [window.__t.card(window.__t.C.chest), window.__t.card(window.__t.C.cart)];
  });
  const crafted1 = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    window.__t.myWs(room).send(JSON.stringify({ type: 'craft_card', data: { resultId: 'chest_minecart' } }));
    return true;
  });
  await page.waitForTimeout(500);
  st = await page.evaluate(() => {
    const me = window.__t.me(window.__t.room('1v1'));
    return { ids: me.hand.map(c => c.id) };
  });
  report('合成：箱子+矿车 → 箱子矿车', crafted1 && st.ids.includes('chest_minecart') && !st.ids.includes('chest') && !st.ids.includes('minecart'), JSON.stringify(st.ids));

  await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    me.hand = [window.__t.card(window.__t.C.tnt), window.__t.card(window.__t.C.cart)];
  });
  await page.evaluate(() => {
    const room = window.__t.room('1v1');
    window.__t.myWs(room).send(JSON.stringify({ type: 'craft_card', data: { resultId: 'tnt_minecart' } }));
  });
  await page.waitForTimeout(500);
  st = await page.evaluate(() => {
    const me = window.__t.me(window.__t.room('1v1'));
    return { ids: me.hand.map(c => c.id) };
  });
  report('合成：TNT+矿车 → TNT矿车', st.ids.includes('tnt_minecart') && !st.ids.includes('tnt'), JSON.stringify(st.ids));

  // ============================================================
  // 测试4：生命之契（死亡保护）
  // ============================================================
  await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    me.hp = 1;
    me.armor = 0; me.shield = 0;
    me.effects = [{ type: 'burn', damage: 5, duration: 1 }];
    me.hand = [window.__t.card(window.__t.C.contract)];
  });
  await page.evaluate(() => { const room = window.__t.room('1v1'); window.__t.send(room, { action: 'end_turn' }); });
  await page.waitForTimeout(1600);
  st = await page.evaluate(() => {
    const me = window.__t.me(window.__t.room('1v1'));
    return { hp: me.hp, alive: me.alive, hasContract: me.hand.some(c => c.id === 'life_contract') };
  });
  report('生命之契：死亡瞬间强行回1血不死', st.hp === 1 && st.alive === true && st.hasContract === false, JSON.stringify(st));

  // ============================================================
  // 测试5：blood 每次使用技能充能+1
  // ============================================================
  await makeGame(page, '1v1', 'steve');
  await page.evaluate(() => { window.startGame(true); });
  ready = await waitFor(page, `(() => { const r = window.__t.room('1v1'); return { done: !!r && r.state.currentPlayerIndex === 0 }; })()`, 25000, 600);
  const blood = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    me.characterId = 'blood_abyss';
    me.character = window.CHARACTER_DEFINITIONS['blood_abyss'];
    me.skillCooldowns = {};
    me.bloodAssaultCharges = 0;
    window.__t.send(room, { action: 'use_skill', skillId: 'parry' });
    return { ok: true };
  });
  await page.waitForTimeout(600);
  st = await page.evaluate(() => {
    const me = window.__t.me(window.__t.room('1v1'));
    return { charges: me.bloodAssaultCharges, cd: (me.skillCooldowns || {}).parry };
  });
  report('blood：使用技能充能+1', blood.ok && st.charges === 1, JSON.stringify(st));

  // ============================================================
  // 测试6：2v2 无友伤 + 猪灵祭司大招治疗队友
  // ============================================================
  await makeGame(page, '2v2', 'steve');
  await page.evaluate(() => { window.startGame(true); });
  ready = await waitFor(page, `(() => { const r = window.__t.room('2v2'); return { done: !!r && r.state.currentPlayerIndex === 0 && r.state.players.length === 4 }; })()`, 25000, 600);

  const ff = await page.evaluate(() => {
    const room = window.__t.room('2v2');
    const me = window.__t.me(room);
    const ally = room.state.players.find(p => p.team === me.team && p.id !== me.id);
    const foe = room.state.players.find(p => p.team !== me.team);
    // 玩家化身猪灵祭司；先【不开大招】验证纯无友伤
    me.characterId = 'piglin_priest';
    me.character = window.CHARACTER_DEFINITIONS['piglin_priest'];
    me.attack = 2; me.gloriousDaysActive = 0;
    me.position = { x: 3, y: 3 };
    ally.position = { x: 3, y: 4 };
    ally.hp = 10; ally.maxHp = 32;
    foe.position = { x: 3, y: 5 };
    foe.hp = 60; foe.armor = 0;
    // 直接普攻队友（大招未开，应被无友伤拦截）
    window.__t.send(room, { action: 'attack', targetId: ally.id });
    return { allyId: ally.id, foeId: foe.id, allyHp: ally.hp, foeHp: foe.hp };
  });
  await page.waitForTimeout(500);
  st = await page.evaluate(() => {
    const room = window.__t.room('2v2');
    const me = window.__t.me(room);
    const ally = room.state.players.find(p => p.team === me.team && p.id !== me.id);
    return { allyHp: ally.hp, errs: window.__errors.slice(-3) };
  });
  report('无友伤：普攻队友被拦截（队友未掉血）', st.allyHp === ff.allyHp, 'allyHp=' + st.allyHp + ' errs=' + JSON.stringify(st.errs));

  // 猪灵祭司大招AOE：开启大招后攻击敌人，2格内队友因友伤转为治疗
  await page.evaluate((foeId) => {
    const room = window.__t.room('2v2');
    const me = window.__t.me(room);
    me.gloriousDaysActive = 3;
    window.__t.send(room, { action: 'attack', targetId: foeId });
  }, ff.foeId);
  await page.waitForTimeout(700);
  st = await page.evaluate(() => {
    const room = window.__t.room('2v2');
    const me = window.__t.me(room);
    const ally = room.state.players.find(p => p.team === me.team && p.id !== me.id);
    const foe = room.state.players.find(p => p.team !== me.team);
    const healEv = window.__events.filter(e => e.ev === 'heal' && e.gd).length;
    return { allyHp: ally.hp, foeHp: foe.hp, healEv: healEv };
  });
  report('祭司大招：AOE波及队友转化为治疗（队友回血）', st.allyHp > ff.allyHp && st.healEv > 0, 'allyHp ' + ff.allyHp + '→' + st.allyHp + ' healEvent=' + st.healEv);
  report('祭司大招：AOE仍对敌人造成伤害', st.foeHp < ff.foeHp, 'foeHp ' + ff.foeHp + '→' + st.foeHp);

  // ============================================================
  // 测试7：AI选人不重复（2v2 连开3局）
  // ============================================================
  let distinctOK = true;
  const distinctDetails = [];
  for (let i = 0; i < 3; i++) {
    await page.goto('http://127.0.0.1:8899/index.html?v=21', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
    await page.evaluate(SPY);
    await page.evaluate(HELPERS);
    await page.evaluate(() => { window.selectMode('2v2', null); });
    await page.waitForTimeout(400);
    await page.evaluate(() => { window.selectMap('random', null); });
    await page.waitForTimeout(300);
    await page.click('.character-card[data-char-id="steve"]');
    await page.waitForTimeout(200);
    await page.evaluate(() => { window.confirmCharacter(); });
    await page.waitForTimeout(200);
    await page.evaluate(() => { window.startGame(true); });
    await waitFor(page, `(() => { const r = window.__t.room('2v2'); return { done: !!r && r.state.players.length === 4 }; })()`, 20000, 500);
    const chars = await page.evaluate(() => {
      const r = window.__t.room('2v2');
      return r.state.players.map(p => p.characterId);
    });
    const aiChars = chars.slice(1);
    const uniq = new Set(aiChars).size === aiChars.length;
    const notPlayer = aiChars.every(c => c !== chars[0]);
    distinctDetails.push(chars.join(',') + (uniq && notPlayer ? ' OK' : ' DUP'));
    if (!uniq || !notPlayer) distinctOK = false;
  }
  report('AI选人：3名AI角色互不重复且不同于玩家', distinctOK, distinctDetails.join(' | '));

  // ============================================================
  // 测试8：风暴猎人——玩家自选3名AI队友
  // ============================================================
  await page.goto('http://127.0.0.1:8899/index.html?v=21', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.evaluate(SPY);
  await page.evaluate(HELPERS);
  await page.evaluate(() => { window.selectMode('boss', null); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(350);
  await page.click('.character-card[data-char-id="steve"]');
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(400);
  const modalInfo = await page.evaluate(() => {
    const modal = document.getElementById('boss-team-modal');
    const cards = Array.from(document.querySelectorAll('.boss-team-card'));
    return { exists: !!modal, count: cards.length, names: cards.map(c => c.querySelector('.boss-team-name').textContent) };
  });
  report('风暴猎人：确认角色后弹出AI队友选择（8名候选）', modalInfo.exists && modalInfo.count === 8, JSON.stringify(modalInfo));

  const picked = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.boss-team-card'));
    const chosen = [];
    [2, 5, 0].forEach(i => { if (cards[i]) { cards[i].click(); chosen.push(cards[i].querySelector('.boss-team-name').textContent); } });
    return chosen;
  });
  await page.waitForTimeout(300);
  const pickedCount = await page.evaluate(() => document.querySelectorAll('.boss-team-card.picked').length);
  report('风暴猎人：可勾选3名队友', pickedCount === 3, 'picked=' + pickedCount + ' chosen=' + JSON.stringify(picked));

  await page.evaluate(() => { document.getElementById('boss-team-start').click(); });
  ready = await waitFor(page, `(() => { const r = window.__t.room('boss'); return { done: !!r && r.state.players.length === 5 }; })()`, 25000, 600);
  const bossTeam = await page.evaluate(() => {
    const r = window.__t.room('boss');
    const hunters = r.state.players.filter(p => !p.isBoss);
    return { human: hunters[0].characterName, ai: hunters.slice(1).map(p => p.characterName), ids: hunters.map(p => p.characterId) };
  });
  const matched = picked.every(n => bossTeam.ai.indexOf(n) !== -1);
  report('风暴猎人：AI队友为我所选角色', ready.done && matched && bossTeam.ai.length === 3, 'picked=' + JSON.stringify(picked) + ' actual=' + JSON.stringify(bossTeam.ai));

  // ============================================================
  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.name));
  await browser.close();
  process.exit(0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
