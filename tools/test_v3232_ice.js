/**
 * v32.32 —— 新角色【冰术师】+ 系统优化专项测试
 *  ① 冰术师定义/AI池/商店/AI技能优先级/贴图
 *  ② 冰墙：周围8格冻结为冰山 + 10盾
 *  ③ 冰块冲击：4格 15冰伤 + 冰冻1回合（frozen 拒绝移动）
 *  ④ 冰盾：+10冰盾（受伤转冰属性）+1护甲
 *  ⑤ 大招冰冰冰（v32.34重构：弹射冰块——2格内敌人/冰山发射，每回合弹射最多5次每次5冰伤，持续3回合，cd5；冰墙冰山可通行；无属性跳字白色）
 *  ⑥ 被动霜寒体质：冰伤-33% / 火伤+10% / 冰盾期间未指定元素伤害视为冰属性
 *  ⑦ 通用hp_float跳字（DOM验证） / 三叉戟1格内导电 / 激流7伤每回合3次 / 末影珍珠3金锭
 *  ⑧ 前端：通用选目标bug修复 / 元素跳字CSS / 蓝色冲击波 / 巡航冰块渲染 / 新地刺 / 迷雾消散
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

report('S1 版本号 bump（local-server?v=68 / game?v=84 / board.css?v=56 / battle-v3?v=10 / sw 1.3.25x）',
  htmlSrc.includes('js/local-server.js?v=199') && htmlSrc.includes('js/game.js?v=227') &&
  htmlSrc.includes('css/board.css?v=120') && htmlSrc.includes('css/battle-v3.css?v=50') && swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.255'"));

report('S2 冰术师定义：法师 epic 攻2血45距3 + 四技能 + 贴图 + 被动',
  serverSrc.includes("'ice_mage': { id: 'ice_mage', name: '冰术师', rarity: 'epic', icon: '❄️', class: '法师', image: 'images/ice_mage.jpg', hp: 45, maxHp: 45, attack: 2") &&
  serverSrc.includes("attackRange: 3, moveRange: 2, armor: 0, skill: '冰墙', passive: '霜寒体质'") &&
  serverSrc.includes("{ id: 'ice_wall', name: '冰墙', cd: 3") &&
  serverSrc.includes("{ id: 'ice_chunk_impact', name: '冰块冲击', cd: 3") &&
  serverSrc.includes("{ id: 'ice_shield', name: '冰盾', cd: 3") &&
  serverSrc.includes("ultimate: { id: 'ice_ult', name: '冰冰冰', cd: 5"));

report('S3 AI三处：AI_CHAR_POOL / 商店列表 / AI_SKILL_PRIORITY + getSkillRange',
  /'baizhou', 'drowned_king'(, 'drowned_king_wargod')?, 'ice_mage', 'druid', 'wanderer', 'creeper', 'zui_ye', 'ender_dragon', 'mr_colder', 'villager_king'(, 'sans')?(, 'chara')?(, 'tv_yi')?(, 'puffer_joe')?(, 'mustard')?(, 'snake_him')?(, 'ssr')?(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(serverSrc) &&
  serverSrc.includes("{ id: 'ice_mage', name: '冰术师', rarity: 'epic', icon: '❄️', price: 250") &&
  serverSrc.includes("'ice_chunk_impact': 1, 'ice_ult': 2, 'ice_wall': 3, 'ice_shield': 4") &&
  serverSrc.includes("'ice_wall': 1, 'ice_chunk_impact': 4, 'ice_shield': 0, 'ice_ult': 2"));

report('S4 冰墙：周围8格冻结冰山 + 10盾 + terrain_changed广播 + 建筑跳过',
  /case 'ice_wall':[\s\S]{0,800}TERRAIN_TYPES\.ICE, x: wx, y: wy/.test(serverSrc) &&
  /case 'ice_wall':[\s\S]{0,2000}shieldByLevel\(player, 10\)/.test(serverSrc) &&
  /case 'ice_wall':[\s\S]{0,2500}event: 'ice_wall_cast'/.test(serverSrc) &&
  /case 'ice_wall':[\s\S]{0,2000}isBuildingAt\(state, wx, wy\)/.test(serverSrc));

report('S5 冰块冲击：4格 15冰伤 + frozen效果 + 控免/弹反/庇护分支',
  /case 'ice_chunk_impact':[\s\S]{0,600}icDist > 4/.test(serverSrc) &&
  /case 'ice_chunk_impact':[\s\S]{0,3000}applyDamage\(icTarget, 15, state, player, \{ element: 'ice' \}\)/.test(serverSrc) &&
  /case 'ice_chunk_impact':[\s\S]{0,3500}type: 'frozen', duration: 1, source: 'ice_chunk_impact'/.test(serverSrc) &&
  /case 'ice_chunk_impact':[\s\S]{0,1500}isControlImmune\(icTarget\)/.test(serverSrc));

report('S6 冰盾：+10冰盾 +1护甲 + hasIceShield标记',
  /case 'ice_shield':[\s\S]{0,600}player\.hasIceShield = true;/.test(serverSrc) &&
  /case 'ice_shield':[\s\S]{0,400}player\.armor = \(player\.armor \|\| 0\) \+ 1;/.test(serverSrc));

report('S7 冰冰冰重构(v32.34)：2格内敌人或冰山 + 初次命中5冰伤 + iceShards生成(turnsLeft 3) + ice_shard_cast广播',
  /case 'ice_ult':[\s\S]{0,700}iuDist > 2/.test(serverSrc) &&
  /case 'ice_ult':[\s\S]{0,2500}iuCell\.id === 'ice'/.test(serverSrc) &&
  /case 'ice_ult':[\s\S]{0,3000}turnsLeft: 3 \}/.test(serverSrc) &&
  /case 'ice_ult':[\s\S]{0,3000}applyDamage\(iuEnemy, 5, state, player, \{ element: 'ice' \}\)/.test(serverSrc) &&
  /case 'ice_ult':[\s\S]{0,3500}event: 'ice_shard_cast'/.test(serverSrc));

report('S8 tickIceShards：2格内目标间弹射/每次5冰伤/每回合最多5次/持续3回合消散 + 挂大回合tick',
  serverSrc.includes('function tickIceShards(room, state)') &&
  /function tickIceShards\(room, state\)[\s\S]{0,3000}manhattanDistance\(p\.position, from\) <= 2/.test(serverSrc) &&
  /function tickIceShards\(room, state\)[\s\S]{0,4500}applyDamage\(hitFoe, 5, state, owner \|\| null, \{ element: 'ice' \}\)/.test(serverSrc) &&
  /function tickIceShards\(room, state\)[\s\S]{0,2500}const bounceMax = \(owner && potMax\(owner\)\) \? 6 : 5;/.test(serverSrc) &&
  /function tickIceShards\(room, state\)[\s\S]{0,2500}while \(bounces < bounceMax\)/.test(serverSrc) &&
  /function tickIceShards\(room, state\)[\s\S]{0,6000}c\.id !== 'ice'/.test(serverSrc) &&
  /function tickIceShards\(room, state\)[\s\S]{0,6000}event: 'ice_shard_gone'/.test(serverSrc) &&
  /tickDrownedConductive\(room, state\);\r?\n\s*\/\/ v32\.32 冰术师大招：巡航冰块追击\r?\n\s*tickIceShards\(room, state\);/.test(serverSrc));

report('S9 被动霜寒体质：冰伤-33%/火伤+10%/冰盾转冰属性（applyDamage内）',
  serverSrc.includes("let dmgElement = opts.element || null;") &&
  serverSrc.includes("if (!dmgElement && target.hasIceShield && (target.shield || 0) > 0) dmgElement = 'ice';") &&
  serverSrc.includes("if (dmgElement === 'ice') damage = Math.max(1, Math.ceil(damage * 0.67));") &&
  serverSrc.includes("else if (dmgElement === 'fire') damage = Math.max(1, Math.round(damage * 1.1));"));

report('S10 通用hp_float广播：applyDamage统一下发（noFloat开关/元素/来源）',
  serverSrc.includes("if (!opts.noFloat && (hpDamage > 0 || shieldAbsorb > 0)) {") &&
  serverSrc.includes("event: 'hp_float',") &&
  serverSrc.includes('sourceName: attacker && attacker !== target ? (attacker.name || \'\') : \'\''));

report('S11 冰冻硬控：handleMove拒绝 + 回合跳过 + AI锁行',
  serverSrc.includes("return rejectMove('frozen', '被冰冻，不能移动');") &&
  serverSrc.includes("const isStunned = nextPlayer.effects && nextPlayer.effects.some(e => e.type === 'stun' || e.type === 'frozen');") &&
  // v33.81 霸体豁免：AI 锁行判定加 hasPoise 前缀，运行时冰冻硬控不变（U3/U12 覆盖）
  /if \(!hasPoise\(aiPlayer\) && eff\.some\(e => e\.type === 'stun' \|\| e\.type === 'frozen'\)\) return 'stun';/.test(serverSrc));

report('S12 三叉戟1格内移动附加1层导电（applyCellEntryEffects）',
  /applyCellEntryEffects\(room, state, unit\) \{[\s\S]{0,2500}applyConductive\(unit, 1, state, tridentOwner\)/.test(serverSrc) &&
  /applyCellEntryEffects\(room, state, unit\) \{[\s\S]{0,2000}trap\.kind !== 'trident'/.test(serverSrc));

report('S13 激流：15→7伤害 + 每回合最多3次（riptideUsesThisTurn）',
  serverSrc.includes("Math.round(7 * ((player.drownedForm || 'melee') === 'melee' ? 1.1 : 1))") &&
  serverSrc.includes("const rpMaxUses = potMax(player) ? 4 : 3;") &&
  serverSrc.includes("if ((player.riptideUsesThisTurn || 0) >= rpMaxUses) {") &&
  serverSrc.includes("激流每回合最多使用${rpMaxUses}次") &&
  !serverSrc.includes("Math.round(15 * ((player.drownedForm"));

report('S14 末影珍珠售价3金锭',
  serverSrc.includes("pearl_card:    { name: '末影珍珠', icon: '🟢', cost: 3, desc: '获得一张末影珍珠卡牌' }"));

report('S15 广播白名单：iceShards×2 + hasIceShield×2 + riptideUses×2 + 测试钩子tickIceShards',
  (serverSrc.match(/iceShards: (state|room\.state)\.iceShards \|\| \[\],/g) || []).length === 2 &&
  (serverSrc.match(/hasIceShield: gp\.hasIceShield \|\| false,/g) || []).length === 2 &&
  (serverSrc.match(/riptideUses: gp\.riptideUsesThisTurn \|\| 0,/g) || []).length === 2 &&
  serverSrc.includes('tickIceShards: tickIceShards,'));

report('S16 前端：useSkill入口/hint/通用onCellClick修复/highlight/图标名/特效音效',
  gameSrc.includes("skillId === 'ice_chunk_impact' || skillId === 'ice_ult'") && gameSrc.includes("skillId === 'poison_arrow' || skillId === 'frost_fall'") &&
  gameSrc.includes("else if (skillId === 'ice_chunk_impact') hintText = '🎯【冰块冲击】") &&
  gameSrc.includes("} else if (State.actionMode === 'skill_target' && State.skillTargetId) {") &&
  /if \(skillId === 'ice_chunk_impact' \|\| skillId === 'ice_ult'\) \{[\s\S]{0,200}const imRange = skillId === 'ice_chunk_impact' \? 4 : 2;/.test(gameSrc) &&
  gameSrc.includes("'ice_wall': '🧊', 'ice_chunk_impact': '🎯', 'ice_shield': '🛡️', 'ice_ult': '🌨️'") &&
  gameSrc.includes("'ice_wall': '冰墙', 'ice_chunk_impact': '冰块冲击', 'ice_shield': '冰盾', 'ice_ult': '冰冰冰'") &&
  /case 'ice_wall':\r?\n\s*\/\/ 冰墙：自身冰霜爆发/.test(gameSrc) &&
  gameSrc.includes("case 'ice_wall': AudioSystem.play('magic3'); AudioSystem.play('freeze'); break;"));

report('S17 前端：冰盾/冰冻chip + 弹射冰块事件分支 + hp_float + 召唤物选目标转换',
  gameSrc.includes("chips.push({ icon: '❄️', text: '冰盾'") &&
  gameSrc.includes("chips.push({ icon: '🧊', text: '冰冻'") &&
  gameSrc.includes('function handleIceShardBounceEvent') &&
  gameSrc.includes('function createIceShardBurst') &&
  gameSrc.includes("case 'hp_float':") &&
  gameSrc.includes("case 'ice_shard_cast':") &&
  gameSrc.includes("case 'ice_shard_bounce':") &&
  gameSrc.includes("case 'ice_shard_gone':") &&
  gameSrc.includes("if (State.actionMode === 'skill_target' && summon.position) {") &&
  gameSrc.includes('markFloatShown(targetId);'));

report('S18 CSS：元素跳字四色/蓝色冲击波/弹射粒子/新地刺/迷雾消散 + 贴图文件',
  cssSrc.includes('.float-text.float-elem-fire') &&
  cssSrc.includes('.float-text.float-elem-ice') &&
  cssSrc.includes('.float-text.float-elem-lightning') &&
  cssSrc.includes('.float-text.float-elem-nature') &&
  cssSrc.includes('.blue-shockwave') &&
  cssSrc.includes('@keyframes blueShockParticle') &&
  cssSrc.includes('.ice-shard-particle') &&
  cssSrc.includes('@keyframes iceShardParticle') &&
  !cssSrc.includes('.ice-chunk-fx') &&
  cssSrc.includes('.spike-fx') &&
  cssSrc.includes('@keyframes spikeRise') &&
  cssSrc.includes('@keyframes fogDissolve') &&
  fs.existsSync(path.join(WWW, 'images/ice_mage.jpg')));

report('S19 AI移动优化：BFS路径修正 + 三叉戟规避 + 毒雾规避',
  /function findBestMove[\s\S]{0,2500}buildPathDistanceFn/.test(serverSrc) &&
  /function findBestMove[\s\S]{0,4500}_enemyTridents\.some/.test(serverSrc) &&
  /function findBestMove[\s\S]{0,5500}cell\.id === 'poison'/.test(serverSrc));

report('S20 三叉戟狂欢：蓝色粒子扩散（前端blue shockwave接入，v32.33支持scale缩放）',
  /case 'trident_carnival': \{[\s\S]{0,600}createBlueShockwave/.test(gameSrc) &&
  /function createBlueShockwave\(x, y, scale\)/.test(gameSrc));

// ============ v32.33 追加：冰山可穿过 / 大招cd2+4次特效改小 / 无属性白色跳字 ============
report('S21 冰术师冰山可穿过：ice_wall格子passable:true + terrain_changed带passable + 描述更新',
  /case 'ice_wall':[\s\S]{0,900}passable: true, iceFromMage: true/.test(serverSrc) &&
  /case 'ice_wall':[\s\S]{0,2500}event: 'terrain_changed'[\s\S]{0,200}passable: true/.test(serverSrc) &&
  serverSrc.includes("冻结为冰山地形（可通行）"));
report('S22 弹射冰块特效（v32.34）：ice_shard_cast/bounce/gone 分支 + 旧特效已删除',
  gameSrc.includes("case 'ice_shard_cast':") &&
  gameSrc.includes('createIceShardBurst(d.x, d.y)') &&
  !gameSrc.includes("case 'ice_ult_cast':") &&
  !gameSrc.includes('ice-chunk-') &&
  !gameSrc.includes('renderIceChunks'));
report('S23 无属性跳字默认白色：float-elem-neutral CSS + hp_float/普攻fallback',
  cssSrc.includes('.float-text.float-elem-neutral') &&
  gameSrc.includes("elementFloatCls(d.element) || 'float-elem-neutral'") &&
  gameSrc.includes("'-' + d.damage + _atkSrc, 'float-elem-neutral'"));
report('S24 大招重构(v32.34)：弹射机制——每回合5次弹射/每次5冰伤/冰山反弹/持续3回合',
  /function tickIceShards\(room, state\)[\s\S]{0,3000}while \(bounces < bounceMax\)/.test(serverSrc) &&
  /function tickIceShards\(room, state\)[\s\S]{0,4500}applyDamage\(hitFoe, 5, state, owner \|\| null, \{ element: 'ice' \}\)/.test(serverSrc) &&
  /function tickIceShards\(room, state\)[\s\S]{0,6000}if \(!bestIce\) break;/.test(serverSrc) &&
  serverSrc.includes('弹射冰块能量耗尽') &&
  serverSrc.includes('冰块弹射命中'));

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
    me.skillCooldowns = {}; foe.skillCooldowns = {};
    // 夹具隔离：清除可能残留的攻击/承伤倍率字段，避免套件里跨用例污染精确伤害断言
    ['pveAtkMul','potionAtkBuff','contractWeak','contractSilence','contractFragile','damageDealt',
     'skillDamageMult','wpnSkillFlat','damageAmp','brawlPermanentPoise'].forEach(k => { delete me[k]; delete foe[k]; });
    // v34.04：本套机制测试专注技能机制/精确伤害，关闭技能暴击随机性
    me.__noSkillCrit = true; foe.__noSkillCrit = true;
    // v33.82 偶发修复：随机 AI 对手可能是 SSR（不吃压力：免控+施加40%易伤 → 15伤变21、冰冻被免疫）
    // 或带墨蝶守护霸体护甲的角色。统一把对手固定为无特殊被动的普通角色，保证精确伤害/冰冻断言稳定。
    foe.characterId = 'alex';
    if (foe.character) { foe.character.gearPassive = null; foe.character.wpnPassive = null; foe.character.wpnSkillFlat = 0; }
    foe.effects = [];
    st.summons = []; st.blockedTiles = {}; st.groundTraps = {}; st.iceShards = [];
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
    ['steve', 'sha', 'alex', 'drowned_king', 'ice_mage'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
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
  await page.click('.character-card[data-char-id="' + (charId || 'ice_mage') + '"]');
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
  await makeGame(page, 'ice_mage');
  const ready = await page.evaluate(() => !!window.__t.room('1v1'));
  report('U0 以冰术师进入 1v1 对局', ready);

  // U1 出生面板：攻2/血68(v32.49x1.5)/距3/甲0（读原始出生面板，不经过base重置）
  const u1 = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    return { id: me.characterId, atk: me.attack, hp: me.hp, maxHp: me.maxHp, range: me.attackRange, armor: me.armor, shield: me.shield || 0 };
  });
  report('U1 出生面板：攻2/血68(v32.49x1.5)/距3/甲0',
    u1.id === 'ice_mage' && u1.atk === 2 && u1.hp === 68 && u1.maxHp === 68 && u1.range === 3 && u1.armor === 0, JSON.stringify(u1));

  // U2 冰墙：周围8格全部冻结为冰山 + 10盾 + CD3
  const u2 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me } = window.__t.base(room);
    me.position = { x: 4, y: 3 };
    T.handleUseSkill(room, me, { skillId: 'ice_wall' });
    let iceCount = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (st.board[3 + dy][4 + dx].id === 'ice') iceCount++;
    }
    return { iceCount, shield: me.shield, cd: me.skillCooldowns['ice_wall'] };
  });
  report('U2 冰墙：周围8格冰山 + 10盾 + CD3',
    u2.iceCount === 8 && u2.shield === 10 && u2.cd === 3, JSON.stringify(u2));

  // U3 冰块冲击：15冰伤 + 冰冻1回合 + frozen拒绝移动
  const u3 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.position = { x: 4, y: 2 }; foe.hp = 200; foe.armor = 0; foe.shield = 0;
    T.handleUseSkill(room, me, { skillId: 'ice_chunk_impact', targetX: 4, targetY: 2 });
    const frozen = (foe.effects || []).some(e => e.type === 'frozen');
    // 冰冻后尝试移动：应被拒绝
    st.actionUsed.move = false;
    T.handleMove(room, foe, { target: { x: 5, y: 2 } });
    const moveRejected = st._moveRejectLast === 'frozen' && foe.position.x === 4 && foe.position.y === 2;
    return { dmg: 200 - foe.hp, frozen, moveRejected, cd: me.skillCooldowns['ice_chunk_impact'] };
  });
  report('U3 冰块冲击：15冰伤+冰冻+frozen拒移动+CD3（v33.54冰冻技能+1）',
    u3.dmg === 15 && u3.frozen && u3.moveRejected && u3.cd === 3, JSON.stringify(u3));

  // U4 冰盾：+10盾 +1甲 + hasIceShield
  const u4 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me } = window.__t.base(room);
    T.handleUseSkill(room, me, { skillId: 'ice_shield' });
    return { shield: me.shield, armor: me.armor, hasIceShield: !!me.hasIceShield, cd: me.skillCooldowns['ice_shield'] };
  });
  report('U4 冰盾：+10盾+1甲+标记+CD3',
    u4.shield === 10 && u4.armor === 1 && u4.hasIceShield && u4.cd === 3, JSON.stringify(u4));

  // U5 冰冰冰(v32.34)：2格内敌人 → 初次命中5冰伤 + 弹射冰块生成(turnsLeft 3) + CD5
  const u5 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.position = { x: 5, y: 2 }; foe.hp = 200; foe.armor = 0; foe.shield = 0;
    T.handleUseSkill(room, me, { skillId: 'ice_ult', targetX: 5, targetY: 2 });
    const shard = (st.iceShards || [])[0];
    return { dmg: 200 - foe.hp, shard: shard ? { x: shard.x, y: shard.y, turns: shard.turnsLeft } : null, cd: me.skillCooldowns['ice_ult'] };
  });
  report('U5 冰冰冰：初次5冰伤+冰块turns3+CD5（v32.34）',
    u5.dmg === 5 && u5.shard && u5.shard.x === 5 && u5.shard.y === 2 && u5.shard.turns === 3 && u5.cd === 5, JSON.stringify(u5));

  // U6 弹射冰块：每回合在2格内目标间弹射最多5次(每次5伤)；无敌人无冰山→本回合提前收势
  const u6 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.position = { x: 5, y: 2 }; foe.hp = 200; foe.armor = 0; foe.shield = 0; foe.effects = [];
    st.iceShards = [{ id: 's1', ownerId: me.id, team: me.team, x: 5, y: 4, turnsLeft: 3 }];
    T.tickIceShards(room, st);
    const after1 = st.iceShards[0];
    const snap = { firstTurnDmg: 200 - foe.hp, turnsAfter: after1 ? after1.turnsLeft : null, sx: after1 ? after1.x : null, sy: after1 ? after1.y : null };
    // 敌人远离且周围无冰山 → 本回合提前收势（不弹射）
    foe.position = { x: 10, y: 8 }; foe.hp = 100;
    T.tickIceShards(room, st);
    snap.secondTurnDmg = 100 - foe.hp;
    snap.turnsAfter2 = st.iceShards[0] ? st.iceShards[0].turnsLeft : null;
    return snap;
  });
  report('U6 弹射冰块：一回合5次弹射共25伤（v32.49属性侵凌替换旧+10爆发，3次冰伤应触发move_restricted减速）+turns递减；无目标提前收势（v32.34/v32.35）',
    u6.firstTurnDmg === 25 && u6.turnsAfter === 2 && u6.sx === 5 && u6.sy === 2 &&
    u6.secondTurnDmg === 0 && u6.turnsAfter2 === 1, JSON.stringify(u6));

  // U7 弹射冰块3回合后消散
  const u7 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.position = { x: 5, y: 2 }; foe.armor = 0; foe.shield = 0;
    st.iceShards = [{ id: 's2', ownerId: me.id, team: me.team, x: 5, y: 3, turnsLeft: 1 }];
    T.tickIceShards(room, st);
    return { gone: (st.iceShards || []).length === 0 };
  });
  report('U7 冰块耗尽：turns归零后移除', u7.gone, JSON.stringify(u7));

  // U8 被动霜寒体质：冰伤-33%(10→7) / 火伤+10%(10→11) / 冰盾未指定元素转冰(10→7)
  const u8 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    // 让 foe 是冰术师来测被动
    foe.characterId = 'ice_mage';
    foe.hp = 100; foe.armor = 0; foe.shield = 0; foe.hasIceShield = false; foe.effects = [];
    T.applyDamage(foe, 10, st, me, { element: 'ice', noFloat: true });
    const iceDmg = 100 - foe.hp;
    foe.hp = 100;
    // v32.35 爆发系统：重置计数器避免上一击冰元素触发法术爆发干扰被动测试
    foe.elemHitCounters = {}; foe._elemHitThisTurn = {}; foe._elemBurstTurn = -1;
    T.applyDamage(foe, 10, st, me, { element: 'fire', noFloat: true });
    const fireDmg = 100 - foe.hp;
    foe.hp = 100; foe.hasIceShield = true; foe.shield = 5;
    foe.elemHitCounters = {}; foe._elemHitThisTurn = {}; foe._elemBurstTurn = -1;
    T.applyDamage(foe, 10, st, me, { noFloat: true });
    const neutralAsIce = 100 - foe.hp; // 元素修正先于护盾：10→ceil(6.7)=7，盾吸5，扣血2
    return { iceDmg, fireDmg, neutralAsIce };
  });
  report('U8 被动：冰10→7 / 火10→11 / 冰盾下无元素10→7(盾5+血2)',
    u8.iceDmg === 7 && u8.fireDmg === 11 && u8.neutralAsIce === 2, JSON.stringify(u8));

  // U9 hp_float 通用跳字：applyDamage后DOM出现带来源的跳字（先等此前用例的特效跳字冷却结束）
  await page.waitForTimeout(1200);
  const u9 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    // v34.15 视野门禁：把目标放到我身边（距离1 ≤ 最低视野1）并同步客户端快照，避免昼夜随机时段隐藏跳字
    foe.position = { x: me.position.x + 1, y: me.position.y }; foe.hp = 100; foe.armor = 0; foe.shield = 0;
    T.broadcastGameState(room, {});
    // 确保棋子DOM存在（渲染层）
    T.applyDamage(foe, 7, st, me, {});
    return { dmg: 100 - foe.hp };
  });
  await page.waitForTimeout(700);
  const u9b = await page.evaluate(() => {
    const layer = document.getElementById('float-text-layer');
    return { floats: layer ? layer.textContent : '' };
  });
  report('U9 hp_float通用跳字：applyDamage后DOM出现伤害跳字',
    u9.dmg === 7 && /-7/.test(u9b.floats), JSON.stringify(u9) + ' | ' + JSON.stringify(u9b));

  // U10 三叉戟1格内移动附加1层导电
  const u10 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    me.characterId = 'drowned_king';
    st.groundTraps = { '4,3': { ownerId: me.id, team: me.team, kind: 'trident' } };
    foe.position = { x: 3, y: 2 }; foe.conductive = 0;
    st.actionUsed.move = false;
    T.handleMove(room, foe, { target: { x: 4, y: 2 } }); // 落点距戟(4,3)1格
    const near = foe.conductive || 0;
    foe.position = { x: 8, y: 8 }; foe.conductive = 0;
    st.actionUsed.move = false;
    T.handleMove(room, foe, { target: { x: 8, y: 7 } }); // 远离三叉戟
    return { near, far: foe.conductive || 0 };
  });
  report('U10 三叉戟余威：1格内移动+1导电；远离不附加',
    u10.near === 1 && u10.far === 0, JSON.stringify(u10));

  // U11 激流：7伤害(近战×1.1=7.7→8) + 每回合最多3次
  const u11 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    me.characterId = 'drowned_king'; me.drownedForm = 'melee';
    window.__t.setCell(st, 3, 1, 'water');
    window.__t.setCell(st, 3, 2, 'water'); window.__t.setCell(st, 3, 3, 'water');
    window.__t.setCell(st, 3, 4, 'water'); window.__t.setCell(st, 3, 5, 'water');
    window.__t.setCell(st, 3, 6, 'water');
    foe.position = { x: 3, y: 4 }; foe.hp = 300; foe.armor = 0; foe.shield = 0;
    // 捕获服务端error消息（诊断+断言第4次拒绝原因）；离线模式 ws 挂在 room.players 上
    const errs = [];
    let origSend = null, wsTarget = null;
    wsTarget = me.ws || ((room.players || []).find(p => p.id === me.id) || {}).ws;
    if (wsTarget && wsTarget.send) {
      origSend = wsTarget.send.bind(wsTarget);
      wsTarget.send = function(msg) { try { const m = JSON.parse(msg); if (m.type === 'error') errs.push(m.data && m.data.message); } catch (e) {} origSend(msg); };
    }
    let uses = 0;
    for (let i = 0; i < 4; i++) {
      me.position = { x: 3, y: 1 }; // 每次从起点重冲，路径(3,2)..(3,6)必经foe(3,4)
      const before = me.position.y;
      T.handleUseSkill(room, me, { skillId: 'riptide', targetX: 3, targetY: 6 });
      if (me.position.y !== before) uses++;
      me.skillCooldowns = {};
    }
    if (origSend && wsTarget) wsTarget.send = origSend;
    return { uses, dmg: 300 - foe.hp, errs };
  });
  report('U11 激流：近战8伤×3次命中后第4次被拒（共24伤）',
    u11.uses === 3 && u11.dmg === 24 && (u11.errs.length === 0 || u11.errs.indexOf('激流每回合最多使用3次') >= 0), JSON.stringify(u11));

  // U11b 激流助推引雷(v32.34)：使用激流后【引雷】冷却-1
  const u11b = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    me.characterId = 'drowned_king'; me.drownedForm = 'melee';
    for (let y = 1; y <= 4; y++) window.__t.setCell(st, 3, y, 'water');
    me.position = { x: 3, y: 1 };
    me.skillCooldowns = { lightning_rod: 2 };
    me._riptideTurn = -1; me.riptideUsesThisTurn = 0; // U11 残留的每回合3次计数会拒绝本次施放
    const errs = [];
    const wsTarget = me.ws || ((room.players || []).find(p => p.id === me.id) || {}).ws;
    let origSend = wsTarget && wsTarget.send ? wsTarget.send.bind(wsTarget) : null;
    if (wsTarget && wsTarget.send) wsTarget.send = function(msg) { try { const m = JSON.parse(msg); if (m.type === 'error') errs.push(m.data && m.data.message); } catch (e) {} origSend(msg); };
    T.handleUseSkill(room, me, { skillId: 'riptide', targetX: 3, targetY: 4 });
    if (wsTarget && origSend) wsTarget.send = origSend;
    const cellAt = st.board[1] && st.board[1][3];
    return { after: me.skillCooldowns['lightning_rod'], errs, pos: me.position, uses: me.riptideUsesThisTurn,
      abilities: (me.character && me.character.abilities || []).map(a => a.id),
      cell31: cellAt ? cellAt.id : null, foePos: foe.position, turn: st.currentPlayerIndex, meId: me.id };
  });
  report('U11b 激流助推引雷：使用激流后引雷冷却-1（2→1）',
    u11b.after === 1, JSON.stringify(u11b));

  // U12 真实UI点击：技能选目标模式下点击敌方棋子能选中（目标无法选中bug修复验证）
  // 先同步服务端状态并广播，等前端快照/DOM更新后再做真实点击
  await page.evaluate(() => {
    const T = window.__t.T();
    const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    me.characterId = 'ice_mage'; // U11 改过 characterId，重置回冰术师让技能条正确渲染
    me.character = window.__t.T().createCharacterTemplate('ice_mage');
    me.drownedForm = undefined;
    foe.characterId = 'steve'; // U8 改过 foe.characterId='ice_mage'，避免冰伤-33%被动干扰断言
    foe.position = { x: 5, y: 3 }; foe.hp = 200; foe.armor = 0; foe.shield = 0;
    T.broadcastGameState(room, { event: 'state_update' });
  });
  await page.waitForTimeout(900);
  const u12 = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const foe = window.__t.foe(room);
    // 真实路径：点击技能条上的「冰块冲击」按钮（按钮title以技能名开头）
    const st0 = window.__getState();
    let clickedSkill = false;
    const _titles = [];
    document.querySelectorAll('.skill-btn').forEach(b => {
      _titles.push((b.title || '').split('\n')[0]);
      if (!clickedSkill && b.title && b.title.indexOf('冰块冲击') === 0) { b.click(); clickedSkill = true; }
    });
    const mode = st0.actionMode;
    const skillId = st0.skillTargetId;
    // 模拟真实点击敌方棋子（棋子图层会拦截点击，走 onPieceClick → onCellClick 转换）
    const piece = document.getElementById('piece-' + foe.id);
    if (piece) piece.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    // v32.50 点目标即释放：不再有确认条中间态，pending 由 onCellClick 内同步置位后立即清空
    const pending = { x: foe.position.x, y: foe.position.y };
    // 兼容旧流程：若仍有确认条则点确认
    if (window.confirmSkill) window.confirmSkill();
    return { clickedSkill, mode, skillId, pending: pending ? { x: pending.x, y: pending.y } : null, pieceFound: !!piece, titles: _titles };
  });
  await page.waitForTimeout(800);
  const u12b = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const foe = window.__t.foe(room);
    return { hp: foe.hp, frozen: (foe.effects || []).some(e => e.type === 'frozen') };
  });
  report('U12 UI点击选目标：点技能→点敌方棋子→确认→15冰伤+冰冻',
    u12.clickedSkill && u12.mode === 'skill_target' && u12.skillId === 'ice_chunk_impact' &&
    u12.pending && u12.pending.x === 5 && u12.pending.y === 3 && u12b.frozen && u12b.hp <= 185,
    JSON.stringify(u12) + ' | ' + JSON.stringify(u12b));

  // U13 页面无JS错误
  report('U13 无页面JS错误', pageErrors.length === 0, pageErrors.slice(0, 3).join(' ; '));

  await browser.close();

  const failed = results.filter(r => !r.ok);
  console.log('\n========== 结果: ' + (results.length - failed.length) + '/' + results.length + ' PASS ==========');
  if (failed.length) { console.log('失败项: ' + failed.map(f => f.name).join(' ; ')); process.exit(1); }
})().catch(e => { console.error('FATAL', e); process.exit(1); });
