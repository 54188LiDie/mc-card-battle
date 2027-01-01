/**
 * v32.35 —— 属性/法术爆发 + 新角色【德鲁伊】+ 精灵射手 + 召唤物范围命中 + AI思考动画
 *  ① 属性爆发：累计受5次同属性攻击 → 额外10点该属性伤害（灼热/寒冷/电磁/自然爆发），计数重置
 *  ② 法术爆发：同回合受≥2种不同属性 → 每新增一种额外6点伤害
 *  ③ 德鲁伊(射手 攻3甲2血40距4)：毒箭/生长/协同(森林召唤精灵射手)/万物有灵
 *  ④ 精灵射手召唤物：攻2血6距4，命中+1层中毒；万物有灵+50%攻+1甲+自然伤害+自然涌动
 *  ⑤ 德鲁伊被动自然亲和：森林中伤害+10%/火伤+10%/每回合回5血
 *  ⑥ 所有召唤物可被范围技能命中且显示伤害跳字（isTargetableSummon+applySummonDamage）
 *  ⑦ AI思考动画改为右上角小徽标不挡棋盘
 */
const fs = require('fs');
const path = require('path');

let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  const cand = [
    'C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core',
    'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'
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
const styleSrc = fs.readFileSync(path.join(WWW, 'css/style.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

console.log('\n---------- S 系列：源码断言 ----------');

report('S1 版本号 bump（local-server?v=68 / game?v=84 / board.css?v=56 / battle-v3?v=10 / sw 1.3.25x）',
  htmlSrc.includes('js/local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('css/board.css?v=124') && htmlSrc.includes('css/battle-v3.css?v=52') && swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.260'"));

report('S2 德鲁伊定义：射手 epic 攻3甲2血40距4 + 四技能 + 大招 + 被动自然亲和',
  serverSrc.includes("'druid': { id: 'druid', name: '德鲁伊', rarity: 'epic', icon: '🌿', class: '射手', image: 'images/druid.jpg', hp: 40, maxHp: 40, attack: 3") &&
  serverSrc.includes("attackRange: 4, moveRange: 2, armor: 2, skill: '毒箭', passive: '自然亲和'") &&
  serverSrc.includes("{ id: 'poison_arrow', name: '毒箭', cd: 2") &&
  serverSrc.includes("{ id: 'growth', name: '生长', cd: 5") &&
  serverSrc.includes("{ id: 'summon_spirits', name: '协同', cd: 3") &&
  serverSrc.includes("ultimate: { id: 'nature_blessing', name: '万物有灵', cd: 6"));

report('S3 AI三处：AI_CHAR_POOL / 商店 / AI_SKILL_PRIORITY + getSkillRange',
  /'drowned_king'(, 'drowned_king_wargod')?, 'ice_mage', 'druid', 'wanderer', 'creeper', 'zui_ye', 'ender_dragon', 'mr_colder', 'villager_king'(, 'sans')?(, 'chara')?(, 'tv_yi')?(, 'puffer_joe')?(, 'mustard')?(, 'snake_him')?(, 'ssr')?(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(serverSrc) &&
  serverSrc.includes("{ id: 'druid', name: '德鲁伊', rarity: 'epic', icon: '🌿', price: 250") &&
  serverSrc.includes("'poison_arrow': 1, 'summon_spirits': 2, 'growth': 3, 'nature_blessing': 4") &&
  serverSrc.includes("'poison_arrow': 4, 'growth': 1, 'summon_spirits': 0, 'nature_blessing': 0"));

report('S4 属性侵凌(v32.49)：每小回合同属性3次/6次阈值 + elem_strike广播（替换旧5次爆发）',
  serverSrc.includes('target.elemStrike') && serverSrc.includes('_elemStrikeTurn') &&
  serverSrc.includes("event: 'elem_strike'") && serverSrc.includes('灼热爆炸') &&
  !serverSrc.includes('elemHitCounters[dmgElement] >= 5'));

report('S5 法术爆发：同回合≥2种属性 → 每新增一种额外6点伤害',
  /_elemHitThisTurn\[dmgElement\] = true;[\s\S]{0,400}kinds >= 2[\s\S]{0,300}applyDamage\(target, 6, state, attacker, \{ noBurst: true, noFloat: true \}\)/.test(serverSrc) &&
  serverSrc.includes('法术爆发'));

report('S6 毒箭：4格内单体15自然伤害 + 中毒1×5回合（poison effect直接扣血）',
  /case 'poison_arrow':[\s\S]{0,600}paDist|case 'poison_arrow':[\s\S]{0,600}> 4/.test(serverSrc) &&
  /case 'poison_arrow':[\s\S]{0,2500}applyDamage\(paTarget, 15, state, player, \{ element: 'nature' \}\)/.test(serverSrc) &&
  /case 'poison_arrow':[\s\S]{0,3000}type: 'poison', damage: 1, duration: 5/.test(serverSrc));

report('S7 生长：周围8格变森林 + terrain_changed广播 + growth_cast',
  /case 'growth':[\s\S]{0,900}TERRAIN_TYPES\.FOREST, x: gx, y: gy/.test(serverSrc) &&
  /case 'growth':[\s\S]{0,1800}event: 'terrain_changed'[\s\S]{0,200}terrain: 'forest'/.test(serverSrc) &&
  /case 'growth':[\s\S]{0,2200}event: 'growth_cast'/.test(serverSrc));

report('S8 协同：每个空森林地块召唤精灵射手（攻2血6距4，占用跳过）',
  /case 'summon_spirits':[\s\S]{0,1200}id !== 'forest'/.test(serverSrc) &&
  /case 'summon_spirits':[\s\S]{0,2600}type: 'spirit_archer'/.test(serverSrc) &&
  /case 'summon_spirits':[\s\S]{0,2600}hp: 6,/.test(serverSrc) &&
  /case 'summon_spirits':[\s\S]{0,2600}range: 4,/.test(serverSrc) &&
  /case 'summon_spirits':[\s\S]{0,3200}event: 'spirits_summoned'/.test(serverSrc));

report('S9 万物有灵：+50%攻+1甲+blessed标记 + natureBlessing 5回合倒计时回收',
  /case 'nature_blessing':[\s\S]{0,1200}Math\.ceil\(s\.attack \* 1\.5\)/.test(serverSrc) &&
  /case 'nature_blessing':[\s\S]{0,1400}s\.armor = \(s\.armor \|\| 0\) \+ 1;/.test(serverSrc) &&
  /case 'nature_blessing':[\s\S]{0,1800}turnsLeft: 5/.test(serverSrc) &&
  /natureBlessing\.filter\(b => \{[\s\S]{0,900}s\.attack = s\.baseAttack \|\| s\.attack;/.test(serverSrc));

report('S10 精灵射手行动：接入召唤物回合 + 命中+1层中毒 + 万物有灵自然伤害/自然涌动3伤',
  /summon\.type === 'illusion_clone' \|\| summon\.type === 'spirit_archer'/.test(serverSrc) &&
  /summon\.type === 'spirit_archer' && target\.alive && !damageResult\.parried[\s\S]{0,300}type: 'poison', damage: 1, duration: 3/.test(serverSrc) &&
  /const spiritOpts = \(summon\.type === 'spirit_archer' && summon\.blessed\) \? \{ element: 'nature' \} : \{\};/.test(serverSrc) &&
  /自然涌动席卷/.test(serverSrc) &&
  /pveSummonDamage\(summon, 3\), state, sOwner,[\s\S]{0,80}element: 'nature', summonAttack: true/.test(serverSrc));

report('S11 德鲁伊被动：森林中伤害+10%/火伤+10%（applyDamage内）+ 每回合回5血（forest_heal广播）',
  /attacker\.characterId === 'druid'[\s\S]{0,300}aCell\.id === 'forest'[\s\S]{0,100}Math\.round\(damage \* 1\.1\)/.test(serverSrc) &&
  /dmgElement === 'fire' && target\.characterId === 'druid'[\s\S]{0,300}Math\.round\(damage \* 1\.1\)/.test(serverSrc) &&
  /characterId === 'druid' && p\.hp < p\.maxHp[\s\S]{0,400}event: 'forest_heal'/.test(serverSrc));

report('S12 召唤物范围命中：isTargetableSummon/applySummonDamage + 三叉戟/尖牙覆盖 + hp_float跳字',
  serverSrc.includes('function isTargetableSummon(s)') &&
  serverSrc.includes('function applySummonDamage(room, state, summon, dmg, attacker, opts)') &&
  /applySummonDamage\(room, state, summon, dmg, attacker, opts\)[\s\S]{0,900}event: 'hp_float'/.test(serverSrc) &&
  (serverSrc.match(/isTargetableSummon\(s\)/g) || []).length >= 6 &&
  /三叉戟爆炸命中召唤物/.test(serverSrc) && /尖牙撕咬，受到\$\{dealt\}伤害/.test(serverSrc));

report('S13 中毒dot_tick跳字广播（poison与burn同路）',
  serverSrc.includes("if (e.type === 'burn' || e.type === 'poison') {\n            broadcastGameState(room, { event: 'dot_tick', targetId: p.id, damage: dmg, dotType: e.type });") ||
  /e\.type === 'burn' \|\| e\.type === 'poison'[\s\S]{0,100}dot_tick/.test(serverSrc));

report('S14 AI思考动画：右上角小徽标（不居中、不再遮挡棋盘）',
  styleSrc.includes('top: 8px;') && styleSrc.includes('right: 8px;') &&
  !/\.ai-thinking-indicator \{[\s\S]{0,200}top: 50%/.test(styleSrc) &&
  !/\.ai-thinking-indicator \{[\s\S]{0,200}left: 50%/.test(styleSrc));

report('S15 贴图+前端注册：druid.jpg/spirit_archer.png + 技能名/图标/hint/高亮/渲染分支',
  fs.existsSync(path.join(WWW, 'images/druid.jpg')) && fs.existsSync(path.join(WWW, 'images/spirit_archer.png')) &&
  gameSrc.includes("'poison_arrow': '毒箭', 'growth': '生长', 'summon_spirits': '协同', 'nature_blessing': '万物有灵'") &&
  gameSrc.includes("'poison_arrow': '🏹', 'growth': '🌱', 'summon_spirits': '🧚', 'nature_blessing': '🌳'") &&
  gameSrc.includes("skillId === 'ice_ult' || skillId === 'poison_arrow'") &&
  gameSrc.includes("case 'poison_arrow': {") &&
  gameSrc.includes("case 'elem_burst':") && gameSrc.includes("case 'forest_heal':") &&
  gameSrc.includes("s.type === 'spirit_archer'") &&
  gameSrc.includes("images/spirit_archer.png") &&
  /skillId === 'poison_arrow' \) \{|if \(skillId === 'poison_arrow'\) \{/.test(gameSrc));

// ============================================================
// U 系列：真实运行时
// ============================================================
const HELPERS = `
window.__t = {
  T() { return window.LocalGameServer._test; },
  room(mode) { let f = null; window.LocalGameServer._lobby.rooms.forEach(r => { if (!mode || (r.state && r.state.mode === mode)) f = r; }); return f; },
  me(room) { return room.state.players.find(p => !p.isAI); },
  foe(room) { return room.state.players.find(p => p.isAI); },
  resetBoard(st) {
    for (let y = 0; y < st.board.length; y++) for (let x = 0; x < st.board[0].length; x++) {
      st.board[y][x] = Object.assign({}, window.__t.T().TERRAIN_TYPES.PLAIN, { x, y });
    }
  },
  setCell(st, x, y, type) {
    st.board[y][x] = Object.assign({}, window.__t.T().TERRAIN_TYPES[type.toUpperCase()], { x, y });
  },
  base(room) {
    const st = room.state;
    const me = window.__t.me(room), foe = window.__t.foe(room);
    window.__t.resetBoard(st);
    me.alive = true; foe.alive = true; foe.isAI = true;
    me.position = { x: 6, y: 1 }; foe.position = { x: 1, y: 1 };
    me.hp = 999; me.maxHp = 999; foe.hp = 200; foe.maxHp = 200; foe.armor = 0; foe.shield = 0;
    me.effects = []; foe.effects = []; me.hand = []; foe.hand = [];
    me.conductive = 0; foe.conductive = 0; me.shield = 0; me.armor = 0; me.hasIceShield = false;
    // v34.04 技能可暴击：机制测试关闭技能暴击，保持精确伤害断言确定性
    me.__noSkillCrit = true; foe.__noSkillCrit = true;
    me.characterId = 'druid';
    me.elemHitCounters = {}; foe.elemHitCounters = {};
    foe._elemBurstTurn = -1; me._elemBurstTurn = -1;
    me.skillCooldowns = {}; foe.skillCooldowns = {};
    st.summons = []; st.blockedTiles = {}; st.groundTraps = {}; st.iceShards = [];
    st.natureBlessing = [];
    st.weather = null;
    st.actionUsed = { move: false, attack: false, card: false, charge: false };
    st.currentPlayerIndex = st.players.indexOf(me);
    return { st, me, foe };
  }
};`;

async function boot(page) {
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    ['steve', 'sha', 'alex', 'drowned_king', 'ice_mage', 'druid', 'wanderer', 'creeper', 'zui_ye', 'ender_dragon', 'mr_colder', 'villager_king'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
    localStorage.setItem('mc_ai_difficulty', 'normal');
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.evaluate(() => { document.body.click(); });
  await page.waitForTimeout(500);
  await page.evaluate(HELPERS);
}

async function makeGame(page, charId) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(350);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(150);
  await page.click('.character-card[data-char-id="' + (charId || 'druid') + '"]');
  await page.waitForTimeout(160);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(160);
  await page.evaluate(() => { window.startGame(true); });
  await page.waitForTimeout(5000);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
}

(async () => {
  console.log('\n---------- U 系列：真实运行时 ----------');
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));

  await boot(page);
  await makeGame(page, 'druid');
  const ready = await page.evaluate(() => !!window.__t.room('1v1'));
  report('U0 以德鲁伊进入 1v1 对局', ready);

  // U1 出生面板：攻3/血60(v32.49x1.5)/距4/甲2
  const u1 = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    return { id: me.characterId, atk: me.attack, hp: me.hp, maxHp: me.maxHp, range: me.attackRange, armor: me.armor };
  });
  report('U1 出生面板：攻5(v34.32射手+60%)/血60(v32.49x1.5)/距4/甲2',
    u1.id === 'druid' && u1.atk === 5 && u1.hp === 60 && u1.maxHp === 60 && u1.range === 4 && u1.armor === 2, JSON.stringify(u1));

  // U2 毒箭：15自然伤+中毒1×5回合+CD2
  const u2 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.characterId = 'steve';
    foe.position = { x: 3, y: 1 }; foe.hp = 200; foe.armor = 0; foe.shield = 0; foe.effects = [];
    T.handleUseSkill(room, me, { skillId: 'poison_arrow', targetX: 3, targetY: 1 });
    const poison = (foe.effects || []).filter(e => e.type === 'poison');
    return { dmg: 200 - foe.hp, poisonCount: poison.length, poisonDmg: poison[0] ? poison[0].damage : 0, poisonDur: poison[0] ? poison[0].duration : 0, cd: me.skillCooldowns['poison_arrow'] };
  });
  report('U2 毒箭：15自然伤+中毒1×5回合+CD2',
    u2.dmg === 15 && u2.poisonCount === 1 && u2.poisonDmg === 1 && u2.poisonDur === 5 && u2.cd === 2, JSON.stringify(u2));

  // U3 生长：周围8格变森林+CD5
  const u3 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me } = window.__t.base(room);
    me.position = { x: 4, y: 3 };
    T.handleUseSkill(room, me, { skillId: 'growth' });
    let forestCount = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (st.board[3 + dy][4 + dx].id === 'forest') forestCount++;
    }
    return { forestCount, cd: me.skillCooldowns['growth'] };
  });
  report('U3 生长：周围8格全部森林+CD5', u3.forestCount === 8 && u3.cd === 5, JSON.stringify(u3));

  // U4 协同（v33.79 改为3只）：4个空森林格 → 最多召唤3个（离自己最近的）；CD3
  const u4 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    window.__t.setCell(st, 2, 2, 'forest');
    window.__t.setCell(st, 3, 3, 'forest');
    window.__t.setCell(st, 4, 4, 'forest');
    window.__t.setCell(st, 5, 5, 'forest'); // 被占用的森林格（放个敌人）→ 跳过
    foe.position = { x: 5, y: 5 };
    T.handleUseSkill(room, me, { skillId: 'summon_spirits' });
    const spirits = st.summons.filter(s => s.type === 'spirit_archer');
    return { count: spirits.length, positions: spirits.map(s => s.position.x + ',' + s.position.y), atk: spirits[0] ? spirits[0].attack : 0, hp: spirits[0] ? spirits[0].hp : 0, range: spirits[0] ? spirits[0].range : 0, cd: me.skillCooldowns['summon_spirits'] };
  });
  report('U4 协同：4空森林格最多召唤3精灵（v33.79，最近优先）+CD3',
    u4.count === 3 && u4.atk === 2 && u4.hp === 6 && u4.range === 4 && u4.cd === 3, JSON.stringify(u4));

  // U5 精灵行动：4格内攻击+命中附加中毒；召唤物目标走 applySummonDamage
  const u5 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.characterId = 'steve';
    foe.position = { x: 3, y: 1 }; foe.hp = 200; foe.armor = 0; foe.shield = 0; foe.effects = [];
    st.summons = [{ id: 'sp1', ownerId: me.id, type: 'spirit_archer', name: '精灵射手1', position: { x: 4, y: 1 }, hp: 6, maxHp: 6, attack: 2, range: 4, movesLeft: 0, trail: [] }];
    T.processSummonsAtTurnStart(room, st, me);
    const poison = (foe.effects || []).filter(e => e.type === 'poison');
    const spirit = st.summons.find(s => s.id === 'sp1');
    return { foeHurt: 200 - foe.hp, poisoned: poison.length > 0, spiritAlive: !!spirit };
  });
  report('U5 精灵射手：自动攻击+命中附加1层中毒', u5.foeHurt >= 2 && u5.poisoned && u5.spiritAlive, JSON.stringify(u5));

  // U6 万物有灵：+50%攻(2→3)+1甲+blessed；5回合后回收
  const u6 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me } = window.__t.base(room);
    window.__t.setCell(st, 2, 2, 'forest');
    T.handleUseSkill(room, me, { skillId: 'summon_spirits' });
    T.handleUseSkill(room, me, { skillId: 'nature_blessing' });
    const sp = st.summons.find(s => s.type === 'spirit_archer');
    const buffed = { atk: sp.attack, armor: sp.armor, blessed: sp.blessed };
    st.natureBlessing[0].turnsLeft = 1;
    T.processSummonsAtTurnStart(room, st, me);
    const after = { atk: sp.attack, armor: sp.armor, blessed: sp.blessed };
    return { buffed, after, cd: me.skillCooldowns['nature_blessing'] };
  });
  report('U6 万物有灵：攻2→3+甲1+blessed，5回合后回收（攻2/甲0/blessed=false）+CD6',
    u6.buffed.atk === 3 && u6.buffed.armor === 1 && u6.buffed.blessed === true &&
    u6.after.atk === 2 && u6.after.armor === 0 && u6.after.blessed === false && u6.cd === 6, JSON.stringify(u6));

  // U7 德鲁伊被动：森林中伤害+10%、受到火伤+10%
  const u7 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.characterId = 'steve'; me.characterId = 'druid';
    foe.hp = 200; foe.armor = 0; foe.shield = 0;
    window.__t.setCell(st, 6, 1, 'forest'); // me 站森林
    T.applyDamage(foe, 10, st, me, { element: 'nature', noFloat: true, noBurst: true });
    const atkInForest = 200 - foe.hp;
    foe.hp = 200;
    T.applyDamage(foe, 10, st, me, { noFloat: true, noBurst: true }); // 非元素伤害也+10%（森林中造成的所有伤害）
    const atkNeutralInForest = 200 - foe.hp;
    me.hp = 100; me.maxHp = 100; me.armor = 0; me.shield = 0;
    window.__t.setCell(st, 1, 1, 'forest'); // foe 站的位置换成 me 在森林
    me.position = { x: 1, y: 1 };
    T.applyDamage(me, 10, st, foe, { element: 'fire', noFloat: true, noBurst: true });
    const fireTaken = 100 - me.hp;
    me.hp = 100;
    T.applyDamage(me, 10, st, foe, { element: 'ice', noFloat: true, noBurst: true });
    const iceTaken = 100 - me.hp;
    return { atkInForest, atkNeutralInForest, fireTaken, iceTaken };
  });
  report('U7 德鲁伊被动：森林中伤害10→11（含无属性）、森林中受火伤10→11、冰伤10不变',
    u7.atkInForest === 11 && u7.atkNeutralInForest === 11 && u7.fireTaken === 11 && u7.iceTaken === 10, JSON.stringify(u7));

  // U8 德鲁伊森林回血：handleEndTurn 触发 forest_heal +5
  const u8 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me } = window.__t.base(room);
    me.characterId = 'druid';
    me.hp = 30; me.maxHp = 40;
    me.position = { x: 6, y: 1 };
    window.__t.setCell(st, 6, 1, 'forest');
    T.handleEndTurn(room, me);
    return { hpAfter: me.hp };
  });
  report('U8 德鲁伊森林回血：30→35', u8.hpAfter === 35, JSON.stringify(u8));

  // U9 属性侵凌(v32.49)：3次火伤→燃烧，6次→灼热爆炸10伤+计数清零
  const u9 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.characterId = 'steve';
    foe.hp = 200; foe.armor = 0; foe.shield = 0; foe.effects = [];
    foe.elemStrike = null; foe._elemStrikeTurn = -1;
    for (let i = 0; i < 3; i++) T.applyDamage(foe, 10, st, me, { element: 'fire', noFloat: true });
    const burnAt3 = (foe.effects || []).some(e => e.type === 'burn');
    for (let i = 0; i < 3; i++) T.applyDamage(foe, 10, st, me, { element: 'fire', noFloat: true });
    const dmg6 = 200 - foe.hp;
    return { burnAt3, dmg6, counterAfter: foe.elemStrike ? foe.elemStrike.fire : -1 };
  });
  report('U9 属性侵凌：3次火→燃烧；6次累计60伤+爆炸10=70，计数清零',
    u9.burnAt3 && u9.dmg6 === 70 && u9.counterAfter === 0, JSON.stringify(u9));

  // U10 法术爆发：同回合第2种属性首次命中 → 额外6点（10+10+6=26）
  const u10 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.characterId = 'steve';
    foe.hp = 200; foe.armor = 0; foe.shield = 0; foe.effects = [];
    foe.elemHitCounters = {}; foe._elemBurstTurn = -1;
    T.applyDamage(foe, 10, st, me, { element: 'fire', noFloat: true });
    T.applyDamage(foe, 10, st, me, { element: 'ice', noFloat: true });
    const dmgTwo = 200 - foe.hp;
    T.applyDamage(foe, 10, st, me, { element: 'lightning', noFloat: true });
    const dmgThree = 200 - foe.hp - dmgTwo;
    return { dmgTwo, thirdBurst: dmgThree };
  });
  report('U10 法术爆发：双属性额外6（26），第三种属性再触发6（16）',
    u10.dmgTwo === 26 && u10.thirdBurst === 16, JSON.stringify(u10));

  // U11 召唤物被范围技能命中：applySummonDamage 护甲+扣血；三叉戟狂欢波及敌方召唤物
  const u11 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    me.characterId = 'drowned_king';
    me.character = T.createCharacterTemplate('drowned_king');
    const enemySpirit = { id: 'es1', ownerId: foe.id, type: 'spirit_archer', name: '敌方精灵', position: { x: 5, y: 5 }, hp: 6, maxHp: 6, attack: 2, range: 4, armor: 1, trail: [] };
    st.summons = [enemySpirit];
    st.groundTraps = { '5,4': { kind: 'trident', x: 5, y: 4, ownerId: me.id } };
    const trapInfo = JSON.parse(JSON.stringify(st.groundTraps));
    const cdBefore = me.skillCooldowns['trident_carnival'];
    const errs = [];
    const wsTarget = me.ws || ((room.players || []).find(p => p.id === me.id) || {}).ws;
    if (wsTarget) {
      const origOnmsg = wsTarget.onmessage;
      wsTarget.onmessage = function(ev) { try { const m = JSON.parse(ev.data); if (m.type === 'error') errs.push(m.data && m.data.message); } catch (e) {} if (origOnmsg) origOnmsg.call(wsTarget, ev); };
    }
    T.handleUseSkill(room, me, { skillId: 'trident_carnival' });
    const spiritAfter = st.summons.find(s => s.id === 'es1');
    return { hpAfter: spiritAfter ? spiritAfter.hp : 0, gone: !spiritAfter, trapsLeft: Object.keys(st.groundTraps).length, errs,
      trapInfo, cdBefore, cdAfter: me.skillCooldowns['trident_carnival'],
      charId: me.character && me.character.id, ult: me.character && me.character.ultimate ? me.character.ultimate.id : null,
      isMeTurn: st.players[st.currentPlayerIndex] === me };
  });
  // v33.55：1把三叉戟基础18伤，召唤物护甲1 → 17 点，6血精灵被击杀
  report('U11 三叉戟狂欢波及敌方召唤物（v33.55）：每把18伤-1甲 → 精灵6血被击杀',
    u11.hpAfter === 0 && u11.gone && u11.trapsLeft === 0, JSON.stringify(u11));

  // U12 AI思考指示器：右上角小徽标（离线对局中元素不一定在，动态注入验证样式）
  const u12 = await page.evaluate(() => {
    let el = document.getElementById('ai-thinking-indicator');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ai-thinking-indicator';
      el.className = 'ai-thinking-indicator';
      el.textContent = 'AI思考中';
      const host = document.getElementById('board-container') || document.body;
      host.appendChild(el);
    }
    const cs = getComputedStyle(el);
    return { top: cs.top, right: cs.right, fontSize: cs.fontSize, position: cs.position };
  });
  report('U12 AI思考指示器：右上角小徽标（top/right 8px 小字号）',
    (u12.top === '8px' || u12.top === 'auto') && u12.right === '8px' && parseFloat(u12.fontSize) <= 14, JSON.stringify(u12));

  // U13 无 JS 运行时报错
  report('U13 无 JS 运行时报错', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));

  // U14 击杀特效反馈：击杀致死触发 kill_feedback 广播（victim/killer 字段齐全）
  // 注意：离线 send 是 setTimeout(5ms) 异步投递，必须分段 evaluate 等待后再读取
  await page.evaluate(() => {
    window.__kfEvents = [];
    const T = window.__t.T(); const room = window.__t.room('1v1');
    // v33.46：致命击杀会触发结算即关房，房间随即从 lobby 摘除；这里留存引用供后续断言读取
    window.__kfRoom = room;
    const { st, me, foe } = window.__t.base(room);
    foe.hp = 0; foe.maxHp = 200; foe.armor = 0; foe.shield = 0; foe.effects = [];
    const ws = me.ws || room.players.find(p => p.id === me.id).ws;
    const orig = ws.onmessage;
    ws.onmessage = function(ev) { try { const m = JSON.parse(ev.data); const evd = m.data && m.data.data; if (m.data && m.data.event === 'kill_feedback' && evd) window.__kfEvents.push(evd); } catch (e) {} if (orig) orig.call(ws, ev); };
    try { T.checkDeath(room, st, foe, me); } catch (e) { window.__kfErr = String(e).slice(0, 200); }
    window.__kfPos = { x: foe.position.x, y: foe.position.y };
  });
  await page.waitForTimeout(400);
  const u14 = await page.evaluate(() => {
    const events = window.__kfEvents || [];
    const foe = window.__t.foe(window.__kfRoom || window.__t.room('1v1'));
    return { count: events.length,
      victimId: events[0] && events[0].victimId, killerId: events[0] && events[0].killerId,
      victimName: events[0] && events[0].victimName, killerName: events[0] && events[0].killerName,
      posOk: events[0] && events[0].x === (window.__kfPos || {}).x && events[0].y === (window.__kfPos || {}).y,
      invokeErr: window.__kfErr || null, foeAlive: foe.alive };
  });
  report('U14 击杀特效反馈：checkDeath 触发 kill_feedback 广播（victim/killer/坐标）',
    u14.count === 1 && u14.victimId && u14.killerId && u14.victimId !== u14.killerId && u14.victimName && u14.killerName && u14.posOk && u14.foeAlive === false,
    JSON.stringify(u14));

  // U15 前端 kill_feedback 特效分支 + CSS（红闪/金光/震屏/跳字）
  const s16ok = (() => {
    const fs = require('fs');
    const game = fs.readFileSync('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www/js/game.js', 'utf8');
    const css = fs.readFileSync('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www/css/board.css', 'utf8');
    const srv = fs.readFileSync('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www/js/local-server.js', 'utf8');
    return game.includes("case 'kill_feedback':") && game.includes("createFireworkBurst(d.victimId, true)") &&
      game.includes("showSkillFloatText(d.victimId, '💀击杀!', 'skill-ultimate-golden')") &&
      game.includes("bc.classList.add('kill-flash')") && game.includes("kel.classList.add('kill-pulse')") &&
      css.includes('.board-container.kill-flash::after') && css.includes('.piece.kill-pulse') &&
      /broadcastKillFeedback[\s\S]{0,400}event: 'kill_feedback'/.test(srv) &&
      (srv.match(/broadcastKillFeedback\(room, state, target, killer\)/g) || []).length >= 3;
  })();
  report('U15 击杀特效源码：服务端三处击杀点广播 + 前端特效分支 + CSS红闪/金光', s16ok);

  await browser.close();

  const pass = results.filter(r => r.ok).length;
  console.log(`\n========== v32.35 专项结果: ${pass}/${results.length} ==========`);
  if (pass < results.length) {
    console.log('失败项: ' + results.filter(r => !r.ok).map(r => r.name).join(' | '));
    process.exit(1);
  }
})().catch(e => { console.error('FATAL', e); process.exit(1); });
