// v33.00 PC asar 验证：Canvas粒子引擎 / 素材库删除 / 自绘图标 / 击杀收敛 / 5v5 / 版本 / 防回退
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3300-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(!!cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');
const exists = n => fs.existsSync(path.join(tmp, n));

const gm = read('www/js/game.js');
const ls = read('www/js/local-server.js');
const pv = read('www/js/pve.js');
const idx = read('www/index.html');
const sw = read('www/sw.js');
const pkg = JSON.parse(read('package.json'));

// --- 版本 v33.02 ---
check('版本 package.json 33.02.0', pkg.version === '33.02.0');
check('版本 SW v1.3.113', sw.includes('mc-card-battle-v1.3.113'));
check('版本 game?v=114 / audio?v=22 / local-server?v=99 / board.css?v=69',
  idx.includes('js/game.js?v=115') && idx.includes('js/audio.js?v=22') &&
  idx.includes('js/local-server.js?v=99') && idx.includes('css/board.css?v=69'));

// --- Canvas 粒子引擎 ---
check('FX 引擎文件打包', exists('www/js/fx-engine.js'));
const fx = read('www/js/fx-engine.js');
check('FX window.FX + 硬上限 + rAF', fx.includes('global.FX = {') && fx.includes('PARTICLE_CAP = 260') && fx.includes('requestAnimationFrame'));
check('FX game 接线 burst/init/clear', gm.includes('window.FX.burst') && gm.includes('window.FX.init()') && gm.includes('window.FX.clear()'));

// --- 素材库删除 ---
check('DEL images/fx 素材目录不存在', !exists('www/images/fx'));

// --- 自绘技能图标 ---
check('GLYPH 自绘图标系统', gm.includes('var GLYPH_SHAPES') && gm.includes('function skillGlyph') && gm.includes('skill-icon skill-glyph'));
check('GLYPH battle-v3 样式', read('www/css/battle-v3.css').includes('glyphPulse'));

// --- 击杀 UI 收敛 ---
check('KF 头像重叠收敛', read('www/css/board.css').includes('width: clamp(40px, 7.4vh, 58px)'));
check('KF 头像上限4 + 斩击限定', gm.includes('_killFeed.heads.length > 4') && idx.includes('kill-feed-slash'));

// --- v33.02 角色专属风格 ---
check('THEME 角色主题表+徽记', gm.includes('var CHARACTER_THEMES = {') && gm.includes('function charTheme(charId)') && gm.includes('var SIGIL_PATHS = {') && gm.includes('function characterSigil(charId)'));
check('THEME UI 注入主题变量+徽记', gm.includes("bar.style.setProperty('--char-main'") && gm.includes('char-sigil-wrap'));
check('THEME 特效按角色染色', gm.includes('function setFxCharId(id, durationMs)') && fx.includes('setTint: setTint'));
check('THEME CSS 角色主题样式', read('www/css/battle-v3.css').includes('.skills-bar.char-themed .skill-btn') && read('www/css/battle-v3.css').includes('rgba(var(--char-rgb'));

// --- v33.02 击杀延迟/音效加大/位置下方/召唤物特效修复 ---
check('D1 击杀反馈延迟0.67秒', gm.includes('击杀反馈统一延迟 0.67 秒') && gm.includes('与 kill_feedback 一致延迟 0.67 秒'));
check('D2 受击音即时', gm.includes("AudioSystem.play('hit2'); // 受击音即时播放"));
check('V1 击杀音效加大', read('www/js/audio.js').includes('KILL_SFX_GAIN'));
check('P1 击杀UI底部中央', read('www/css/board.css').includes('bottom: 8%') && read('www/css/board.css').includes('transform-origin: bottom center'));
check('S1 召唤物特效挂effects-layer', gm.includes("$('effects-layer').appendChild(beam)") && !gm.includes("$('board-wrapper').appendChild(beam)"));

// --- 5v5 ---
check('5V5 模式卡片 + 服务端 + 前端',
  idx.includes('data-mode="5v5"') && ls.includes("mode === '5v5'") && gm.includes('show5v5TeamModal'));

// --- 防回退 ---
check('REG daily/召唤物死亡/普攻加成/站位',
  read('www/js/daily.js').includes('mc_daily_v1') &&
  ls.includes('function checkSummonDeath') && ls.includes('pveAtkMul: charData.pveAtkMul') &&
  ls.includes('room.teamSpawnPos'));

const passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v33.02 TOTAL ${results.length} | PASS ${passed} | FAIL ${results.length - passed}`);
process.exit(passed === results.length ? 0 : 1);
