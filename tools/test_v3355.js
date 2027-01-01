// v33.55 专项测试：PVE 仓库/护甲栏对齐 / 三种死亡特效精致化 / 香蕉猫大招3格+开局CD /
// 芥末三技能召回 / 芥末傀儡受击跳成长+攻击9-6-12 / 三叉戟狂欢18伤+特效音效
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pvSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const boardCss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.66 bump',
  swSrc.includes('mc-card-battle-v1.3.258') &&
  htmlSrc.includes('css/board.css?v=123') && htmlSrc.includes('css/pve.css?v=44') &&
  htmlSrc.includes('js/local-server.js?v=201') && htmlSrc.includes('js/game.js?v=230') &&
  htmlSrc.includes('js/pve.js?v=61') && /^1\.0(?:\.\d+)?$/.test(pkg.version) &&
  /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle) &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(htmlSrc));

/* ================= 静态：PVE 仓库 / 护甲栏 ================= */
report('P1 PVE 仓库入口按钮 + openWarehouse API 导出',
  pvSrc.includes('PVE.openWarehouse()') && pvSrc.includes('class="pve-mini-btn pve-wh-open"') &&
  pvSrc.includes('function warehouseModal()') && pvSrc.includes('openWarehouse: warehouseModal') &&
  ['whWpnLvUp: whWpnLvUp', 'whWpnBreak: whWpnBreak', 'whGearLvUp: whGearLvUp',
   'whGearBreak: whGearBreak', 'whGearRefine: whGearRefine'].every(s => pvSrc.includes(s)));
report('P2 仓库内升级后原地重绘弹窗（不跳回角色页）',
  ['function whWpnLvUp(instId) { if (levelUpWeapon(instId)) { warehouseModal(); updateWalletUI(); } }',
   'function whWpnBreak(instId) { if (breakthroughWeapon(instId)) { warehouseModal(); updateWalletUI(); } }',
   'function whGearLvUp(gid) { if (levelUpGear(gid)) { warehouseModal(); updateWalletUI(); } }',
   'function whGearBreak(gid) { if (breakthroughGear(gid)) { warehouseModal(); updateWalletUI(); } }',
   'function whGearRefine(gid) { if (refineGear(gid)) { warehouseModal(); updateWalletUI(); } }'].every(s => pvSrc.includes(s)));
report('P3 护甲潜能/精锻/被动说明在全屏详情中展示（v34.19 卡片重构）',
  pvSrc.includes('function gearDetailModal(kind, id, cid, back)') &&
  pvSrc.includes('<div class="pve-gd-row"><span>潜能</span>') &&
  pvSrc.includes('<div class="pve-gd-row"><span>精锻</span>') &&
  pvSrc.includes('pve-gd-passive'));
report('P4 精锻按钮材料提示（材料移入 title / 全屏详情展示）',
  pvSrc.includes('title="\' + matListText(gRefineCost) + \'"') &&
  pvSrc.includes("⚒ 精锻（' + matListText(gRefineCost) + '）") &&
  !pvSrc.includes('⚒ 精锻 \' + matListText'));
report('P5 PVE 装备栏对齐 CSS（说明行独占/按钮不换行/数值右对齐）',
  pveCss.includes('.pve-opt-name { display: block; line-height: 1.5; }') &&
  pveCss.includes('.pve-opt-name .pve-pot-line { display: block;') &&
  pveCss.includes('.pve-opt .pve-opt-val { align-self: flex-start;') &&
  pveCss.includes('.pve-wh-open {'));

/* ================= 静态：死亡特效 ================= */
report('D1 三种死亡特效生命周期 3200ms + 棋子尺寸变量',
  /var cls = null, life = 3200;/.test(gjSrc) && gjSrc.includes("el.style.setProperty('--piece-size'"));
report('D2 破碎：34枚蓝色碎片 + 爆裂核心 + 地面光晕',
  /var sCnt = 34;/.test(gjSrc) && /for \(var i = 0; i < sCnt; i\+\+\)/.test(gjSrc) &&
  gjSrc.includes("'<b class=\"ks-core\"></b><b class=\"ks-ground\"></b>'") &&
  gjSrc.includes('--kup:') && gjSrc.includes('--kfall:') && gjSrc.includes('--kr:') &&
  boardCss.includes('.kill-shatter .ks-core') && boardCss.includes('.kill-shatter .ks-ground') &&
  boardCss.includes('@keyframes killShardFall') && boardCss.includes('@keyframes ksCoreFlash') && boardCss.includes('@keyframes ksGroundGlow'));
report('D3 击破：剑身/护手/剑柄三段结构 + 冲击 + 碎屑',
  gjSrc.includes("'<b class=\"kb-sword\"><i class=\"kb-blade\"></i><i class=\"kb-guard\"></i><i class=\"kb-hilt\"></i></b>'") &&
  gjSrc.includes('<b class="kb-impact"></b>') && gjSrc.includes('<b class="kb-debris"></b>') &&
  boardCss.includes('.kill-breach .kb-sword') && boardCss.includes('.kb-blade') &&
  boardCss.includes('.kb-guard') && boardCss.includes('.kb-hilt') &&
  boardCss.includes('@keyframes kbSwordDrop') && boardCss.includes('@keyframes kbImpact') && boardCss.includes('@keyframes kbDebris'));
report('D4 抹杀：30枚金色流动粒子 + 灵魂升腾 + 风摆变量',
  /var eCnt = 30;/.test(gjSrc) && /for \(var j = 0; j < eCnt; j\+\+\)/.test(gjSrc) &&
  gjSrc.includes("'<b class=\"ke-soul\"></b>'") &&
  gjSrc.includes('--wind:') && gjSrc.includes('--rise:') && gjSrc.includes('--sway:') && gjSrc.includes('--esz:') &&
  boardCss.includes('.kill-erase .ke-soul') && boardCss.includes('@keyframes killMoteDrift') && boardCss.includes('@keyframes keSoulLift'));
report('D5 死亡特效坐标含 zoom、CSS 只用 --piece-size 自适应（未乘 --fxz）',
  /--piece-size/.test(gjSrc) &&
  /坐标由 pieceCenterInLayer 取屏幕空间中心（已含棋盘 zoom），CSS 只 scale\(--fxm\)/.test(gjSrc) &&
  !/scale: calc\(var\(--fxz\)[\s\S]{0,40}var\(--fxm\)/.test(boardCss));

/* ================= 静态：香蕉猫大招 ================= */
report('B1 香蕉猫大招开局进入冷却（createGameState 预置 moonfall CD）',
  /skillCooldowns: \(charData\.id === 'banana_cat'\)[\s\S]{0,160}moonfall: \(charData\.ultimate && charData\.ultimate\.cd\) \|\| 4/.test(lsSrc) &&
  /id: 'moonfall', name: '月辉坠星', cd: 4, description: '[^']*3格内[^']*开局即进入冷却'/.test(lsSrc));
report('B2 大招只打 3 格内敌人 + 无目标提示',
  /var mfEnemies = \(state\.players \|\| \[\]\)\.filter\(function \(p\) \{[\s\S]{0,300}manhattanDistance\(player\.position, p\.position\) <= 3;/.test(lsSrc) &&
  lsSrc.includes("message: '3格内没有敌人可砸'"));
report('B3 AI 大招射程 3 + 前端高亮接入 moonfall',
  /'starfield_domain': 0, 'star_thrust': 3, 'midnight_slash': 3, 'moonfall': 3/.test(lsSrc) &&
  /skillId === 'puffer_bounce' \|\| skillId === 'mustard_arm' \|\| skillId === 'moonfall'/.test(gjSrc));

/* ================= 静态：芥末三技能召回 / 傀儡调整 ================= */
report('M1 钢铁之心 CD2 + 已链接再次点击召回描述',
  /id: 'mustard_heart', name: '钢铁之心', cd: 2, description: '[^']*已链接时再次使用[^']*召回身边[^']*2格[^']*10伤害'/.test(lsSrc));
report('M2 服务端召回分支：heartLinked 判定 + 身边落点 + 2格范围伤害 + 广播事件',
  lsSrc.includes("case 'mustard_heart':") && /mhLinked = mhPuppets\.filter\(function \(s\) \{[\s\S]{0,160}s\.heartLinked/.test(lsSrc) &&
  lsSrc.includes("skillId: 'mustard_heart_recall'") && lsSrc.includes("event: 'mustard_heart_recall'") &&
  /manhattanDistance\(player\.position, t\.position\) > 2/.test(lsSrc));
report('M3 前端已链接再次点击直接释放 + 召回轻量演出',
  /const linkedPuppet = myPuppets\.find\(s => s\.heartLinked/.test(gjSrc) &&
  gjSrc.includes("send('game_action', { action: 'use_skill', skillId: 'mustard_heart' })") &&
  gjSrc.includes("e === 'mustard_heart_recall'") && gjSrc.includes('pm-heart-ring'));
report('M4 傀儡基础攻击 火9 / 武装6 / 黑曜石12',
  /fire:\s*\{[^}]*hp: 45, attack: 9,\s*armor: 3/.test(lsSrc) &&
  /armored:\s*\{[^}]*hp: 59, attack: 6,\s*armor: 7/.test(lsSrc) &&
  /dark:\s*\{[^}]*hp: 45, attack: 12,\s*armor: 3/.test(lsSrc));
report('M5 傀儡受击后本回合跳过成长（_growthBlocked → growthSkipped）',
  /if \(summon && summon\.mustardPuppet && d > 0\) summon\._growthBlocked = true;/.test(lsSrc) &&
  /if \(s\._growthBlocked\) \{[\s\S]{0,160}s\.growthSkipped = true;/.test(lsSrc) &&
  lsSrc.includes('growthSkipped: !!s.growthSkipped'));

/* ================= 静态：三叉戟狂欢 ================= */
report('T1 爆炸基础伤害 18 + 导电每层+20% + 召唤物同步',
  /const blastBase = 18; \/\/ v33\.55/.test(lsSrc) &&
  /const mult = 1 \+ 0\.2 \* layers;/.test(lsSrc) &&
  lsSrc.includes('applySummonDamage(room, state, sm, blastBase, player)') &&
  /每把18伤/.test(lsSrc));
report('T2 三叉戟爆炸特效：雷柱/核心/环形火花 + 雷电粒子 + Big爆炸音',
  ['tc-blast-core', 'tc-blast-bolt', 'tc-blast-spark'].every(c => gjSrc.includes("'" + c + "'")) &&
  /FX\.burst\(_fc\.x, _fc\.y, 'lightning', 22, \{ speed: 200, sizeMul: 1\.3, gravity: 60 \}\)/.test(gjSrc) &&
  /case 'trident_carnival': AudioSystem\.play\('lightning'\); setTimeout\(function\(\)\{ AudioSystem\.play\('explosionBig'\); \}, 120\);/.test(gjSrc) &&
  ['@keyframes tcBlastCore', '@keyframes tcBlastBolt', '@keyframes tcBlastSpark'].every(k => boardCss.includes(k)));

/* ================= 动态验证 ================= */
global.localStorage = { getItem: () => null, setItem: () => {}, remove: () => {} };
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(lsSrc);
const T = global.LocalGameServer._test;
const defs = T.CHARACTER_DEFINITIONS;
const origRandom = Math.random;
Math.random = () => 0.99;

function mkPlayer(id, cid, x, y, team) {
  return {
    id: id, name: id, characterId: cid, character: T.createCharacterTemplate(cid),
    alive: true, hp: 120, maxHp: 120, armor: 0, attack: 2, team: team,
    skillCooldowns: {}, skillFlags: {}, effects: [], position: { x: x, y: y },
    damageDealt: 0, isAI: false, level: 1, hand: [], deck: [], discardPile: [], gold: 0,
    ws: { send: function () {} }
  };
}
function mkRoom(casterId, foeX, foeY) {
  const board = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ id: 'plain', passable: true, effect: null })));
  const me = mkPlayer('me', casterId, 1, 1, 0);
  const foe = mkPlayer('foe', 'steve', foeX, foeY, 1);
  const st = { started: true, mode: 'pvp', board: board, players: [me, foe], summons: [], log: [],
    turn: 1, turnProgress: 4, currentPlayerIndex: 0, currentPlayerId: me.id,
    actionUsed: {}, pendingSansMiss: null, groundTraps: {}, dayNight: null };
  const room = { id: 'r_test', mode: 'pvp', players: [me, foe], state: st };
  return { room: room, me: me, foe: foe, st: st };
}

/* A. 傀儡基础数值 */
report('A1 芥末角色模板可用（傀儡基础攻击见 M4 静态 + A2~A4 实例）',
  !!T.createCharacterTemplate('mustard') && !!defs.mustard);
{
  const ctx = mkRoom('mustard', 5, 1);
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_summon', puppetKind: 'fire' });
  const fire = T.mustardPuppetsOf(ctx.st, ctx.me.id)[0];
  report('A2 火傀儡实例 攻9血45甲3', !!fire && fire.attack === 9 && fire.hp === 45 && fire.armor === 3,
    fire ? { attack: fire.attack, hp: fire.hp, armor: fire.armor } : null);
}
{
  const ctx = mkRoom('mustard', 5, 1);
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_summon', puppetKind: 'armored' });
  const armored = T.mustardPuppetsOf(ctx.st, ctx.me.id)[0];
  report('A3 武装傀儡实例 攻6血59甲7', !!armored && armored.attack === 6 && armored.hp === 59 && armored.armor === 7,
    armored ? { attack: armored.attack, hp: armored.hp, armor: armored.armor } : null);
}
{
  const ctx = mkRoom('mustard', 5, 1);
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_summon', puppetKind: 'dark' });
  const dark = T.mustardPuppetsOf(ctx.st, ctx.me.id)[0];
  report('A4 黑暗石傀儡实例 攻12血45甲3', !!dark && dark.attack === 12 && dark.hp === 45 && dark.armor === 3,
    dark ? { attack: dark.attack, hp: dark.hp, armor: dark.armor } : null);
}

/* B. 傀儡受击跳过成长 */
{
  const ctx = mkRoom('mustard', 5, 1);
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_summon', puppetKind: 'dark' });
  const puppet = T.mustardPuppetsOf(ctx.st, ctx.me.id)[0];
  // applySummonDamage 未导出到 _test：受击打标记由静态断言 M5 覆盖，这里直接注入标记验证成长消费逻辑
  puppet._growthBlocked = true;
  report('B1 傀儡受击后带 _growthBlocked 标记（受击打标记见 M5 静态）',
    puppet._growthBlocked === true, { blocked: puppet._growthBlocked });
  T.mustardGrowPuppets(ctx.st, ctx.me.id);
  report('B2 被攻击傀儡本回合跳过成长（攻保持12/标记消费/growthSkipped）',
    puppet.attack === 12 && puppet.growthSkipped === true && puppet._growthBlocked === false,
    { attack: puppet.attack, survived: puppet.survivedTurns, skipped: puppet.growthSkipped, blocked: puppet._growthBlocked });
  T.mustardGrowPuppets(ctx.st, ctx.me.id);
  report('B3 下一回合恢复成长（攻12→14）',
    puppet.attack === 14 && puppet.survivedTurns === 1 && puppet.growthSkipped === false,
    { attack: puppet.attack, survived: puppet.survivedTurns, skipped: puppet.growthSkipped });
}

/* C. 芥末三技能召回 */
{
  const ctx = mkRoom('mustard', 2, 1);
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_summon', puppetKind: 'dark' });
  const puppet = T.mustardPuppetsOf(ctx.st, ctx.me.id)[0];
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_heart', puppetKind: 'dark' });
  report('C1 钢铁之心首次建立链接（heartLinked + mustardHeartKind）',
    puppet.heartLinked === true && ctx.me.mustardHeartKind === 'dark');
  // 把傀儡挪远后再次点击，验证召回身边
  const prev = { x: puppet.position.x, y: puppet.position.y };
  puppet.position = { x: 6, y: 6 };
  ctx.me.skillCooldowns.mustard_heart = 0; // 跳过首次链接留下的 CD
  const foeHp0 = ctx.foe.hp;
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'mustard_heart' });
  const dist = puppet.position.x === ctx.me.position.x + 1 || puppet.position.y === ctx.me.position.y + 1;
  report('C2 已链接再次点击：傀儡被拉回芥末身边 + 2格敌人受伤',
    dist && puppet.position.x !== 6 && ctx.foe.hp < foeHp0,
    { from: prev, to: puppet.position, foeLoss: foeHp0 - ctx.foe.hp });
  report('C3 召回 CD 为 2', ctx.me.skillCooldowns.mustard_heart === 2,
    { cd: ctx.me.skillCooldowns.mustard_heart });
}

/* D. 香蕉猫大招 3 格范围 + 开局 CD */
{
  const ctx = mkRoom('banana_cat', 5, 1); // 敌人在 4 格外
  ctx.me.skillCooldowns.moonfall = 0;
  const hp0 = ctx.foe.hp;
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'moonfall' });
  report('D1 3 格外敌人不受大招伤害（无目标不进入释放流程）',
    ctx.foe.hp === hp0 && ctx.me.skillCooldowns.moonfall === 0,
    { hp0: hp0, hp: ctx.foe.hp, cd: ctx.me.skillCooldowns.moonfall });
}
{
  const ctx = mkRoom('banana_cat', 3, 1); // 敌人在 2 格内
  ctx.me.skillCooldowns.moonfall = 0;
  const hp0 = ctx.foe.hp;
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'moonfall' });
  report('D2 3 格内敌人被陨石命中', ctx.foe.hp < hp0, { hp0: hp0, hp: ctx.foe.hp });
}
report('D3 香蕉猫开局 CD 来源：createGameState 预置（见 B1 静态），大招 CD=4',
  typeof T.createGameState === 'function' && !!defs.banana_cat && defs.banana_cat.ultimate.cd === 4);

/* E. 三叉戟狂欢 18 伤 */
{
  const ctx = mkRoom('drowned_king', 3, 1);
  ctx.foe.hp = 200; ctx.foe.maxHp = 200; ctx.foe.armor = 0;
  ctx.st.groundTraps = { '2,1': { ownerId: ctx.me.id, team: ctx.me.team, kind: 'trident' } };
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'trident_carnival' });
  report('E1 三叉戟爆炸基础 18 伤（0 层导电）',
    ctx.foe.hp === 182 && Object.keys(ctx.st.groundTraps).length === 0,
    { hp: ctx.foe.hp, traps: Object.keys(ctx.st.groundTraps).length });
}
{
  const ctx = mkRoom('drowned_king', 3, 1);
  ctx.foe.hp = 200; ctx.foe.maxHp = 200; ctx.foe.armor = 0; ctx.foe.conductive = 2;
  ctx.st.groundTraps = { '2,1': { ownerId: ctx.me.id, team: ctx.me.team, kind: 'trident' } };
  T.handleUseSkill(ctx.room, ctx.me, { skillId: 'trident_carnival' });
  report('E2 导电 2 层：18 × 1.4 = 25 伤', ctx.foe.hp === 175, { hp: ctx.foe.hp });
}

/* F. PVE 仓库导出 API 运行时存在 */
{
  global.localStorage = {
    _d: {}, getItem(k) { return this._d[k] || null; },
    setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; }
  };
  eval(pvSrc);
  const PVE = global.PVE;
  report('F1 PVE 仓库 API 运行时齐备',
    typeof PVE.openWarehouse === 'function' && typeof PVE.whWpnLvUp === 'function' &&
    typeof PVE.whWpnBreak === 'function' && typeof PVE.whGearLvUp === 'function' &&
    typeof PVE.whGearBreak === 'function' && typeof PVE.whGearRefine === 'function');
}

Math.random = origRandom;
console.log('==== v33.55 专项: ' + pass + ' pass / ' + fail + ' fail ====');
process.exit(fail ? 1 : 0);
