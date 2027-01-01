/* v33.63 专项：蛇刃Him 四形态 / 精致特效 / 语音混音优化 */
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
const au = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.66 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.259') &&
  html.includes('css/battle-v3.css?v=51') && html.includes('js/audio.js?v=33') &&
  html.includes('js/local-server.js?v=201') && html.includes('js/game.js?v=230') &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle) &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html));

/* ================= 角色定义 ================= */
const defBlock = (ls.match(/'snake_him': \{ id: 'snake_him'[\s\S]*?\n  \};/) || [])[0] || '';
report('D1 蛇刃Him 角色定义存在且初始数值正确（战士/射手 攻8甲2血20距1）',
  /'snake_him': \{ id: 'snake_him'/.test(ls) &&
  /hp: 20, maxHp: 20, attack: 8, chargedAttack: 11, attackRange: 1, moveRange: 2, armor: 2/.test(defBlock));
report('D2 八个形态技能 + 大招定义齐全',
  ['sh_dash','sh_sweep','sh_heavy','sh_charge','sh_bind','sh_extend','sh_coil','sh_hook'].every(id => defBlock.includes("id: '" + id + "'")) &&
  /ultimate: \{ id: 'sh_storm', name: '蛇刃风暴', cd: 6/.test(defBlock));
report('D3 四张形态贴图存在且非空',
  ['snake_him_black.jpg','snake_him_liberated.jpg','snake_him_devoured.jpg','snake_him_yohun.jpg'].every(f => {
    const p = path.join(WWW, 'images', f);
    return fs.existsSync(p) && fs.statSync(p).size > 5000;
  }));
report('D4 商店与 AI 池已注册',
  /\{ id: 'snake_him', name: '蛇刃Him'/.test(ls) &&
  /'puffer_joe', 'mustard', 'snake_him', 'ssr'(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(ls));

/* ================= 形态逻辑（vm 功能断言） ================= */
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
let T = null;
try { T = loadServer().LocalGameServer._test; } catch (e) { T = null; }
report('F0 服务端逻辑可加载并暴露蛇刃测试钩子',
  !!(T && T.SNAKE_HIM_FORMS && T.SNAKE_HIM_FORM_ABILITIES && T.snakeHimTransform));

if (T) {
  const F = T.SNAKE_HIM_FORMS;
  report('F1 四形态数值严格匹配设定',
    F.black.attack === 8 && F.black.armor === 2 && F.black.hp === 20 && F.black.range === 1 &&
    F.liberated.attack === 12 && F.liberated.armor === 3 && F.liberated.hp === 40 && F.liberated.range === 2 &&
    F.devoured.attack === 8 && F.devoured.armor === 4 && F.devoured.hp === 60 && F.devoured.range === 5 &&
    F.yohun.attack === 7 && F.yohun.armor === 2 && F.yohun.hp === 20 && F.yohun.range === 2 && F.yohun.move === 3,
    F);
  function gp(form) {
    const d = T.CHARACTER_DEFINITIONS.snake_him;
    return { characterId: 'snake_him', character: JSON.parse(JSON.stringify(d)), snakeForm: form,
      hp: F[form].hp, maxHp: F[form].hp, attack: F[form].attack, armor: F[form].armor };
  }
  report('F2 每形态只允许对应技能（黑刃无三技能/大招，曜魂无技能）', (function () {
    const ids = f => T.formAbilitiesForPlayer(gp(f)).map(a => a.id).join(',');
    return ids('black') === 'sh_dash,sh_sweep' &&
      ids('liberated') === 'sh_heavy,sh_charge,sh_bind' &&
      ids('devoured') === 'sh_extend,sh_coil,sh_hook' &&
      ids('yohun') === '';
  })());
  report('F3 大招仅噬魂形态可见', (function () {
    return !T.dynamicUltimateForPlayer(gp('black')) &&
      !T.dynamicUltimateForPlayer(gp('liberated')) &&
      !T.dynamicUltimateForPlayer(gp('yohun')) &&
      !!T.dynamicUltimateForPlayer(gp('devoured'));
  })());
  report('F4 形态切换同步贴图/数值', (function () {
    const p = gp('black');
    T.snakeHimTransform(null, null, p, 'devoured', '测试');
    return p.snakeForm === 'devoured' && p.hp === 60 && p.maxHp === 60 && p.attack === 8 &&
      p.armor === 4 && p.attackRange === 5 && T.resolveCharacterImage(p) === 'images/snake_him_devoured.jpg';
  })());
}

/* ================= 技能结算静态断言 ================= */
report('S1 冲刺/横扫/重劈/蓄力/缠绕结算存在',
  /case 'sh_dash':/.test(ls) && /case 'sh_sweep':/.test(ls) &&
  /case 'sh_heavy':/.test(ls) && /case 'sh_charge':/.test(ls) && /case 'sh_bind':/.test(ls));
report('S2 蓄力5层进化为噬魂形态',
  /player\.snakeEnergy \>= 5/.test(ls) &&
  /snakeHimTransform\(room, state, player, 'devoured'/.test(ls));
report('S3 伸展10次1伤且每次-1甲',
  /for \(let i = 0; i < 10; i\+\+\)/.test(ls) &&
  /t\.armor = Math\.max\(0, \(t\.armor \|\| 0\) - 1\)/.test(ls) &&
  /applyDamage\(t, 1, state, player, \{ noLevelAmp: true, noPotionAmp: true/.test(ls));
report('S4 盘旋免疫下次伤害 + 击晕1格敌人',
  /player\.snakeImmuneNext = true/.test(ls) &&
  /type: 'stun', duration: 1, source: 'snake_coil'/.test(ls) &&
  /if \(damage > 0 && target && target\.snakeImmuneNext\)/.test(ls));
report('S5 突钩4格内全体拉近 + 10伤',
  /case 'sh_hook':/.test(ls) && /applyDamage\(t, 10, state, player\)/.test(ls) &&
  /event: 'player_move', playerId: t\.id, from: shFrom, to: \{ \.\.\.land \}, pulled: true/.test(ls));
report('S6 蛇刃风暴20次2伤、每次-2甲、5%易伤',
  /for \(let i = 0; i < 20; i\+\+\)/.test(ls) &&
  /t\.armor = Math\.max\(0, \(t\.armor \|\| 0\) - 2\)/.test(ls) &&
  /ampPct: 0\.05, duration: 2, source: 'snake_storm'/.test(ls));
report('S7 缠绕每回合13盾 + 25%免伤（3回合仅自己递减）',
  /shieldByLevel\(player, 13\)/.test(ls) &&
  /type: 'snake_bind', duration: 3, firstTurnLock: true/.test(ls) &&
  /Math\.round\(hpDamage \* 0\.75\)/.test(ls) &&
  /event: 'snake_him_bind_tick'/.test(ls));
report('S8 被击败：黑刃→解放；解放/噬魂→20伤爆发→曜魂',
  /snakeHimTransform\(shDmgRoom, state, target, shBurst \? 'yohun' : 'liberated'/.test(ls) &&
  /applyDamage\(q, 20, state, target, \{ noEcho: true, noMissPrompt: true, room: shRoom \}\)/.test(ls) &&
  /event: 'snake_him_burst'/.test(ls));
report('S9 AI 决策与射程表已覆盖新技能',
  ["'sh_dash': 3", "'sh_storm': 3"].every(x => ls.includes(x)) &&
  /case 'sh_storm':/.test(ls) && /case 'sh_charge':/.test(ls));

/* ================= 前端表现 ================= */
report('U1 角色主题/符号/技能图标名称注册',
  /snake_him:\s*\{ main:'#d58bff'/.test(gj) && /snake:'🐍'/.test(gj) &&
  /'sh_dash': '💨'/.test(gj) && /'sh_storm': '🌪️'/.test(gj) &&
  /'sh_storm': '蛇刃风暴'/.test(gj));
report('U2 目标选择白名单补齐（重劈单体 / 冲刺选点）',
  /'mustard_arm', 'sh_heavy'\]/.test(gj) &&
  /skillId === 'sh_dash'/.test(gj) &&
  /skillId === 'sh_heavy'/.test(gj));
report('U3 蛇刃链/风暴特效由 fx_event 驱动并接入派发',
  /function playSnakeHimFx\(d\)/.test(gj) &&
  /playSnakeHimFx\(msg\.data\)/.test(gj) &&
  /event: 'snake_him_storm'/.test(ls) && /event: 'snake_him_extend'/.test(ls));
report('U4 CSS 特效类齐全，缩放仅用 --fxm（不乘 --fxz）', (function () {
  const need = ['sh-blade-seg','sh-spark','sh-transform-ring','sh-burst-ring','sh-charge-ring',
    'sh-bind-ring','sh-sweep-arc','sh-storm-ring','sh-storm-blade','sh-hit-core'];
  const block = (css.match(/\/\* ============ v33\.61[\s\S]*?\/\* 减少特效偏好/) || [])[0] || '';
  return need.every(c => block.includes('.' + c)) && !/--fxz/.test(block) &&
    /scale\(calc\(1 \* var\(--fxm\)\)\)/.test(block);
})());
report('U5 形态/能量/免疫状态条常显',
  /p\.snakeForm/.test(gj) && /能量.*p\.snakeEnergy/.test(gj) && /p\.snakeImmuneNext/.test(gj));

/* ================= 语音混音 ================= */
report('A1 语音音量提高 + 技能音效闪避',
  /opts\.volume === undefined \? 1\.45 : opts\.volume/.test(au) &&
  /const SFX_DUCK_LEVEL = 0\.34/.test(au) &&
  /duckSfxForVoice\(buf\.duration/.test(au) &&
  /gain\.connect\(sfxGain \|\| masterGain\)/.test(au));
report('A2 提前打断语音会恢复音效音量',
  /function stopVoice\(\)[\s\S]{0,500}linearRampToValueAtTime\(1, t \+ 0\.12\)/.test(au));

console.log('\n' + pass + '/' + (pass + fail) + ' passed');
process.exit(fail ? 1 : 0);
