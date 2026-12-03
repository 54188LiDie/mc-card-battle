// v32.50 PC asar 校验
const asar = require('@electron/asar');
const fs = require('fs');
const path = require('path');

const exeDir = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/desktop-app/dist';
let asarPath = null;
for (const f of fs.readdirSync(exeDir)) {
  if (f.startsWith('win-unpacked')) { asarPath = path.join(exeDir, f, 'resources', 'app.asar'); break; }
}
if (!asarPath || !fs.existsSync(asarPath)) { console.log('NO asar found'); process.exit(2); }
console.log('asar:', asarPath);

const rawFiles = asar.listPackage(asarPath);
const norm = rawFiles.map(p => p.replace(/\\/g, '/'));
function read(name) {
  const hit = rawFiles.find(p => p.replace(/\\/g, '/').endsWith(name));
  return hit ? asar.extractFile(asarPath, hit.replace(/^\\/, '')).toString('utf8') : '';
}
const server = read('js/local-server.js');
const game = read('js/game.js');
const html = read('index.html');
const swjs = read('sw.js');
const pkg = asar.extractFile(asarPath, 'package.json').toString('utf8');

const checks = [];
const C = (d, ...c) => checks.push([d, c.every(Boolean)]);

C('P1 package.json 版本 32.50.0', pkg.includes('32.50.0'));
C('P2 版本参数 v66/v72/battle-v3?v=6',
  html.includes('js/local-server.js?v=76'), html.includes('js/game.js?v=86'), html.includes('css/battle-v3.css?v=6'));
C('P3 SW 1.3.60', swjs.includes('mc-card-battle-v1.3.60'));
C('P4 闪避服务端（dodge_request/handleDodgeRequest/dodgeArmed）',
  server.includes("case 'dodge_request':"), server.includes('function handleDodgeRequest'),
  (server.match(/state\.dodgeArmed === /g) || []).length >= 3);
C('P5 闪避前端（dodge_result/dodge_armed/triggerDodgeKey/updateDodgeArmedUI）',
  game.includes("case 'dodge_result':"), game.includes("case 'dodge_armed':"),
  game.includes('function triggerDodgeKey('), game.includes('function updateDodgeArmedUI('));
C('P6 safeSfx 定义在 State 之前', game.indexOf('function safeSfx(name)') > 0 &&
  game.indexOf('function safeSfx(name)') < game.indexOf('const State = {'));
C('P7 点目标即释放（releaseSkillNow(fromBoard)+canCastSkillNow+三处）',
  game.includes('function releaseSkillNow(opts)'), game.includes('function canCastSkillNow(skillId)'),
  (game.match(/releaseSkillNow\(\{ fromBoard: true \}\)/g) || []).length >= 3);
C('P8 取消常驻 + 确认开关',
  game.includes('function showSkillCancelOnly()'), game.includes('window.toggleSkillConfirm'),
  html.includes('id="skill-confirm-toggle"'), html.includes('id="btn-skill-cancel"'));
C('P9 流畅度（scheduleCameraWrite/_camBoundsCache/_lastBoardKey）',
  game.includes('function scheduleCameraWrite()'), game.includes('_camBoundsCache'), game.includes('_lastBoardKey'));
C('P10 既有系统（侵凌/HP_BALANCE_MULT/罪烨/创世/口令）',
  server.includes('elemStrike'), server.includes('HP_BALANCE_MULT'), server.includes("'zui_ye': {"),
  server.includes('function mergeGenesisCards'), server.includes('verify_password'));
C('P11 关键资源（index/game/sw/6贴图/music）',
  norm.some(p => p.endsWith('/www/index.html')), norm.some(p => p.endsWith('/www/sw.js')),
  ['zuiye','ice_mage','druid','creeper','wanderer','drowned_king'].every(i => norm.some(p => p.endsWith('/www/images/' + i + '.jpg'))),
  norm.some(p => p.includes('/www/music/')));

let ok = 0;
for (const [d, r] of checks) { if (r) ok++; console.log((r ? 'PASS' : 'FAIL') + ' | ' + d); }
console.log('\n========== verify_pc_asar_v3250: ' + ok + '/' + checks.length + ' ==========');
process.exit(ok === checks.length ? 0 : 1);
