/* v34.25 专项：TNT放置引爆 / 牛奶全清 / 末影飞雷神5回合 / 守卫之眼攻击类 / 牌库随机+末影珍珠加权
 * 用法: node tools/test_v3425.js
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
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ===== A. 静态断言 ===== */
report('A1 版本串 bump v34.25+',
  /js\/local-server\.js\?v=(19[2-9]|2[0-9][0-9])/.test(html) &&
  /js\/game\.js\?v=(21[5-9]|2[23][0-9])/.test(html) &&
  /css\/board\.css\?v=(11[6-9]|1[23][0-9])/.test(html) &&
  /mc-card-battle-v1\.3\.2(39|4[0-9])|mc-card-battle-v1\.3\.2[5-9][0-9]/.test(sw) &&
  /v34\.(2[5-9]|3[0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

report('A2 TNT 模板与放置/引爆链路',
  /id: 'tnt', name: 'TNT', type: 'tnt_place', value: 40, range: 2, radius: 3, knockback: 2/.test(ls) &&
  /function tickPlantedTnts\(room, state\)/.test(ls) &&
  /tickPlantedTnts\(room, state\);/.test(ls) &&
  /event: 'tnt_placed'/.test(ls) && /event: 'tnt_explode'/.test(ls) &&
  /State\.tntPlaceMode = 'cell'/.test(gj) &&
  /tnt-planted-cell/.test(gj) && /tnt-explode-fx/.test(bcss));

report('A3 牛奶去除目标所有效果',
  /id: 'milk', name: '牛奶', type: 'cleanse'/.test(ls) &&
  /去除目标所有效果/.test(ls) &&
  /target\.effects = \[\];/.test(ls) &&
  /enderThunderActive', 'beaconActive', 'fireResist'/.test(ls));

report('A4 末影飞雷神持续5回合',
  /id: 'ender_thunder', name: '末影飞雷神'/.test(ls) &&
  /duration: 5/.test(ls) &&
  /target\.enderThunderTurns = card\.duration \|\| 5/.test(ls) &&
  /p\.enderThunderActive && \(p\.enderThunderTurns \|\| 0\) > 0/.test(ls));

report('A5 守卫之眼改为攻击类卡牌',
  /id: 'guardian_eye', name: '守卫者之眼', type: 'damage', value: 4/.test(ls) &&
  /'guardian_eye'[^\]]*'tianji_dragon_cannon'/.test(ls) &&
  /else if \(card\.type === 'damage' && card\.id !== 'guardian_eye'\)/.test(ls) &&
  /card\.id === 'guardian_eye'[\s\S]{0,1200}guardian_mark/.test(ls) &&
  /'guardian_eye'/.test(gj));

report('A6 牌库随机化 + 末影珍珠加权',
  /function weightedCardTemplates\(pool, extraWeightFn\)/.test(ls) &&
  /const TOTAL = 84;/.test(ls) &&
  /c\.id === 'ender_pearl' \? 8 : 0/.test(ls) &&
  /for \(let i = 0; i < 104; i\+\+\)/.test(ls) &&
  !/固定加入10张【金苹果】/.test(ls));

/* ===== B. 运行时环境 ===== */
const store = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
  setItem(k, v) { store[k] = String(v); },
  removeItem(k) { delete store[k]; }
};
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = window.LocalGameServer._test;

function mkRoom() {
  const room = {
    id: 'r25', mode: '1v1',
    players: [
      { name: '我', characterId: 'steve', character: T.__characters['steve'] },
      { name: '敌', characterId: 'alex', character: T.__characters['alex'] }
    ],
    ready: {}, spectators: []
  };
  const state = T.createGameState(room);
  room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 'p0'; foe.id = 'p1';
  state.board = state.board.map(row => row.map(c => ({ id: 'plain', name: '平原', passable: true, x: c.x, y: c.y })));
  me.position = { x: 3, y: 3 }; foe.position = { x: 4, y: 3 };
  me.hp = 500; me.maxHp = 500; me.shield = 0; me.armor = 0; me.effects = []; me.hand = [];
  foe.hp = 500; foe.maxHp = 500; foe.shield = 0; foe.armor = 0; foe.effects = []; foe.hand = [];
  me.isAI = false; foe.isAI = false;
  foe.skillDamageMult = 1; foe.damageAmp = 0; foe.wpnSkillFlat = 0; foe.brawlPermanentPoise = 0;
  state.plantedTnts = [];
  return { room, state, me, foe };
}
function give(me, id, overrides) {
  const tpl = T.CARD_TEMPLATES.find(c => c.id === id);
  const card = Object.assign({}, tpl, overrides || {}, { uid: 'c_' + id + '_' + Math.random().toString(36).substr(2, 8) });
  me.hand.push(card);
  return card;
}

/* B1 牌库总数不变、每种卡数量随机、末影珍珠概率大幅提升 */
{
  const d1 = T.createDeck(false), d2 = T.createDeck(false), evo = T.createDeck(true), gen = T.createGenesisDeck();
  const cnt = (deck, id) => deck.filter(c => c.id === id).length;
  const decks = [d1, d2];
  let pearled = 0, N = 120;
  for (let i = 0; i < N; i++) {
    const dd = T.createDeck(false);
    pearled += cnt(dd, 'ender_pearl');
    if (i < 6) decks.push(dd);
  }
  const avgPearl = pearled / N;
  const appleCounts = decks.map(d => cnt(d, 'golden_apple'));
  const tntCounts = decks.map(d => cnt(d, 'tnt'));
  const varies = arr => new Set(arr).size > 1;
  report('B1 牌库总数不变（84/进化104/创造进化104）',
    d1.length === 84 && d2.length === 84 && evo.length === 104 && gen.length === 104 &&
    cnt(evo, 'gold_ingot') === 20 && cnt(d1, 'gold_ingot') === 0,
    { normal: d1.length, evo: evo.length, genesis: gen.length });
  report('B2 每种卡牌数量不再固定（多副牌金苹果/TNT数量随机变化）',
    varies(appleCounts) && varies(tntCounts),
    { apple: appleCounts, tnt: tntCounts });
  report('B3 末影珍珠抽取概率显著增大（均值 >4张/84，旧版约1.2张）',
    avgPearl > 4, { avgPearl });
}

/* B4 TNT 放置与引爆（距离衰减 + 击退） */
{
  const { room, state, me, foe } = mkRoom();
  const card = give(me, 'tnt');
  // 超距放置应拒绝
  T.handleUseCard(room, me, { cardUid: card.uid, targetPos: { x: 7, y: 7 } });
  if (me.hand.length !== 1) report('B4a 超距拒绝', false, { hand: me.hand.length });
  else report('B4a 超距拒绝（不消耗手牌）', true);
  // 2格内放置
  T.handleUseCard(room, me, { cardUid: card.uid, targetPos: { x: 3, y: 2 } });
  const placed = state.plantedTnts.length === 1 && state.plantedTnts[0].x === 3 &&
    state.plantedTnts[0].y === 2 && state.plantedTnts[0].turnsLeft === 1 && me.hand.length === 0;
  report('B4b 2格内放置成功（扣除手牌、1回合后引爆）', placed, { tnts: state.plantedTnts, hand: me.hand.length });

  // 摆 3 个敌人在距 TNT(3,2) 0/1/2 格，友军在旁边；先改为友军与敌人分开测
  const extra = [];
  const mkFoe = (id, x, y) => {
    const p = Object.assign({}, foe, { id, alive: true, hp: 200, maxHp: 200, shield: 0, effects: [], position: { x, y } });
    state.players.push(p); extra.push(p); return p;
  };
  const f1 = mkFoe('f1', 4, 2); // dist1 -> 30 dmg, 2 kb → (6,2)
  const f2 = mkFoe('f2', 3, 4); // dist2 -> 20 dmg, 1 kb → (3,5)
  const f3 = mkFoe('f3', 3, 5); // dist3 -> 10 dmg, 0 kb（先占位， Later 与 f2 冲突，改放 (6,3)）
  f3.position = { x: 6, y: 3 }; // dist3 (|6-3|+|3-2|=4) 超距，改放 (2,4) dist3
  f3.position = { x: 2, y: 4 }; // dist3 -> 10 dmg, 0 kb
  me.position = { x: 3, y: 1 }; // dist1 but 友军 → 不受伤
  me.hp = 200; me.maxHp = 200;
  T.tickBigRoundEffects(room, state);
  const hp1 = 200 - f1.hp, hp2 = 200 - f2.hp, hp3 = 200 - f3.hp;
  report('B4c 引爆伤害随距离衰减（30/20/10）且友军不受伤',
    hp1 === 30 && hp2 === 20 && hp3 === 10 && me.hp === 200 && state.plantedTnts.length === 0,
    { hp1, hp2, hp3, myHp: me.hp, remain: state.plantedTnts.length });
  report('B4d 击退随距离衰减（2/1/0格）',
    f1.position.x === 6 && f1.position.y === 2 &&
    f2.position.x === 3 && f2.position.y === 5 &&
    f3.position.x === 2 && f3.position.y === 4,
    { f1: f1.position, f2: f2.position, f3: f3.position });
}

/* B5 牛奶去除所有效果 */
{
  const { room, state, me, foe } = mkRoom();
  foe.effects = [
    { type: 'stun', duration: 1 },
    { type: 'guardian_mark', damage: 4, duration: 3 },
    { type: 'regen_strong', heal: 5, duration: 5 },
    { type: 'nether_star', heal: 8, duration: 3 }
  ];
  foe.enderThunderActive = true; foe.enderThunderTurns = 5; foe.counterCharges = 2;
  foe.beaconActive = true; foe.potionAtkBuff = { turns: 2, mult: 2.5 };
  const card = give(me, 'milk');
  T.handleUseCard(room, me, { cardUid: card.uid, targetId: foe.id });
  report('B5 牛奶清空全部 effects 及效果型状态',
    foe.effects.length === 0 && !foe.enderThunderActive && foe.enderThunderTurns === 0 &&
    foe.counterCharges === 0 && !foe.beaconActive && !foe.potionAtkBuff,
    { effects: foe.effects.length, thunder: foe.enderThunderActive, beacon: foe.beaconActive });
}

/* B6 末影飞雷神5回合后失效 */
{
  const { room, state, me, foe } = mkRoom();
  const card = give(me, 'ender_thunder');
  T.handleUseCard(room, me, { cardUid: card.uid, targetId: foe.id });
  const started = foe.enderThunderActive && foe.enderThunderTurns === 5;
  for (let i = 0; i < 4; i++) T.tickBigRoundEffects(room, state);
  const mid = foe.enderThunderActive && foe.enderThunderTurns === 1;
  T.tickBigRoundEffects(room, state);
  const ended = !foe.enderThunderActive && foe.enderThunderTurns === 0 && foe.counterCharges === 0;
  report('B6 末影飞雷神持续5大回合后失效', started && mid && ended,
    { started, mid, ended, turns: foe.enderThunderTurns });
}

/* B7 守卫之眼攻击类：即时4伤害 + 标记3回合 */
{
  const { room, state, me, foe } = mkRoom();
  const card = give(me, 'guardian_eye');
  // 固定随机源，避免 calculateDamage 默认10%暴击率致4→6伤害抖动
  const _rand = Math.random;
  Math.random = () => 0.99;
  try { T.handleUseCard(room, me, { cardUid: card.uid, targetId: foe.id }); }
  finally { Math.random = _rand; }
  const marked = foe.effects.some(e => e.type === 'guardian_mark' && e.duration === 3);
  report('B7 守卫者之眼即时4伤害 + 原标记保留',
    foe.hp === 496 && marked, { hp: foe.hp, marked });
}

console.log('\n==== v34.25 卡牌重做专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
