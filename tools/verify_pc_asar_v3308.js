// v33.08 PC asar 验证：第二幕/自然地图/护甲入池/5v5交错/名字着色/闪避2s/三叉戟/蝶二吸血/罪烨封顶/按关解锁/困难血量
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17';
const ASAR = path.join(ROOT, 'desktop-app', 'dist', 'win-unpacked', 'resources', 'app.asar');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3308-'));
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
const daily = read('www/js/daily.js');
const audio = read('www/js/audio.js');
const bcss = read('www/css/board.css');
const pcss = read('www/css/pve.css');
const scss = read('www/css/style.css');
const pkg = JSON.parse(read('package.json'));

// 版本
check('VER package.json 33.08.0', pkg.version === '33.08.0');
check('VER SW v1.3.119', sw.includes('mc-card-battle-v1.3.119'));
check('VER 全部资源 query',
  idx.includes('game.js?v=120') && idx.includes('local-server.js?v=103') &&
  idx.includes('pve.js?v=28') && idx.includes('pve.css?v=25') &&
  idx.includes('board.css?v=71') && idx.includes('style.css?v=9') &&
  idx.includes('audio.js?v=23') && idx.includes('daily.js?v=3'));

// 第二幕
check('CH1 第八章村民王国', pv.includes("id: 8, name: '村民王国'") && pv.includes('第二幕 · 星门彼端'));
check('CH2 8-1~8-5', ['8-1','8-2','8-3','8-4','8-5'].every(id => pv.includes("id: '" + id + "'")));
check('CH3 十段对话', ['s8_1_pre','s8_5_post'].every(k => pv.includes(k + ': [')) && pv.includes('s8_3_post: ['));
check('CH4 BOSS与章末武器', ls.includes('boss_gold_crown') && pv.includes('w8_crown_shard'));
check('CH5 结算音乐素材', exists('www/music/bgm_ch8_result.mp3') && audio.includes("ch8_result: 'music/bgm_ch8_result.mp3'") && pv.includes("playBgm('ch8_result'"));

// 自然地图 / 护甲 / 5v5 / 名字 / 闪避 / 三叉戟
check('MAP VOID + 三布局', ls.includes("VOID: { id: 'void', name: '虚空', passable: false") &&
  ['isles','ring','crown'].every(x => ls.includes("layout: '" + x + "'")) && bcss.includes('.board-cell.void'));
check('GACHA 护甲入神兵池', pv.includes('if (!pityWeapon && Math.random() < 0.25') && pv.includes('独立神兵池 · 武器+护甲'));
check('TURN 5v5交错 + 当前行动者索引推进', ls.includes('function buildTurnOrder') &&
  ls.includes('_turnOrder: buildTurnOrder') && ls.includes('_idxPos = _order.indexOf(state.currentPlayerIndex)'));
check('NAME 三色关系', gm.includes('function feRelation') && bcss.includes('.name-self') && bcss.includes('.name-ally') && bcss.includes('.name-enemy'));
check('DODGE 2秒', ls.includes('const DODGE_WINDOW_MS = 2000;') && gm.includes('(data.timeout || 2000)'));
check('TRIDENT 新公式', ls.includes('const blastBase = 2 * Math.pow(2, tcCount);'));

// 后段三项
check('BAL 蝶二满潜30%吸血', ls.includes("lidie2: ['潜能满级：获得 30% 吸血") && ls.includes("charId === 'lidie2') tpl.lifesteal = (tpl.lifesteal || 0) + 0.30"));
check('BAL 焚烬BOSS 33%上限', ls.includes('abCap = Math.floor((abTarget.maxHp || 0) * 0.33)') && ls.includes('opts.maxTotalDamage'));
check('BAL 地狱按关解锁 + 困难血量翻倍', pv.includes('hellUnlockedStages: {}') &&
  pv.includes('function hellUnlocked(stageId)') && pv.includes('sNow.hellUnlockedStages[st.id] = true;') && ls.includes('hpMul: scale * 2,'));

// UI / 每日任务 / 防回退
check('UI 横屏弹窗+结算+装备字号', scss.includes('.modal-overlay-v2 {') &&
  pcss.includes('v33.08 横屏结算专项') && pcss.includes('.pve-char-detail-stats b { font-size: 14px'));
check('DAILY 持久化修复', daily.includes('var s = S || load();') && daily.includes('mc_daily_v1'));
check('REG v33.07 防回退', pv.includes("id: 7, name: '遗页'") && ls.includes('PVE_HELL') &&
  pv.includes('function mainChapters()') && gm.includes('promoteKillOverlaysToTop'));

const passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v33.08 TOTAL ${results.length} | PASS ${passed} | FAIL ${results.length - passed}`);
process.exit(passed === results.length ? 0 : 1);
