// v32.85 双端发版：PC portable exe + app.asar 内容校验（蝶二大招CD1/刀锋30/流血20%易伤）
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const asar = require(path.join(ROOT, 'node_modules', '@electron', 'asar'));

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name + (detail ? ' | ' + detail : '')); }
  else { fail++; console.log('FAIL | ' + name + (detail ? ' | ' + detail : '')); }
}

const exePath = path.join(ROOT, 'desktop-app', 'dist', '破晓之战S6创世之力-PC版-32.85.0.exe');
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

report('V1 SW 缓存 v1.3.94', sw.includes('mc-card-battle-v1.3.94'));
report('V2 local-server.js?v=87', idx.includes('js/local-server.js?v=87'));
report('V3 game.js?v=98', idx.includes('js/game.js?v=98'));

report('B1 大招魂影双生 cd:1', /id: 'shadow_twin', name: '魂影双生', cd: 1,/.test(ls));
report('B2 刀锋剑气伤害30', ls.includes('applyDamage(hit, 30, state, owner)') && !ls.includes('applyDamage(hit, 15, state, owner)'));
report('B3 流血附加20%易伤', ls.includes("ampPct: 0.2, label: '流血易伤', source: 'lidie2_bleed'"));
report('B4 前端刀锋提示30', game.includes('对该方向宽3格内所有目标造成30伤害'));
report('C1 v32.84 逻辑未回归', ls.includes('function lidie2RandomCdReduce(player, room, state)') && ls.includes('player.lidie2BladeAura = true'));

console.log('----');
console.log('PC TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail === 0 ? 0 : 1);
