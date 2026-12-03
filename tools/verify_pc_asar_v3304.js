// v33.04 PC asar 验证：第七章《遗页》PVE 关卡整合 + 防回退
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3304-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(!!cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');
const exists = n => fs.existsSync(path.join(tmp, n));

const pv = read('www/js/pve.js');
const ls = read('www/js/local-server.js');
const pcss = read('www/css/pve.css');
const gm = read('www/js/game.js');
const idx = read('www/index.html');
const sw = read('www/sw.js');
const pkg = JSON.parse(read('package.json'));

// --- 版本 v33.04 ---
check('版本 package.json 33.04.0', pkg.version === '33.04.0');
check('版本 SW v1.3.115', sw.includes('mc-card-battle-v1.3.115'));
check('版本 pve.css?v=23 / local-server.js?v=100 / pve.js?v=25',
  idx.includes('css/pve.css?v=23') && idx.includes('js/local-server.js?v=100') && idx.includes('js/pve.js?v=25'));

// --- 章节与关卡 ---
check('CH1 第七章开放', pv.includes("id: 7, name: '遗页'") && pv.includes("被撕掉的那最后一页"));
check('CH2 关卡7-1~7-5', [1,2,3,4,5].every(i => pv.includes("id: '7-" + i + "'")));
check('CH3 archive地图', pv.slice(pv.indexOf("id: '7-1'"), pv.indexOf("id: '7-5'") + 800).split("map: 'archive'").length - 1 === 5);
check('CH4 7-5无名之羽奖励', pv.includes("weapon: 'w7_nameless_quill'"));
check('CH5 CG入场图', pv.includes('images/ch7_entry_cg.jpg'));
check('CH6 关卡地图标签', pv.includes('pve-stage-map') && pv.includes('灰烬圣所'));

// --- 剧情与编年史 ---
check('ST1 第七章对白', ['s7_1_pre','s7_3_post','s7_5_pre','s7_5_post'].every(k => pv.includes(k + ':')));
check('ST2 主题句+四十九轮', pv.includes('被记住，是恩赐，也是判词') && pv.includes('四十九轮'));
check('ST3 epic_ch7编年史', pv.includes("key: 'epic_ch7'") && pv.includes('THE UNWRITTEN PAGE'));

// --- Boss与服务端 ---
check('BOSS1 6种新敌人', ['ash_zombie','page_wraith','ink_blot','boss_index_silent','boss_ink_queen','boss_nameless'].every(k => pv.includes(k) && ls.includes(k)));
check('BOSS2 archive地图定义', ls.includes("'archive': {") && ls.includes('灰烬圣所'));
check('BOSS3 服务端heal分支', ls.includes("ready.kind === 'heal'") && ls.includes('targets.push(me)') && ls.includes("source: 'pve_boss_skill'"));
check('BOSS4 无名之羽6★', pv.includes('w7_nameless_quill') && pv.includes("star: 6"));
check('BOSS5 图鉴立绘', pv.includes('images/mob_boss_nameless.jpg'));

// --- 场景样式与素材 ---
check('CSS1 scene-archive氛围', pcss.includes('.gos-dlg.scene-archive .gos-dlg-atmos'));
check('CSS2 CG图片层', pcss.includes('.gos-cg-art') && pcss.includes('.gos-cg.has-art .gos-cg-icon'));
check('CSS3 关卡地图标签样式', pcss.includes('.pve-stage-map'));
check('IMG1 执笔者立绘', exists('www/images/mob_boss_nameless.jpg'));
check('IMG2 入场CG', exists('www/images/ch7_entry_cg.jpg'));
check('IMG3 灰烬圣所背景', exists('www/images/ch7_archive_bg.jpg'));

// --- 防回退 v33.03 ---
check('REG1 叮音效时机', gm.includes('var _ultCdPrev = null') && gm.includes('resetUltCooldownWatch()'));
check('REG2 皮肤光环', gm.includes('var SKIN_AURA_THEMES = {') && gm.includes('class="skin-aura"'));
check('REG3 技能流转环', read('www/css/battle-v3.css').includes('@keyframes skillIconFlow'));
check('REG4 角色主题+粒子引擎', gm.includes('var CHARACTER_THEMES = {') && exists('www/js/fx-engine.js'));
check('REG5 5v5+每日任务', idx.includes('data-mode="5v5"') && exists('www/js/daily.js'));

const passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v33.04 TOTAL ${results.length} | PASS ${passed} | FAIL ${results.length - passed}`);
process.exit(passed === results.length ? 0 : 1);
