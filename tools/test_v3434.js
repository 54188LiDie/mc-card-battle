/* v34.34 专项：溺尸王两形态拆分为两个独立角色（基础形态射手 / 战神之刃战士）+ 新技能组
 * 用法: node tools/test_v3434.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const au = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8');
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const pre = fs.readFileSync(path.join(WWW, 'js', 'battle-preload.js'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ===== A. 版本串与五端同步 ===== */
report('A1 版本串 bump v34.34 全端一致',
  /js\/game\.js\?v=22[5-9]/.test(html) &&
  /js\/local-server\.js\?v=(195|19[6-9]|2[0-9][0-9])/.test(html) &&
  /js\/audio\.js\?v=3[2-9]/.test(html) &&
  /css\/board\.css\?v=1[12][0-9]/.test(html) &&
  /mc-card-battle-v1\.3\.25[0-9]/.test(sw) &&
  /v34\.34 · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-2])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle) &&
  ['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public']
    .every(d => fs.readFileSync(path.join(ROOT, d, 'js', 'local-server.js'), 'utf8') === ls));

/* ===== B. 服务端加载与注册 ===== */
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer._test;
const DEFS = window.CHARACTER_DEFINITIONS;
const shop = T.getShopCharacters({ ownedCharacters: ['steve'] });
const wg = DEFS.drowned_king_wargod;
const dk = DEFS.drowned_king;

report('B0 测试钩子齐全', !!(T && T.handleUseSkill && T.handleAttack && T.handleEndTurn &&
  T.createCharacterTemplate && T.createGameState && T.applyDamage && T.computeSkillCritRate &&
  T.effectiveAttackRange && T.buildPveAllyCharacter));

report('B1 三处注册（definitions / 商店 / AI池）+ 沿用原贴图',
  !!wg && wg.id === 'drowned_king_wargod' &&
  shop.some(c => c.id === 'drowned_king_wargod' && c.name === '溺尸王（战神之刃）' && c.class === '战士') &&
  T.AI_CHAR_POOL.includes('drowned_king_wargod') &&
  wg.image === 'images/drowned_king_wargod.jpg' &&
  pre.includes("'drowned_king_wargod.jpg'") &&
  au.includes('drowned_king_wargod:') &&
  /drowned_king_wargod:\s*\{[^}]*family:'storm'/.test(gm));

report('B2 定义数值 攻12/血65/甲2/距1（战士），技能 CD 4/4/3，大招 CD7',
  wg.class === '战士' && wg.attack === 12 && wg.hp === 65 && wg.maxHp === 65 &&
  wg.armor === 2 && wg.attackRange === 1 &&
  wg.abilities.map(a => a.id + ':' + a.cd).join(',') === 'wg_sweep:4,wg_empower:4,wg_overload:3' &&
  wg.ultimate.id === 'wg_thunder_strike' && wg.ultimate.cd === 7,
  wg && { atk: wg.attack, hp: wg.hp, armor: wg.armor, range: wg.attackRange, cds: wg.abilities.map(a => a.cd) });

report('B3 实战模板数值与定义一致（不吃全局+50%血量与射手/坦克倍率）',
  (function () {
    const t = T.createCharacterTemplate('drowned_king_wargod');
    return t.attack === 12 && t.hp === 65 && t.maxHp === 65 && t.armor === 2 && t.attackRange === 1 &&
      t.class === '战士' && t.abilities.length === 3 && t.ultimate.id === 'wg_thunder_strike';
  })());

/* ===== C. 基础形态：射手 + 三叉戟狂欢不扣血不切形态 ===== */
report('C1 基础形态改射手且保留引雷/激流/转换/三叉戟狂欢',
  dk.class === '射手' &&
  dk.abilities.map(a => a.id).join(',') === 'lightning_rod,riptide,drowned_form_switch' &&
  dk.ultimate.id === 'trident_carnival' &&
  /id: 'drowned_king', name: '溺尸王', rarity: 'epic', icon: '🔱', class: '射手'/.test(ls) &&
  !/释放消耗自身25%最大生命/.test(ls) && !/const tcSelfCost =/.test(ls));

function mkDuel() {
  const mk = (id) => T.buildPveAllyCharacter({ id: id, star: 6, level: 1 });
  const room = {
    id: 'r34_' + Math.random().toString(36).slice(2), mode: 'pve',
    players: [
      { name: '战神', characterId: 'drowned_king_wargod', character: mk('drowned_king_wargod') },
      { name: '敌1', characterId: 'alex', character: mk('alex') },
      { name: '敌2', characterId: 'alex', character: mk('alex') },
      { name: '远敌', characterId: 'alex', character: mk('alex') }
    ],
    ready: {}, spectators: [], pve: { stageId: 't', allyCount: 1 }
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1], near = state.players[2], far = state.players[3];
  [me, foe, near, far].forEach((p, i) => { p.id = 'p' + i; });
  state.board = state.board.map(row => row.map(c => ({ id: 'plain', name: '平原', passable: true, x: c.x, y: c.y })));
  me.position = { x: 2, y: 2 };
  foe.position = { x: 3, y: 2 };   // 距1
  near.position = { x: 3, y: 3 };  // 距2（对 me），距 foe 1
  far.position = { x: 6, y: 6 };   // 距 me 8，距 foe 7
  [me, foe, near, far].forEach(function (p) {
    p.hp = 500; p.maxHp = 500; p.shield = 0; p.armor = 0; p.effects = [];
    p.pveAllyDodgeRate = 0; p.pveCardDmgDouble = false; p.__noSkillCrit = true;
    p.damageAmp = 0; p.skillDamageMult = 1; p.pveAtkMul = 1;
  });
  me.skillCooldowns = {};
  state.currentPlayerId = me.id;
  state.currentPlayerIndex = 0;
  state.weather = null;
  state.actionUsed = { move: false, attack: false, card: false, charge: false };
  return { room: room, state: state, me: me, foe: foe, near: near, far: far };
}

/* C2 三叉戟狂欢：引爆三叉戟，自身血量不变、形态不变 */
{
  const c = mkDuel();
  c.me.characterId = 'drowned_king';
  c.me.character = T.createCharacterTemplate('drowned_king');
  c.me.hp = 10; c.me.maxHp = 40;
  c.foe.position = { x: 3, y: 2 };
  c.state.groundTraps = { '3,2': { kind: 'trident', ownerId: c.me.id, team: c.me.team } };
  const foeBefore = c.foe.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'trident_carnival' });
  report('C2 三叉戟狂欢不扣自身血、不切换形态，仍正常引爆三叉戟',
    c.me.hp === 10 && !c.me.drownedWarGodForm && c.foe.hp < foeBefore &&
    Object.keys(c.state.groundTraps || {}).length === 0,
    { hp: c.me.hp, form: c.me.drownedWarGodForm, foeDmg: foeBefore - c.foe.hp });
}

/* ===== D. 横扫 ===== */
{
  const c = mkDuel();
  const f0 = c.foe.hp, n0 = c.near.hp, far0 = c.far.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'wg_sweep' });
  report('D1 横扫：周围2格各20伤，4格外不受伤，CD4',
    f0 - c.foe.hp === 20 && n0 - c.near.hp === 20 && far0 === c.far.hp &&
    c.me.skillCooldowns.wg_sweep === 4 && c.me.wargodNextAtkRange === 1,
    { foe: f0 - c.foe.hp, near: n0 - c.near.hp, far: far0 - c.far.hp, cd: c.me.skillCooldowns.wg_sweep, passive: c.me.wargodNextAtkRange });
}

/* ===== E. 赋电 ===== */
{
  const c = mkDuel();
  T.handleUseSkill(c.room, c.me, { skillId: 'wg_empower' });
  const empowered = c.me.wargodEmpower === true && c.me.skillCooldowns.wg_empower === 4;
  const nearBefore = c.near.hp, farBefore = c.far.hp;
  T.handleAttack(c.room, c.me, { targetId: c.foe.id });
  report('E1 赋电：下一次普攻命中后电流击目标周围2格敌人，12%目标最大生命',
    empowered && !c.me.wargodEmpower &&
    nearBefore - c.near.hp === 60 && farBefore === c.far.hp,
    { empowered: empowered, consumed: !c.me.wargodEmpower, splash: nearBefore - c.near.hp, far: farBefore - c.far.hp });
}

/* ===== F. 超载 ===== */
{
  const c = mkDuel();
  T.handleUseSkill(c.room, c.me, { skillId: 'wg_overload' });
  const on = c.me.wargodOverloadTurns === 1 && c.me.skillCooldowns.wg_overload === 3;
  const opts = { element: 'fire', noWargodOverload: false };
  T.applyDamage(c.foe, 10, c.state, c.me, opts);
  const critBase = T.computeSkillCritRate({ wargodOverloadTurns: 0 }, c.foe);
  const critOver = T.computeSkillCritRate({ wargodOverloadTurns: 1 }, c.foe);
  report('F1 超载：所有伤害转为电磁（覆盖火属性）、暴击率+20%、持续1大回合',
    on && opts.element === 'lightning' && Math.abs(critOver - critBase - 0.2) < 1e-9,
    { on: on, elem: opts.element, critBase: critBase, critOver: critOver });
}

/* ===== G. 雷击 ===== */
{
  const c = mkDuel();
  const foeBefore = c.foe.hp;
  T.handleUseSkill(c.room, c.me, { skillId: 'wg_thunder_strike', targetX: 3, targetY: 2 });
  const trap = c.state.groundTraps && c.state.groundTraps['3,2'];
  const spawned = !!trap && trap.kind === 'thunder_strike' && trap.duration === 6 && trap.damage === 20 &&
    c.me.skillCooldowns.wg_thunder_strike === 7;
  const ticks = [];
  for (let i = 0; i < 6; i++) {
    const b = c.foe.hp;
    c.state.players.forEach(p => T.handleEndTurn(c.room, p));
    ticks.push(b - c.foe.hp);
  }
  const gone = !c.state.groundTraps['3,2'];
  report('G1 雷击：4格落雷、地块每回合20电磁伤、持续6回合后消失',
    spawned && ticks.every(v => v === 20) && gone && foeBefore - c.foe.hp === 120,
    { spawned: spawned, ticks: ticks, gone: gone });
}

/* ===== H. 被动：技能后下一次攻击距离+1 ===== */
{
  const c = mkDuel();
  c.me.attackRange = 1;
  c.far.position = { x: 4, y: 2 }; // 距 me 2
  const baseRange = T.effectiveAttackRange(c.state, c.me);
  T.handleUseSkill(c.room, c.me, { skillId: 'wg_empower' });
  const buffedRange = T.effectiveAttackRange(c.state, c.me);
  const farBefore = c.far.hp;
  T.handleAttack(c.room, c.me, { targetId: c.far.id });
  const afterRange = T.effectiveAttackRange(c.state, c.me);
  report('H1 被动·权限解锁：用技能后射程+1（可打2格），普攻后消费恢复',
    baseRange === 1 && buffedRange === 2 && afterRange === 1 &&
    !c.me.wargodNextAtkRange && farBefore > c.far.hp,
    { base: baseRange, buffed: buffedRange, after: afterRange, dmg: farBefore - c.far.hp });
}

/* ===== I. 前端白名单 / 状态栏 / 特效 / CSS / AI ===== */
report('I1 前端技能白名单六处齐全',
  /'wg_sweep': '🌀', 'wg_empower': '⚡', 'wg_overload': '🔋', 'wg_thunder_strike': '🌩️'/.test(gm) &&
  /'wg_sweep': '横扫', 'wg_empower': '赋电', 'wg_overload': '超载', 'wg_thunder_strike': '雷击'/.test(gm) &&
  /skillId === 'wg_thunder_strike'\)/.test(gm) &&
  /else if \(skillId === 'wg_thunder_strike'\) hintText =/.test(gm) &&
  /case 'wg_sweep': AudioSystem\.play\('slashHeavy'\)/.test(gm) &&
  /case 'wg_thunder_strike': AudioSystem\.play\('lightning'\)/.test(gm) &&
  /case 'wg_thunder_strike':[\s\S]{0,320}playWargodStandaloneFx\(event, d\)/.test(gm) &&
  /function playWargodStandaloneFx\(ev, d\)/.test(gm));

report('I2 状态栏 / 雷击地块样式 / AI 接入',
  /if \(p\.wargodEmpower\)/.test(gm) && /if \(\(p\.wargodOverloadTurns \|\| 0\) > 0\)/.test(gm) &&
  /if \(\(p\.wargodNextAtkRange \|\| 0\) > 0\)/.test(gm) &&
  /\.ground-trap-thunder \{/.test(bcss) && /@keyframes thunderZonePulse/.test(bcss) &&
  /case 'wg_sweep': \{/.test(ls) && /case 'wg_thunder_strike': \{/.test(ls) &&
  /'wg_thunder_strike': 1, 'wg_sweep': 1, 'wg_overload': 2, 'wg_empower': 2/.test(ls));

console.log('\n==== v34.34 溺尸王独立角色专项：' + pass + '/' + (pass + fail) + ' ====');
process.exit(fail ? 1 : 0);
