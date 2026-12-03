// v32.87 PC asar 验证：装备升级/卖出 + 重复角色经验 + 4 把新武器
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3287-'));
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

check('版本 package.json 32.87.0', pkg.version === '32.87.0');
check('版本 SW v1.3.96', sw.includes('mc-card-battle-v1.3.96'));
check('版本 local-server?v=88 / game?v=100 / pve?v=17 / pve.css?v=17',
  idx.includes('js/local-server.js?v=88') && idx.includes('js/game.js?v=100') &&
  idx.includes('js/pve.js?v=17') && idx.includes('css/pve.css?v=17'));

check('A1 苍杀 6★剑 攻15 双职业', pv.includes("w6_cangsha: { id: 'w6_cangsha', name: '苍杀', star: 6") && pv.includes("suitClasses: ['战士', '刺客']"));
check('A2 天堂陨落长弓 6★弓', pv.includes("w6_heavenfall: { id: 'w6_heavenfall', name: '天堂陨落长弓', star: 6"));
check('A3 淬毒戟 5★', pv.includes("w5_poison_halberd: { id: 'w5_poison_halberd', name: '淬毒戟', star: 5"));
check('A4 铁剑·锋利1 4★', pv.includes("w4_iron_sharp: { id: 'w4_iron_sharp', name: '铁剑·锋利1', star: 4"));
check('A5 戟=战士', pv.includes("'戟': '战士'"));

check('B1 苍杀叠层', ls.includes('player.cangshaStacks = Math.min(20, (player.cangshaStacks || 0) + 1);'));
check('B2 箭雨', ls.includes('const rainDmg = Math.round(10 + (player.attack || 0) * 0.5);'));
check('B3 侵蚀', ls.includes("player.character.wpnPassive === 'erode'"));
check('B4 锋利 +40%', ls.includes('player.wpnSharpNext = true;') && ls.includes('baseDamage = Math.round(baseDamage * 1.4);'));
check('B5 前端演出', gm.includes("case 'wpn_arrow_rain':") && gm.includes("case 'wpn_cangsha':") && gm.includes("case 'wpn_erode':"));

check('C1 护甲等级函数', pv.includes('function gearLevelBonus(glv) {') && pv.includes('function levelUpGear(defId) {') && pv.includes('function breakthroughGear(defId) {'));
check('C2 护甲等级入战斗', pv.includes('gearLevelBonus(gearLvRecord(r.gear).lv).hpPct') && pv.includes('gearLevelBonus(gearLvRecord(r.gear).lv).armor'));
check('C3 出售', pv.includes('var SELL_PRICE = { 3: 2, 4: 5, 5: 10, 6: 20 };') && pv.includes('function sellGearCopy(defId, fromCid) {'));
check('C4 一键出售含护甲 + 样式', pv.includes('PVE.sellG(') && pc.includes('.pve-sell-one'));

check('D1 重复角色经验', pv.includes('var dupExp = realStar >= 6 ? 10 : (realStar >= 5 ? 6 : 2);') && pv.includes("cur: 'exp'"));

fs.rmSync(tmp, { recursive: true, force: true });
const total = results.length, passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v32.87 TOTAL ${total} | PASS ${passed} | FAIL ${total - passed}`);
process.exit(passed === total ? 0 : 1);
