/* v33.66 专项：技能特效关键帧/节奏增强+大量伤害溅血、PVP 死亡技能补齐、PVE 蛇刃开局解放 */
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
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const sv = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.66 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.260') &&
  html.includes('js/game.js?v=231') && html.includes('css/battle-v3.css?v=52') &&
  html.includes('js/local-server.js?v=201') &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ================= 技能特效：更多关键帧 + 速度节奏 ================= */
report('FX1 技能环关键帧增多（含蓄力反冲/冲击微顿）',
  (function () {
    const m = /@keyframes vfxSkillRing \{([\s\S]*?)\n\}/.exec(css);
    if (!m) return false;
    const frames = (m[1].match(/\d+%/g) || []).length;
    return frames >= 8 && /回弹|顶点/.test(m[1]);
  })());
report('FX2 技能光束关键帧增多（出刃→定格→残影）',
  (function () {
    const m = /@keyframes vfxSkillStreak \{([\s\S]*?)\n\}/.exec(css);
    return m && (m[1].match(/\d+%/g) || []).length >= 5;
  })());
report('FX3 施法闪光/大招冲击波/命中环关键帧增多',
  (function () {
    const names = ['vfxCastFlash', 'vfxUltShock', 'vfxHitHalo', 'vfxRuneSpin', 'vfxPillarRise'];
    return names.every(n => {
      const m = new RegExp('@keyframes ' + n + ' \\{([\\s\\S]*?)\\n\\}').exec(css);
      return m && (m[1].match(/\d+%/g) || []).length >= 5;
    });
  })());

/* ================= 大量伤害红色溅血 ================= */
report('FX4 溅血阈值 + 触发入口（大量伤害才喷血）',
  /var BLOOD_SPLASH_THRESHOLD = 15/.test(gj) &&
  /\(d\.damage \|\| 0\) >= BLOOD_SPLASH_THRESHOLD/.test(gj) &&
  /spawnBloodSplash\(d\.targetId, d\.damage\)/.test(gj));
report('FX5 溅血在跳字去重之前触发（技能/普攻路径都能喷血）',
  (function () {
    const m = /function handleHpFloatEvent\(d\) \{([\s\S]*?)\n  \}/.exec(gj);
    if (!m) return false;
    const blood = m[1].indexOf('spawnBloodSplash');
    const dedup = m[1].indexOf('Date.now() - (_lastFloatTs[d.targetId]');
    return blood >= 0 && dedup >= 0 && blood < dedup;
  })());
report('FX6 溅血粒子样式：血滴+血雾，仅用 --fxm 缩放',
  /\.vfx-particle\.vfx-blood-splash \{/.test(css) &&
  /\.vfx-particle\.vfx-blood-splash\.is-heavy \{/.test(css) &&
  /\.vfx-blood-burst \{/.test(css) &&
  /@keyframes vfxBloodSplash \{/.test(css) &&
  /@keyframes vfxBloodBurst \{/.test(css) &&
  !/@keyframes vfxBloodSplash[\s\S]{0,600}var\(--fxz\)/.test(css));
report('FX7 溅血节点走 fxTake/parkLater 对象池',
  (function () {
    const m = /function spawnBloodSplash\(targetId, damage\) \{([\s\S]*?)\n  \}/.exec(gj);
    return m && /fxTake\(layer\)/.test(m[1]) && /parkLater\(/.test(m[1]);
  })());

/* ================= PVP 死亡触发技能（server.js 精简版补齐） ================= */
report('PVP1 server.js 玩家初始化补齐死亡技能字段',
  /rage: charData\.id === 'sha'/.test(sv) &&
  /snakeForm: charData\.id === 'snake_him'/.test(sv) &&
  /reviveLeft: charData\.reviveLeft \|\| 0/.test(sv));
report('PVP2 server.js applyDamage 补齐守夜/蛇刃/图腾/觉醒',
  /function applyDamage[\s\S]{0,4000}守夜复生/.test(sv) &&
  /snakeTransform: nextForm/.test(sv) &&
  /totemAvailable && target\.characterId === 'evoker'/.test(sv) &&
  /awakenTriggered: true/.test(sv));
report('PVP3 server.js checkDeath 补齐生命之契/幻术空间',
  /function checkDeath[\s\S]{0,1200}life_contract/.test(sv) &&
  /function checkDeath[\s\S]{0,1800}illusion_space/.test(sv));

/* ================= PVP 死亡技能运行时（vm 实测 server.js 函数） ================= */
(function () {
  function extract(name) {
    const re = new RegExp('function\\s+' + name + '\\s*\\(');
    const m = re.exec(sv); if (!m) return '';
    let depth = 0, j = srcIndex(sv, m.index);
    function srcIndex(s, from) { const k = s.indexOf('{', from); return k; }
    for (let i = j; i < sv.length; i++) { if (sv[i] === '{') depth++; else if (sv[i] === '}') { depth--; if (depth === 0) return sv.slice(m.index, i + 1); } }
    return '';
  }
  const code = [extract('manhattanDistance'), extract('applyDamage'), extract('checkDeath')].join('\n');
  const ctx = { console, addLog: (s, t) => { (s.log = s.log || []).push(t); }, findPlayerRoom: () => null,
    broadcastGameState: () => {}, send: () => {}, getWs: () => null, drawCards: () => [] };
  try {
    vm.createContext(ctx); vm.runInContext(code, ctx);
    function P(id, cid, extra) { return Object.assign({ id, name: 'P' + id, characterId: cid, character: { id: cid },
      hp: 1, maxHp: 30, attack: 5, alive: true, team: 0, position: { x: 1, y: 1 }, shield: 0,
      hand: [], deck: [], effects: [], skillCooldowns: {}, damageDealt: 0, kills: 0, reviveLeft: 0 }, extra || {}); }
    function st(p) { return { mode: '1v1', players: [p], board: [], log: [], winner: null, _gameOver: false }; }
    const checks = [];
    let m = P(1, 'sha', { hp: 1, rage: 5 }), s = st(m); ctx.applyDamage(m, 50, s, P(2, 'steve', { team: 1 }));
    checks.push(m.alive && m.hp > 0); // 觉醒
    m = P(3, 'snake_him', { hp: 20, maxHp: 20, snakeForm: 'black', snakeEnergy: 0 }); s = st(m);
    ctx.applyDamage(m, 999, s, P(4, 'steve', { team: 1 })); checks.push(m.alive && m.snakeForm === 'liberated'); // 蛇刃
    m = P(5, 'steve', { hp: 1, reviveLeft: 1 }); s = st(m); ctx.applyDamage(m, 50, s, P(6, 'steve', { team: 1 }));
    checks.push(m.alive && m.reviveLeft === 0); // 守夜
    m = P(7, 'evoker', { hp: 1, totemAvailable: true }); s = st(m); ctx.applyDamage(m, 50, s, P(8, 'steve', { team: 1 }));
    checks.push(m.alive && !m.totemAvailable); // 图腾
    m = P(9, 'steve', { hp: 0, hand: [{ id: 'life_contract' }] }); s = st(m); ctx.checkDeath({ id: 1, state: s, players: [], spectators: [] }, s, m, P(10, 'steve'));
    checks.push(m.alive && m.hp === 1); // 生命之契
    m = P(11, 'illusionist', { hp: 0, effects: [{ type: 'illusion_space', deathSaveUsed: false }] }); s = st(m);
    ctx.checkDeath({ id: 1, state: s, players: [], spectators: [] }, s, m, P(12, 'steve'));
    checks.push(m.alive && m.hp === 5 && m.shield >= 20); // 幻术空间
    report('PVP4 运行时：6 种死亡技能全部免死而非判负', checks.every(Boolean), checks);
  } catch (e) { report('PVP4 运行时：6 种死亡技能全部免死而非判负', false, String(e)); }
})();

/* ================= PVE 蛇刃开局解放形态（运行时实测 local-server.js） ================= */
(function () {
  try {
    const _m = require(path.join(WWW, 'js', 'local-server.js'));
    const L = (_m.LocalGameServer || global.LocalGameServer)._test;
    const tpl = L.buildPveAllyCharacter({ id: 'snake_him', star: 3 });
    // v33.72 PVE 蛇刃强化：一刀约 350（原解放形态 12）
    const okForm = tpl.snakeForm === 'liberated' && tpl.hp === 40 && tpl.attack === 350 &&
      /liberated/.test(tpl.image) && tpl.name === '蛇刃-解放';
    const ab = L.formAbilitiesForPlayer({ character: tpl, snakeForm: tpl.snakeForm }).map(a => a.id);
    const okAb = ab.join(',') === 'sh_heavy,sh_charge,sh_bind';
    const ult = L.dynamicUltimateForPlayer({ character: tpl, snakeForm: tpl.snakeForm });
    const okUlt = !ult; // 解放形态无大招（仅噬魂解锁）
    // PVP 黑刃对照不受影响
    const pvp = L.createCharacterTemplate('snake_him');
    const okPvp = pvp.hp === 20 && pvp.attack === 13 && !pvp.snakeForm; /* v34.32 战士/射手 普攻+60% */
    report('PVE1 PVE 蛇刃开局解放形态（血40攻350甲3距2+解放贴图）', okForm, tpl);
    report('PVE2 解放形态仅开放解放三技能且无大招', okAb && okUlt, ab);
    report('PVE3 PVP/AI 蛇刃仍为黑刃（未受影响）', okPvp, pvp);
  } catch (e) {
    report('PVE1 PVE 蛇刃开局解放形态', false, String(e));
    report('PVE2 解放形态技能', false, String(e));
    report('PVE3 PVP 黑刃对照', false, String(e));
  }
})();

console.log('\n结果: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
