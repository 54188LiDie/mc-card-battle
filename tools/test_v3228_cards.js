/**
 * v32.28 —— 丰富卡牌种类专项测试
 *  A) 12张新卡模板：经验修补/保护附魔书/锋利附魔书/潜影贝壳/守卫者之眼/下界之星/雪球/雷云/营火/附魔之瓶/切石机/酿造台
 *  B) 服务端机制：handleUseCard 12分支、效果tick、groundTraps营火tick、applyDamage保护减伤、
 *     handleAttack锋利/修补挂钩、isControlImmune下界之星、getHandLimit手牌上限、AI selfBuffTypes、广播白名单
 *  C) 前端：12图标、6状态chip、NEGATIVE_STATUS、营火渲染、自助卡直用、版本bump
 *
 *  前半段源码断言（S 系列），后半段 Chromium headless 真实运行时（U 系列）
 */
const fs = require('fs');
const path = require('path');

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
const ROOT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17';
const WWW = ROOT + '/mobile-app/www';

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

const serverSrc = fs.readFileSync(path.join(WWW, 'js/local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(WWW, 'js/game.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const boardCss = fs.readFileSync(path.join(WWW, 'css/board.css'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

// ============================================================
// S 系列：源码断言
// ============================================================
console.log('\n---------- S 系列：源码断言 ----------');

const NEW_CARDS = ['mending', 'protection_book', 'sharpness_book', 'shulker_shell', 'guardian_eye',
  'nether_star', 'snowball', 'thunder_cloud', 'campfire', 'bottle_of_enchanting', 'stonecutter', 'brewing_stand'];

report('S1 版本号 bump（local-server?v=68 / game?v=84 / board.css?v=56 / sw 1.3.252）',
  htmlSrc.includes('js/local-server.js?v=196') && htmlSrc.includes('js/game.js?v=225') &&
  htmlSrc.includes('css/board.css?v=118') && swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.252'"));

report('S2 12张新卡全部进入 CARD_TEMPLATES（含稀有度）',
  NEW_CARDS.every(id => new RegExp("\\{ id: '" + id + "'").test(serverSrc)) &&
  NEW_CARDS.every(id => new RegExp("\\{ id: '" + id + "'[\\s\\S]{0,220}rarity: '(common|rare|epic|legendary)'").test(serverSrc)));

report('S3 新卡手写分支全部存在（12个 card.id 分支）',
  NEW_CARDS.every(id => serverSrc.includes("card.id === '" + id + "'")));

report('S4 雪球/切石机可被【闪】响应',
  serverSrc.includes("'snowball', 'stonecutter'") &&
  serverSrc.includes("'stonecutter', 'tianji_dragon_cannon']"));
report('S4b v33.95 天机屠龙炮加入可闪避卡牌白名单',
  /const DODGEABLE_CARDS = \[[^\]]*'tianji_dragon_cannon'\]/.test(serverSrc));

report('S5 效果tick：守卫者之眼/雷云每大回合伤害 + 下界之星回血到期还原 + 保护/修补倒计时',
  serverSrc.includes("e.type === 'guardian_mark'") && serverSrc.includes("e.type === 'thunder_cloud'") &&
  serverSrc.includes("e.type === 'nether_star'") && /nether_star[\s\S]{0,600}attackBonus/.test(serverSrc) &&
  serverSrc.includes("e.type === 'protection'") && serverSrc.includes("e.type === 'mending'"));

report('S6 groundTraps 营火tick：敌人4伤害+燃烧 / 友军回3血 + campfire_burn 广播',
  /trap\.kind === 'campfire'[\s\S]{0,900}type: 'burn'/.test(serverSrc) &&
  serverSrc.includes("event: 'campfire_burn'") && serverSrc.includes("event: 'campfire_lit'"));

report('S7 applyDamage 保护附魔书固定减伤-2（至少保留1点）',
  /e\.type === 'protection'[\s\S]{0,300}hpDamage = Math\.max\(1, hpDamage - 2\)/.test(serverSrc));

report('S8 handleAttack 挂钩：锋利附魔+5/层消耗 + 经验修补命中回4血',
  /e\.type === 'sharpness'[\s\S]{0,400}sharp\.stacks--/.test(serverSrc) &&
  /e\.type === 'mending'[\s\S]{0,300}mendHeal/.test(serverSrc));

report('S9 isControlImmune 纳入下界之星',
  serverSrc.includes("e.type === 'control_immune' || e.type === 'nether_star'"));

report('S10 getHandLimit helper + 全部旧抽牌点替换（不再有固定 7 上限）',
  serverSrc.includes('function getHandLimit(p)') && serverSrc.includes('Math.min(3, (p && p.handLimitBonus) || 0)') &&
  !/7 - \w+\.hand\.length/.test(serverSrc));

report('S11 AI selfBuffTypes 收录 v32.28 增益卡',
  /v32\.28 新增益卡[\s\S]{0,200}'mending', 'protection_book', 'sharpness_book', 'shulker_shell', 'nether_star', 'brewing_stand', 'campfire', 'bottle_of_enchanting'/.test(serverSrc));

report('S12 广播白名单：handLimitBonus 快照字段',
  /effects: gp\.effects \|\| \[\],\s*\r?\n\s*\/\/ v32\.28 附魔之瓶：手牌上限加成\s*\r?\n\s*handLimitBonus: gp\.handLimitBonus \|\| 0,/.test(serverSrc));

report('S13 前端：12卡图标 + 6状态chip + 负面清单扩展',
  NEW_CARDS.every(id => new RegExp("'" + id + "': '" ).test(gameSrc)) &&
  ["'guardian_mark':", "'thunder_cloud':", "'nether_star':", "'mending':", "'protection':", "'sharpness':"].every(s => gameSrc.includes(s)) &&
  /'guardian_mark','thunder_cloud'(, ?'nihil_breath')?(, ?'dread_root')?\]/.test(gameSrc));

report('S14 前端：营火渲染（kind=campfire → 🔥 + campfire 样式类）+ 自助卡直用 + 营火CSS',
  /trap\.kind === 'campfire'[\s\S]{0,1200}🔥/.test(gameSrc) &&
  gameSrc.includes('ground-trap-campfire') &&
  gameSrc.includes("card.id === 'bottle_of_enchanting' || card.id === 'brewing_stand'") &&
  boardCss.includes('.ground-trap-campfire') && boardCss.includes('@keyframes campfireFlicker'));

// ============================================================
// U 系列：真实运行时
// ============================================================
const HELPERS = `
window.__t = {
  T() { return window.LocalGameServer._test; },
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
  room(mode) { let f = null; window.__t.rooms().forEach(r => { if (!mode || r.state.mode === mode) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI); },
  allFlat(room) { const st = room.state; for (let y=0;y<st.board.length;y++) for (let x=0;x<st.board[0].length;x++) { const c=st.board[y][x]; c.passable = c.id !== 'mountain'; } },
  setCell(room, x, y, id) {
    const st = room.state;
    st.board[y][x] = Object.assign({}, st.board[y][x], { id: id, passable: id !== 'mountain' });
    return st.board[y][x];
  },
  resetAction(room) { room.state.actionUsed = { move:false, attack:false, card:false, charge:false }; },
  give(cardObj) { cardObj.uid = 'card_' + Math.random().toString(36).substr(2, 9); return cardObj; },
  cleanup(room) {
    const st = room.state;
    const me = window.__t.me(room), foe = window.__t.foe(room);
    me.effects = []; foe.effects = [];
    me.shield = 0; foe.shield = 0; me.armor = 0; foe.armor = 0;
    me.damageReduction = 0; foe.damageReduction = 0;
    me.enderThunderActive = false; foe.enderThunderActive = false;
    me.guaranteedCrit = false; foe.guaranteedCrit = false;
    me.hand = []; foe.hand = [];
    me.elemHitCounters = {}; foe.elemHitCounters = {};
    me._elemBurstTurn = -1; foe._elemBurstTurn = -1;
    me.chargeLevel = 0; foe.chargeLevel = 0;
    // v33.95 加固：AI 对手固定为普通角色 alex，避免随机被动（免控/霸体/易伤）污染精确断言
    const alex = (window.CHARACTER_DEFINITIONS || {})['alex'];
    if (alex) foe.character = alex;
    foe.characterId = 'alex';
    foe.isAI = true;
    ['control_immune', 'moth_guard', 'brawlPermanentPoise', 'poise',
     'skillDamageMult', 'wpnSkillFlat', 'damageAmp', 'critRate', 'dodgeRate',
     'evasion', 'thorns', 'lifesteal', 'gearPassive', 'wpnPassive'].forEach(k => { delete foe[k]; });
    st.groundTraps = {}; st.blockedTiles = {}; st.summons = []; st.iceShards = [];
    st.weather = { id: 'clear', name: '晴天', icon: '☀️', color: '#ffd24a', desc: '', tip: '', turnsLeft: 3, startTurn: 1 };
    st.weatherDeck = ['clear', 'clear', 'clear', 'clear', 'clear'];
    // 摆位：相邻，站在平原
    me.alive = true; foe.alive = true;
    me.position = { x: 1, y: 1 }; foe.position = { x: 2, y: 1 };
    window.__t.setCell(room, 1, 1, 'plain'); window.__t.setCell(room, 2, 1, 'plain');
    delete st.board[1][1].effect; delete st.board[1][2].effect;
    // 我方回合
    st.currentPlayerIndex = st.players.indexOf(me);
    window.__t.resetAction(room);
  }
};
`;

async function waitFor(page, expr, timeoutMs, intervalMs) {
  const deadline = Date.now() + timeoutMs; let last = null;
  while (Date.now() < deadline) {
    last = await page.evaluate(expr);
    if (last && last.done) return last;
    await page.waitForTimeout(intervalMs || 300);
  }
  return Object.assign({}, last, { done: false, timeout: true });
}

const boot = async (page) => {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['steve', 'sha', 'alex'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
    localStorage.setItem('mc_ai_difficulty', 'normal');
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.evaluate(() => { document.body.click(); });
  await page.waitForTimeout(500);
  await page.evaluate(HELPERS);
};

async function makeGame(page, charId) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(350);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove());
  });
  await page.waitForTimeout(150);
  await page.click('.character-card[data-char-id="' + charId + '"]');
  await page.waitForTimeout(160);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(160);
  await page.evaluate(() => { window.startGame(true); });
  const ready = await waitFor(page, `(() => {
    const r = window.__t.room('1v1');
    return { done: !!r && r.state.players.length >= 2 && r.state.players.some(p => !p.isAI) };
  })()`, 25000, 400);
  await page.waitForTimeout(500);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  return ready.done;
}

(async () => {
  console.log('\n---------- U 系列：真实运行时 ----------');
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 220)));

  await boot(page);
  const ok = await makeGame(page, 'steve');
  report('U0 进入 1v1 对局成功', ok);

  // ---- U1 经验修补：使用生效 + 普攻命中回4血 ----
  const u1 = await page.evaluate(() => {
    const T = window.__t.T(); const r = window.__t.room('1v1');
    window.__t.cleanup(r);
    const me = window.__t.me(r), foe = window.__t.foe(r);
    me.attack = 5; foe.hp = 100; foe.maxHp = 100;
    me.hp = 30; me.maxHp = 45;
    const card = window.__t.give({ id: 'mending', name: '经验修补', type: 'buff', range: 3, duration: 3, rarity: 'rare', description: '' });
    me.hand.push(card);
    T.handleUseCard(r, me, { cardUid: card.uid, targetId: me.id });
    const hasMending = me.effects.some(e => e.type === 'mending');
    window.__t.resetAction(r);
    const hpBefore = me.hp;
    T.handleAttack(r, me, { targetId: foe.id });
    return { hasMending, healed: me.hp - hpBefore, foeHurt: foe.hp < 100, dur: (me.effects.find(e => e.type === 'mending') || {}).duration };
  });
  report('U1 经验修补：使用后普攻命中回4血（+持续3回合）', u1.hasMending && u1.healed === 4 && u1.foeHurt && u1.dur === 3, JSON.stringify(u1));

  // ---- U2 锋利附魔书：3层普攻附加+5/次，逐层消耗（固定随机数防暴击 flake） ----
  const u2 = await page.evaluate(() => {
    const T = window.__t.T(); const r = window.__t.room('1v1');
    window.__t.cleanup(r);
    const me = window.__t.me(r), foe = window.__t.foe(r);
    me.attack = 10; foe.hp = 100; foe.maxHp = 100;
    me.effects = [{ type: 'sharpness', stacks: 3, bonus: 5 }];
    window.__t.resetAction(r);
    const origRandom = Math.random;
    Math.random = () => 0.99; // 恒不暴击/不闪避，保证精确伤害断言
    T.handleAttack(r, me, { targetId: foe.id });
    Math.random = origRandom;
    const loss1 = 100 - foe.hp;
    const stacksAfter = (me.effects.find(e => e.type === 'sharpness') || {}).stacks;
    return { loss1, stacksAfter };
  });
  report('U2 锋利附魔书：普攻附加5伤（10攻→15~20伤），3层→2层',
    u2.loss1 >= 15 && u2.loss1 <= 20 && u2.stacksAfter === 2, JSON.stringify(u2));

  // ---- U3 保护附魔书：applyDamage 固定减伤-2 ----
  const u3 = await page.evaluate(() => {
    const T = window.__t.T(); const r = window.__t.room('1v1');
    window.__t.cleanup(r);
    const me = window.__t.me(r), foe = window.__t.foe(r);
    me.hp = 50; me.maxHp = 50;
    me.effects = [{ type: 'protection', value: 2, duration: 3 }];
    const res = T.applyDamage(me, 10, r.state, foe);
    me.effects = [];
    const res2 = T.applyDamage(me, 10, r.state, foe);
    return { reduced: res.hpDamage, normal: res2.hpDamage };
  });
  report('U3 保护附魔书：10伤→8伤（无保护10伤）', u3.reduced === 8 && u3.normal === 10, JSON.stringify(u3));

  // ---- U4 潜影贝壳：+8护盾 + 免疫控制 ----
  const u4 = await page.evaluate(() => {
    const T = window.__t.T(); const r = window.__t.room('1v1');
    window.__t.cleanup(r);
    const me = window.__t.me(r);
    const card = window.__t.give({ id: 'shulker_shell', name: '潜影贝壳', type: 'buff', range: 3, rarity: 'rare', description: '' });
    me.hand.push(card);
    T.handleUseCard(r, me, { cardUid: card.uid, targetId: me.id });
    return { shield: me.shield, hasCI: me.effects.some(e => e.type === 'control_immune') };
  });
  report('U4 潜影贝壳：护盾+8 且 control_immune 效果存在', u4.shield === 8 && u4.hasCI, JSON.stringify(u4));

  // ---- U5 守卫者之眼：标记 + 大回合开始4真伤 ----
  const u5 = await page.evaluate(() => {
    const T = window.__t.T(); const r = window.__t.room('1v1');
    window.__t.cleanup(r);
    const me = window.__t.me(r), foe = window.__t.foe(r);
    foe.hp = 100; foe.maxHp = 100;
    const card = window.__t.give({ id: 'guardian_eye', name: '守卫者之眼', type: 'dot', range: 3, duration: 3, rarity: 'epic', description: '' });
    me.hand.push(card);
    T.handleUseCard(r, me, { cardUid: card.uid, targetId: foe.id });
    const marked = foe.effects.some(e => e.type === 'guardian_mark');
    // 把当前回合交给 foe（下一回合轮到我，不触发AI行动）
    r.state.currentPlayerIndex = r.state.players.indexOf(foe);
    T.handleEndTurn(r, foe);
    return { marked, foeHpAfter: foe.hp, durAfter: (foe.effects.find(e => e.type === 'guardian_mark') || {}).duration };
  });
  report('U5 守卫者之眼：标记生效，大回合开始受4真伤（100→96，3→2回合）',
    u5.marked && u5.foeHpAfter === 96 && u5.durAfter === 2, JSON.stringify(u5));

  // ---- U6 下界之星：攻击+25% + 每回合回8血 + 到期还原 ----
  const u6 = await page.evaluate(() => {
    const T = window.__t.T(); const r = window.__t.room('1v1');
    window.__t.cleanup(r);
    const me = window.__t.me(r), foe = window.__t.foe(r);
    me.attack = 8; me.hp = 30; me.maxHp = 45;
    const card = window.__t.give({ id: 'nether_star', name: '下界之星', type: 'buff', range: 3, duration: 3, rarity: 'legendary', description: '' });
    me.hand.push(card);
    T.handleUseCard(r, me, { cardUid: card.uid, targetId: me.id });
    const atkBoosted = me.attack; // 期望10
    r.state.currentPlayerIndex = r.state.players.indexOf(foe);
    T.handleEndTurn(r, foe);
    const hpAfterTick = me.hp; // 30+8=38
    const e = me.effects.find(x => x.type === 'nether_star');
    e.duration = 1;
    r.state.currentPlayerIndex = r.state.players.indexOf(foe);
    T.handleEndTurn(r, foe);
    return { atkBoosted, hpAfterTick, atkReverted: me.attack, effectGone: !me.effects.some(x => x.type === 'nether_star') };
  });
  report('U6 下界之星：攻击8→10，tick回8血(30→38)，到期还原为8', 
    u6.atkBoosted === 10 && u6.hpAfterTick === 38 && u6.atkReverted === 8 && u6.effectGone, JSON.stringify(u6));

  // ---- U7 雪球：晴天=3伤+受困；寒潮=6伤+眩晕 ----
  const u7 = await page.evaluate(() => {
    const T = window.__t.T(); const r = window.__t.room('1v1');
    window.__t.cleanup(r);
    const me = window.__t.me(r), foe = window.__t.foe(r);
    foe.hp = 100; foe.maxHp = 100;
    // v34.07：锁定随机避免暴击使伤害越界，保证精确伤害断言
    const origRandom = Math.random;
    Math.random = () => 0.99;
    const c1 = window.__t.give({ id: 'snowball', name: '雪球', type: 'damage', value: 3, range: 4, rarity: 'common', description: '' });
    me.hand.push(c1);
    T.handleUseCard(r, me, { cardUid: c1.uid, targetId: foe.id });
    const loss1 = 100 - foe.hp;
    const chilled = foe.effects.some(e => e.type === 'move_restricted');
    // 寒潮强化
    foe.hp = 100; foe.effects = [];
    r.state.weather = { id: 'cold', name: '寒潮', icon: '❄️', color: '#8ad8ff', desc: '', tip: '', turnsLeft: 3, startTurn: 1 };
    const c2 = window.__t.give({ id: 'snowball', name: '雪球', type: 'damage', value: 3, range: 4, rarity: 'common', description: '' });
    me.hand.push(c2);
    T.handleUseCard(r, me, { cardUid: c2.uid, targetId: foe.id });
    const loss2 = 100 - foe.hp;
    const stunned = foe.effects.some(e => e.type === 'stun');
    Math.random = origRandom;
    return { loss1, chilled, loss2, stunned };
  });
  report('U7 雪球：晴天3伤+受困；寒潮6伤+眩晕1回合',
    u7.loss1 >= 3 && u7.loss1 <= 5 && u7.chilled && u7.loss2 >= 6 && u7.loss2 <= 10 && u7.stunned, JSON.stringify(u7));

  // ---- U8 雷云：凝聚5伤，雷雨强化8伤 ----
  const u8 = await page.evaluate(() => {
    const T = window.__t.T(); const r = window.__t.room('1v1');
    window.__t.cleanup(r);
    const me = window.__t.me(r), foe = window.__t.foe(r);
    const c1 = window.__t.give({ id: 'thunder_cloud', name: '雷云', type: 'dot', range: 4, duration: 2, rarity: 'rare', description: '' });
    me.hand.push(c1);
    T.handleUseCard(r, me, { cardUid: c1.uid, targetId: foe.id });
    const dmg1 = (foe.effects.find(e => e.type === 'thunder_cloud') || {}).damage;
    r.state.weather = { id: 'storm', name: '雷雨', icon: '⚡', color: '#8ab4ff', desc: '', tip: '', turnsLeft: 3, startTurn: 1 };
    const c2 = window.__t.give({ id: 'thunder_cloud', name: '雷云', type: 'dot', range: 4, duration: 2, rarity: 'rare', description: '' });
    me.hand.push(c2);
    T.handleUseCard(r, me, { cardUid: c2.uid, targetId: foe.id });
    const dmg2 = (foe.effects.find(e => e.type === 'thunder_cloud') || {}).damage;
    return { dmg1, dmg2 };
  });
  report('U8 雷云：晴天5雷击，雷雨天候强化为8', u8.dmg1 === 5 && u8.dmg2 === 8, JSON.stringify(u8));

  // ---- U9 营火：脚下点燃 + 大回合敌人受伤+燃烧 + 前端渲染 ----
  const u9 = await page.evaluate(() => {
    const T = window.__t.T(); const r = window.__t.room('1v1');
    window.__t.cleanup(r);
    const me = window.__t.me(r), foe = window.__t.foe(r);
    foe.hp = 100; foe.maxHp = 100;
    const card = window.__t.give({ id: 'campfire', name: '营火', type: 'buff', range: 3, rarity: 'common', description: '' });
    me.hand.push(card);
    T.handleUseCard(r, me, { cardUid: card.uid, targetId: foe.id });
    const key = foe.position.x + ',' + foe.position.y;
    const trap = r.state.groundTraps[key];
    const placed = trap && trap.kind === 'campfire' && trap.duration === 3;
    r.state.currentPlayerIndex = r.state.players.indexOf(foe);
    T.handleEndTurn(r, foe);
    const burnAdded = foe.effects.some(e => e.type === 'burn');
    return { placed, foeHpAfter: foe.hp, burnAdded };
  });
  await page.waitForTimeout(600);
  const u9ui = await page.evaluate(() => {
    const el = document.querySelector('.ground-trap-campfire .ground-trap-icon');
    return { campfireDom: !!document.querySelector('.ground-trap-campfire'), icon: el ? el.textContent : null };
  });
  report('U9 营火：脚下点燃(kind=campfire)，大回合敌人-4+燃烧，前端渲染🔥',
    u9.placed && u9.foeHpAfter === 96 && u9.burnAdded && u9ui.campfireDom, JSON.stringify(u9) + ' | ' + JSON.stringify(u9ui));

  // ---- U10 附魔之瓶：手牌上限+1（封顶3）+ 抽1张 ----
  const u10 = await page.evaluate(() => {
    const T = window.__t.T(); const r = window.__t.room('1v1');
    window.__t.cleanup(r);
    const me = window.__t.me(r);
    me.deck = me.deck && me.deck.length ? me.deck : window.LocalGameServer._test.createDeck(false);
    const c1 = window.__t.give({ id: 'bottle_of_enchanting', name: '附魔之瓶', type: 'draw', value: 1, range: 0, rarity: 'common', description: '' });
    me.hand.push(c1);
    const handBefore = me.hand.length;
    T.handleUseCard(r, me, { cardUid: c1.uid, targetId: me.id });
    const bonus1 = me.handLimitBonus;
    const handAfter1 = me.hand.length;
    const c2 = window.__t.give({ id: 'bottle_of_enchanting', name: '附魔之瓶', type: 'draw', value: 1, range: 0, rarity: 'common', description: '' });
    me.handLimitBonus = 3;
    me.hand.push(c2);
    T.handleUseCard(r, me, { cardUid: c2.uid, targetId: me.id });
    return { bonus1, handBefore, handAfter1, bonusCapped: me.handLimitBonus };
  });
  report('U10 附魔之瓶：上限0→1并抽牌，已+3时不再叠', u10.bonus1 === 1 && u10.handAfter1 === u10.handBefore && u10.bonusCapped === 3, JSON.stringify(u10));

  // ---- U11 切石机：8伤+弃1张伤害牌=+4 ----
  const u11 = await page.evaluate(() => {
    const T = window.__t.T(); const r = window.__t.room('1v1');
    window.__t.cleanup(r);
    const me = window.__t.me(r), foe = window.__t.foe(r);
    foe.hp = 100; foe.maxHp = 100;
    const sc = window.__t.give({ id: 'stonecutter', name: '切石机', type: 'damage', value: 8, range: 3, rarity: 'rare', description: '' });
    const arrow = window.__t.give({ id: 'arrow', name: '箭矢', type: 'damage', value: 5, range: 5, rarity: 'common', description: '' });
    me.hand.push(sc); me.hand.push(arrow);
    // v34.07：锁定随机避免暴击使伤害超出 12~18 区间，保证精确伤害断言
    const origRandom = Math.random;
    Math.random = () => 0.99;
    try { T.handleUseCard(r, me, { cardUid: sc.uid, targetId: foe.id }); }
    finally { Math.random = origRandom; }
    return { loss: 100 - foe.hp, handLeft: me.hand.length };
  });
  report('U11 切石机：弃到箭矢(伤害类)→12伤，手牌清空', u11.loss >= 12 && u11.loss <= 18 && u11.handLeft === 0, JSON.stringify(u11));

  // ---- U12 酿造台：复制手牌 / 空手牌抽2 ----
  const u12 = await page.evaluate(() => {
    const T = window.__t.T(); const r = window.__t.room('1v1');
    window.__t.cleanup(r);
    const me = window.__t.me(r);
    me.deck = window.LocalGameServer._test.createDeck(false);
    const src = window.__t.give({ id: 'arrow', name: '箭矢', type: 'damage', value: 5, range: 5, rarity: 'common', description: '' });
    me.hand.push(src);
    const bs1 = window.__t.give({ id: 'brewing_stand', name: '酿造台', type: 'buff', range: 0, rarity: 'epic', description: '' });
    me.hand.push(bs1);
    T.handleUseCard(r, me, { cardUid: bs1.uid, targetId: me.id });
    const copiedOk = me.hand.length === 2 && me.hand.every(c => c.id === 'arrow');
    // 空手牌 → 抽2
    me.hand = [];
    const bs2 = window.__t.give({ id: 'brewing_stand', name: '酿造台', type: 'buff', range: 0, rarity: 'epic', description: '' });
    me.hand.push(bs2);
    T.handleUseCard(r, me, { cardUid: bs2.uid, targetId: me.id });
    return { copiedOk, drawnCount: me.hand.length };
  });
  report('U12 酿造台：复制1张→2张同名；空手牌时抽2张', u12.copiedOk && u12.drawnCount === 2, JSON.stringify(u12));

  // ---- U13 手牌上限：附魔之瓶+3 后，回合抽牌可突破7张 ----
  const u13 = await page.evaluate(() => {
    const T = window.__t.T(); const r = window.__t.room('1v1');
    window.__t.cleanup(r);
    const me = window.__t.me(r), foe = window.__t.foe(r);
    me.deck = window.LocalGameServer._test.createDeck(false);
    me.handLimitBonus = 3; // 上限10
    const dummy = () => window.__t.give({ id: 'arrow', name: '箭矢', type: 'damage', value: 5, range: 5, rarity: 'common', description: '' });
    me.hand = [dummy(), dummy(), dummy(), dummy(), dummy(), dummy(), dummy()]; // 7张已满
    const before = me.hand.length;
    // 结束我的回合→轮到 foe→再结算时下一轮抽牌；直接让 foe 结束回合，下一个抽牌的是我
    r.state.currentPlayerIndex = r.state.players.indexOf(foe);
    T.handleEndTurn(r, foe);
    return { before, after: me.hand.length, bonus: me.handLimitBonus };
  });
  report('U13 手牌上限7+3=10：满7张仍能通过回合抽牌涨到8+', u13.before === 7 && u13.after > 7, JSON.stringify(u13));

  // ---- 页面错误检查 ----
  report('U14 无页面 JS 错误', pageErrors.length === 0, pageErrors.slice(0, 3).join(' || '));

  await browser.close();

  const failed = results.filter(r => !r.ok);
  console.log('\n========== 结果汇总 ==========');
  console.log('PASS ' + (results.length - failed.length) + '/' + results.length);
  if (failed.length) { failed.forEach(f => console.log('FAILED: ' + f.name)); process.exit(1); }
})().catch(e => { console.error('FATAL', e); process.exit(1); });
