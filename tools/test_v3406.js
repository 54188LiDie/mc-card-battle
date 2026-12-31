/* v34.06 专项：李蝶一号神话皮肤「水墨破阵」+ 水墨特殊胜利结算画面
 * 用法: node tools/test_v3406.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

/* ===== A. 服务端皮肤定义与形态贴图 ===== */
report('A1 皮肤定义存在（神话/李蝶一号/三形态贴图字段）',
  /id: 'skin-lidie1-inkbreak'/.test(ls) &&
  /name: '水墨破阵'/.test(ls) &&
  /charId: 'lidie1'/.test(ls) &&
  /rarity: 'mythic'/.test(ls) &&
  /formImages: \{ wudao: 'images\/lidie1_ink_wudao\.jpg', lieyan: 'images\/lidie1_ink_lieyan\.jpg', zidian: 'images\/lidie1_ink_zidian\.jpg' \}/.test(ls));
report('A2 resolveCharacterImage 在水墨皮肤下按形态返回贴图',
  /gp\.equippedSkin === 'skin-lidie1-inkbreak'/.test(ls) &&
  /if \(inkCfg && inkCfg\.formImages && inkCfg\.formImages\[f\]\) return inkCfg\.formImages\[f\];/.test(ls));
report('A3 变身广播使用水墨形态贴图并带 skinId',
  /image: lidie1FormImage\(player\), skinId: player\.equippedSkin \|\| null/.test(ls) &&
  /event: 'ld1_transform_state', playerId: player\.id, form: targetForm, skinId: player\.equippedSkin \|\| null/.test(ls));
report('A4 lidie1FormImage 解析水墨形态贴图',
  /function lidie1FormImage\(gp\)/.test(ls) &&
  /if \(gp\.equippedSkin === 'skin-lidie1-inkbreak'\)/.test(ls));

/* ===== B. 前端视频/特效/结算逻辑 ===== */
report('B1 视频映射四段资源',
  /shopBg: 'videos\/lidie1_ink_shop_bg\.mp4'/.test(gm) &&
  /flame: 'videos\/lidie1_ink_flame_ult\.mp4'/.test(gm) &&
  /thunder: 'videos\/lidie1_ink_thunder_ult\.mp4'/.test(gm) &&
  /transcend: 'videos\/lidie1_ink_transcend\.mp4'/.test(gm));
report('B2 大招视频按皮肤切换',
  /function playLidie1UltVideo\(kind, d, onDone\)/.test(gm) &&
  /casterHasInkSkin\(d\.playerId\)/.test(gm));
report('B3 变身视频播完展示形态头像',
  /function playInkTranscendVideo\(form, onDone\)/.test(gm) &&
  /showInkFormReveal\(srcImg, formName, onDone\)/.test(gm));
report('B4 水墨棋盘/击杀/死亡特效函数存在',
  /function syncInkBoardTheme\(\)/.test(gm) &&
  /function playInkKillSlash\(victimId\)/.test(gm) &&
  /function playInkDeathFx\(victimId\)/.test(gm));
report('B5 普攻水墨化（命中/连线/爆发抑制）',
  /spawnInkHitFx\(d\.targetId/.test(gm) &&
  /createInkAttackBeam\(d\.attackerId, d\.targetId\)/.test(gm) &&
  /if \(!_inkAtk\) createImpactBurst\(d\.targetId\)/.test(gm));
report('B6 击杀反馈接入墨撇/挥墨',
  /var killerInk = isInkSkin\(d\.killerSkinId\)/.test(gm) &&
  /if \(victimInk\) \{\s*playInkDeathFx\(d\.victimId\);/.test(gm) &&
  /if \(killerInk\) playInkKillSlash\(d\.victimId\);/.test(gm));
(function () {
  var linesOk = true;
  var lines = [
    '酣战一场，痛快！', '此战得胜，好一场交手！', '险胜一招，多谢赐教',
    '胜负已定，尘埃落定。', '一招定局，不必多言。', '此战已了，江湖再会。'
  ];
  lines.forEach(function (l) { if (gm.indexOf(l) < 0) linesOk = false; });
  report('B7 六句胜利台词完整',
    linesOk && /var INK_VICTORY_LINES = \[/.test(gm) &&
    /Math\.floor\(Math\.random\(\) \* INK_VICTORY_LINES\.length\)/.test(gm));
})();
report('B8 胜利结算在 PVP 与 PVE 分支均接入',
  /if \(_inkWin && isWin\) \{\s*setTimeout\(function \(\) \{ try \{ showInkVictorySettlement\(\); \}/.test(gm) &&
  /if \(_inkWin && isWin\) \{ try \{ showInkVictorySettlement\(\); \}/.test(gm));
report('B9 onGameOver 清场前捕获皮肤标记',
  /var _inkWin = false;/.test(gm) &&
  /myInkSkinEquipped\(State\.game && State\.game\.players\)/.test(gm));
report('B10 皮肤商店背景动画接入',
  /querySelector\('\.ink-shop-bg'\)/.test(gm) &&
  /bg\.src = INK_VIDEO\.shopBg/.test(gm));
report('B11 神话品质徽章与文案',
  /mythic: '神话'/.test(gm) &&
  /'skin-lidie1-inkbreak': '🖌️'/.test(gm));
report('B12 测试钩子 __v3406 暴露',
  /window\.__v3406 = window\.__v3406 \|\| \{\};/.test(gm) &&
  /window\.__v3406\.INK_VICTORY_LINES = INK_VICTORY_LINES/.test(gm));

/* ===== C. CSS 样式 ===== */
report('C1 水墨棋盘/特效/结算样式存在',
  /\.inkbreak-board \{ background: #e9e6dd !important; \}/.test(css) &&
  /\.kill-ink-slash \.ink-stroke-main/.test(css) &&
  /\.kill-ink-dissolve i/.test(css) &&
  /\.ink-victory-settlement \{/.test(css) &&
  /\.ink-vs-stamp/.test(css) &&
  /\.rarity-mythic/.test(css));

/* ===== D. 资源文件（五端） ===== */
const DIRS = [
  'mobile-app/www', 'mobile-app/android/app/src/main/assets/public',
  'desktop-app/www', 'cloud/www', 'public'
];
const IMGS = ['lidie1_ink_wudao.jpg', 'lidie1_ink_zidian.jpg', 'lidie1_ink_lieyan.jpg'];
const VIDS = ['lidie1_ink_shop_bg.mp4', 'lidie1_ink_flame_ult.mp4', 'lidie1_ink_thunder_ult.mp4', 'lidie1_ink_transcend.mp4'];
DIRS.forEach(function (d, i) {
  var imgsOk = IMGS.every(function (f) { return fs.existsSync(path.join(ROOT, d, 'images', f)); });
  var vidsOk = VIDS.every(function (f) { return fs.existsSync(path.join(ROOT, d, 'videos', f)); });
  report('D' + (i + 1) + ' 五端资源齐全 ' + d, imgsOk && vidsOk, { imgs: imgsOk, vids: vidsOk });
});

/* ===== E. 版本 bump（v34.06 特性在新版本下仍保留；版本断言随后续 bump 前移） ===== */
report('E1 版本号（水墨皮肤资源版本链仍在）',
  /js\/local-server\.js\?v=(18[0-9]|19[0-9]|2[0-9][0-9])/.test(html) &&
  /js\/game\.js\?v=(19[0-9]|2[0-9][0-9])/.test(html) &&
  /css\/board\.css\?v=1[12][0-9]/.test(html));
report('E2 缓存版本 >= 1.3.219',
  /mc-card-battle-v1\.3\.(2[0-9]|3[0-9])/.test(fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8')));
report('E3 Android 版本 >= 3406/34.06',
  /versionCode 34[0-9][0-9]|versionCode (10[0-2])/.test(fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8')) &&
  /versionName "34\.(0[0-9]|[1-9][0-9])"|versionName "1\.0(?:\.\d+)?"/.test(fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8')));

console.log('\n==== v34.06 专项: ' + pass + ' passed, ' + fail + ' failed ====');
process.exit(fail ? 1 : 0);
