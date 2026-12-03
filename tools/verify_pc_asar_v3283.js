// v32.83 双端发版：PC portable exe + app.asar 内容校验
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const asar = require(path.join(ROOT, 'node_modules', '@electron', 'asar'));

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name + (detail ? ' | ' + detail : '')); }
  else { fail++; console.log('FAIL | ' + name + (detail ? ' | ' + detail : '')); }
}

const exePath = path.join(ROOT, 'desktop-app', 'dist', '破晓之战S6创世之力-PC版-32.83.0.exe');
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
const sty = extract('www/css/style.css');
const dv2 = extract('www/css/desktop-v2.css');

// --- 版本 ---
report('V1 SW 缓存 v1.3.92', sw.includes('mc-card-battle-v1.3.92'));
report('V2 local-server.js?v=85', idx.includes('js/local-server.js?v=85'));
report('V3 game.js?v=96', idx.includes('js/game.js?v=96'));
report('V4 board.css?v=60', idx.includes('css/board.css?v=60'));
report('V5 style.css?v=6', idx.includes('css/style.css?v=6'));

// --- A 李蝶二号分身 ---
report('A1 lidie2 角色定义', /'lidie2': \{ id: 'lidie2', name: '李蝶二号分身'/.test(ls) && ls.includes('hp: 54, maxHp: 54, attack: 4'));
report('A2 四技能 case', ['blink_strike', 'dash_slash', 'blade_edge', 'shadow_twin'].every(s => ls.includes("case '" + s + "': {")));
report('A3 商店 + AI 池', ls.includes("{ id: 'lidie2', name: '李蝶二号分身'") && ls.split('AI_CHAR_POOL = [')[1].includes("'lidie2'"));
report('A4 贴图 lidie2.jpg', list.some(f => /lidie2\.jpg$/i.test(f)));
report('A5 演出特效 JS+CSS', game.includes('createL2ShadowTrail') && game.includes('createL2BloodSplash') && game.includes('createL2WindRing') && board.includes('l2-shadow-trail') && board.includes('l2-blood-splash'));
report('A6 刀锋剑气 tick', ls.includes('function tickBladeWaves(room, state)') && ls.includes('tickBladeWaves(room, state);'));

// --- B AI 不移动修复 ---
report('B1 出牌上限 + 收尾兜底', ls.includes('const AI_MAX_CARDS_PER_TURN = 2;') && ls.includes('4.95 v32.83 AI 不移动修复'));
report('B2 AI 异常自愈', ls.includes("console.error('[AI回合异常]'"));

// --- C 罪烨 ---
report('C1 焚烬 7+10% / X斩 5+20%', ls.includes('const abDmg = 7 + Math.floor(abMissing * 0.1);') && ls.includes('const xDmg = 5 + Math.floor((abTarget.maxHp - abTarget.hp) * 0.2);'));
report('C2 罪烨燃烧无上限', ls.includes("const unlimited = effect && effect.source === 'zui_ye';"));

// --- D PC 全屏 ---
report('D1 desktop-v2.css 在 asar 内', !!dv2 && dv2.length > 100);
report('D2 index 引用', idx.includes('css/desktop-v2.css?v=1'));
report('D3 作用域限定', dv2.includes('@media (min-width: 769px) and (pointer: fine) and (any-pointer: fine)'));

// --- E PVE 接管 ---
report('E1 接管函数 + 路由', ls.includes('function handlePveTakeover(ws, player, data)') && ls.includes("case 'pve_takeover':"));
report('E2 checkDeath 可接管分支', ls.includes('canTakeover: true,') && ls.includes('小队全灭'));
report('E3 myId 归属操控单位', ls.includes('myId: effId,'));
report('E4 前端接管界面', idx.includes('id="takeover-overlay"') && game.includes('function showTakeoverOverlay(data)') && game.includes('function requestTakeover(playerId)'));

console.log('----');
console.log('PC TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
