/* v33.64 专项：史蒂夫【战神之刃】 / 角色语音 / 四首 BGM */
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
const au = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.66 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.255') &&
  html.includes('css/battle-v3.css?v=50') && html.includes('js/audio.js?v=33') &&
  html.includes('js/local-server.js?v=199') && html.includes('js/game.js?v=227') &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-2])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle) &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html));

/* ================= 战神之刃静态 ================= */
report('S1 使用两次后解锁：计数 + 动态改名',
  /steveUltUseCount: 0/.test(ls) &&
  /function steveUltAwakened\(gp\)[\s\S]{0,200}\(gp\.steveUltUseCount \|\| 0\) >= 2/.test(ls) &&
  /name: '战神之刃'/.test(ls) &&
  /characterUltimate: dynamicUltimateForPlayer\(gp\)/.test(ls));
report('S2 横扫 3 格 + 无视护盾护甲 + 随机击晕',
  /const warGod = steveUltAwakened\(player\)/.test(ls) &&
  /const swordRange = warGod \? 3 :/.test(ls) &&
  /ignoreArmor: true, ignoreShield: true, ignoreDamageReduction: true/.test(ls) &&
  /if \(target\.shield > 0 && !opts\.ignoreShield\)/.test(ls) &&
  /stunCandidates\[Math\.floor\(Math\.random\(\) \* stunCandidates\.length\)\]/.test(ls) &&
  /type: 'stun', duration: 2, source: 'war_god_blade'/.test(ls));
report('S3 召唤物也纳入横扫 + 轻量事件广播',
  ls.includes('applySummonDamage(room, state, sm, swordDmg, player, { ignoreArmor: true') &&
  ls.includes("event: 'war_god_blade'") && ls.includes('stunnedId: stunnedId'));
report('S4 前端蓝色横扫 / 金色粒子：对象池 + 屏幕空间 + --fxm',
  gj.includes('function playSteveWarGodFx(d)') && gj.includes("d.event !== 'war_god_blade'") &&
  /var caster = pieceCenterInLayer\(d\.ownerId\)/.test(gj) &&
  /var sweep = fxTake\(layer\)/.test(gj) && /parkLater\(sweep, 1000\)/.test(gj) &&
  gj.includes('wg-stun-mote') &&
  ['wg-blade-sweep', 'wg-blade-core', 'wg-blade-hit', 'wg-stun-mote', 'wg-stun-star'].every(c => css.includes('.' + c + ' {')) &&
  ['wgSweep', 'wgCore', 'wgHit', 'wgMote', 'wgStar'].every(k => css.includes('@keyframes ' + k)) &&
  !/calc\([^)]*--fxz[^)]*--fxm/.test(css) && !/calc\([^)]*--fxm[^)]*--fxz/.test(css));

/* ================= 角色语音静态 ================= */
report('V1 语音库覆盖可配音角色，排除 TV/香蕉猫/sans/chara',
  (function () {
    var block = (au.match(/const VOICE_LIB = \{([\s\S]*?)\n  \};/) || [])[1] || '';
    var ids = [...block.matchAll(/^    ([a-z_0-9]+):/gm)].map(m => m[1]);
    return ids.length >= 28 && ['tv_yi', 'banana_cat', 'sans', 'chara'].every(id => !ids.includes(id)) &&
      ['lidie2', 'lidie4', 'drowned_king', 'steve', 'mustard', 'puffer_joe'].every(id => ids.includes(id));
  })());
report('V2 语音文件全部存在（AI 合成 + 视频原声）',
  (function () {
    var block = (au.match(/const VOICE_LIB = \{([\s\S]*?)\n  \};/) || [])[1] || '';
    var paths = [...block.matchAll(/'voice\/([a-z_0-9]+\.mp3)'/g)].map(m => m[1]);
    var missing = paths.filter(f => !fs.existsSync(path.join(WWW, 'voice', f)));
    report('V2a 语音文件数 ' + paths.length, paths.length >= 57 && missing.length === 0, missing);
    return missing.length === 0;
  })());
report('V3 蝶二/蝶四/溺尸王使用视频原声（脚本截取）',
  (function () {
    var src = fs.readFileSync(path.join(__dirname, 'build_voice_assets.py'), 'utf8');
    return ["('lidie2', 's1'", "('lidie2', 's2'", "('lidie4', 'ult'", "('lidie4', 's1'", "('drowned_king', 'idle'"].every(s => src.includes(s));
  })());
report('V4 playVoice 接入技能事件 + 溺尸王回合 10% 触发（v33.64 降频）',
  /function voiceKindForSkill\(charId, skillId\)/.test(gj) &&
  /function playCharacterVoice\(caster, skillId\)/.test(gj) &&
  /playCharacterVoice\(caster, skillId\)/.test(gj) &&
  /characterId === 'drowned_king'/.test(gj) && /Math\.random\(\) < 0\.1/.test(gj) &&
  au.includes('playVoice, stopVoice'));

/* ================= BGM 静态 ================= */
report('M1 四首李蝶大聪明原创曲目加入 BGM 库',
  ['the_end', 'shenjiao', 'fen', 'blood_cross'].every(function (k) {
    return new RegExp(k + "\\s*:\\s*'music/bgm_" + k.replace(/_/g, '_') + "\\.mp3'").test(au);
  }) &&
  ['bgm_the_end.mp3', 'bgm_shenjiao.mp3', 'bgm_fen.mp3', 'bgm_blood_cross.mp3']
    .every(f => fs.existsSync(path.join(WWW, 'music', f)) && fs.statSync(path.join(WWW, 'music', f)).size > 100000));
report('M2 曲库循环切换入口 + 场景覆盖',
  gj.includes('window.cycleBgmTrack') && gj.includes("localStorage.setItem('mc_bgm_override'") &&
  html.includes('cycleBgmTrack()') && html.includes('id="settings-track-name"') &&
  /var ov = bgmOverride\(\)/.test(gj) && gj.includes('AudioSystem.playBgm(ov'));

/* ================= 动态：战斗逻辑 ================= */
global.localStorage = { getItem: () => null, setItem: () => {}, remove: () => {} };
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(ls);
const T = global.LocalGameServer._test;
const origRandom = Math.random;
Math.random = () => 0;

function mkPlayer(id, team, x, y) {
  return {
    id: id, name: id, characterId: 'steve', character: T.createCharacterTemplate('steve'),
    alive: true, hp: 100, maxHp: 100, shield: 20, armor: 10, attack: 3, team: team,
    skillCooldowns: {}, skillFlags: {}, effects: [], position: { x: x, y: y },
    damageDealt: 0, isAI: false, level: 1, hand: [], deck: [], discardPile: [], gold: 0,
    steveUltUseCount: 0, ws: { readyState: 0, send: function () {} },
    __noSkillCrit: true // v34.04 关闭技能暴击，保持精确伤害断言
  };
}
function mkRoom() {
  const board = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ id: 'plain', passable: true, effect: null })));
  const me = mkPlayer('me', 0, 1, 1);
  const f1 = mkPlayer('f1', 1, 3, 1);
  const f2 = mkPlayer('f2', 1, 4, 1);
  const far = mkPlayer('far', 1, 5, 1);
  const summon = { id: 'sm1', ownerId: 'f1', team: 1, type: 'test', hp: 50, maxHp: 50, armor: 10, position: { x: 1, y: 3 } };
  const st = { started: true, mode: 'pvp', board: board, players: [me, f1, f2, far], summons: [summon], log: [],
    turn: 1, turnProgress: 4, currentPlayerIndex: 0, currentPlayerId: me.id,
    actionUsed: {}, pendingSansMiss: null, groundTraps: {}, dayNight: null };
  const room = { id: 'r_test', mode: 'pvp', players: st.players, state: st };
  return { room: room, me: me, f1: f1, f2: f2, far: far, summon: summon, st: st };
}

function cast(ctx) { ctx.me.skillCooldowns = {}; T.handleUseSkill(ctx.room, ctx.me, { skillId: 'netherite_sword' }); }

{
  const ctx = mkRoom();
  cast(ctx); cast(ctx);
  report('D1 正常大招释放两次后计数并改名',
    ctx.me.steveUltUseCount === 2 && T.steveUltAwakened(ctx.me) &&
    T.dynamicUltimateForPlayer(ctx.me).name === '战神之刃',
    { count: ctx.me.steveUltUseCount, name: T.dynamicUltimateForPlayer(ctx.me).name });
}
{
  const ctx = mkRoom();
  cast(ctx); cast(ctx);
  // 重置血/盾/甲与控制，专测第三次强化形态
  [ctx.f1, ctx.f2, ctx.far].forEach(function (p) { p.hp = 100; p.shield = 20; p.armor = 10; p.effects = []; });
  ctx.summon.hp = 50; ctx.summon.armor = 10;
  cast(ctx);
  report('D2 战神之刃横扫 3 格：无视护盾护甲，4 格外不受伤',
    ctx.f1.hp === 91 && ctx.f2.hp === 91 && ctx.far.hp === 100 &&
    ctx.f1.shield === 20 && ctx.f2.shield === 20 && ctx.f1.armor === 10,
    { f1: ctx.f1.hp, f2: ctx.f2.hp, far: ctx.far.hp, shield: ctx.f1.shield });
  report('D3 召唤物同样被横扫（9 点真实伤害）', ctx.summon.hp === 41, { hp: ctx.summon.hp });
  report('D4 随机击晕一个存活目标（stun 持续 2 小回合）',
    [ctx.f1, ctx.f2].some(function (p) { return p.effects.some(function (e) { return e.type === 'stun' && e.duration === 2 && e.source === 'war_god_blade'; }); }) &&
    !ctx.far.effects.some(function (e) { return e.type === 'stun'; }),
    { f1: ctx.f1.effects, f2: ctx.f2.effects });
  report('D5 觉醒后保持战神之刃名称', T.dynamicUltimateForPlayer(ctx.me).name === '战神之刃');
}

Math.random = origRandom;
console.log('v33.64 专项: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
