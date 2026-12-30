/**
 * v33.38 专项测试
 *   A) Chara 一技能剑气改成蝶二 3 技能（刀锋）同款橄榄形 + 横向渐变 + scaleX 拉伸；拖尾默认开启
 *   B) 皮肤（杀戮之影）剑气仅改黑红配色 + 红色拖尾，形状与主版一致
 *   C) 大招斩击「从无到有」：keyframes 从 scaleX(0) 生长到全长后再红→黑→红
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const srv = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER local-server.js?v=196', idx.includes('js/local-server.js?v=196'));
report('VER js/game.js?v=225', idx.includes('js/game.js?v=225'));
report('VER board.css?v=118', idx.includes('css/board.css?v=118'));
report('VER sw 1.3.251', sw.includes('mc-card-battle-v1.3.251'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ============ A. 一技能剑气 → 蝶二刀锋形状 ============ */
report('A1 蝶二刀锋参考形状存在（42×26 橄榄形 + 渐变 + scaleX 拉伸）',
  /\.l2-blade-wave \{[\s\S]{0,400}width: 42px;[\s\S]{0,40}height: 26px;/.test(css) &&
  css.includes('border-radius: 40% 60% 60% 40%;') &&
  /@keyframes l2BladeWave[\s\S]{0,320}scaleX\(1\.15\)/.test(css));
report('A2 Chara csw-blade 改为同款橄榄形（42×26 / 无 border / 渐变）',
  /\.chara-crescent-qi \.csw-blade \{[\s\S]{0,240}width: 42px; height: 26px;/.test(css) &&
  /\.chara-crescent-qi \.csw-blade \{[\s\S]{0,240}border: 0;/.test(css) &&
  /\.chara-crescent-qi \.csw-blade \{[\s\S]{0,260}linear-gradient\(90deg/.test(css) &&
  /\.chara-crescent-qi \.csw-blade \{[\s\S]{0,260}border-radius: 40% 60% 60% 40%;/.test(css));
report('A3 csw-blade 用蝶二同款横向拉伸动画 cswBladeStretch',
  css.includes('animation: cswBladeStretch .42s linear forwards') &&
  /@keyframes cswBladeStretch[\s\S]{0,220}scaleX\(\.4\)[\s\S]{0,120}scaleX\(1\.15\)/.test(css));
report('A4 拖尾层默认开启（主版也显示红色点阵拖尾）',
  /\.chara-crescent-qi \.csw-trail \{[\s\S]{0,160}display: block !important/.test(css) &&
  /\.chara-crescent-qi \.csw-trail \{[\s\S]{0,260}radial-gradient\(circle, rgba\(255,67,86/.test(css));
report('A5 保留五层 DOM 结构与飞行容器动画（兼容历史断言）',
  gm.includes("'<i class=\"csw-trail\"></i><i class=\"csw-core\"></i>'") &&
  gm.includes("'<i class=\"csw-body\"></i><i class=\"csw-blade\"></i><i class=\"csw-sparks\"></i>'") &&
  css.includes('@keyframes charaSwordWave'));

/* ============ B. 皮肤剑气黑红 + 拖尾 ============ */
report('B1 皮肤剑气同款橄榄形（与主版形状一致）',
  /\.chara-crescent-qi\.shadow \.csw-blade \{[\s\S]{0,220}border-radius: 40% 60% 60% 40%;/.test(css));
report('B2 皮肤剑气黑→暗红→亮红渐变（仅变黑红）',
  /\.chara-crescent-qi\.shadow \.csw-blade \{[\s\S]{0,240}linear-gradient\(90deg, rgba\(8,8,12,\.1\), #0a0a0f 42%, #b81228 78%, #ff3348 100%\)/.test(css));
report('B3 皮肤红色拖尾保留（display:block + 红色点阵）',
  /\.chara-crescent-qi\.shadow \.csw-trail \{[\s\S]{0,120}display: block !important/.test(css) &&
  /\.chara-crescent-qi\.shadow \.csw-trail \{[\s\S]{0,220}radial-gradient\(circle, #ff2d42/.test(css));

/* ============ C. 大招斩击从无到有 ============ */
report('C1 红黑斩击 keyframes 从 scaleX(0) 起手',
  /@keyframes charaRedBlackSlash \{[\s\S]{0,220}0%[\s\S]{0,160}scaleX\(0\)/.test(css) &&
  css.includes('transform: rotate(var(--cqa,0deg)) scaleX(0);'));
report('C2 红黑斩击生长到全长后才红黑红（38% 全长 + 62% 黑 + 84% 红）',
  /@keyframes charaRedBlackSlash \{[\s\S]{0,600}38%[\s\S]{0,160}scaleX\(1\)/.test(css) &&
  /@keyframes charaRedBlackSlash \{[\s\S]{0,900}62%[\s\S]{0,160}#080808/.test(css) &&
  /@keyframes charaRedBlackSlash \{[\s\S]{0,1200}84%[\s\S]{0,160}scaleX\(1\)/.test(css));
report('C3 皮肤斩击同样从 scaleX(0) 生长',
  /@keyframes charaShadowSlash \{[\s\S]{0,220}0%[\s\S]{0,160}scaleX\(0\) scaleY\(\.2\)/.test(css) &&
  /@keyframes charaShadowSlash \{[\s\S]{0,600}36%[\s\S]{0,160}scaleX\(1\) scaleY\(1\.15\)/.test(css));
report('C4 斩击仍用 transform-origin:0 50%（从左端生长）与 .5s 动画（v33.40）',
  /\.chara-qi-beam,[\s\S]{0,260}transform-origin: 0 50%/.test(css) &&
  css.includes('animation: charaRedBlackSlash .22s ease-out forwards'));
report('C5 旧「一使用就整条」写法移除（scaleX(.1) 起手 / shadow scaleX(.04) 起手）',
  !css.includes('transform: rotate(var(--cqa,0deg)) scaleX(.1);') &&
  !css.includes('transform: rotate(var(--cqa,0deg)) scaleX(.04) scaleY(.25);'));

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
