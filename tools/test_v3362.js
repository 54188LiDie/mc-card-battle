/* v33.63 专项：战令勋章兑换蛇刃Him / PVE 死亡形态切换 / 蛇刃武器 / qwert 兑换码 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8').replace(/^\uFEFF/, '');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const dailySrc = fs.readFileSync(path.join(WWW, 'js', 'daily.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.66 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.260') &&
  html.includes('js/daily.js?v=7') && html.includes('js/pve.js?v=61') &&
  html.includes('js/local-server.js?v=201') && html.includes('js/game.js?v=231') &&
  html.includes('js/audio.js?v=33') && html.includes('css/battle-v3.css?v=52') &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle) &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html));

/* ================= 战令勋章商店 ================= */
function loadDaily() {
  const store = {};
  const sandbox = {
    console: console, Date: Date, Math: Math, JSON: JSON,
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem: function (k, v) { store[k] = String(v); },
      removeItem: function (k) { delete store[k]; }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(dailySrc, sandbox, { filename: 'daily.js' });
  return sandbox.DailyQuest;
}
const DQ = loadDaily();
const snakeMedal = DQ && DQ.SHOP.find(function (it) { return it.kind === 'character' && it.id === 'snake_him'; });
report('M1 战令商店含蛇刃Him且售价7勋章',
  !!snakeMedal && snakeMedal.name === '蛇刃Him' && snakeMedal.cost === 7 && snakeMedal.legendary === true,
  snakeMedal);
report('M2 兑换扣勋章并登记，重复兑换被拒绝', (function () {
  const DT = DQ._test;
  DT.resetSave();
  DT._grantMedals(7);
  const first = DT.redeem('character', 'snake_him');
  const second = DT.redeem('character', 'snake_him');
  const sum = DT.getSummary();
  return first.ok === true && first.cost === 7 && second.ok === false && sum.medals === 0 &&
    sum.redeemed.indexOf('character:snake_him') >= 0;
})());
report('M3 普通商店传奇角色走勋章按钮',
  /const medalItem = !char\.owned && char\.rarity === 'legendary'/.test(gj) &&
  /🏅 \$\{medalItem\.cost\} 勋章兑换/.test(gj));

/* ================= 兑换码 ================= */
function loadServer() {
  const sandbox = {
    console: console,
    setTimeout: setTimeout, clearTimeout: clearTimeout,
    setInterval: setInterval, clearInterval: clearInterval,
    Date: Date, Math: Math, JSON: JSON, Set: Set, Map: Map,
    localStorage: { getItem: function () { return null; }, setItem: function () {} },
    TextEncoder: TextEncoder, TextDecoder: TextDecoder
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(ls, sandbox, { filename: 'local-server.js' });
  return sandbox;
}
const S = loadServer();
const T = S.LocalGameServer._test;
report('C1 PVP 兑换码 qwert 发放蛇刃Him',
  !!(T && T.REDEEM_CODES && T.REDEEM_CODES.qwert &&
    T.REDEEM_CODES.qwert.character === 'snake_him' && T.REDEEM_CODES.qwert.reward === 0));
report('C2 PVE 兑换码 qwert 发放蛇刃Him',
  /'qwert': \{ char: 'snake_him'/.test(pveSrc) &&
  /if \(def\.char\)/.test(pveSrc) &&
  /gotChar = grantChar\(cd, charBaseStar\(cd\)\)/.test(pveSrc));

/* ================= PVE 死亡形态切换（功能断言） ================= */
function makeSnake(form) {
  const d = JSON.parse(JSON.stringify(T.CHARACTER_DEFINITIONS.snake_him));
  const F = T.SNAKE_HIM_FORMS[form];
  return {
    id: 'sh', name: '蛇刃Him', team: 0, alive: true,
    characterId: 'snake_him', character: d,
    snakeForm: form, snakeEnergy: 0, snakeImmuneNext: false,
    hp: F.hp, maxHp: F.hp, attack: F.attack, armor: F.armor,
    attackRange: F.range, moveRange: F.move,
    shield: 0, effects: [], skillCooldowns: {},
    position: { x: 2, y: 2 }, damageDealt: 0
  };
}
function makeEnemy(id, x, y) {
  return { id: id, name: '怪', team: 1, alive: true, hp: 100, maxHp: 100,
    attack: 5, armor: 0, shield: 0, effects: [], position: { x: x, y: y } };
}
report('P1 PVE 黑刃被击败：切换为蛇刃-解放且不死',
  (function () {
    const p = makeSnake('black');
    const e = makeEnemy('e1', 2, 3);
    const st = { mode: 'pve', players: [p, e], summons: [], log: [] };
    const r = T.applyDamage(p, 999, st, e, { noEcho: true });
    return p.snakeForm === 'liberated' && p.alive === true && p.hp === 40 &&
      p.maxHp === 40 && p.attack === 12 && p.armor === 3 && r.hpDamage === 0 &&
      r.snakeTransform === 'liberated';
  })());
report('P2 PVE 解放被击败：20伤爆发后切换曜魂',
  (function () {
    const p = makeSnake('liberated');
    const e = makeEnemy('e2', 2, 3);
    const st = { mode: 'pve', players: [p, e], summons: [], log: [] };
    const r = T.applyDamage(p, 999, st, e, { noEcho: true });
    return p.snakeForm === 'yohun' && p.alive === true && p.hp === 20 &&
      p.maxHp === 20 && p.attack === 7 && p.armor === 2 && p.moveRange === 3 &&
      e.hp === 80 && r.snakeTransform === 'yohun';
  })());
report('P3 死亡形态切换不再引用未定义 room',
  /const shDmgRoom = opts\.room \|\| findPlayerRoom\(target\.id\)/.test(ls) &&
  /snakeHimTransform\(shDmgRoom, state, target/.test(ls) &&
  !/snakeHimTransform\(room, state, target/.test(ls));

/* ================= PVE 6★武器：蛇刃 ================= */
const snakeWeaponDef = (pveSrc.match(/w6_snake_blade: \{[\s\S]*?passive: \{ id: 'snake_bite'[\s\S]*?\} \}/) || [])[0] || '';
report('W1 PVE 武器蛇刃定义为6★攻+14、距离+2、撕咬词条',
  /w6_snake_blade: \{ id: 'w6_snake_blade', name: '蛇刃', star: 6/.test(snakeWeaponDef) &&
  /stats: \{ atk: 14, atkRange: 2 \}/.test(snakeWeaponDef) &&
  /passive: \{ id: 'snake_bite', name: '撕咬'/.test(snakeWeaponDef) &&
  /'w6_obsidian_shield', 'w6_snake_blade'/.test(pveSrc));
report('W2 武器面板加成进入战斗模板', (function () {
  const base = T.buildPveAllyCharacter({ id: 'steve', star: 6 });
  const eq = T.buildPveAllyCharacter({ id: 'steve', star: 6, wpn: {
    defId: 'w6_snake_blade', passive: 'snake_bite',
    stats: { atk: 14, atkRange: 2 }, suitMatch: false
  } });
  return eq.attack === base.attack + 14 && eq.attackRange === base.attackRange + 2 &&
    eq.wpnPassive === 'snake_bite' && eq.wpnDefId === 'w6_snake_blade';
})());
report('W3 撕咬：5次10%普攻伤害并逐次削甲',
  /wpnPassive === 'snake_bite'/.test(ls) &&
  /\(player\.attack \|\| 0\) \* 0\.10/.test(ls) &&
  /for \(let bi = 0; bi < 5; bi\+\+\)/.test(ls) &&
  /target\.armor = Math\.max\(0, \(target\.armor \|\| 0\) - 1\)/.test(ls) &&
  /event: 'wpn_snake_bite'/.test(ls));
report('W4 撕咬前端演出注册',
  /case 'wpn_snake_bite':/.test(gj) && /🐍-' \+ \(h\.damage \|\| 0\)/.test(gj) &&
  /🟩护甲-' \+ hits\.length/.test(gj));

console.log('\n结果：' + pass + '/' + (pass + fail) + ' 通过');
process.exit(fail ? 1 : 0);
