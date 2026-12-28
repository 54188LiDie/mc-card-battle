// v32.93 PC asar 验证：PVE 独立武器池 + 装备成长/词条 + 末影龙咆哮
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3293-'));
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
check('版本 package.json 32.93.0', pkg.version === '32.93.0');
check('版本 SW v1.3.104', sw.includes('mc-card-battle-v1.3.104'));
check('版本 local-server?v=93 / game?v=107 / pve.js?v=19 / pve.css?v=19',
  idx.includes('js/local-server.js?v=93') && idx.includes('js/game.js?v=107') &&
  idx.includes('js/pve.js?v=19') && idx.includes('css/pve.css?v=19'));

// --- PVE 独立武器池 ---
check('GACHA-A 独立武器池逻辑 + 独立保底 + 免费券隔离',
  pv.includes('function rollWeapon()') && pv.includes("var isWeapon = kind === 'weapon';") &&
  pv.includes('weaponPity: { p10: 0, p67: 0, p91: 0 }') &&
  pv.includes('var useFree = !isSource && !isWeapon &&'));
check('GACHA-B 抽卡页入口 + 前端按钮 + 样式',
  pv.includes('pve-weapon-box') && pv.includes('onclick="PVE.pullWeapon(10)"') &&
  read('www/css/pve.css').includes('.pve-btn-weapon'));

// --- 装备成长 / 新装备 ---
check('GEAR-A 装备成长公式 2%/级 + 每5级3甲',
  pv.includes('return { hpPct: (lv - 1) * 0.02, armor: Math.floor((lv - 1) / 5) * 3 };'));
check('GEAR-B 夜铠 / 昭阳 6★装备 + 词条 + 护甲池',
  pv.includes("g_night_veil: { id: 'g_night_veil', name: '夜铠', star: 6") &&
  pv.includes("g_zhaoyang: { id: 'g_zhaoyang', name: '昭阳', star: 6") &&
  pv.includes("6: ['g_night_veil', 'g_zhaoyang']"));
check('GEAR-C 词条接入战斗（载荷 → 模板 → 闪避暴击 / 普攻护盾）',
  pv.includes('gear: (r.gear && GEAR_DEFS[r.gear] && GEAR_DEFS[r.gear].passive)') &&
  ls.includes('tpl.gearPassive = (gearInfo && gearInfo.passive) || null;') &&
  (ls.includes('p.nightVeilCritNext = true;') && ls.includes('player.nightVeilCritNext')) &&
  ls.includes('const zyShield = 5 + Math.floor((player.maxHp || 0) * 0.05);'));

// --- 末影龙咆哮 ---
check('ROAR-A 大招定义改名 + 震慑/15伤/40%龙息文案',
  ls.includes("ultimate: { id: 'roar', name: '咆哮', cd: 9,") &&
  ls.includes('每次伤害有40%几率发射一发龙息'));
check('ROAR-B 服务端施放 / tick / 减伤 / 状态到期 / 广播',
  ls.includes("case 'roar': {") && ls.includes('function tickRoar(room, state)') &&
  ls.includes("attacker.effects.some(e => e.type === 'roar_intimidate')") &&
  ls.includes("event: 'roar_breath'") && ls.includes("if (e.type === 'roar_intimidate') {"));
check('ROAR-C 前端一键释放 + 演出事件',
  gm.includes("'roar':            { type: 'self', range: 4") &&
  gm.includes("case 'roar_cast':") && gm.includes("case 'roar_breath':") &&
  gm.includes("'roar': '咆哮'"));

// --- 防回退 ---
check('R1 v32.92 303/史蒂夫仍在',
  ls.includes('function detonate303Stacks(target, state, p303, type)') &&
  ls.includes('const dmg = applyDamage(enemy, 6, state, player);'));
check('R2 v32.91 特效缩小 + 朝向修复',
  read('www/css/board.css').includes(':root { --fxm: .72; }') &&
  gm.split("setProperty('--fxang', angle + 'deg')").length - 1 === 6);
check('R3 v32.90 击杀字幕 + v32.89 增量快照',
  idx.includes('id="kill-subtitle"') && gm.includes('function isPlayerKill(d)') &&
  ls.includes('function buildStatePatch(room, next, boardChanged)'));
check('R4 v32.88 兑换码 / 队友托管',
  pv.includes("'李蝶100米': { pulls: 100") && ls.includes('function handlePveSetAllyAuto'));

fs.rmSync(tmp, { recursive: true, force: true });
const total = results.length, passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v32.93 TOTAL ${total} | PASS ${passed} | FAIL ${total - passed}`);
process.exit(passed === total ? 0 : 1);
