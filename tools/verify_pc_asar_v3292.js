// v32.92 PC asar 验证：实体303强化 + 史蒂夫加强
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3292-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');

const gm = read('www/js/game.js');
const ls = read('www/js/local-server.js');
const idx = read('www/index.html');
const sw = read('www/sw.js');
const pkg = JSON.parse(read('package.json'));

// --- 版本 ---
check('版本 package.json 32.92.0', pkg.version === '32.92.0');
check('版本 SW v1.3.103', sw.includes('mc-card-battle-v1.3.103'));
check('版本 local-server?v=92 / game?v=106',
  idx.includes('js/local-server.js?v=92') && idx.includes('js/game.js?v=106'));

// --- 303 强化 ---
check('303-A 被动引爆 + 阈值 + 真伤',
  ls.includes('function detonate303Stacks(target, state, p303, type)') &&
  ls.includes('if (cnt < 3) return null;') &&
  ls.includes('10 + Math.floor(lostHp * 0.1)'));
check('303-B 血镰刷新CD（每回合限1次）',
  ls.includes('if (bsCorrosionHit && !player.skillFlags.bsCdRefresh)') &&
  ls.includes("player.skillCooldowns['blood_scythe'] = 0;"));
check('303-C 瞬身刀代码空间内翻倍',
  ls.includes('const fbDmg = fbInCodeSpace ? 20 : 10;'));
check('303-D 代码空间 CD5 + 攻击距离+1 + 负面+1',
  ls.includes("id: 'code_space', name: '代码空间', cd: 5,") &&
  ls.includes('const csRange = p303InCodeSpace(player, state) ? 1 : 0;'));
check('303-E 虚化净化 + 护盾',
  ls.includes('const shiftShield = Math.floor(shiftLostHp * 0.2);'));
check('303-F 回刀刷新移动',
  ls.includes('if (state.actionUsed) state.actionUsed.move = false;'));

// --- 史蒂夫加强 ---
check('STEVE-A 矿车方向位移+牵引6伤',
  ls.includes('矿车改为向一个方向位移最多4格，并牵引沿途目标') &&
  ls.includes('const dmg = applyDamage(enemy, 6, state, player);'));
check('STEVE-B 末影珍珠范围普攻+50%',
  ls.includes('player.pearlAoeAttack = true;') &&
  ls.includes("event: 'pearl_aoe_attack'"));
check('STEVE-C 门板2格8伤AOE',
  ls.includes('const doorResult = applyDamage(t, 8, state, player);'));

// --- 前端 ---
check('FE 前端技能文案 + 高亮方向选择',
  gm.includes("'minecart':        { type: 'position', range: 4") &&
  gm.includes("else if (skillId === 'minecart') hintText = '🚋【矿车】"));

// --- 防回退 ---
check('R1 v32.91 特效缩小 + 朝向修复',
  read('www/css/board.css').includes(':root { --fxm: .72; }') &&
  read('www/css/board.css').includes(':root { --fxang: 0deg; }') &&
  gm.split("setProperty('--fxang', angle + 'deg')").length - 1 === 6);
check('R2 v32.90 击杀字幕 + 特效缩放',
  idx.includes('id="kill-subtitle"') && gm.includes('function isPlayerKill(d)') &&
  gm.includes('function fxCellCenter(x, y)'));
check('R3 v32.89 增量快照 + 对象池',
  ls.includes('function buildStatePatch(room, next, boardChanged)') &&
  gm.includes('function fxTake(layer)'));

fs.rmSync(tmp, { recursive: true, force: true });
const total = results.length, passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v32.92 TOTAL ${total} | PASS ${passed} | FAIL ${total - passed}`);
process.exit(passed === total ? 0 : 1);
