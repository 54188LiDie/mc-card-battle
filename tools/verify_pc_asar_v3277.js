// v32.77 双端发版：PC portable exe + app.asar 内容校验
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const asar = require(path.join(ROOT, 'node_modules', '@electron', 'asar'));

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name + (detail ? ' | ' + detail : '')); }
  else { fail++; console.log('FAIL | ' + name + (detail ? ' | ' + detail : '')); }
}

const exePath = path.join(ROOT, 'desktop-app', 'dist', '破晓之战S6创世之力-PC版-32.82.0.exe');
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
const pve = extract('www/js/pve.js');
const game = extract('www/js/game.js');
const board = extract('www/css/board.css');
const mv2 = extract('www/css/mobile-v2.css');

report('A3 资源版本引用 v32.82',
  ['js/local-server.js?v=84', 'js/game.js?v=95', 'js/pve.js?v=16',
   'css/board.css?v=59', 'css/mobile-v2.css?v=20', 'css/battle-v3.css?v=17']
    .every(s => idx.includes(s)));
report('A4 SW 缓存名 1.3.91', sw.includes("CACHE_NAME = 'mc-card-battle-v1.3.91'"));
report('A6 v32.82 罪烨新皮肤在包内（定义/贴图/手机版禁自动镜头）',
  ls.includes("skin-zuiye-netherlord") && ls.includes("price: 1200") &&
  list.includes('www/images/zuiye_nether_lord.jpg') &&
  game.includes('function isTouchViewport()') && game.includes('if (isTouchViewport()) return;'));
report('A5 v32.81 潜能满级代码在包内（潜能表/血影分身/角色页展示）',
  ls.includes('const POTENTIAL_MAX_EFFECTS = {') && ls.includes("type: 'blood_clone'") &&
  ls.includes('function potMax(') && game.includes("s.type === 'blood_clone'") &&
  pve.includes('POTENTIAL_MAX_EFFECTS') && board.includes('.piece.blood-clone-unit'),
  'ls+' + (ls.length > 0) + ' pve+' + (pve.length > 0));

report('B1 抽卡视频 className 修复', pve.includes("className = 'pve-gacha-video'"));
report('B2 抽卡前置视频在包内',
  list.includes('www/videos/gacha_normal10.mp4') && list.includes('www/videos/gacha_source.mp4'));
report('B3 PVE 等级/突破函数在包内',
  ['levelUpRole', 'breakthroughRole', 'levelUpWeapon', 'breakthroughWeapon'].every(s => pve.includes(s)));
report('B4 天机屠龙炮 10000 伤害', ls.includes('10000'));
report('B5 右侧效果 dock 日志', game.includes('cib-fxlog'));
report('B6 村民国王角色与技能',
  ['villager_king', 'royal_scepter', 'heritage', 'kingdomTrigger'].every(s => ls.includes(s)));
report('B7 村民国王贴图', list.includes('www/images/villager_king.jpg'));
report('B8 史蒂夫贴图伪元素禁用',
  board.includes('.piece-body.piece-img::before') && board.includes('content: none !important'));
report('B9 平板 coarse pointer 查询',
  mv2.includes('(any-pointer: coarse)') && mv2.includes('(pointer: coarse)'));
report('B10 平板 3/4 列网格',
  mv2.includes('repeat(3, minmax(0, 1fr))') && mv2.includes('repeat(4, minmax(0, 1fr))'));

console.log('----');
console.log('PC TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail > 0 ? 1 : 0);
