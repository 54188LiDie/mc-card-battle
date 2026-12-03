// v33.05 PC asar 验证：击杀 UI 总击杀数 + 防回退
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3305-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(!!cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');
const exists = n => fs.existsSync(path.join(tmp, n));

const gm = read('www/js/game.js');
const idx = read('www/index.html');
const sw = read('www/sw.js');
const pkg = JSON.parse(read('package.json'));
const pv = read('www/js/pve.js');

// --- 版本 v33.05 ---
check('版本 package.json 33.05.0', pkg.version === '33.05.0');
check('版本 SW v1.3.116', sw.includes('mc-card-battle-v1.3.116'));
check('版本 game?v=117', idx.includes('js/game.js?v=117'));

// --- 总击杀数 ---
check('K1 v33.05 标记', gm.includes('v33.05') && gm.includes('本局累计总击杀数'));
check('K2 无 chainTimer', !gm.includes('chainTimer'));
check('K3 无 4.2 秒归零', !gm.includes('setTimeout(resetKillFeed, 4200)') && !gm.includes('4.2 秒无新击杀'));
check('K4 count 累加+渲染', gm.includes('_killFeed.count += 1') && gm.includes('countEl.textContent = String(_killFeed.count)'));
check('K5 reset 归零', gm.includes('function resetKillFeed()') && gm.includes('_killFeed.count = 0'));
check('K6 音效按总数分层', (gm.match(/AudioSystem\.play\(_kc/g) || []).length >= 2 && gm.includes(">= 5 ? 'kill5' : 'kill1to4'"));
check('K7 延迟0.67秒', (gm.match(/}, 670\);/g) || []).length >= 2);

// --- 防回退 ---
check('REG1 第七章 PVE', pv.includes("id: 7, name: '遗页'") && pv.includes('boss_nameless'));
check('REG2 叮音效时机', gm.includes('_ultCdPrev') && gm.includes('resetUltCooldownWatch()'));
check('REG3 主题/光环/粒子', gm.includes('var CHARACTER_THEMES = {') && gm.includes('var SKIN_AURA_THEMES = {') && exists('www/js/fx-engine.js'));
check('REG4 5v5+每日任务', idx.includes('data-mode="5v5"') && exists('www/js/daily.js'));
check('REG5 第七章素材', exists('www/images/mob_boss_nameless.jpg') && exists('www/images/ch7_entry_cg.jpg'));

const passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v33.05 TOTAL ${results.length} | PASS ${passed} | FAIL ${results.length - passed}`);
process.exit(passed === results.length ? 0 : 1);
