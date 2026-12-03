// v32.94 PC asar 验证：6★武器/防具词条 + 阎魔刀技能槽/技力/连招
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3294-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');

const gm = read('www/js/game.js');
const ls = read('www/js/local-server.js');
const pv = read('www/js/pve.js');
const idx = read('www/index.html');
const sw = read('www/sw.js');
const pkg = JSON.parse(read('package.json'));

// --- 版本 ---
check('版本 package.json 32.94.0', pkg.version === '32.94.0');
check('版本 SW v1.3.105', sw.includes('mc-card-battle-v1.3.105'));
check('版本 local-server?v=94 / game?v=108 / pve.js?v=20 / pve.css?v=20',
  idx.includes('js/local-server.js?v=94') && idx.includes('js/game.js?v=108') &&
  idx.includes('js/pve.js?v=20') && idx.includes('css/pve.css?v=20'));

// --- 4 把新武器 + 5 件新防具 ---
check('WPN-A 寰宇支配之剑（+20攻+10%暴 / 大招后3次必暴击）',
  pv.includes("w6_universe: { id: 'w6_universe'") && pv.includes('stats: { atk: 20, crit: 0.10 }') &&
  ls.includes('player.ultCritAttacksLeft = 3;') && ls.includes('if (player.equipCrit) attackCritRate += player.equipCrit;'));
check('WPN-B 炼狱弑神刀（技能火属性 + 5%已损血 + 燃烧×2）',
  pv.includes("w6_inferno: { id: 'w6_inferno'") &&
  ls.includes("attacker.character.wpnPassive === 'inferno_blade'") &&
  ls.includes('damage += Math.floor(infernoLost * 0.05);'));
check('WPN-C 血影刀双形态（镰刀范围流血 / 大招切太刀）',
  pv.includes("w6_blood_shadow: { id: 'w6_blood_shadow'") &&
  ls.includes("tpl.bloodShadowForm = 'scythe'") && ls.includes('player.bloodShadowForm = toTachi'));
check('GEAR-A 5 件新 6★防具 + 护甲池',
  pv.includes("g_swift_boots: { id: 'g_swift_boots'") && pv.includes("g_aurora: { id: 'g_aurora'") &&
  pv.includes("g_thunder_flame: { id: 'g_thunder_flame'") && pv.includes("g_nightwatch: { id: 'g_nightwatch'") &&
  pv.includes("g_lava: { id: 'g_lava'") &&
  pv.includes("'g_swift_boots', 'g_aurora', 'g_thunder_flame', 'g_nightwatch', 'g_lava'"));
check('GEAR-B 防具词条战斗接入（极光/雷炎/守夜/疾影/熔岩）',
  ls.includes("target.character.gearPassive === 'aurora_armor'") &&
  ls.includes("attacker.character.gearPassive === 'thunder_flame_armor'") &&
  ls.includes('target.reviveLeft > 0') && ls.includes("gp.gearPassive === 'swift_boots'") &&
  ls.includes("gp.gearPassive === 'lava_armor'"));

// --- 阎魔刀技能槽 + 技力 + 连招 ---
check('YAMATO-A 装备数值注入 + 技能栏（斩/刺/挑）',
  ls.includes('const wpnStats = (wpn && wpn.stats) || null;') &&
  ls.includes('if (wpnStats.atkPct) tpl.attack') &&
  ls.includes("id: 'yamato_slash'") && ls.includes("id: 'yamato_thrust'") && ls.includes("id: 'yamato_lift'"));
check('YAMATO-B 8 技能 case 齐全',
  ['yamato_slash', 'yamato_thrust', 'yamato_lift', 'void_blade', 'samidare',
   'phantom_blade', 'dimensional_slash', 'dimensional_slash_max']
    .every(k => (ls.match(new RegExp("case '" + k + "':", 'g')) || []).length === 1));
check('YAMATO-C 技力 + 连招状态机（记录/门控/双快照）',
  ls.includes('function yamatoRecordCombo(player, skillId)') &&
  ls.includes('function yamatoRecordMove(player)') &&
  ls.includes('function yamatoRecordAttack(player)') &&
  (ls.match(/techniquePower: gp\.techniquePower \|\| 0/g) || []).length >= 2);
check('YAMATO-D 前端：技能名/图标/VFX/选目标/演出/状态栏',
  gm.includes("'yamato_slash': '斩'") && gm.includes("yamato_slash: 'slash'") &&
  gm.includes("skillId === 'yamato_thrust'") && gm.includes("case 'yamato_void_blade':") &&
  gm.includes("'技力' + (p.techniquePower || 0)"));

// --- 防回退 ---
check('R1 v32.93 咆哮 + 独立武器池仍在',
  ls.includes('function tickRoar(room, state)') && pv.includes('function rollWeapon()'));
check('R2 v32.92 303/史蒂夫仍在',
  ls.includes('function detonate303Stacks(target, state, p303, type)') &&
  ls.includes('const dmg = applyDamage(enemy, 6, state, player);'));
check('R3 v32.90 击杀字幕 + v32.89 增量快照',
  idx.includes('id="kill-subtitle"') && ls.includes('function buildStatePatch(room, next, boardChanged)'));
check('R4 v32.88 兑换码 / 队友托管',
  pv.includes("'李蝶100米': { pulls: 100") && ls.includes('function handlePveSetAllyAuto'));

const passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v32.94 TOTAL ${results.length} | PASS ${passed} | FAIL ${results.length - passed}`);
process.exit(passed === results.length ? 0 : 1);
