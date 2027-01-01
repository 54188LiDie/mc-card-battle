// v32.66 Mr.colder 专项测试：源码断言(S) + 运行时(U，纯Node + _test钩子)
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; console.log('FAIL | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const serverSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
const gameSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/css/board.css'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'mobile-app/www/sw.js'), 'utf8');
const imgOk = fs.existsSync(path.join(ROOT, 'mobile-app/www/images/mr_colder.jpg'));

// ============ S 系列：源码 ============
report('S1 版本号 bump（local-server?v=73 / game?v=84 / board.css?v=56 / sw 1.3.25x）',
  htmlSrc.includes('js/local-server.js?v=201') && htmlSrc.includes('js/game.js?v=231') &&
  htmlSrc.includes('css/board.css?v=124') && /1.3.2[5-9][0-9]/.test(swSrc));
report('S2 角色定义：Mr.colder 战士 epic 攻5甲4血55距2 + 三技能 + 大招赋能盾剑 + 贴图',
  serverSrc.includes("'mr_colder': { id: 'mr_colder', name: 'Mr.colder', rarity: 'epic', icon: '🛡️', class: '战士'") &&
  serverSrc.includes("id: 'poke_dash'") && serverSrc.includes("id: 'sword_shield'") &&
  serverSrc.includes("id: 'heavy_slam'") && serverSrc.includes("id: 'empower_blade'") &&
  serverSrc.includes("image: 'images/mr_colder.jpg'") && imgOk);
report('S3 三处注册：AI_CHAR_POOL / 商店列表(hp83) / 前端商店图标',
  /'zui_ye', 'ender_dragon', 'mr_colder', 'villager_king'(, 'sans')?(, 'chara')?(, 'tv_yi')?(, 'puffer_joe')?(, 'mustard')?(, 'snake_him')?(, 'ssr')?(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(serverSrc) &&
  serverSrc.includes("id: 'mr_colder', name: 'Mr.colder', rarity: 'epic', icon: '🛡️', price: 250") &&
  gameSrc.includes("'mr_colder': '🛡️'"));
report('S4 戳刺：3格内位移 + 落点前方一格13伤 + 命中+1能量 + 路径山脉阻断',
  serverSrc.includes("case 'poke_dash': {") &&
  serverSrc.includes('戳刺位移范围为3格内') &&
  serverSrc.includes('applyDamage(pdTarget, 13, state, player)') &&
  serverSrc.includes('player.colderEnergy = (player.colderEnergy || 0) + 1;') &&
  serverSrc.includes('戳刺路径被山脉阻断'));
report('S5 剑盾：block_stance 3小回合 + applyDamage 钩子格挡80% + 攻/血成长 + 全技能CD-1',
  /case 'sword_shield': \{[\s\S]{0,600}type: 'block_stance', duration: 3/.test(serverSrc) &&
  /block_stance'\)\) \{[\s\S]{0,200}Math\.round\(damage \* 0\.2\)/.test(serverSrc) &&
  serverSrc.includes("target.effects.push({ type: 'mc_atk_boost', amount: 2, duration: 8 });") &&
  serverSrc.includes('target.maxHp = (target.maxHp || target.hp) + 2;') &&
  /target\.skillCooldowns\) \{[\s\S]{0,120}target\.skillCooldowns\[k\]--/.test(serverSrc));
report('S6 重击：2格10电磁伤(element lightning) + 1格内击晕1回合(stun duration 2) + 召唤物同受电磁伤',
  /case 'heavy_slam': \{[\s\S]{0,800}applyDamage\(t, 10, state, player, \{ element: 'lightning' \}\)/.test(serverSrc) &&
  /case 'heavy_slam': \{[\s\S]{0,1600}type: 'stun', duration: 2/.test(serverSrc) &&
  /case 'heavy_slam': \{[\s\S]{0,2200}applySummonDamage\(room, state, sm, 10, player, \{ element: 'lightning' \}\)/.test(serverSrc));
report('S7 赋能盾剑：3格5电磁伤 + 消耗所有能量每层追加一段5伤（分段结算）+ 能量清零',
  /case 'empower_blade': \{[\s\S]{0,1200}applyDamage\(t, 5, state, player, \{ element: 'lightning' \}\)/.test(serverSrc) &&
  /for \(let ei = 0; ei < ebEnergy; ei\+\+\) \{[\s\S]{0,500}applyDamage\(t, 5, state, player, \{ element: 'lightning', noBurst: true \}\)/.test(serverSrc) &&
  /case 'empower_blade': \{[\s\S]{0,4500}player\.colderEnergy = 0;/.test(serverSrc));
report('S8 效果倒计时：block_stance 3小回合 / mc_atk_boost 4大回合到期还原攻击',
  /type === 'block_stance'[\s\S]{0,200}格挡姿态解除/.test(serverSrc) &&
  /type === 'mc_atk_boost'[\s\S]{0,300}p\.attack = Math\.max\(1, p\.attack - \(e\.amount \|\| 2\)\)/.test(serverSrc));
report('S9 广播白名单：colderEnergy（全量+增量两处）',
  (serverSrc.match(/colderEnergy: gp\.colderEnergy \|\| 0,/g) || []).length >= 2);
report('S10 前端六处：poke_dash选格+提示/高亮/图标名/音效/block-stance类 + AI四分支',
  gameSrc.includes("|| skillId === 'poke_dash' ||") &&
  gameSrc.includes("【戳刺】点击棋盘选择突刺落点") &&
  gameSrc.includes("if (skillId === 'poke_dash') {") &&
  gameSrc.includes("'poke_dash': '🗡️', 'sword_shield': '🛡️', 'heavy_slam': '🔨', 'empower_blade': '⚡'") &&
  gameSrc.includes("'poke_dash': '戳刺', 'sword_shield': '剑盾', 'heavy_slam': '重击', 'empower_blade': '赋能盾剑'") &&
  gameSrc.includes("case 'poke_dash': AudioSystem.play('whooshFast')") &&
  (gameSrc.includes("const blockStanceCls = _et.has('block_stance') ? 'block-stance' : '';") ||
   gameSrc.includes("const blockStanceCls = p.effects && p.effects.some(e => e.type === 'block_stance') ? 'block-stance' : '';")) &&
  serverSrc.includes("case 'poke_dash': {") && serverSrc.includes('赋能盾剑：3格内有敌人且能量≥2时爆发') &&
  cssSrc.includes('.piece.block-stance .piece-body'));

// ============ U 系列：运行时 ============
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
// 固定种子 PRNG（套件铁律）：防止暴击/闪避掷点导致断言偶发漂移
(function () {
  let s = 20261101;
  Math.random = function () {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
})();
eval(serverSrc);
const T = window.LocalGameServer._test;

function mkRoom() {
  const room = { id: 'r1', mode: '1v1', players: [{ name: 'A', characterId: 'mr_colder' }, { name: 'B', characterId: 'steve' }], ready: {}, spectators: [] };
  const state = T.createGameState(room); room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 1; foe.id = 2;
  me.characterId = 'mr_colder'; me.character = T.createCharacterTemplate('mr_colder');
  foe.characterId = 'steve'; foe.character = T.createCharacterTemplate('steve');
  me.maxHp = 55; me.hp = 55; me.attack = 5; me.armor = 4; me.attackRange = 2;
  me.colderEnergy = 0; me.effects = []; me.skillCooldowns = {};
  me.__noSkillCrit = true; // v34.25：关闭技能暴击随机，保证精确伤害断言稳定
  foe.armor = 0; foe.effects = [];
  return { room, state, me, foe };
}

try {
  // U1 属性
  {
    const { me } = mkRoom();
    const d = T.CHARACTER_DEFINITIONS.mr_colder;
    report('U1 属性：攻5/血55/甲4/距2（定义值）',
      d && d.attack === 5 && d.hp === 55 && d.armor === 4 && d.attackRange === 2 &&
      me.attack === 5 && me.maxHp === 55 && me.armor === 4 && me.attackRange === 2,
      { def: d && { atk: d.attack, hp: d.hp, armor: d.armor, range: d.attackRange } });
  }
  // U2 戳刺命中：位移 + 前方一格13伤 + 1能量
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 4, y: 2 }; foe.hp = 100; foe.maxHp = 100;
    T.handleUseSkill(room, me, { skillId: 'poke_dash', targetX: 4, targetY: 3 });
    report('U2 戳刺：位移到(4,3) + 前方(4,2)敌人13伤 + 能量1',
      me.position.x === 4 && me.position.y === 3 && foe.hp === 87 && (me.colderEnergy || 0) === 1,
      { pos: me.position, hp: foe.hp, energy: me.colderEnergy });
  }
  // U3 戳刺落空：前方无目标 → 不加能量
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 7, y: 7 }; foe.hp = 100;
    T.handleUseSkill(room, me, { skillId: 'poke_dash', targetX: 4, targetY: 3 });
    report('U3 戳刺落空：前方无目标不掉血不加能量',
      me.position.x === 4 && me.position.y === 3 && foe.hp === 100 && (me.colderEnergy || 0) === 0,
      { pos: me.position, hp: foe.hp, energy: me.colderEnergy });
  }
  // U4 剑盾格挡：80%减伤 + 攻+2/血上限+2/能量+1/全技能CD-1（清护甲以便精确断言）
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 4, y: 3 };
    me.armor = 0;
    me.skillCooldowns = { poke_dash: 2, heavy_slam: 1 };
    T.handleUseSkill(room, me, { skillId: 'sword_shield' });
    const hasStance = (me.effects || []).some(e => e.type === 'block_stance' && e.duration === 3);
    const r = T.applyDamage(me, 10, state, foe);
    report('U4 剑盾：10伤格挡80%→2伤；攻7/上限57/能量1/CD递减（+2血上限同时+2当前血，净55）',
      hasStance && r.hpDamage === 2 && me.hp === 55 && me.attack === 7 && me.maxHp === 57 &&
      (me.colderEnergy || 0) === 1 && me.skillCooldowns.poke_dash === 1 && me.skillCooldowns.heavy_slam === 0,
      { r: r.hpDamage, hp: me.hp, atk: me.attack, maxHp: me.maxHp, energy: me.colderEnergy, cds: me.skillCooldowns });
  }
  // U5 重击：2格10电磁 + 1格击晕 + 敌方召唤物受电磁伤
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 4, y: 3 }; foe.hp = 100; foe.maxHp = 100;
    const sm = { id: 'summon_t1', ownerId: foe.id, type: 'zombie', name: '僵尸', position: { x: 3, y: 4 }, hp: 50, maxHp: 50, armor: 0 };
    state.summons.push(sm);
    T.handleUseSkill(room, me, { skillId: 'heavy_slam' });
    const stunned = (foe.effects || []).some(e => e.type === 'stun' && e.duration === 2);
    report('U5 重击：foe 10电磁+击晕；召唤物 10电磁',
      foe.hp === 90 && stunned && sm.hp === 40,
      { hp: foe.hp, stun: stunned, smHp: sm.hp });
  }
  // U6 赋能盾剑：5电磁 + 3层能量各追加一段5电磁（分段）→ 20伤，能量清零
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 4, y: 5 }; foe.hp = 100; foe.maxHp = 100;
    me.colderEnergy = 3;
    T.handleUseSkill(room, me, { skillId: 'empower_blade' });
    report('U6 赋能盾剑：5+3×5=20电磁伤（分段）+ 能量清零',
      foe.hp === 80 && (me.colderEnergy || 0) === 0,
      { hp: foe.hp, energy: me.colderEnergy });
  }
  // U7 赋能盾剑无能量：仅5伤
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 4, y: 5 }; foe.hp = 100; foe.maxHp = 100;
    me.colderEnergy = 0;
    T.handleUseSkill(room, me, { skillId: 'empower_blade' });
    report('U7 赋能盾剑（无能量）：仅5电磁伤',
      foe.hp === 95 && (me.colderEnergy || 0) === 0, { hp: foe.hp });
  }
  // U8 戳刺路径被占用：落点有棋子报错不位移
  {
    const { room, state, me, foe } = mkRoom();
    me.position = { x: 4, y: 4 }; foe.position = { x: 4, y: 3 }; foe.hp = 100;
    T.handleUseSkill(room, me, { skillId: 'poke_dash', targetX: 4, targetY: 3 });
    report('U8 戳刺落点被占：不位移不掉能量',
      me.position.x === 4 && me.position.y === 4 && foe.hp === 100,
      { pos: me.position, hp: foe.hp });
  }
} catch (e) {
  report('U 运行时异常', false, String(e && e.message || e));
}

console.log('');
console.log('========== v32.66 Mr.colder专项: ' + pass + '/' + (pass + fail) + ' ==========');
process.exit(fail > 0 ? 1 : 0);
