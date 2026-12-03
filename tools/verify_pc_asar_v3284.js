// v32.84 双端发版：PC portable exe + app.asar 内容校验
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const asar = require(path.join(ROOT, 'node_modules', '@electron', 'asar'));

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name + (detail ? ' | ' + detail : '')); }
  else { fail++; console.log('FAIL | ' + name + (detail ? ' | ' + detail : '')); }
}

const exePath = path.join(ROOT, 'desktop-app', 'dist', '破晓之战S6创世之力-PC版-32.84.0.exe');
const asarPath = path.join(ROOT, 'desktop-app', 'dist', 'win-unpacked', 'resources', 'app.asar');
report('A1 PC portable exe 存在且体积合理',
  fs.existsSync(exePath) && fs.statSync(exePath).size > 80 * 1024 * 1024,
  fs.existsSync(exePath) ? (fs.statSync(exePath).size / 1048576).toFixed(1) + ' MB' : 'missing');
report('A2 app.asar 存在', fs.existsSync(asarPath));

if (!fs.existsSync(asarPath)) {
  console.log('----');
  console.log('PC TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
  process.exit(1);
}

const list = asar.listPackage(asarPath).map(f => f.replace(/\\/g, '/').replace(/^\//, ''));
function extract(rel) {
  const hit = list.find(f => f.toLowerCase() === rel.toLowerCase()) || rel;
  try { return asar.extractFile(asarPath, hit.replace(/\//g, '\\')).toString('utf8'); }
  catch (e) { try { return asar.extractFile(asarPath, rel).toString('utf8'); } catch (e2) { return ''; } }
}

const idx = extract('www/index.html');
const sw = extract('www/sw.js');
const ls = extract('www/js/local-server.js');
const game = extract('www/js/game.js');
const board = extract('www/css/board.css');

// --- 版本 ---
report('V1 SW 缓存 v1.3.93', sw.includes('mc-card-battle-v1.3.93'));
report('V2 local-server.js?v=86', idx.includes('js/local-server.js?v=86'));
report('V3 game.js?v=97', idx.includes('js/game.js?v=97'));
report('V4 board.css?v=61', idx.includes('css/board.css?v=61'));

// --- v32.84 新逻辑 ---
report('B1 充能模型移除', !['lidie2ChargeOf', 'lidie2UseCharge', 'lidie2TickCharges', 'LIDIE2_CHARGE_MAX'].some(x => ls.includes(x)));
report('B2 被动随机减CD', ls.includes('function lidie2RandomCdReduce(player, room, state)'));
report('B3 剑气附魔+普攻伤害7', ls.includes('player.lidie2BladeAura = true') && ls.includes('applyDamage(target, 7, state, player, { noFloat: true })'));
report('B4 轻量广播 broadcastFx + fx_event', ls.includes('function broadcastFx(room, event)') && ls.includes("'fx_event'") && game.includes("'fx_event'"));
report('B5 前端 playLidie2Fx', game.includes('function playLidie2Fx(d)'));
report('D1 一闪原地虚影', game.includes('createL2ShadowPhantom(d.from.x, d.from.y)') && board.includes('@keyframes l2Phantom'));
report('D2 大招斩杀高亮', game.includes("btn.classList.add('l2-exec-ready')") && board.includes('@keyframes l2ExecPulse'));
report('E1 角色与技能未回归', ls.includes('李蝶二号分身') && ['blink_strike', 'dash_slash', 'blade_edge', 'shadow_twin'].every(s => ls.includes("case '" + s + "': {")));

console.log('----');
console.log('PC TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail === 0 ? 0 : 1);
