// v33.06 PC asar 验证：击杀浮层最高层 + PVE 普攻一致 + 防回退
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3306-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(!!cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');
const exists = n => fs.existsSync(path.join(tmp, n));

const gm = read('www/js/game.js');
const idx = read('www/index.html');
const sw = read('www/sw.js');
const pv = read('www/js/pve.js');
const ls = read('www/js/local-server.js');
const pkg = JSON.parse(read('package.json'));

// --- 版本 v33.06 ---
check('版本 package.json 33.06.0', pkg.version === '33.06.0');
check('版本 SW v1.3.117', sw.includes('mc-card-battle-v1.3.117'));
check('版本 game?v=118', idx.includes('js/game.js?v=118'));
check('版本 local-server?v=101', idx.includes('js/local-server.js?v=101'));
check('版本 pve?v=26', idx.includes('js/pve.js?v=26'));

// --- 击杀浮层最高层 ---
check('L1 浮层提升函数', gm.includes('promoteKillOverlaysToTop') && gm.includes('v33.06'));
check('L2 三浮层提升', gm.includes("['kill-subtitle', 'kill-feed', 'crit-subtitle']") && gm.includes('gs.appendChild(el)'));
check('L3 缩放同步根元素', gm.includes("document.documentElement.style.setProperty('--fxz', fz)"));

// --- PVE 普攻一致 ---
check('A1 下发 atkDisplay', pv.includes('atkDisplay: effAttack(id)'));
check('A2 服务端消费', ls.includes('const atkDisplay =') && ls.includes('entry.atkDisplay'));
check('A3 剥离等级倍率', ls.includes('Math.round(atkDisplay / lvAtkMul)'));
check('A4 蓄力同比例', ls.includes('aligned / prevAtk'));

// --- 防回退 ---
check('REG1 总击杀数语义', !gm.includes('chainTimer') && gm.includes('本局累计总击杀数'));
check('REG2 第七章 PVE', pv.includes("id: 7, name: '遗页'") && pv.includes('boss_nameless'));
check('REG3 叮音效时机', gm.includes('_ultCdPrev') && gm.includes('resetUltCooldownWatch()'));
check('REG4 主题/光环/粒子', gm.includes('var CHARACTER_THEMES = {') && gm.includes('var SKIN_AURA_THEMES = {') && exists('www/js/fx-engine.js'));
check('REG5 5v5+每日任务', idx.includes('data-mode="5v5"') && exists('www/js/daily.js'));
check('REG6 第七章素材', exists('www/images/mob_boss_nameless.jpg') && exists('www/images/ch7_entry_cg.jpg'));

const passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v33.06 TOTAL ${results.length} | PASS ${passed} | FAIL ${results.length - passed}`);
process.exit(passed === results.length ? 0 : 1);
