/* v33.74 专项：鼻涕弹吃普攻/技能增益并触发天堂陨落法球；地狱模式每回合回血 + BOSS 专属技能 */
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
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 版本 ============ */
report('VER v33.74 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.260') &&
  html.includes('js/local-server.js?v=201') && html.includes('js/game.js?v=231') &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ============ 静态：鼻涕弹增益与法球 ============ */
const snotCase = (ls.match(/case 'snot_bullet': \{[\s\S]*?\n    \}/) || [''])[0];
report('S1 鼻涕弹不再屏蔽技能伤害倍率',
  !!snotCase && !/player\.__skillDamageActive\s*=\s*false/.test(snotCase) &&
  /const r = charaHit\(room, state, player, t, 9, \{ element: sbElement, skillId: 'snot_bullet', room: room \}\)/.test(snotCase));
report('S2 天堂陨落法球由鼻涕弹触发',
  /player\.character\.wpnPassive === 'arrow_rain'/.test(snotCase) &&
  snotCase.includes("source: 'snot_bullet'") &&
  /event: 'wpn_arrow_rain'/.test(snotCase));
report('S3 法球箭雨只命中敌人且走统一伤害/死亡链路',
  /rainSplash\.forEach/.test(snotCase) && /checkDeath\(room, state, q, player\)/.test(snotCase) &&
  /Math\.round\(10 \+ \(player\.attack \|\| 0\) \* 0\.5\)/.test(snotCase));

/* ============ 静态：地狱模式 ============ */
report('H1 地狱专属 BOSS 技能池定义',
  ls.includes('const PVE_HELL_BOSS_SKILLS = [') &&
  ["hell_blood_moon", "hell_abyss_grasp", "hell_soul_harvest", "hell_iron_decree"].every(id => ls.includes("id: '" + id + "'")));
report('H2 仅地狱房间合并专属技能',
  /function pveBossSkillsOf\(room, def\)[\s\S]*?room\.pve\.difficulty === 'hell'[\s\S]*?base\.concat\(PVE_HELL_BOSS_SKILLS\)/.test(ls) &&
  /const skills = pveBossSkillsOf\(room, def\);/.test(ls));
report('H3 怪物每回合回血只在地狱生效且大回合去重',
  /room\.pve && room\.pve\.difficulty === 'hell' && aiPlayer\.team === 1/.test(ls) &&
  ls.includes('_pveHellRegenRound') && ls.includes("source: 'pve_hell_regen'") &&
  /def\.boss \? 0\.02 : 0\.05/.test(ls));

/* ============ 运行时（vm） ============ */
function loadServer() {
  const sandbox = {
    console: console, setTimeout: setTimeout, clearTimeout: clearTimeout,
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
report('F0 服务端可加载且新测试钩子齐全',
  !!(T && T.PVE_HELL_BOSS_SKILLS && T.pveBossSkillsOf && T.pveMobTurnHook && T.PVE_MONSTER_DEFS));

if (T) {
  const hellSkills = T.PVE_HELL_BOSS_SKILLS;
  report('F1 四个地狱技能各有专属机制且复用前端已有特效',
    hellSkills.length === 4 &&
    hellSkills.every(s => s.id && s.name && s.icon && s.cd >= 2 && s.mechanic && s.mechanic.type &&
      ['vortex', 'drain', 'launch', 'shield', 'chain'].indexOf(s.vfx) >= 0),
    hellSkills.map(s => s.id + '/' + s.vfx));

  const def = { boss: true, bossSkills: [{ id: 'normal_skill', name: '普通技能', cd: 3 }] };
  const normalSkills = T.pveBossSkillsOf({ pve: { difficulty: 'normal' } }, def).map(s => s.id);
  const hardSkills = T.pveBossSkillsOf({ pve: { difficulty: 'hard' } }, def).map(s => s.id);
  const hellSkillsOf = T.pveBossSkillsOf({ pve: { difficulty: 'hell' } }, def).map(s => s.id);
  report('F2 普通/困难无地狱技能，地狱额外获得四技能',
    normalSkills.join(',') === 'normal_skill' && hardSkills.join(',') === 'normal_skill' &&
    hellSkillsOf.length === 5 && hellSkillsOf[0] === 'normal_skill' &&
    hellSkillsOf.slice(1).join(',') === 'hell_blood_moon,hell_abyss_grasp,hell_soul_harvest,hell_iron_decree',
    { normalSkills, hardSkills, hellSkillsOf });

  function mkRoom(diff) {
    return { id: 4242, pve: { difficulty: diff, mobScale: { skillMul: 1 } },
      state: { mode: 'pve', turn: 7, players: [], started: true, log: [],
        board: Array.from({ length: 8 }, function () { return Array(8).fill({ type: 'plain' }); }) } };
  }
  function mkMob(kind, hp) {
    const def = T.PVE_MONSTER_DEFS[kind];
    return { id: 7100 + Math.floor(Math.random() * 1000), characterId: def.id, team: 1,
      alive: true, hp: hp, maxHp: 100, position: { x: 2, y: 2 }, effects: [], _pveSkillCd: {} };
  }

  report('F3 地狱小怪每回合回血5%，同回合重入不重复回血', (function () {
    const room = mkRoom('hell');
    const mob = mkMob('zombie', 50);
    T.pveMobTurnHook(room, mob);
    const after = mob.hp;
    T.pveMobTurnHook(room, mob);
    return after === 55 && mob.hp === 55 && mob.pveHellRegen === 5;
  })());

  report('F4 普通/困难怪物不回血', (function () {
    const n = mkMob('zombie', 50), h = mkMob('zombie', 50);
    T.pveMobTurnHook(mkRoom('normal'), n);
    T.pveMobTurnHook(mkRoom('hard'), h);
    return n.hp === 50 && h.hp === 50;
  })());

  report('F5 地狱 BOSS 每回合回血2%（与小怪比例不同）', (function () {
    const room = mkRoom('hell');
    const boss = mkMob('boss_golem', 100);
    boss.maxHp = 1000;
    T.pveMobTurnHook(room, boss);
    return boss.hp === 120 && boss.pveHellRegen === 20;
  })());

  report('F6 回血不会超过最大生命', (function () {
    const room = mkRoom('hell');
    const mob = mkMob('zombie', 98);
    T.pveMobTurnHook(room, mob);
    return mob.hp === 100 && mob.pveHellRegen === 2;
  })());

  console.log('==== v33.74 专项: ' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail ? 1 : 0);
} else {
  console.log('==== v33.74 专项: ' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail ? 1 : 0);
}
