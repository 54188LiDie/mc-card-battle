/**
 * v32.30 —— 地形与技能属性联动 专项测试
 *  ① 四系元素：火(岩浆桶/打火石/营火/TNT系/火矢/爆炸箭/龙息) 水(水桶/三叉戟) 自然(尖牙) 冰(雪球)
 *  ② 地形转换状态机：森林→燃烧地块(7大回合,进入者燃烧3) / 平原→森林→水域(2次水) /
 *     水域→冰山(1冰,不可通行)→水域(1火)→平原(2火) / 迷雾→驱散(2大回合恢复)→毒雾(自然,5真伤) /
 *     岩浆→平原(1水,攻击者得黑曜石) / 山脉→平原(4次任意攻击)
 *  ③ 祭坛只在觉醒之战(evolution)出现，占领者每回合+1金锭
 *  ④ 冰雹天气：每个大回合全场护甲-1（永久）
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
const cssSrc = fs.readFileSync(path.join(WWW, 'css/board.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

console.log('\n---------- S 系列：源码断言 ----------');

report('S1 版本号 bump（local-server?v=68 / game?v=84 / board.css?v=56 / sw 1.3.25x）',
  htmlSrc.includes('js/local-server.js?v=199') && htmlSrc.includes('js/game.js?v=227') &&
  htmlSrc.includes('css/board.css?v=120') && swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.255'"));

report('S2 新地形类型：冰山(不可通行) + 毒雾',
  serverSrc.includes("ICE: { id: 'ice', name: '冰山', passable: false") &&
  serverSrc.includes("POISON: { id: 'poison', name: '毒雾', passable: true"));

report('S3 terrainHit 中央调度器：覆盖迷雾/山脉/平原/森林/水域/冰山/岩浆七类转换',
  serverSrc.includes("function terrainHit(room, state, x, y, element, attacker, sourceName, opts)") &&
  serverSrc.includes("cell.id === 'fog'") && serverSrc.includes("cell.id === 'mountain'") &&
  serverSrc.includes("cell.id === 'plain'") && serverSrc.includes("cell.id === 'forest'") &&
  serverSrc.includes("cell.id === 'water'") && serverSrc.includes("cell.id === 'ice'") &&
  serverSrc.includes("cell.id === 'lava'"));

report('S4 元素分类表 CARD_ELEMENTS（火/水/冰）',
  serverSrc.includes("tnt: 'fire', tnt_minecart: 'fire', fire_charge: 'fire', firework_crossbow: 'fire'") &&
  serverSrc.includes("lava_bucket: 'fire', flint_and_steel: 'fire', campfire: 'fire'") &&
  serverSrc.includes("water_bucket: 'water'") && serverSrc.includes("snowball: 'ice'"));

report('S5 森林燃烧：变平原+燃烧7大回合+其上单位燃烧7回合；进入者燃烧3回合',
  serverSrc.includes('state.board[y][x].burning = 7;') &&
  serverSrc.includes('applyTerrainBurn(p, 7, state);') &&
  serverSrc.includes('applyCellEntryEffects(room, state, player);') &&
  /applyTerrainBurn\(unit, 3, state\)/.test(serverSrc));

report('S6 迷雾驱散/恢复：fogDispel=2 + isPlayerInFog 尊重驱散 + tickTerrainStates 恢复',
  serverSrc.includes('cell.fogDispel = 2;') &&
  serverSrc.includes("cell.effect.type === 'fog_hidden' && !(cell.fogDispel > 0)") &&
  serverSrc.includes('迷雾重新聚拢'));

report('S7 毒雾：自然属性侵蚀 + 每大回合5点真实伤害（玩家+召唤物）',
  serverSrc.includes("setTerrain(TERRAIN_TYPES.POISON, 'nature_poison'") &&
  /poisonCells[\s\S]{0,400}p\.hp = Math\.max\(0, p\.hp - 5\)/.test(serverSrc) &&
  serverSrc.includes("event: 'terrain_strike', targetId: s.id, damage: 5"));

report('S8 岩浆+水 → 平原且攻击者获得【黑曜石】卡',
  serverSrc.includes("setTerrain(TERRAIN_TYPES.PLAIN, 'lava_quenched'") &&
  /obsidianTemplate[\s\S]{0,200}attacker\.hand\.push/.test(serverSrc) &&
  serverSrc.includes('拾得一张【黑曜石】'));

report('S9 山脉4次任意攻击崩塌；水域2火→平原/1冰→冰山/冰山1火→水域',
  serverSrc.includes('cell.terrainHits >= 4') &&
  serverSrc.includes('cell.fireHits >= 2') &&
  serverSrc.includes("setTerrain(TERRAIN_TYPES.ICE, 'water_frozen'") &&
  serverSrc.includes("setTerrain(TERRAIN_TYPES.WATER, 'ice_melted'"));

report('S10 普攻/伤害卡/火矢/三叉戟/雪球/龙息/爆炸箭/自瞄 尽数挂 terrainHit',
  serverSrc.includes("terrainHit(room, state, target.position.x, target.position.y, null, player, '普攻')") &&
  serverSrc.includes("terrainHit(room, state, target.position.x, target.position.y, CARD_ELEMENTS[card.id] || null, player, `【${card.name}】`)") &&
  serverSrc.includes("terrainHit(room, state, faX, faY, 'fire', player, '【火矢】')") &&
  serverSrc.includes("terrainHit(room, state, tridentTarget.position.x, tridentTarget.position.y, 'water', player, '【三叉戟】')") &&
  serverSrc.includes("terrainHit(room, state, target.position.x, target.position.y, 'ice', player, '【雪球】')") &&
  serverSrc.includes("terrainHit(room, state, dbX, dbY, 'fire', player, '【龙息】')") &&
  serverSrc.includes("terrainHit(room, state, exX, exY, 'fire', player, '【爆炸箭】')") &&
  serverSrc.includes("terrainHit(room, state, t.position.x, t.position.y, 'fire', p, '【自瞄】')"));

report('S11 尖牙（自然系）路径地块触发自然联动（placeSpikeTrap 带 room）',
  /function placeSpikeTrap\(state, x, y, owner, room\)[\s\S]{0,300}terrainHit\(room, state, x, y, 'nature'/.test(serverSrc) &&
  (serverSrc.match(/placeSpikeTrap\(state, [\w.]+, [\w.]+, \w+, room\)/g) || []).length >= 2);

report('S12 火矢可射空地块（不再要求地块上必须有敌人）',
  !serverSrc.includes("message: '该地块上没有敌人'"));

report('S13 祭坛只在觉醒之战生成 + 占领者每回合+1金锭',
  /function generateBoard\(size = 8, mapId = 'random', withAltar = false, opts = null\)/.test(serverSrc) &&
  /generateBoard\(room\.boardW \|\| 8, mapId, isEvolution, boardOpts\)/.test(serverSrc) &&
  /if \(state\.mode === 'evolution'\) \{\s*altarGold = 1;/.test(serverSrc) &&
  serverSrc.includes('player.gold = (player.gold || 0) + altarGold;'));

report('S14 冰雹天气：每个大回合全场削甲1点（永久），旧的回合级临时减甲已移除',
  /if \(state\.weather && state\.weather\.id === 'cold'\) \{[\s\S]{0,300}p\.armor = Math\.max\(0, \(p\.armor \|\| 0\) - 1\)/.test(serverSrc) &&
  !/cold_chill', duration: 1, coldArmor: 2/.test(serverSrc) &&
  serverSrc.includes("name: '冰雹'"));

report('S15 前端：新地形渲染 + 燃烧地块/迷雾驱散样式 + 事件跳字',
  gameSrc.includes('function renderTerrainStates()') &&
  gameSrc.includes("case 'terrain_strike':") &&
  gameSrc.includes('terrainMsgs') &&
  cssSrc.includes('.board-cell.ice') && cssSrc.includes('.board-cell.poison') &&
  cssSrc.includes('.burning-cell') && cssSrc.includes('.fog-dispelled'));

// ============================================================
// U 系列：真实运行时
// ============================================================
const HELPERS = `
window.__t = {
  T() { return window.LocalGameServer._test; },
  rooms() { const out = []; window.LocalGameServer._lobby.rooms.forEach(r => { if (r.state && r.state.started) out.push(r); }); return out; },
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
    me.hp = 999; me.maxHp = 999; foe.hp = 45; foe.maxHp = 45; foe.armor = 0;
    me.effects = []; foe.effects = []; me.hand = []; foe.hand = [];
    st.summons = []; st.blockedTiles = {}; st.groundTraps = {};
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
    ['steve', 'sha', 'alex'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
    localStorage.setItem('mc_characters', JSON.stringify(owned));
    localStorage.setItem('mc_ai_difficulty', 'normal');
  });
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.evaluate(() => { document.body.click(); });
  await page.waitForTimeout(500);
  await page.evaluate(HELPERS);
}

async function makeGame(page) {
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(350);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { document.querySelectorAll('.modal-overlay-v2').forEach(el => el.remove()); });
  await page.waitForTimeout(150);
  await page.click('.character-card[data-char-id="steve"]');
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
  await makeGame(page);
  const ready = await page.evaluate(() => !!window.__t.room('1v1'));
  report('U0 进入 1v1 对局（祭坛不应出现）', ready &&
    (await page.evaluate(() => { const r = window.__t.room('1v1'); return r.state.altar === null || r.state.altar === undefined; })));

  // U1 祭坛限定觉醒之战：1v1 无祭坛（已并入 U0）；这里验证 1v1 棋盘上无 altar 格
  // U2 森林+火 → 平原+燃烧7，其上单位燃烧7回合
  const u2 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    window.__t.setCell(st, 6, 1, 'forest');
    foe.position = { x: 6, y: 1 }; foe.hp = 40;
    const changed = T.terrainHit(room, st, 6, 1, 'fire', me, '【火矢】');
    const cell = st.board[1][6]; // board[y][x]：(x=6,y=1)
    return { changed, id: cell.id, burning: cell.burning, foeBurn: (foe.effects || []).filter(e => e.type === 'burn').map(e => e.duration), foeHp: foe.hp };
  });
  report('U2 森林+火 → 平原 + 燃烧7 + 其上单位获得燃烧7回合',
    u2.id === 'plain' && u2.burning === 7 && u2.foeBurn.includes(7), JSON.stringify(u2));

  // U3 燃烧地块：进入者获得燃烧3回合
  const u3 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    window.__t.setCell(st, 6, 1, 'plain');
    st.board[1][6].burning = 5; // board[y][x]：(x=6,y=1)
    me.position = { x: 5, y: 1 }; me.hp = 100; me.fireResist = false; me.effects = [];
    T.handleMove(room, me, { target: { x: 6, y: 1 } });
    const burn = (me.effects || []).filter(e => e.type === 'burn').map(e => e.duration);
    return { pos: me.position, burn, moved: st.actionUsed.move };
  });
  report('U3 进入燃烧地块获得燃烧3回合', u3.burn.includes(3) && u3.pos.x === 6, JSON.stringify(u3));

  // U4 平原+水：第1次→森林，第2次→水域
  const u4 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st } = window.__t.base(room);
    T.terrainHit(room, st, 3, 3, 'water', null, '【水桶】');
    const first = st.board[3][3].id;
    T.terrainHit(room, st, 3, 3, 'water', null, '【水桶】');
    const second = st.board[3][3].id;
    // 自然→森林
    window.__t.setCell(st, 4, 3, 'plain');
    T.terrainHit(room, st, 4, 3, 'nature', null, '【尖牙】');
    return { first, second, nature: st.board[3][4].id };
  });
  report('U4 平原：水1次→森林，2次→水域；自然→森林',
    u4.first === 'forest' && u4.second === 'water' && u4.nature === 'forest', JSON.stringify(u4));

  // U5 水域：1冰→冰山（不可通行）；冰山1火→水域；水域2火→平原
  const u5 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st } = window.__t.base(room);
    window.__t.setCell(st, 3, 3, 'water');
    T.terrainHit(room, st, 3, 3, 'ice', null, '【雪球】');
    const frozen = { id: st.board[3][3].id, passable: st.board[3][3].passable };
    T.terrainHit(room, st, 3, 3, 'fire', null, '【火矢】');
    const melted = st.board[3][3].id;
    window.__t.setCell(st, 4, 3, 'water');
    T.terrainHit(room, st, 4, 3, 'fire', null, '【火矢】');
    const once = { id: st.board[3][4].id, fireHits: st.board[3][4].fireHits };
    T.terrainHit(room, st, 4, 3, 'fire', null, '【火矢】');
    return { frozen, melted, once, twice: st.board[3][4].id };
  });
  report('U5 水域：1冰→冰山(不可通行)，冰山1火→水域，2火→平原',
    u5.frozen.id === 'ice' && u5.frozen.passable === false && u5.melted === 'water' &&
    u5.once.id === 'water' && u5.once.fireHits === 1 && u5.twice === 'plain', JSON.stringify(u5));

  // U6 迷雾：被攻击驱散（不再隐藏），2大回合后恢复；自然→毒雾
  const u6 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    window.__t.setCell(st, 6, 1, 'fog');
    me.position = { x: 6, y: 1 };
    const hiddenBefore = T.isPlayerInFog(st.board, me);
    T.terrainHit(room, st, 6, 1, null, foe, '普攻');
    const dispelled = { hidden: T.isPlayerInFog(st.board, me), flag: st.board[1][6].fogDispel };
    st.board[1][6].fogDispel = 1;
    T.tickTerrainStates(room, st);
    const restored = T.isPlayerInFog(st.board, me);
    // 自然 → 毒雾
    window.__t.setCell(st, 4, 4, 'fog');
    T.terrainHit(room, st, 4, 4, 'nature', null, '【尖牙】');
    return { hiddenBefore, dispelled, restored, poisonId: st.board[4][4].id };
  });
  report('U6 迷雾：攻击驱散→不再隐藏→2大回合恢复；自然→毒雾',
    u6.hiddenBefore === true && u6.dispelled.hidden === false && u6.dispelled.flag === 2 &&
    u6.restored === true && u6.poisonId === 'poison', JSON.stringify(u6));

  // U7 毒雾 tick：区域内玩家+召唤物每大回合5真伤
  const u7 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    window.__t.setCell(st, 6, 1, 'poison');
    me.position = { x: 6, y: 1 }; me.hp = 50;
    foe.position = { x: 2, y: 2 }; foe.hp = 40;
    st.summons = [{ id: 'summon_t', type: 'vex', name: '恼鬼', ownerId: foe.id, position: { x: 6, y: 1 }, hp: 10, maxHp: 10 }];
    T.tickTerrainStates(room, st);
    return { meHp: me.hp, foeHp: foe.hp, vexHp: st.summons[0].hp };
  });
  report('U7 毒雾大回合 tick：区域内单位-5真伤，区域外不受影响',
    u7.meHp === 45 && u7.vexHp === 5 && u7.foeHp === 40, JSON.stringify(u7));

  // U8 岩浆+水 → 平原 + 攻击者获得黑曜石
  const u8 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me } = window.__t.base(room);
    window.__t.setCell(st, 3, 3, 'lava');
    T.terrainHit(room, st, 3, 3, 'water', me, '【水桶】');
    return { id: st.board[3][3].id, obsidian: me.hand.filter(c => c.id === 'obsidian').length };
  });
  report('U8 岩浆+水 → 平原且攻击者拾得【黑曜石】', u8.id === 'plain' && u8.obsidian === 1, JSON.stringify(u8));

  // U9 山脉4次任意攻击 → 平原
  const u9 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st } = window.__t.base(room);
    window.__t.setCell(st, 3, 3, 'mountain');
    let hits = [];
    for (let i = 0; i < 4; i++) { T.terrainHit(room, st, 3, 3, i === 0 ? 'fire' : null, null, '攻击'); hits.push(st.board[3][3].id + ':' + (st.board[3][3].terrainHits || 0)); }
    return { hits, final: st.board[3][3].id };
  });
  report('U9 山脉被4次攻击后崩塌为平原', u9.final === 'plain' && u9.hits[2].indexOf('mountain:3') === 0, JSON.stringify(u9));

  // U10 冰雹：每个大回合全场-1护甲（永久）
  const u10 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    st.weather = { id: 'cold' };
    me.armor = 5; foe.armor = 2;
    st.currentPlayerIndex = st.players.indexOf(me);
    T.handleEndTurn(room, me); // 轮到 foe（非大回合边界，1v1 下一次轮回才是）
    T.handleEndTurn(room, foe); // 大回合边界：turnProgress++ → 冰雹削甲
    return { meArmor: me.armor, foeArmor: foe.armor, turnProgress: st.turnProgress };
  });
  report('U10 冰雹大回合削甲：全场护甲-1（永久）', u10.meArmor === 4 && u10.foeArmor === 1, JSON.stringify(u10));

  // U11 燃烧地块大回合倒计时：7→6→…→0 熄灭
  const u11 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st } = window.__t.base(room);
    st.board[3][3].burning = 2;
    T.tickTerrainStates(room, st);
    const after1 = st.board[3][3].burning;
    T.tickTerrainStates(room, st);
    return { after1, after2: st.board[3][3].burning };
  });
  report('U11 燃烧地块大回合倒计时至熄灭', u11.after1 === 1 && u11.after2 <= 0, JSON.stringify(u11));

  // U12 觉醒之战：祭坛生成 + 占领者回合开始+1金锭
  const u12 = await page.evaluate(() => {
    const T = window.__t.T();
    const board = T.generateBoard ? null : null;
    return { hasGen: typeof window.LocalGameServer._test.terrainHit === 'function' };
  });
  // 生成祭坛需要走 evolution 建局——这里直接用源码断言（S13 已覆盖），运行时验证 altar_gold 结算：
  const u12b = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me } = window.__t.base(room);
    // 模拟觉醒之战的祭坛结算：手动设置 altar + mode
    st.mode = 'evolution';
    st.altar = { x: 6, y: 1, holderId: me.id, holderName: me.name };
    me.position = { x: 6, y: 1 }; me.gold = 3; me.shield = 0; me.hp = 50; me.maxHp = 50;
    st.weather = null;
    T.tickWeatherAtTurnStart ? T.tickWeatherAtTurnStart(room, st, me) : null;
    return { gold: me.gold };
  });
  report('U12 觉醒之战祭坛占领者回合开始+1金锭', u12b.gold === 4, JSON.stringify(u12b));

  // U13 运行期无 JS 异常
  report('U13 运行期无 JS 异常', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | '));

  await browser.close();

  const pass = results.filter(r => r.ok).length;
  console.log(`\n========== 结果汇总：${pass}/${results.length} ==========`);
  if (pass !== results.length) process.exit(1);
})();
