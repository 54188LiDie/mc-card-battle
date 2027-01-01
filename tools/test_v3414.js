/* v34.14 专项测试：无极限模式大改
 * 1武器+1装备 / 90级经验升级 / 每10级+70%基础生命+30%基础护盾 / 武器等级随经验
 * 野怪随回合刷新与成长 / 被动反击（不主动攻击）/ 普通10~30·精英100~160·巨龙500~700经验
 * 用法: node tools/test_v3414.js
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

const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

/* ===================== A. 静态断言 ===================== */
report('A1 版本串 bump v34.14+（随后续 bump 前移）',
  /js\/local-server\.js\?v=(1[89][0-9]|2[0-9][0-9])/.test(html) &&
  /js\/game\.js\?v=2[0-9][0-9]/.test(html) &&
  /css\/board\.css\?v=1[12][0-9]/.test(html) &&
  /mc-card-battle-v1\.3\.2[0-9][0-9]/.test(sw) &&
  /v34\.(1[4-9]|[2-9][0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /versionCode (10[0-9])/.test(fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8')));

report('A2 服务端：1武器+1装备限制 + 90级经验升级核心',
  /const BRAWL_MAX_LEVEL = 90;/.test(ls) &&
  /const BRAWL_TIER_HP_MUL = 0\.70;/.test(ls) &&
  /const BRAWL_TIER_SHIELD_MUL = 0\.30;/.test(ls) &&
  /function brawlExpNeeded\(level\)/.test(ls) &&
  /function brawlGrantExp\(room, state, player, amount, reason\)/.test(ls) &&
  /function brawlSyncWeaponLevel\(player\)/.test(ls) &&
  /const curGear = brawlCurrentGearSlot\(player, false\);/.test(ls) &&
  /gear\.slot !== 'weapon'/.test(ls));

report('A3 服务端：野怪刷新与被动反击（无主动攻击）',
  /const BRAWL_WILD_NORMAL_POOL = \[/.test(ls) &&
  /const BRAWL_WILD_ELITE_POOL = \[/.test(ls) &&
  /const BRAWL_WILD_DRAGON = \{/.test(ls) &&
  /function brawlSpawnWildMonsters\(room, state, isInitial\)/.test(ls) &&
  /function brawlWildMonsterCounter\(room, state, monster, attacker, opts\)/.test(ls) &&
  /if \(hpDamage > 0 && target && target\.isWildMonster && target\.hp > 0 && attacker && !opts\.noWildCounter\)/.test(ls) &&
  !/function tickBrawlWildMonsters/.test(ls));

report('A4 服务端：击杀经验范围 + 广播 + 胜负过滤',
  /500 \+ Math\.floor\(Math\.random\(\) \* 201\)/.test(ls) &&
  /100 \+ Math\.floor\(Math\.random\(\) \* 61\)/.test(ls) &&
  /10 \+ Math\.floor\(Math\.random\(\) \* 21\)/.test(ls) &&
  /event: 'brawl_monster_killed'/.test(ls) &&
  /event: 'brawl_exp_gained'/.test(ls) &&
  /event: 'brawl_level_up'/.test(ls) &&
  // v1.0：不死军团 AI 助战角色同样不计入胜负存活人数（追加 && !p.isLegionSummon）
  /state\.players\.filter\(function \(p\) \{ return p && p\.alive && !p\.isWildMonster( && !p\.isLegionSummon)?; \}\)/.test(ls) &&
  /state\._turnOrderBaseLen \|\| state\.players\.length/.test(ls));

report('A5 前端：商店双栏 / 经验 HUD / 野怪标签与字幕',
  /function brawlCurrentGearSlotClient\(me, isWeapon\)/.test(gm) &&
  /无极限乱斗·古城商店（1武器\+1装备）/.test(gm) &&
  /case 'brawl_exp_gained':/.test(gm) &&
  /case 'brawl_monster_killed':/.test(gm) &&
  /case 'brawl_wild_counter':/.test(gm) &&
  /brawl-level/.test(gm) &&
  /\.piece\.wild-monster/.test(css) &&
  /\.piece\.wild-dragon/.test(css));

/* ===================== B. 运行时环境 ===================== */
const store = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem(k, v) { store[k] = String(v); },
  removeItem(k) { delete store[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer._test;

function mkRoom(mode) {
  return {
    id: 1, mode: mode || 'brawl', brawlMode: '1v1',
    players: [
      { id: 1, name: 'P1', character: 'steve' },
      { id: 2, name: 'P2', character: 'alex' }
    ],
    playersMap: new Map()
  };
}
function mkSimpleRoom() {
  const p = { id: 1, name: 'P1', alive: true, attack: 5, armor: 0, hp: 100, maxHp: 100,
    equipCrit: 0, moveRange: 2, gold: 100, character: { id: 'steve', abilities: [] }, effects: [],
    position: { x: 1, y: 1 }, skillCooldowns: {}, ws: null, team: 0 };
  const board = Array.from({ length: 12 }, () => Array.from({ length: 12 }, (_, x) => ({ id: 'plain', x, passable: true, effect: null })));
  const state = { mode: 'brawl', players: [p], log: [], currentPlayerIndex: 0, board, turn: 1, altars: [], _turnOrderBaseLen: 1, _turnOrder: [0] };
  return { p, state, room: { id: 1, mode: 'brawl', state, players: [p] } };
}

report('B0 服务端可加载且新测试钩子齐全',
  !!(T && T.BRAWL_MAX_LEVEL === 90 && T.brawlExpNeeded && T.brawlGrantExp &&
     T.brawlSpawnWildMonsters && T.brawlWildMonsterCounter && T.createGameState));

/* ===================== C. 装备限制 ===================== */
report('C1 只能装备1武器+1装备：第2件装备/第2把武器被拒，卖出后可更换', (function () {
  const m = mkSimpleRoom(), p = m.p, room = m.room;
  T.handleShopBuy(room, p, { itemId: 'w3_iron' });
  T.handleShopBuy(room, p, { itemId: 'g_iron' });
  const goldAfterTwo = p.gold; // 100-2-2=96
  const gearCount = Object.keys(p.brawlGear).length;
  T.handleShopBuy(room, p, { itemId: 'g_diamond' }); // 应被拒
  const rejectArmor = p.gold === goldAfterTwo && Object.keys(p.brawlGear).length === gearCount && !p.brawlGear.armor;
  T.handleShopBuy(room, p, { itemId: 'w6_universe' }); // 应被拒
  const rejectWeapon = p.gold === goldAfterTwo && p.brawlGear.weapon === 'w3_iron';
  T.handleShopBuy(room, p, { shopAction: 'sell', slot: 'helmet' });
  T.handleShopBuy(room, p, { itemId: 'g_diamond' }); // 卖出后可换
  return rejectArmor && rejectWeapon && p.brawlGear.armor === 'g_diamond' && Object.keys(p.brawlGear).length === 2;
})());

/* ===================== D. 经验升级与武器等级 ===================== */
report('D1 经验曲线与90级上限 + 每10级+70%基础生命/+30%基础护盾', (function () {
  const m = mkSimpleRoom(), p = m.p, room = m.room, state = m.state;
  p.brawlLevel = 1; p.brawlExp = 0; p.brawlWeaponLevel = 1;
  p.brawlBaseHp = 100; p.brawlBaseShield = 30; p.brawlMaxShield = 30; p.shield = 30;
  const need = T.brawlExpNeeded(1); // v34.15 与 PVE 一致：升到 2 级花 1 经验
  const gained1 = T.brawlGrantExp(room, state, p, need, 'normal');
  const lv2 = p.brawlLevel === 2 && gained1 === 1 && p.brawlExp === 0 && p.brawlWeaponLevel === 2;
  T.brawlGrantExp(room, state, p, 100000, 'dragon');
  const hpGain = 9 * Math.round(100 * 0.70);
  const shGain = 9 * Math.round(30 * 0.30);
  return need === 1 && lv2 &&
    p.brawlLevel === 90 && p.brawlExp === 0 && p.brawlWeaponLevel === 90 &&
    p.maxHp === 100 + hpGain && p.brawlMaxShield === 30 + shGain && p.shield === 30 + shGain;
})());

report('D2 武器等级随经验提升：购买时即按等级计算，升级后攻击同步增长', (function () {
  const m = mkSimpleRoom(), p = m.p, room = m.room, state = m.state;
  p.brawlLevel = 40; p.brawlExp = 0; p.brawlWeaponLevel = 40;
  p.brawlBaseHp = 100; p.brawlBaseShield = 30; p.brawlMaxShield = 30;
  const atkBefore = p.attack;
  T.handleShopBuy(room, p, { itemId: 'w3_iron' }); // base atk 3, Lv.40 → 3*(1+39*0.05)=9
  const atk40 = p.attack - atkBefore;
  const expect40 = T.brawlWeaponAtkFor(T.BRAWL_GEAR_SHOP.w3_iron, 40);
  T.brawlGrantExp(room, state, p, 100000, 'dragon'); // →90级
  const expect90 = T.brawlWeaponAtkFor(T.BRAWL_GEAR_SHOP.w3_iron, 90);
  const deltaAfter = p.attack - atkBefore - expect40;
  T.handleShopBuy(room, p, { shopAction: 'sell', slot: 'weapon' });
  return atk40 === expect40 && expect90 > expect40 && deltaAfter === expect90 - expect40 && p.attack === atkBefore;
})());

/* ===================== E. 野怪刷新与成长 ===================== */
report('E1 开局刷新野怪与地图中央巨龙，轮转表不包含野怪', (function () {
  const st = T.createGameState(mkRoom('brawl'));
  const monsters = st.players.filter(p => p.isWildMonster);
  const dragon = monsters.find(p => p.wildKind === 'dragon');
  const stats = st.players.filter(p => !p.isWildMonster);
  return st._turnOrderBaseLen === 2 && st._turnOrder.length === 2 &&
    monsters.length >= 4 && !!dragon && dragon.alive &&
    stats.length === 2 && stats.every(p => p.brawlLevel === 1 && p.shield === p.brawlBaseShield && p.brawlBaseShield > 0);
})());

report('E2 野怪数值与数量随回合升高', (function () {
  const s1 = T.brawlWildRoundScale(1), s10 = T.brawlWildRoundScale(10);
  const pos = { x: 5, y: 5 };
  const st = { board: Array.from({ length: 12 }, () => Array(12).fill({ id: 'plain' })), players: [], summons: [], _wildSeq: 0 };
  const m1 = T.brawlMakeWildMonster(st, 'normal', 1, pos);
  const m10 = T.brawlMakeWildMonster(st, 'normal', 10, pos);
  const e1 = T.brawlMakeWildMonster(st, 'elite', 1, pos);
  const d1 = T.brawlMakeWildMonster(st, 'dragon', 1, pos);
  const d10 = T.brawlMakeWildMonster(st, 'dragon', 10, pos);
  return s1 === 1 && s10 > s1 && m10.hp > m1.hp && m10.attack > m1.attack &&
    e1.hp > m1.hp && d1.hp > e1.hp && d10.hp > d1.hp && d10.attack > d1.attack;
})());

report('E3 大回合刷新补足野怪数量（回合越高越多）', (function () {
  const m = mkSimpleRoom(), state = m.state, room = m.room;
  state.turn = 1;
  const first = T.brawlSpawnWildMonsters(room, state, true);
  const cnt1 = state.players.filter(p => p.isWildMonster).length;
  state.turn = 10;
  T.brawlSpawnWildMonsters(room, state, false);
  const cnt10 = state.players.filter(p => p.isWildMonster).length;
  return first.length >= 4 && cnt10 > cnt1 && cnt10 <= 14;
})());

/* ===================== F. 击杀经验与被动反击 ===================== */
report('F1 击杀经验范围：普通10~30 / 精英100~160 / 巨龙500~700', (function () {
  const m = mkSimpleRoom(), p = m.p, state = m.state, room = m.room;
  p.brawlLevel = 90; p.brawlExp = 0; p.brawlWeaponLevel = 90; p.brawlBaseHp = 100; p.brawlBaseShield = 30;
  var ok = true;
  ['normal', 'elite', 'dragon'].forEach(function (kind) {
    var lo = kind === 'normal' ? 10 : (kind === 'elite' ? 100 : 500);
    var hi = kind === 'normal' ? 30 : (kind === 'elite' ? 160 : 700);
    for (var i = 0; i < 12; i++) {
      var mon = T.brawlMakeWildMonster(state, kind, 1, { x: 5, y: 5 });
      state.players.push(mon);
      mon.hp = 0;
      T.checkDeath(room, state, mon, p);
      var lastLog = state.log[state.log.length - 1] || {};
      var line = lastLog.message || '';
      var mt = line.match(/获得 (\d+) 经验/);
      var got = mt ? Number(mt[1]) : -1;
      if (got < lo || got > hi || mon.alive || state.players.indexOf(mon) >= 0) ok = false;
    }
  });
  return ok && state.brawlDragonRespawnAt === state.turn + 6;
})());

report('F2 野怪不主动攻击：受击后还击一次；DOT与致命一击不触发还击', (function () {
  const m = mkSimpleRoom(), p = m.p, state = m.state, room = m.room;
  p.brawlLevel = 90; p.brawlExp = 0; // 满级避免击杀升级加血干扰「不触发还击」的 hp 断言
  const mon = T.brawlMakeWildMonster(state, 'normal', 1, { x: 5, y: 5 });
  state.players.push(mon);
  const hp0 = p.hp;
  // 不主动攻击：没有触发任何伤害
  const passiveOk = p.hp === hp0;
  // DOT 不触发还击
  T.applyDamage(mon, 5, state, p, { room: room, skillId: 'dot_tick' });
  const dotOk = p.hp === hp0;
  // 普攻受击后还击（野怪 hp>0）
  T.applyDamage(mon, 5, state, p, { room: room });
  const counterOk = p.hp < hp0;
  // 致命一击不触发还击
  const hpBefore = p.hp;
  T.applyDamage(mon, 99999, state, p, { room: room });
  T.checkDeath(room, state, mon, p);
  return passiveOk && dotOk && counterOk && p.hp === hpBefore && !mon.alive;
})());

console.log('==== v34.14 专项: ' + pass + '/' + (pass + fail) + ' ====');
process.exit(fail ? 1 : 0);
