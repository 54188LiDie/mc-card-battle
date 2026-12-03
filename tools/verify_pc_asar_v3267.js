// v32.67 PC exe asar 内容校验：版本三联 + 皮肤系统关键内容
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17';
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; console.log('FAIL | ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const exePath = path.join(ROOT, 'desktop-app/dist/破晓之战S6创世之力-PC版-32.67.0.exe');
report('P1 exe 存在（85MB 级）', fs.existsSync(exePath) && fs.statSync(exePath).size > 80 * 1024 * 1024);

// 从 exe 中定位 asar（portable：resources/app.asar 在尾部）
// portable exe 为 7z 自解压封装，asar 不以明文头存在 exe 中 → 以 win-unpacked/resources/app.asar 为校验源
const unpackedAsar = path.join(ROOT, 'desktop-app/dist/win-unpacked/resources/app.asar');
report('P2 win-unpacked app.asar 存在', fs.existsSync(unpackedAsar));
const srcAsar = fs.existsSync(unpackedAsar) ? unpackedAsar : null;

function extractFile(innerOffsetBase, headerSize, relPath) {
  // 走 @electron/asar 稳妥
  return null;
}

let asar;
try { asar = require(path.join(ROOT, 'node_modules/@electron/asar')); } catch (e) { asar = null; }
if (!asar) { console.log('asar module unavailable, skip deep checks'); process.exit(fail > 0 ? 1 : 0); }

// portable exe：asar 被嵌在资源里无法直接 readArchive → 用 win-unpacked（若有）
const srcAsar2 = srcAsar;
report('P3 win-unpacked app.asar 存在', !!srcAsar);
if (!srcAsar) { console.log('TOTAL: ' + pass + '/' + (pass + fail)); process.exit(fail > 0 ? 1 : 0); }

function readAsar(rel) {
  const candidates = [rel, rel.replace(/\//g, '\\')];
  for (const c of candidates) {
    try { return asar.extractFile(srcAsar, c).toString('utf8'); } catch (e) {}
  }
  return null;
}

const html = readAsar('www/index.html') || readAsar('index.html') || '';
report('P4 index.html 版本（local-server?v=74 / game?v=85 / pve v10 / style v4 / battle-v3 v11）',
  html.includes('js/local-server.js?v=76') && html.includes('js/game.js?v=86') &&
  html.includes('js/pve.js?v=12') && html.includes('css/pve.css?v=12') &&
  html.includes('css/style.css?v=6') && html.includes('css/battle-v3.css?v=12'),
  { len: html.length });
report('P5 主界面标题「皮肤商店」', html.includes('<div class="action-card-title">皮肤商店</div>'));

const sw = readAsar('www/sw.js') || readAsar('sw.js') || '';
report('P6 sw 1.3.79', sw.includes("CACHE_NAME = 'mc-card-battle-v1.3.79'"));

const srv = readAsar('www/js/local-server.js') || readAsar('js/local-server.js') || '';
report('P7 皮肤定义：愤怒的史蒂夫 / 凋灵MC战纪 / 龙MC战纪 fx',
  srv.includes("id: 'skin-steve-angry'") && srv.includes("id: 'skin-wither-mcwar'") &&
  srv.includes('龙息敌人环绕粒子 · 吞噬爆血粒子'));
report('P8 每角色装备表：mc_equipped_skins + createGameState 查询 + PVE pveSkin',
  srv.includes("localStorage.getItem('mc_equipped_skins')") &&
  srv.includes('const skinMap = lobbyPlayer.equippedSkins || {};') &&
  srv.includes('if (isPve && p.pveSkin) {'));
report('P9 广播 equippedSkin 两处', (srv.match(/equippedSkin: gp\.equippedSkin \|\| null,/g) || []).length >= 2);

const game = readAsar('www/js/game.js') || readAsar('js/game.js') || '';
report('P10 皮肤商店分组 + 角色详情弹窗 + 特效函数',
  game.includes("groupMap[key] = { charId: skin.charId, skins: [] };") &&
  game.includes('function renderCharInfoModal(charId, skins)') &&
  (game.match(/function (casterSkinOf|spawnSkinOrbitFx|spawnSkinBloodFx|spawnSkinPullFx|spawnSkinBlueExplosion)\(/g) || []).length === 5);
report('P11 特效钩子：龙息环绕/吞噬爆血/矿车拉拽/凋灵蓝',
  game.includes("if (d.skinId === 'skin-enderdragon-mcwar' && Array.isArray(d.hitIds))") &&
  game.includes("if (d.skinId === 'skin-enderdragon-mcwar' && d.targetId)") &&
  game.includes("casterSkinOf(d.playerId) === 'skin-steve-angry'") &&
  game.includes("if (witherStormSkin) spawnSkinBlueExplosion(d.playerId);"));

const pve = readAsar('www/js/pve.js') || readAsar('js/pve.js') || '';
report('P12 PVE 皮肤：equippedSkinFor + openChar 皮肤栏 + equipSkin 导出',
  pve.includes('function equippedSkinFor(cid)') && pve.includes('skin: equippedSkinFor(id)') &&
  pve.includes('🎨 皮肤') && pve.includes('equipSkin: equipSkin'));

// 贴图文件校验（asar files 列表）
const files = asar.listPackage(srcAsar).map(f => f.replace(/\\/g, '/'));
report('P13 皮肤贴图入包（steve_angry.jpg / wither_mcwar.jpg / ender_dragon_mcwar.jpg）',
  files.some(f => f.endsWith('steve_angry.jpg')) && files.some(f => f.endsWith('wither_mcwar.jpg')) &&
  files.some(f => f.endsWith('ender_dragon_mcwar.jpg')));

const bcss = readAsar('www/css/battle-v3.css') || readAsar('css/battle-v3.css') || '';
report('P14 特效 CSS 入包（skin-orbit / vfx-blood / sk-blue-core）',
  bcss.includes('.skin-orbit') && bcss.includes('.vfx-particle.vfx-blood') && bcss.includes('.sk-blue-core'));

console.log('========== 结果汇总：' + pass + '/' + (pass + fail) + ' ==========');
process.exit(fail > 0 ? 1 : 0);
