/**
 * v32.31 —— 新角色【溺尸王】专项测试
 *  ① 角色定义/AI池/商店/AI技能优先级 + 出生近战形态初始化（旧甲+3后再×1.5）
 *  ② 一技能引雷：4格落点 7电磁+1导电；雷雨+30%攻真伤+2导电；落点留三叉戟
 *  ③ 二技能激流：水域（雷雨不限）BFS≤6格位移，沿途敌人15伤（近战+10%），无CD
 *  ④ 三技能转换：近战(距2,甲+50%,激流+10%)⇄远程(距4,额外+25%攻击,普攻10%真伤,导电每层+15)，每次切换+20护盾（v33.95 攻击加成50%→25%）
 *  ⑤ 大招三叉戟狂欢（v33.55）：每戟2格内 18伤，导电每层+20%；引爆后三叉戟消失
 *  ⑥ 被动雷雨：导电目标近链/近戟2格内每大回合4电磁伤
 *  ⑦ 广播白名单 conductive/drownedForm + 三叉戟不倒计时 + 前端六处白名单/状态chip/样式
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

report('S1 版本号 bump（local-server?v=136 / game?v=150 / board.css?v=118 / battle-v3?v=30 / sw 1.3.249）',
  htmlSrc.includes('js/local-server.js?v=195') && htmlSrc.includes('js/game.js?v=224') &&
  htmlSrc.includes('css/board.css?v=118') && htmlSrc.includes('css/battle-v3.css?v=50') && swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.249'"));

report('S2 角色定义：溺尸王 射手 epic 攻5血45(v32.49x1.5)甲4距2 + 四技能 + 贴图（v34.34 拆分后基础形态纯射手）',
  serverSrc.includes("'drowned_king': { id: 'drowned_king', name: '溺尸王', rarity: 'epic', icon: '🔱', class: '射手', image: 'images/drowned_king.jpg', hp: 30, maxHp: 30, attack: 5") &&
  serverSrc.includes("attackRange: 2, moveRange: 2, armor: 4, skill: '引雷', passive: '雷雨之王'") &&
  serverSrc.includes("{ id: 'lightning_rod', name: '引雷', cd: 2") &&
  serverSrc.includes("{ id: 'riptide', name: '激流', cd: 0") &&
  serverSrc.includes("{ id: 'drowned_form_switch', name: '转换', cd: 2") &&
  // v33.82 三叉戟狂欢 CD 3→2（自伤25%最大生命，致死化身战神之刃）
  serverSrc.includes("ultimate: { id: 'trident_carnival', name: '三叉戟狂欢', cd: 2"));

report('S3 出生近战形态初始化：旧甲+3后×1.5 + drownedForm=melee + 基准值保存',
  serverSrc.includes("armor: (charData.id === 'drowned_king')") &&
  serverSrc.includes("? Math.round(((charData.armor || 0) + 3) * 1.5)") &&
  serverSrc.includes('drownedBaseAttack: charAtk,') &&
  serverSrc.includes('drownedBaseArmor: charData.armor || 0,') &&
  serverSrc.includes('drownedMeleeArmor: Math.round(((charData.armor || 0) + 3) * 1.5),') &&
  serverSrc.includes("drownedForm: charData.id === 'drowned_king' ? 'melee' : undefined"));

report('S4 AI三处：AI_CHAR_POOL / 商店列表 / AI_SKILL_PRIORITY + getSkillRange',
  /'sha', 'baizhou', 'drowned_king'(, 'drowned_king_wargod')?, 'ice_mage', 'druid', 'wanderer', 'creeper', 'zui_ye', 'ender_dragon', 'mr_colder', 'villager_king'(, 'sans')?(, 'chara')?(, 'tv_yi')?(, 'puffer_joe')?(, 'mustard')?(, 'snake_him')?(, 'ssr')?(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(serverSrc) &&
  serverSrc.includes("{ id: 'drowned_king', name: '溺尸王', rarity: 'epic', icon: '🔱', price: 250") &&
  serverSrc.includes("'trident_carnival': 1, 'lightning_rod': 2, 'drowned_form_switch': 3, 'riptide': 4") &&
  serverSrc.includes("'lightning_rod': 4, 'riptide': 6, 'drowned_form_switch': 0, 'trident_carnival': 0"));

report('S5 引雷：4格7电磁+1导电；雷雨30%攻真伤+2导电；落点留三叉戟+lightning_strike事件',
  /case 'lightning_rod':[\s\S]{0,3000}applyDamage\(lrTarget, 7, state, player\)/.test(serverSrc) &&
  /case 'lightning_rod':[\s\S]{0,3000}applyConductive\(lrTarget, lrStorm \? 2 : 1, state, player\)/.test(serverSrc) &&
  /case 'lightning_rod':[\s\S]{0,3000}Math\.round\(player\.attack \* 0\.3\)/.test(serverSrc) &&
  /case 'lightning_rod':[\s\S]{0,3000}kind: 'trident'/.test(serverSrc) &&
  /case 'lightning_rod':[\s\S]{0,3000}event: 'lightning_strike'/.test(serverSrc));

report('S6 激流：水域/雷雨门槛 + bfsPathLimited≤6 + 沿途7伤近战×1.1（v32.32改7） + 无CD落格进格触发',
  /case 'riptide':[\s\S]{0,900}rpCell\.id === 'water'/.test(serverSrc) &&
  /case 'riptide':[\s\S]{0,2500}bfsPathLimited\(state\.board, player\.position\.x, player\.position\.y, rpX, rpY, 6\)/.test(serverSrc) &&
  serverSrc.includes("Math.round(7 * ((player.drownedForm || 'melee') === 'melee' ? 1.1 : 1))") &&
  /case 'riptide':[\s\S]{0,4000}applyCellEntryEffects\(room, state, player\)/.test(serverSrc));

report('S7 转换：近战⇄远程 攻击+25%/甲∓50%/距离2⇄4 + 每次20护盾（v33.95 远程攻击50%→25%）',
  /case 'drowned_form_switch':[\s\S]{0,1000}player\.drownedForm = 'ranged';[\s\S]{0,500}player\.attack = Math\.max\(1, Math\.round\(dBaseAtk \* 1\.25\)\);/.test(serverSrc) &&
  /case 'drowned_form_switch':[\s\S]{0,2000}player\.armor = dBaseArmor;[\s\S]{0,300}player\.attackRange = 4;/.test(serverSrc) &&
  /case 'drowned_form_switch':[\s\S]{0,3000}player\.drownedForm = 'melee';[\s\S]{0,500}player\.armor = dMeleeArmor;/.test(serverSrc) &&
  /case 'drowned_form_switch':[\s\S]{0,3500}player\.attackRange = 2;[\s\S]{0,500}const dShield = shieldByLevel\(player, 20\);/.test(serverSrc) &&
  /case 'drowned_form_switch':[\s\S]{0,4000}player\.shield = \(player\.shield \|\| 0\) \+ dShield;/.test(serverSrc));

// v33.82：case 开头新增自伤25%最大生命+免死化身逻辑（约+575字符），历史正则窗口需放宽
report('S8 三叉戟狂欢（v33.55）：每把18电磁伤，导电每层+20%，每戟各爆炸一次，引爆后清除+detonated事件',
  /case 'trident_carnival':[\s\S]{0,1500}const blastBase = 18;/.test(serverSrc) &&
  /case 'trident_carnival':[\s\S]{0,2100}const mult = 1 \+ 0\.2 \* layers;/.test(serverSrc) &&
  /case 'trident_carnival':[\s\S]{0,3000}applySummonDamage\(room, state, sm, blastBase, player\)/.test(serverSrc) &&
  /case 'trident_carnival':[\s\S]{0,5200}tcKeys\.forEach\(k => delete state\.groundTraps\[k\]\)/.test(serverSrc) &&
  /case 'trident_carnival':[\s\S]{0,5600}event: 'trident_carnival', detonated/.test(serverSrc));

report('S9 远程普攻：导电每层+15基础伤 + 10%攻击真伤（ignoreArmor）',
  serverSrc.includes("if (player.characterId === 'drowned_king' && player.drownedForm === 'ranged' && (target.conductive || 0) > 0)") &&
  serverSrc.includes('const condFlat = 15 * target.conductive;') &&
  serverSrc.includes("if (!wasParried && finalDamage > 0 && player.characterId === 'drowned_king' && player.drownedForm === 'ranged' && target.alive)") &&
  serverSrc.includes('const dkTrue = Math.max(1, Math.round(player.attack * 0.1));') &&
  serverSrc.includes('applyDamage(target, dkTrue, state, player, { ignoreArmor: true })'));

report('S10 被动：雷雨导电链 tick（近链/近戟2格内每大回合4电磁伤）+ 挂 tickTerrainStates 之后',
  serverSrc.includes('function tickDrownedConductive(room, state)') &&
  /tickDrownedConductive\(room, state\)[\s\S]{0,800}state\.players\.forEach\(t =>/.test(serverSrc) &&
  serverSrc.includes('tickTerrainStates(room, state);') &&
  /tickTerrainStates\(room, state\);[\s\S]{0,400}tickDrownedConductive\(room, state\);/.test(serverSrc));

report('S11 三叉戟不倒计时（groundTraps tick 跳过 trident）',
  serverSrc.includes("if (trap && trap.kind === 'trident') return;"));

report('S12 广播白名单两处：conductive + drownedForm（game_start + game_update）',
  (serverSrc.match(/conductive: gp\.conductive \|\| 0/g) || []).length === 2 &&
  (serverSrc.match(/drownedForm: gp\.drownedForm \|\| null/g) || []).length === 2);

report('S13 测试钩子导出：bfsPathLimited/applyConductive/tickDrownedConductive/resolveAttackDamage',
  serverSrc.includes('bfsPathLimited: bfsPathLimited,') &&
  serverSrc.includes('applyConductive: applyConductive,') &&
  serverSrc.includes('tickDrownedConductive: tickDrownedConductive,') &&
  serverSrc.includes('resolveAttackDamage: resolveAttackDamage,'));

report('S14 前端六处白名单：useSkill入口/hint/onCellClick(v32.32改通用)/highlight/图标名/特效+音效',
  gameSrc.includes("skillId === 'lightning_rod' || skillId === 'riptide'") && gameSrc.includes("skillId === 'poison_arrow' || skillId === 'frost_fall'") &&
  gameSrc.includes("else if (skillId === 'lightning_rod') hintText = '⚡【引雷】") &&
  gameSrc.includes("} else if (State.actionMode === 'skill_target' && State.skillTargetId) {") &&
  /if \(skillId === 'lightning_rod' \|\| skillId === 'riptide'\) \{[\s\S]{0,120}const dkRange = skillId === 'lightning_rod' \? 4 : 6;/.test(gameSrc) &&
  gameSrc.includes("'lightning_rod': '⚡', 'riptide': '🌊', 'drowned_form_switch': '🔄', 'trident_carnival': '🎊'") &&
  gameSrc.includes("'lightning_rod': '引雷', 'riptide': '激流', 'drowned_form_switch': '转换', 'trident_carnival': '三叉戟狂欢'") &&
  /case 'lightning_rod':\r?\n\s*\/\/ 引雷：雷劈落点 \+ 导电跳字/.test(gameSrc) &&
  gameSrc.includes("case 'lightning_rod': AudioSystem.play('explosion_sfx'); break;"));

report('S15 前端导电chip + 三叉戟渲染 + CSS样式 + 贴图文件',
  gameSrc.includes("chips.push({ icon: '🔱', text: '导电' + p.conductive") &&
  gameSrc.includes("else if (isTrident) newHtml = `<div class=\"ground-trap-icon\">🔱</div>`;") &&
  cssSrc.includes('.ground-trap-trident .ground-trap-icon') &&
  cssSrc.includes('@keyframes tridentPulse') &&
  fs.existsSync(path.join(WWW, 'images/drowned_king.jpg')) &&
  serverSrc.includes("image: 'images/drowned_king.jpg'"));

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
    me.hp = 999; me.maxHp = 999; foe.hp = 200; foe.maxHp = 200; foe.armor = 0;
    me.shield = 0; foe.shield = 0; // v33.44 转换会给护盾，避免跨用例残留
    me.effects = []; foe.effects = []; me.hand = []; foe.hand = [];
    me.conductive = 0; foe.conductive = 0;
    me.skillCooldowns = {}; foe.skillCooldowns = {};
    // 全量偶发修复：随机 AI 对手可能带特殊被动（SSR 免控+易伤、墨蝶守护霸体、护甲/韧性减伤），
    // 或残留增伤/减伤字段，致引雷7伤变0。统一固定对手为普通角色并清增强字段。
    ['pveAtkMul','potionAtkBuff','contractWeak','contractSilence','contractFragile','damageDealt',
     'skillDamageMult','wpnSkillFlat','damageAmp','brawlPermanentPoise','gearReduce','gearRefine'].forEach(k => { delete me[k]; delete foe[k]; });
    // v34.04 技能可暴击：机制测试关闭技能暴击，保持精确伤害断言确定性
    me.__noSkillCrit = true; foe.__noSkillCrit = true;
    foe.characterId = 'alex';
    if (foe.character) {
      foe.character.gearPassive = null; foe.character.wpnPassive = null;
      foe.character.wpnSkillFlat = 0; foe.character.skillDamageMult = 1;
    }
    foe.effects = [];
    st.summons = []; st.blockedTiles = {}; st.groundTraps = {};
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
    ['steve', 'sha', 'alex', 'drowned_king'].forEach(id => { if (!owned.includes(id)) owned.push(id); });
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
  await page.click('.character-card[data-char-id="' + (charId || 'drowned_king') + '"]');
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
  await makeGame(page, 'drowned_king');
  const ready = await page.evaluate(() => !!window.__t.room('1v1'));
  report('U0 以溺尸王进入 1v1 对局', ready);

  // U1 出生近战形态：攻5/甲11((4+3)*1.5)/距2/hp45/drownedForm=melee（读原始出生面板，不经过base重置）
  const u1 = await page.evaluate(() => {
    const room = window.__t.room('1v1');
    const me = window.__t.me(room);
    return { id: me.characterId, atk: me.attack, armor: me.armor, range: me.attackRange, hp: me.hp, maxHp: me.maxHp, form: me.drownedForm, cond: me.conductive || 0 };
  });
  report('U1 出生即近战形态：攻8(v34.32射手+60%)/甲11((4+3)×1.5)/距2/血45',
    u1.id === 'drowned_king' && u1.atk === 8 && u1.armor === 11 && u1.range === 2 && u1.hp === 45 && u1.maxHp === 45 && u1.form === 'melee', JSON.stringify(u1));

  // U2 引雷：7电磁+1导电+落点三叉戟
  const u2 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    foe.position = { x: 4, y: 3 }; foe.hp = 200;
    T.handleUseSkill(room, me, { skillId: 'lightning_rod', targetX: 4, targetY: 3 });
    return { hp: foe.hp, cond: foe.conductive || 0, trap: !!st.groundTraps['4,3'], cd: me.skillCooldowns['lightning_rod'] };
  });
  report('U2 引雷命中：7伤害+1层导电+落点三叉戟+CD2',
    u2.hp === 193 && u2.cond === 1 && u2.trap && u2.cd === 2, JSON.stringify(u2));

  // U3 引雷雷雨强化：+2真伤(30%×5攻=1.5→2) + 2层导电
  const u3 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    st.weather = { id: 'storm', name: '雷雨' };
    foe.position = { x: 4, y: 3 }; foe.hp = 200;
    T.handleUseSkill(room, me, { skillId: 'lightning_rod', targetX: 4, targetY: 3 });
    return { hp: foe.hp, cond: foe.conductive || 0 };
  });
  report('U3 引雷雷雨：+2真伤 + 2层导电（共9伤）',
    u3.hp === 191 && u3.cond === 2, JSON.stringify(u3));

  // U4 激流：水中位移6格，沿途敌人8伤（7×1.1=7.7→8 近战，v32.32改7），无CD
  const u4 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    window.__t.setCell(st, 3, 1, 'water');
    me.position = { x: 3, y: 1 }; foe.position = { x: 3, y: 4 }; foe.hp = 200;
    T.handleUseSkill(room, me, { skillId: 'riptide', targetX: 3, targetY: 6 });
    return { pos: me.position, hp: foe.hp, cd: me.skillCooldowns['riptide'] || 0, dmg: 200 - foe.hp };
  });
  report('U4 激流：水中冲浪6格沿途8伤（近战+10%）+无CD',
    u4.pos.x === 3 && u4.pos.y === 6 && u4.dmg === 8 && u4.cd === 0, JSON.stringify(u4));

  // U5 激流门槛：不在水中且非雷雨 → 拒绝；雷雨时平原可用
  const u5 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    let rejected = false;
    const origSend = me.ws && me.ws.send ? me.ws.send : null;
    me.position = { x: 6, y: 1 };
    try { T.handleUseSkill(room, me, { skillId: 'riptide', targetX: 6, targetY: 3 }); } catch (e) {}
    rejected = me.position.y === 1; // 未位移=被拒
    st.weather = { id: 'storm', name: '雷雨' };
    foe.position = { x: 6, y: 2 }; foe.hp = 200;
    T.handleUseSkill(room, me, { skillId: 'riptide', targetX: 6, targetY: 4 });
    return { rejected, moved: me.position.y === 4, dmg: 200 - foe.hp };
  });
  report('U5 激流：旱地被拒；雷雨天气平原可用（近战8伤）',
    u5.rejected && u5.moved && u5.dmg === 8, JSON.stringify(u5));

  // U6 转换：近战⇄远程（攻6/甲4/距4 → 回近战 攻5/甲11/距2），每次+20护盾；v33.95 远程攻击加成25%（5×1.25=6）
  const u6 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me } = window.__t.base(room);
    me.shield = 0;
    T.handleUseSkill(room, me, { skillId: 'drowned_form_switch' });
    const ranged = { form: me.drownedForm, atk: me.attack, armor: me.armor, range: me.attackRange, shield: me.shield };
    me.skillCooldowns = {}; // 清CD再切回
    T.handleUseSkill(room, me, { skillId: 'drowned_form_switch' });
    const melee = { form: me.drownedForm, atk: me.attack, armor: me.armor, range: me.attackRange, shield: me.shield };
    return { ranged, melee };
  });
  report('U6 转换：远程(攻10/甲4/距4/盾20)⇄近战(攻8/甲11/距2/盾40)（v33.95 +25%，v34.32 射手+60%）',
    u6.ranged.form === 'ranged' && u6.ranged.atk === 10 && u6.ranged.armor === 4 && u6.ranged.range === 4 && u6.ranged.shield === 20 &&
    u6.melee.form === 'melee' && u6.melee.atk === 8 && u6.melee.armor === 11 && u6.melee.range === 2 && u6.melee.shield === 40, JSON.stringify(u6));

  // U7 大招三叉戟狂欢（v33.55）：每把18电磁伤；导电2层 → ×1.4 = 25
  const u7 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    st.groundTraps = { '4,3': { ownerId: me.id, team: me.team, kind: 'trident' } };
    foe.position = { x: 4, y: 4 }; foe.hp = 200; foe.conductive = 2;
    T.handleUseSkill(room, me, { skillId: 'trident_carnival' });
    return { hp: foe.hp, dmg: 200 - foe.hp, trapsLeft: Object.keys(st.groundTraps).length, cd: me.skillCooldowns['trident_carnival'] };
  });
  // v33.82：CD 3→2（自伤25%最大生命，正常满血不会致死化身，故 CD=2）
  report('U7 狂欢（v33.55）：每把18电磁伤 ×导电2层1.4倍 = 25伤，三叉戟清除，CD2',
    u7.dmg === 25 && u7.trapsLeft === 0 && u7.cd === 2, JSON.stringify(u7));

  // U8 被动：雷雨+导电+距戟2格内 → 每大回合4电磁伤
  const u8 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    st.weather = { id: 'storm', name: '雷雨' };
    st.groundTraps = { '4,3': { ownerId: me.id, team: me.team, kind: 'trident' } };
    foe.position = { x: 4, y: 4 }; foe.hp = 100; foe.conductive = 1;
    T.tickDrownedConductive(room, st);
    const nearHit = 100 - foe.hp;
    // 远离三叉戟 → 不触发
    foe.position = { x: 7, y: 7 }; foe.hp = 100;
    T.tickDrownedConductive(room, st);
    const farHit = 100 - foe.hp;
    // 非雷雨 → 不触发
    st.weather = null;
    foe.position = { x: 4, y: 4 }; foe.hp = 100;
    T.tickDrownedConductive(room, st);
    const noStormHit = 100 - foe.hp;
    return { nearHit, farHit, noStormHit };
  });
  report('U8 被动：雷雨近戟4电磁伤；远戟/非雷雨不触发',
    u8.nearHit === 4 && u8.farHit === 0 && u8.noStormHit === 0, JSON.stringify(u8));

  // U9 被动导电链：me(溺尸王)与foe均带导电且相距2格内 → 互引（各4电磁伤，无三叉戟）
  const u9 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    st.weather = { id: 'storm', name: '雷雨' };
    me.characterId = 'drowned_king';
    me.position = { x: 6, y: 1 }; foe.position = { x: 5, y: 1 };
    me.hp = 100; me.conductive = 1;
    foe.hp = 100; foe.conductive = 1;
    T.tickDrownedConductive(room, st);
    return { foeDmg: 100 - foe.hp, meDmg: 100 - me.hp };
  });
  report('U9 被动：两导电单位相距2格内互引（foe 4电磁伤；me 因护甲11地板1）',
    u9.foeDmg === 4 && u9.meDmg === 1, JSON.stringify(u9));

  // U10 远程普攻导电加成：resolveAttackDamage 导电2层 → 基础+30
  const u10 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    me.characterId = 'drowned_king'; me.drownedForm = 'ranged'; me.attack = 8; me.chargeLevel = 0;
    me.guaranteedCrit = false; me.perfectDodgeBonus = false; me.bloodFuryNext = false;
    me.effects = []; me.flowStateActive = 0; me.gloriousDaysActive = 0; me.damageAmp = 0;
    foe.position = { x: 5, y: 1 }; foe.hp = 300; foe.maxHp = 300; foe.armor = 0; foe.shield = 0; foe.conductive = 2;
    foe.effects = []; foe.gloriousDaysActive = 0; foe.flowStateActive = 0;
    st.weather = null;
    const _origRnd = Math.random; Math.random = function(){ return 1; }; // 钉死随机数，避免10%随机暴击干扰
    T.resolveAttackDamage(room, st, me, foe);
    Math.random = _origRnd;
    return { dmg: 300 - foe.hp };
  });
  // 期望：基础8 + 导电30 = 38（护甲0无暴击），另附带10%攻真伤(≈1)
  report('U10 远程普攻：导电2层+30 → 基础38+真伤',
    u10.dmg >= 38 && u10.dmg <= 40, JSON.stringify(u10));

  // U11 三叉戟不倒计时：大回合tick后仍在，营火正常倒计时消失
  const u11 = await page.evaluate(() => {
    const T = window.__t.T(); const room = window.__t.room('1v1');
    const { st, me, foe } = window.__t.base(room);
    st.groundTraps = {
      '4,3': { ownerId: me.id, team: me.team, kind: 'trident' },
      '5,5': { ownerId: me.id, team: me.team, kind: 'campfire', duration: 1, damage: 4, heal: 3 }
    };
    st.currentPlayerIndex = st.players.indexOf(foe);
    T.handleEndTurn(room, foe); // 触发大回合tick（下一玩家是人类不触发AI）
    return { trident: !!st.groundTraps['4,3'], campfire: !!st.groundTraps['5,5'] };
  });
  report('U11 大回合tick：三叉戟永续不倒计时，营火正常消耗消失',
    u11.trident === true && u11.campfire === false, JSON.stringify(u11));

  await browser.close();

  const failed = results.filter(r => !r.ok);
  console.log('\n========== 结果: ' + (results.length - failed.length) + '/' + results.length + ' PASS ==========');
  if (failed.length) { console.log('失败项: ' + failed.map(f => f.name).join(' ; ')); process.exit(1); }
})().catch(e => { console.error('FATAL', e); process.exit(1); });
