// v33.03 PC asar 验证：叮音效时机 / 皮肤光环 / 技能图标流转 / 版本 / 防回退
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3303-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(!!cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');
const exists = n => fs.existsSync(path.join(tmp, n));

const gm = read('www/js/game.js');
const au = read('www/js/audio.js');
const idx = read('www/index.html');
const sw = read('www/sw.js');
const pkg = JSON.parse(read('package.json'));
const board = read('www/css/board.css');
const b3 = read('www/css/battle-v3.css');

// --- 版本 v33.03 ---
check('版本 package.json 33.03.0', pkg.version === '33.03.0');
check('版本 SW v1.3.114', sw.includes('mc-card-battle-v1.3.114'));
check('版本 game?v=116 / board.css?v=70 / battle-v3.css?v=23',
  idx.includes('js/game.js?v=116') && idx.includes('css/board.css?v=70') && idx.includes('css/battle-v3.css?v=23'));

// --- 1. 叮音效时机 ---
check('DING1 使用时900ms播放已移除', !gm.includes("setTimeout(function () { try { AudioSystem.play('ultCooldown')"));
check('DING2 CD监听+重置', gm.includes('var _ultCdPrev = null') && gm.includes('function resetUltCooldownWatch()') && gm.includes('resetUltCooldownWatch(); } catch'));
check('DING3 CD归0播放叮', gm.includes('_ultCdPrev.cd > 0 && ucd === 0') && gm.includes('AudioSystem.play(\'ultCooldown\')'));
check('DING4 同大招id才触发', gm.includes('_ultCdPrev.id === ultUltimate.id'));
check('DING5 audio采样在', au.includes("ultCooldown: 'sounds/ult_cooldown.mp3'"));

// --- 2. 皮肤常驻光环 ---
check('AURA1 皮肤光环主题表+生成器', gm.includes('var SKIN_AURA_THEMES = {') && gm.includes('function skinAuraHtml(skinId)') && gm.includes('class="skin-aura"'));
check('AURA2 棋子注入光环', gm.includes("${p.equippedSkin ? skinAuraHtml(p.equippedSkin) : ''}"));
check('AURA3 CSS 光环双环+光点+动画', board.includes('.skin-aura {') && board.includes('.sa-ring-a') && board.includes('.sa-spark') && board.includes('@keyframes saSpin'));
check('AURA4 光环按皮肤主题色', board.includes('var(--sa-main') && board.includes('var(--sa-glow'));

// --- 3. 技能图标流转 ---
check('FLOW1 流转关键帧', b3.includes('@keyframes skillIconFlow'));
check('FLOW2 图标before/after双环', b3.includes('.char-themed .skill-btn .skill-icon::before') && b3.includes('.char-themed .skill-btn .skill-icon::after'));
check('FLOW3 流转随角色主题色', b3.includes('border-top-color: var(--char-main') && b3.includes('border-right-color: var(--char-glow'));
check('FLOW4 冷却暂停+大招更快', b3.includes('animation-play-state: paused') && b3.includes('animation-duration: 2.2s'));

// --- 防回退 ---
check('REG1 角色主题+Canvas粒子+素材删除', gm.includes('var CHARACTER_THEMES = {') && exists('www/js/fx-engine.js') && !exists('www/images/fx'));
check('REG2 击杀UI底部+延迟0.67s', board.includes('bottom: 8%') && gm.includes('击杀反馈统一延迟 0.67 秒'));
check('REG3 自绘图标+每日任务+5v5', gm.includes('var GLYPH_SHAPES') && exists('www/js/daily.js') && idx.includes('data-mode="5v5"'));

const passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v33.03 TOTAL ${results.length} | PASS ${passed} | FAIL ${results.length - passed}`);
process.exit(passed === results.length ? 0 : 1);
