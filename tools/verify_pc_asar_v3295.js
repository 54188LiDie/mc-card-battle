// v32.95 PC asar 验证：阎魔刀替换技能组 + 固定快捷键 + 每回合限一次 + 防具改名 + 技力显示
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3295-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');

const gm = read('www/js/game.js');
const ls = read('www/js/local-server.js');
const pv = read('www/js/pve.js');
const idx = read('www/index.html');
const sw = read('www/sw.js');
const css = read('www/css/battle-v3.css');
const pkg = JSON.parse(read('package.json'));

// --- 版本 ---
check('版本 package.json 32.95.0', pkg.version === '32.95.0');
check('版本 SW v1.3.106', sw.includes('mc-card-battle-v1.3.106'));
check('版本 local-server?v=95 / game?v=109 / pve.js?v=21 / pve.css?v=21',
  idx.includes('js/local-server.js?v=95') && idx.includes('js/game.js?v=109') &&
  idx.includes('js/pve.js?v=21') && idx.includes('css/pve.css?v=21'));

// --- 阎魔刀替换技能组 ---
check('YAMATO-A 固定8技能组常量 + 快捷键映射',
  ls.includes('const YAMATO_ALL_ABILITIES = [...YAMATO_BASE_ABILITIES, ...YAMATO_SPECIAL_ABILITIES];') &&
  ls.includes('const YAMATO_ALL_IDS = YAMATO_ALL_ABILITIES.map(a => a.id);') &&
  ls.includes("Digit1: 'yamato_slash', Digit2: 'yamato_lift', Digit3: 'yamato_thrust'") &&
  ls.includes("KeyR: 'void_blade', KeyT: 'samidare', KeyY: 'phantom_blade'"));
check('YAMATO-B 技能组替换：返回8技能 + 原大招禁用 + 原技能拦截',
  ls.includes('return YAMATO_ALL_ABILITIES;') &&
  ls.includes("if (gp.character.wpnPassive === 'yamato') return null;") &&
  ls.includes('阎魔刀已替换原有技能，该技能无法使用'));
check('YAMATO-C 每回合各限1次：初始化/校验/标记/重置/双快照',
  ls.includes("yamatoUsedThisTurn: charData.wpnPassive === 'yamato' ? {} : null") &&
  ls.includes('if (player.yamatoUsedThisTurn[skillId]) {') &&
  ls.includes('player.yamatoUsedThisTurn[skillId] = true;') &&
  (ls.match(/yamatoUsedThisTurn: gp\.yamatoUsedThisTurn \|\| null/g) || []).length >= 2);
check('YAMATO-D 技能顺序 斩/挑/刺 + CD归零 + 移除连招门控',
  ls.indexOf("id: 'yamato_slash'") < ls.indexOf("id: 'yamato_lift'") &&
  ls.indexOf("id: 'yamato_lift'") < ls.indexOf("id: 'yamato_thrust'") &&
  ls.includes('YAMATO_ALL_IDS.includes(skillId)) cd = 0;') &&
  !ls.includes('特殊技尚未解锁：请先达成对应连招'));
check('YAMATO-E 前端快捷键/角标/置灰',
  gm.includes('var ymap = {') && gm.includes("const yamatoKeys = ['1', '2', '3', 'R', 'T', 'Y', 'U', 'I'];") &&
  gm.includes('yamatoKeys[_skillIdx]') && gm.includes('本回合已使用过') &&
  gm.indexOf('var isYamato = abilities.some') < gm.indexOf("if (code === 'KeyR')"));

// --- 技力显示 ---
check('TP 技力层数徽章（右侧栏 DOM + CSS + 实时刷新）',
  gm.includes('class="yamato-tp-badge"') && gm.includes('yamato-tp-num') &&
  gm.includes('#ult-slot .yamato-tp-num') && css.includes('.yamato-tp-badge'));

// --- 防具改名 ---
check('RENAME 雷炎 / 崅炎重铠',
  pv.includes("g_thunder_flame: { id: 'g_thunder_flame', name: '雷炎'") &&
  pv.includes("g_lava: { id: 'g_lava', name: '崅炎重铠'") &&
  !pv.includes("name: '雷炎铠'") && !pv.includes("name: '熔岩重铠'"));

// --- 防回退 ---
check('R1 v32.94 新装备词条仍在',
  pv.includes('stats: { atk: 20, crit: 0.10 }') && ls.includes('function tickEquipTurnStart(room, state, player)'));
check('R2 v32.93 咆哮 + 独立武器池仍在',
  ls.includes('function tickRoar(room, state)') && pv.includes('function rollWeapon()'));
check('R3 v32.92 303/史蒂夫仍在',
  ls.includes('function detonate303Stacks(target, state, p303, type)') &&
  ls.includes('const dmg = applyDamage(enemy, 6, state, player);'));
check('R4 v32.89 增量快照仍在', ls.includes('function buildStatePatch(room, next, boardChanged)'));

const passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v32.95 TOTAL ${results.length} | PASS ${passed} | FAIL ${results.length - passed}`);
process.exit(passed === results.length ? 0 : 1);
