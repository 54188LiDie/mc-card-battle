/**
 * v32.61 专项测试：GOS 高阶武器被动 + 职业联动 + 潜能 + 抽卡 CG
 *  - 5★/6★ 武器被动：余烬灼烧(burn) / 末影附着(elem) / 创世腐蚀(corrode) / 终焉增幅(amp)
 *  - 职业联动：武器类型匹配职业 → 攻击 +12%
 *  - 潜能：重复角色 +1（最高5），每层技能伤害 +8%，溢出折算钻石
 *  - 抽卡 CG：分品质出场（6★ 完整 10 秒 + 七彩丁达尔光柱）
 * 服务端部分纯 Node eval（同 test_v3260 模式）；pve.js 部分以静态断言 + eval 运行时验证
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const results = [];
function report(name, ok, detail) {
  results.push({ name, ok });
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : ''));
}

const serverSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/pve.js'), 'utf8');
const pveCssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/pve.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');

// ============ S 系列：静态 ============
report('S1 版本号 bump（local-server?v=70 / game?v=84 / pve.js?v=10 / pve.css?v=10 / sw 1.3.167）',
  htmlSrc.includes('js/local-server.js?v=144') && htmlSrc.includes('js/game.js?v=158') &&
  htmlSrc.includes('js/pve.js?v=43') && htmlSrc.includes('css/pve.css?v=33') &&
  swSrc.includes("CACHE_NAME = 'mc-card-battle-v1.3.167'"));

report('S2 高阶武器被动定义（5★灼烧/附着 + 6★腐蚀/增幅）+ 职业映射',
  pveSrc.includes("passive: { id: 'burn', name: '余烬灼烧'") &&
  pveSrc.includes("passive: { id: 'elem', name: '末影附着'") &&
  pveSrc.includes("passive: { id: 'corrode', name: '创世腐蚀'") &&
  pveSrc.includes("passive: { id: 'amp', name: '终焉增幅'") &&
  (pveSrc.includes("var SUIT_CLASS = { '剑': '战士', '弓': '射手', '杖': '法师', '短刃': '刺客', '盾': '坦克', '戟': '战士' };") || pveSrc.includes("'斧': '战士'")));

report('S3 潜能：重复角色 +1（上限5）+ 溢出折算经验（v32.87）+ 载荷携带 potential/wpn',
  pveSrc.includes('// v32.61 潜能：重复角色获得潜能（最高5层，每层技能伤害+8%）') &&
  pveSrc.includes('potentialGot: true, potential: pot + 1') &&
  pveSrc.includes('potential: r.potential || 0') &&
  pveSrc.includes('passive: w.def.passive ? w.def.passive.id : null'));

report('S4 服务端消费：buildPveAllyCharacter 潜能×8%/amp×1.15/联动×1.12 + gp 继承 skillDamageMult',
  serverSrc.includes('tpl.skillDamageMult = 1 + pot * 0.08;') &&
  serverSrc.includes("if (tpl.wpnPassive === 'amp') tpl.skillDamageMult *= 1.15;") &&
  serverSrc.includes('tpl.attack = Math.max(1, Math.round(tpl.attack * 1.12));') &&
  serverSrc.includes('skillDamageMult: charData.skillDamageMult || 1,'));

report('S5 战斗钩子：普攻增伤/火附着/灼烧/腐蚀（resolveAttackDamage）',
  serverSrc.includes("player.character.wpnPassive === 'amp'") &&
  serverSrc.includes("const wpnElemAttack = player.character && player.character.wpnPassive === 'elem';") &&
  serverSrc.includes("source: 'weapon'") && serverSrc.includes("addBurnEffect(target, { type: 'burn', damage: 3, duration: 2") &&
  serverSrc.includes("wpnPassive === 'corrode' && (target.armor || 0) > 0") &&
  serverSrc.includes("event: 'wpn_burn'") && serverSrc.includes("event: 'wpn_corrode'"));

report('S6 抽卡 CG：分品质时长（6★=10秒）+ 七彩丁达尔 + 跳过按钮',
  pveSrc.includes('var dur = best >= 6 ? 10000 : best >= 5 ? 8000 : best >= 4 ? 5500 : 3200;') &&
  pveSrc.includes('function playGachaCinematic') &&
  pveSrc.includes("best >= 6 ? '<div class=\"pve-cine-tyndall\">") &&
  pveCssSrc.includes('.pve-cine-tyndall') && pveCssSrc.includes('conic-gradient') &&
  pveCssSrc.includes('.pve-cine-skip') &&
  pveSrc.includes('window.__gosSkipStory) { done(); return; }'));

report('S7 UI：潜能徽章/职业联动标签/被动描述 + 前端被动事件演出',
  pveSrc.includes('pve-pot-badge') && pveSrc.includes('pve-suit-tag') && pveSrc.includes('pve-wpn-passive') &&
  gameSrc.includes("case 'wpn_burn':") && gameSrc.includes("case 'wpn_corrode':"));

// ============ U 系列：运行时（服务端） ============
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
eval(serverSrc);
const T = window.LocalGameServer._test;

// U1 潜能 → skillDamageMult（每层+8%，上限5，越界收敛）
{
  const t3 = T.buildPveAllyCharacter({ id: 'steve', star: 4, potential: 3 });
  const t5 = T.buildPveAllyCharacter({ id: 'steve', star: 4, potential: 5 });
  const t9 = T.buildPveAllyCharacter({ id: 'steve', star: 4, potential: 9 });
  report('U1 潜能：3层=1.24 / 5层=1.40 / 9层收敛5层=1.40',
    t3.skillDamageMult === 1.24 && t5.skillDamageMult === 1.40 && t9.skillDamageMult === 1.40 &&
    t3.potential === 3 && t9.potential === 5,
    { t3: t3.skillDamageMult, t5: t5.skillDamageMult, t9: t9.skillDamageMult });
}

// U2 增伤被动 + 职业联动：skillDamageMult ×1.15、attack ×1.12（顺序取整可精确复算）
{
  const base = T.createCharacterTemplate('steve');
  const t0 = T.buildPveAllyCharacter({ id: 'steve', star: 4 });
  const tAmp = T.buildPveAllyCharacter({ id: 'steve', star: 4, wpn: { passive: 'amp', suitMatch: false } });
  const tSuit = T.buildPveAllyCharacter({ id: 'steve', star: 4, wpn: { passive: null, suitMatch: true } });
  const starAtk = Math.max(1, Math.round(base.attack * (1 + (4 - 3) * 0.10)));
  report('U2 武器被动：amp→技能伤害×1.15；联动→攻击×1.12',
    tAmp.skillDamageMult === 1.15 &&
    t0.attack === starAtk && tSuit.attack === Math.round(starAtk * 1.12) &&
    tAmp.wpnPassive === 'amp',
    { starAtk, t0: t0.attack, tSuit: tSuit.attack, sdm: tAmp.skillDamageMult });
}

function mkRoom() {
  const room = { id: 'r1', mode: '1v1', players: [{ name: '我', characterId: 'steve' }, { name: '敌', characterId: 'steve' }], ready: {}, spectators: [] };
  const state = T.createGameState(room); room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 1; foe.id = 2;
  me.character = T.createCharacterTemplate('steve');
  me.characterId = 'steve';
  foe.character = T.createCharacterTemplate('steve');
  foe.characterId = 'steve';
  if (T.TERRAIN_TYPES && T.TERRAIN_TYPES.PLAIN && state.board) {
    state.board.forEach((row, y) => row.forEach((c, x) => {
      state.board[y][x] = Object.assign({}, T.TERRAIN_TYPES.PLAIN, { x, y });
    }));
  }
  me.position = { x: 4, y: 4 }; foe.position = { x: 5, y: 4 };
  return { room, state, me, foe };
}

// U3 燃烧被动：普攻命中附加灼烧（2回合×3伤害）
{
  const { room, state, me, foe } = mkRoom();
  me.character.wpnPassive = 'burn';
  me.guaranteedCrit = true; // 消除暴击随机
  T.resolveAttackDamage(room, state, me, foe);
  const burn = (foe.effects || []).find(e => e.type === 'burn' && e.source === 'weapon');
  report('U3 余烬灼烧：普攻附加 burn(3伤×2回合)', !!burn && burn.damage === 3 && burn.duration === 2,
    { burn, foeHp: foe.hp });
}

// U4 腐蚀被动：普攻命中使目标护甲-1（最低0）
{
  const { room, state, me, foe } = mkRoom();
  me.character.wpnPassive = 'corrode';
  me.guaranteedCrit = true;
  foe.armor = 2; foe.hp = 200; foe.maxHp = 200;
  T.resolveAttackDamage(room, state, me, foe);
  const after1 = foe.armor;
  foe.armor = 1;
  T.resolveAttackDamage(room, state, me, foe);
  report('U4 创世腐蚀：护甲 2→1→0（不出现负数）', after1 === 1 && foe.armor === 0,
    { after1, final: foe.armor });
}

// U5 增伤被动：普攻伤害 ×1.15（大攻击力+固定暴击消除随机后对比）
{
  const { room, state, me, foe } = mkRoom();
  foe.armor = 0; foe.shield = 0;
  foe.hp = 400; foe.maxHp = 400;
  me.attack = 100; me.baseAttack = 100; // 放大攻击，避免小数值取整吞掉 15%
  me.character.wpnPassive = null;
  me.guaranteedCrit = true;
  T.resolveAttackDamage(room, state, me, foe);
  const d0 = 400 - foe.hp;
  foe.hp = 400; foe.effects = [];
  me.character.wpnPassive = 'amp';
  me.guaranteedCrit = true;
  T.resolveAttackDamage(room, state, me, foe);
  const d1 = 400 - foe.hp;
  report('U5 终焉增幅：普攻伤害+15%（d1 > d0 且差值≥2）', d1 > d0 && (d1 - d0) >= 2,
    { d0, d1 });
}

// U6 pve.js 潜能闭环：全部角色预置 potential=4 → 重复抽取 → 潜能到5 → 溢出折算钻石
{
  // pve.js 依赖 window.CHARACTER_DEFINITIONS（上方已 eval 服务端）+ DOM 桩（运行时函数才触达）
  global.document = {
    getElementById: () => null,
    createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
    querySelectorAll: () => [],
    body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
  };
  eval(pveSrc);
  const P = window.PVE;
  P.resetSave();
  const st = P.state();
  st.diamonds = 0;
  // 预置全部角色已拥有（star 6 = 本源最高，不会再升星）且潜能 4
  Object.keys(window.CHARACTER_DEFINITIONS).forEach(id => {
    st.roster[id] = { star: 6, level: 1, weapon: null, gear: null, potential: 4 };
  });
  P.save();
  let guard = 0;
  // steve 是 3★ 常规角色，不在共鸣池（本源只出 4★+）；动态选一个 rare(4★) 角色做目标
  const targetId = Object.keys(window.CHARACTER_DEFINITIONS)
    .find(id => window.CHARACTER_DEFINITIONS[id].rarity === 'rare');
  while (guard < 3000 && (st.roster[targetId].potential < 5 || st.diamonds === 0)) {
    guard++;
    P.rollSource();
  }
  const pot = st.roster[targetId].potential;
  report('U6 潜能闭环（v32.87）：潜能 4→5 后溢出折算经验（' + targetId + ' 潜能=5，经验>0）',
    pot === 5 && (st.exp || 0) > 0,
    { targetId, pot, exp: st.exp, guard });
}

// U7 职业联动（pve.js）：剑配战士 → suitMatch true / 弓配战士 → false；effAttack ×1.12 可复算
{
  const P = window.PVE;
  const st = P.state();
  st.roster['steve'] = { star: 3, level: 1, weapon: null, gear: null, potential: 0 };
  st.weapons['w_t1'] = { defId: 'w3_iron' };   // 剑 ×3攻
  st.weapons['w_t2'] = { defId: 'w3_bow' };    // 弓 ×2攻
  P.save();
  const defAtk = (window.CHARACTER_DEFINITIONS['steve'].attack) || 3;
  // 无武器
  st.roster['steve'].weapon = null;
  const atk0 = P.effAttack('steve');
  // 剑（战士联动）
  st.roster['steve'].weapon = 'w_t1';
  const suitSword = P.suitMatch('steve');
  const atkSword = P.effAttack('steve');
  const expSword = Math.max(1, Math.round((defAtk * 1 + 3) * 1.12 * 2.4));
  // 弓（战士不联动）
  st.roster['steve'].weapon = 'w_t2';
  const suitBow = P.suitMatch('steve');
  const atkBow = P.effAttack('steve');
  report('U7 职业联动：剑配战士命中(+12%) / 弓不命中 / 数值可复算',
    suitSword === true && suitBow === false && atkSword === expSword &&
    atkBow === Math.max(1, Math.round((defAtk * 1 + 2) * 2.4)) && atkSword > atk0,
    { suitSword, suitBow, atk0, atkSword, expSword, atkBow });
}

// 汇总
const pass = results.filter(r => r.ok).length;
console.log('========== 结果汇总：' + pass + '/' + results.length + ' ==========');
process.exit(pass === results.length ? 0 : 1);
