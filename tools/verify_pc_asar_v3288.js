// v32.88 PC asar 验证：100 抽兑换码 + 免费共鸣次数 + 上线送 100 经验 + 队友托管开关
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3288-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');

const gm = read('www/js/game.js');
const ls = read('www/js/local-server.js');
const pv = read('www/js/pve.js');
const sw = read('www/sw.js');
const idx = read('www/index.html');
const pc = read('www/css/pve.css');
const pkg = JSON.parse(read('package.json'));

check('版本 package.json 32.88.0', pkg.version === '32.88.0');
check('版本 SW v1.3.99', sw.includes('mc-card-battle-v1.3.99'));
check('版本 local-server?v=89 / game?v=102 / pve?v=18 / pve.css?v=21 / battle-v3?v=18',
  idx.includes('js/local-server.js?v=89') && idx.includes('js/game.js?v=102') &&
  idx.includes('js/pve.js?v=21') && idx.includes('css/pve.css?v=21') && idx.includes('css/battle-v3.css?v=18'));
check('D1 大招防遮挡：右栏带状布局 + JS 动态对齐底栏',
  read('www/css/battle-v3.css').includes('bottom: calc(96px + env(safe-area-inset-bottom, 0px));') &&
  gm.includes('function syncUltSlotSafeArea()'));

check('A1 兑换码「李蝶100米」100 抽', pv.includes("'李蝶100米': { pulls: 100, label: '李蝶100米 · 100 连共鸣' }"));
check('A2 存档 freePulls / welcomeExp / exp=100',
  pv.includes('freePulls: 0,') && pv.includes('welcomeExp: true,') && pv.includes('exp: 100,'));
check('A3 免费抽优先消耗', pv.includes("var useFree = !isSource && (typeof s.freePulls === 'number' ? s.freePulls : 0) >= n;") && pv.includes('s.freePulls -= n;'));
check('A4 兑换发放 + 弹窗条目', pv.includes('s.freePulls += pulls;') && pv.includes('<span>免费共鸣</span>'));
check('A5 抽卡页横幅 + 金色券图标', pv.includes('class="pve-free-box"') && pc.includes('.pve-free-box') && pc.includes('.ico-pull'));

check('B1 老存档补发 100 经验', pv.includes('if (!d.welcomeExp) {') && pv.includes('legacyExpGrant') &&
  pv.indexOf('if (!d.welcomeExp) {') < pv.indexOf('for (var k in base) if (!(k in d)) d[k] = base[k];'));
check('B2 补发落盘防重复', pv.includes('if (legacyExpGrant) { try { save(); } catch (e3) {} }'));

check('C1 服务端 autoAlly / humanUnitId', ls.includes('autoAlly: cfg.autoAlly !== false,') && ls.includes('humanUnitId: player.id,'));
check('C2 开关处理 + 路由', ls.includes('function handlePveSetAllyAuto(ws, player, data)') && ls.includes("case 'pve_set_ally_auto':"));
check('C3 AI 回合拦下交玩家', ls.includes('if (shouldManualControlAlly(room, current)) {') && ls.includes('enterManualAllyTurn(room, current);'));
check('C4 回合结束收回控制权', ls.includes('exitManualAllyTurn(room, player);'));
check('C5 前端顶栏开关', idx.includes('id="btn-ally-auto"') && gm.includes('window.toggleAllyAuto = function ()'));
check('C6 前端事件 + 30s 对齐', gm.includes("case 'pve_ally_manual':") && gm.includes('try { startTurnTimer(); } catch (e) {}'));
check('C7 存档偏好 + 出战携带', pv.includes('allyAuto: true,') && pv.includes('autoAlly: s.allyAuto !== false') && gm.includes('autoAlly: cfg.autoAlly !== false'));

fs.rmSync(tmp, { recursive: true, force: true });
const total = results.length, passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v32.88 TOTAL ${total} | PASS ${passed} | FAIL ${total - passed}`);
process.exit(passed === total ? 0 : 1);
