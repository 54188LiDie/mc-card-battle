/* v33.68 专项：属性技能调整（爆炸统一火 / 合金弯刀电磁 / 鱼竿火 / 冰灭火 / 术师冰山免疫酷暑） */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 版本 ============ */
report('VER v33.68 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.260') &&
  html.includes('js/game.js?v=231') && html.includes('js/local-server.js?v=201') &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ============ ① 爆炸统一火属性 ============ */
report('S1 creditFireExplosion 助手存在（直扣血爆炸补火侵凌/地块火轰）',
  /function creditFireExplosion\(room, state, target, attacker, x, y\)/.test(ls) &&
  ls.indexOf("terrainHit(room, state, x, y, 'fire', attacker, '【爆炸】', { silent: true })") >= 0 &&
  /target\.elemStrike\.fire = \(target\.elemStrike\.fire \|\| 0\) \+ 1/.test(ls));
// v33.95：凋灵之首伤害 10→11，爆炸火属性不变
report('S2 wither_skull 玩家/召唤物爆炸走火属性（v33.95 10→11）',
  /applyDamage\(t, 11, state, player, \{ element: 'fire' \}\); \/\/ v33\.68/.test(ls) &&
  /bossHitSummon\(room, state, player, sm, 11, \{ ignoreArmor: true, element: 'fire' \}\)/.test(ls));
report('S3 法则能量爆炸走火属性',
  /applyDamage\(t, explosionDamage, state, null, \{ element: 'fire' \}\); \/\/ v33\.68/.test(ls));
report('S4 风暴之首（BOSS）爆炸走火属性（含召唤物）',
  /applyDamage\(t, h\.damage, state, boss, \{ element: 'fire' \}\); \/\/ v33\.68/.test(ls) &&
  /element: eventName === 'boss_storm_skull' \? 'fire' : null/.test(ls));
report('S5 烟花火箭溅射/爆炸箭/烈焰弹 补火侵凌',
  (ls.match(/creditFireExplosion\(room, state, target, player, target\.position\.x, target\.position\.y\)/g) || []).length >= 2 &&
  /creditFireExplosion\(room, state, t, player\); \/\/ v33\.68/.test(ls));
report('S6 苦力怕/PVE 自爆本就火属性（回归保持）',
  /applyDamage\(p, dmg, state, owner, \{ element: 'fire' \}\)/.test(ls) &&
  /pveMobHit\(room, state, me, f, boom, \{ element: 'fire' \}\)/.test(ls));

/* ============ ② 合金弯刀附电磁 ============ */
report('S7 合金弯刀伤害改电磁属性 + 目标带 element 字段',
  /applyDamage\(abTarget, 10, state, player, \{ element: 'lightning' \}\)/.test(ls) &&
  /targets\.push\(\{ id: abTarget\.id, damage: abFinal, shieldBroken: abShield, element: 'lightning' \}\)/.test(ls));
report('S8 合金弯刀描述标注电磁',
  /消耗其所有护盾并造成10点电磁伤害/.test(ls) &&
  /合金弯刀\(破盾\+10电磁伤,触发导电\/超载\)/.test(ls));
report('S9 合金弯刀前端电磁粒子与跳字',
  /createParticlesById\(t\.id, 'lightning', 10\); \/\/ v33\.68/.test(gj) &&
  showContains(gj, "'-' + t.damage + '⚡'") && showContains(gj, "'🔪⚡合金弯刀'"));

/* ============ ③ 鱼竿附火 ============ */
report('S10 鱼竿伤害改火属性 + 地块火轰 + 目标 element 字段',
  /applyDamage\(t, 5, state, player, \{ element: 'fire' \}\)/.test(ls) &&
  /terrainHit\(room, state, land\.x, land\.y, 'fire', player, '【鱼竿】', \{ silent: true \}\)/.test(ls) &&
  /targets\.push\(\{ id: t\.id, damage: frFin, swordQi: t\.swordQi, pulled: !!land, element: 'fire' \}\)/.test(ls));
report('S11 鱼竿描述标注火属性',
  /各造成5点火属性伤害/.test(ls) && /鱼竿\(5格内敌人拉到身前5火伤/.test(ls));
report('S12 鱼竿前端火属性粒子与跳字',
  /createParticlesById\(t\.id, 'fire', 10\); \/\/ v33\.68/.test(gj) &&
  showContains(gj, "'🎣🔥鱼竿'"));

/* ============ ④ 冰灭火 ============ */
report('S13 extinguishFireByIce 助手存在（清单位燃烧+扑灭地表火焰）',
  /function extinguishFireByIce\(room, state, unit, cellX, cellY\)/.test(ls) &&
  /unit\.effects = unit\.effects\.filter\(e => e\.type !== 'burn'\)/.test(ls) &&
  /cell\.burning = 0;/.test(ls));
report('S14 applyDamage 冰系命中触发灭火',
  /if \(damage > 0 && dmgElement === 'ice' && target && target\.position\)/.test(ls) &&
  /extinguishFireByIce\(iceRoom, state, target, target\.position\.x, target\.position\.y\)/.test(ls));
report('S15 terrainHit 冰系轰击扑灭地块火焰',
  /if \(element === 'ice' && \(cell\.burning \|\| 0\) > 0\)/.test(ls) &&
  /event: 'ice_extinguish', x: x, y: y, kind: 'terrain'/.test(ls));

/* ============ ⑤ 术师冰山免疫酷暑 ============ */
report('S16 冰山地形免疫酷暑天候侵蚀（envOnly+weatherHeat）',
  /cell\.iceFromMage && envOnly && opts && opts\.weatherHeat/.test(ls) &&
  /术师冰山抵御了【酷暑】侵蚀/.test(ls));
report('S17 天候侵蚀传递 weatherHeat 标记',
  /weatherHeat: state\.weather\.id === 'heat'/.test(ls));
report('S18 普通火攻仍可融冰山（保留火克冰）',
  /setTerrain\(TERRAIN_TYPES\.WATER, 'ice_melted'/.test(ls));

function showContains(src, needle) { return src.indexOf(needle) >= 0; }

/* ============ 运行时 ============ */
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
(function () {
  let s = 20260608;
  Math.random = function () {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
})();
eval(fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8'));
const T = window.LocalGameServer._test;

function mkRoom(charA, charB) {
  const room = { id: 'r1', mode: '1v1', players: [{ name: 'A', characterId: charA }, { name: 'B', characterId: charB }], ready: {}, spectators: [] };
  const state = T.createGameState(room); room.state = state;
  const me = state.players[0], foe = state.players[1];
  me.id = 1; foe.id = 2;
  me.characterId = charA; me.character = T.createCharacterTemplate(charA);
  foe.characterId = charB; foe.character = T.createCharacterTemplate(charB);
  const def = T.CHARACTER_DEFINITIONS[charA];
  me.maxHp = def.hp; me.hp = def.hp; me.attack = def.attack; me.armor = def.armor; me.attackRange = def.attackRange;
  foe.maxHp = foe.character.hp; foe.hp = foe.maxHp; foe.armor = foe.character.armor;
  return { room, state, me, foe };
}
function mkWs() { return { sent: [], send: function (ev, d) { this.sent.push({ ev: ev, d: d }); } }; }

try {
  // U1 合金弯刀：电磁属性命中 → 计入侵凌 lightning 计数
  {
    const { room, state, me, foe } = mkRoom('sha', 'steve');
    const ws = mkWs(); me.ws = ws;
    foe.position = { x: me.position.x + 2, y: me.position.y };
    me.skillCooldowns = {}; foe.alive = true;
    foe.shield = 50;
    foe.elemStrike = { fire: 0, ice: 0, nature: 0, lightning: 0 };
    foe._elemStrikeTurn = -999;
    T.handleUseSkill(room, me, { skillId: 'alloy_blade', targetId: foe.id });
    report('U1 合金弯刀造成电磁伤害（lightning 侵凌+1，破盾）',
      foe.shield === 0 && foe.elemStrike.lightning >= 1,
      { shield: foe.shield, elemStrike: foe.elemStrike, hp: foe.hp });
  }

  // U2 合金弯刀克制苦力怕：触发闪电苦力怕
  {
    const { room, state, me, foe } = mkRoom('sha', 'creeper');
    const ws = mkWs(); me.ws = ws;
    foe.position = { x: me.position.x + 2, y: me.position.y };
    me.skillCooldowns = {}; foe.alive = true;
    foe.chargedCreeper = false;
    T.handleUseSkill(room, me, { skillId: 'alloy_blade', targetId: foe.id });
    report('U2 合金弯刀电磁命中使苦力怕可变闪电形态',
      foe.chargedCreeper === true, { charged: foe.chargedCreeper, hp: foe.hp });
  }

  // U3 鱼竿：火属性命中 → 火侵凌+1
  {
    const { room, state, me, foe } = mkRoom('baizhou', 'steve');
    const ws = mkWs(); me.ws = ws;
    foe.position = { x: me.position.x + 1, y: me.position.y };
    state.board[foe.position.y][foe.position.x] = { ...T.TERRAIN_TYPES.PLAIN, x: foe.position.x, y: foe.position.y };
    foe.elemStrike = { fire: 0, ice: 0, nature: 0, lightning: 0 };
    foe._elemStrikeTurn = -999;
    T.handleUseSkill(room, me, { skillId: 'fishing_rod' });
    report('U3 鱼竿造成火属性伤害（fire 侵凌+1）',
      foe.elemStrike.fire >= 1, { elemStrike: foe.elemStrike, hp: foe.hp });
  }

  // U4 冰灭火：applyDamage 冰属性命中清除燃烧
  {
    const { room, state, me, foe } = mkRoom('ice_mage', 'steve');
    foe.effects = [{ type: 'burn', damage: 2, duration: 5 }];
    T.applyDamage(foe, 10, state, me, { element: 'ice' });
    report('U4 冰属性伤害扑灭单位燃烧',
      !foe.effects.some(e => e.type === 'burn'), { effects: foe.effects });
  }

  // U5 冰灭火：terrainHit 冰系扑灭地表火焰
  {
    const { room, state, me } = mkRoom('ice_mage', 'steve');
    const cx = 3, cy = 3;
    state.board[cy][cx] = { ...T.TERRAIN_TYPES.PLAIN, x: cx, y: cy, burning: 7 };
    T.terrainHit(room, state, cx, cy, 'ice', me, '【雪球】');
    report('U5 冰系轰击扑灭地表火焰',
      (state.board[cy][cx].burning || 0) === 0, { cell: state.board[cy][cx] });
  }

  // U6 术师冰山免疫酷暑：envOnly+weatherHeat 下不融化
  {
    const { room, state, me } = mkRoom('ice_mage', 'steve');
    const cx = 4, cy = 4;
    state.board[cy][cx] = { ...T.TERRAIN_TYPES.ICE, x: cx, y: cy, passable: true, iceFromMage: true, iceTurns: 3 };
    T.terrainHit(room, state, cx, cy, 'fire', null, '【酷暑】', { envOnly: true, silent: true, weatherHeat: true });
    report('U6 术师冰山免疫酷暑侵蚀（不融化）',
      state.board[cy][cx].id === 'ice', { cell: state.board[cy][cx] });
  }

  // U7 普通火攻仍融化术师冰山（非天候）
  {
    const { room, state, me } = mkRoom('ice_mage', 'steve');
    const cx = 5, cy = 5;
    state.board[cy][cx] = { ...T.TERRAIN_TYPES.ICE, x: cx, y: cy, passable: true, iceFromMage: true, iceTurns: 3 };
    T.terrainHit(room, state, cx, cy, 'fire', me, '【火矢】');
    report('U7 主动火攻仍可融化术师冰山',
      state.board[cy][cx].id === 'water', { cell: state.board[cy][cx] });
  }

  // U8 天然冰山仍融化（回归）
  {
    const { room, state, me } = mkRoom('ice_mage', 'steve');
    const cx = 6, cy = 6;
    state.board[cy][cx] = { ...T.TERRAIN_TYPES.ICE, x: cx, y: cy };
    T.terrainHit(room, state, cx, cy, 'fire', null, '【酷暑】', { envOnly: true, silent: true, weatherHeat: true });
    report('U8 天然冰山遇酷暑仍融化',
      state.board[cy][cx].id === 'water', { cell: state.board[cy][cx] });
  }

  // U9 creditFireExplosion：直扣血爆炸补火侵凌计数
  {
    const { room, state, me, foe } = mkRoom('alex', 'steve');
    foe.elemStrike = { fire: 0, ice: 0, nature: 0, lightning: 0 };
    foe._elemStrikeTurn = -999;
    T.creditFireExplosion(room, state, foe, me);
    report('U9 直扣血爆炸补记火侵凌计数',
      foe.elemStrike.fire === 1, { elemStrike: foe.elemStrike });
  }
} catch (e) {
  report('运行时异常', false, String(e && e.stack || e));
}

console.log('\n==== v33.68 属性技能调整专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
