/**
 * v33.33 专项测试
 *  按用户提供的 5 个参考视频重做 Chara 技能特效：
 *   A) 真刀一段 = 飞行剑气光波（暗红核心 + 白月牙刃 + 像素拖尾）
 *   B) 真刀二段 = 位移斩击·锐利直线快速闪现 + 残影
 *   C) 二技能一段 = 白色锐利直线交叉斩击，攻击距离改 2（曼哈顿）
 *   D) 二技能二段 = 红白涂鸦旋球撞击 + 直线拖尾
 *   E) 大招斩击 = 红→黑→红 渐变粗斩带，seq 错峰
 *   F) 渲染预算：只用合成器属性、屏幕空间特效白名单、低配降级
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
report('VER local-server.js?v=195', idx.includes('js/local-server.js?v=195'));
report('VER js/game.js?v=224', idx.includes('js/game.js?v=224'));
report('VER board.css?v=118', idx.includes('css/board.css?v=118'));
report('VER SW v1.3.249', sw.includes('mc-card-battle-v1.3.249'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ============ A. 真刀一段：飞行剑气光波 ============ */
report('A1 createCharaCrescentQi 改为飞行剑气光波（含五层结构）',
  /el\.innerHTML = '<i class="csw-trail"><\/i><i class="csw-core"><\/i>' \+\s*\n?\s*'<i class="csw-body"><\/i><i class="csw-blade"><\/i><i class="csw-sparks"><\/i>'/.test(gm));
report('A2 飞行距离用 --cqa-travel 屏幕空间像素（已含 zoom，不再乘 fxz）',
  gm.includes("el.style.setProperty('--cqa-travel', Math.round(dist) + 'px')") &&
  !/cqa-travel[\s\S]{0,80}\* 0\.72/.test(gm));
report('A3 CSS 飞行剑气光波 keyframes + 暗红核心 + 白月牙刃存在',
  css.includes('@keyframes charaSwordWave') &&
  css.includes('.chara-crescent-qi .csw-core') &&
  css.includes('.chara-crescent-qi .csw-blade') &&
  css.includes('.chara-crescent-qi .csw-trail') &&
  css.includes('@keyframes cswCorePulse'));
report('A4 一段调用 createCharaCrescentQi 发射（保留施法者起点）',
  (/createCharaCrescentQi\(l2PieceCenter\(d\.ownerId\) \|\| a, b, false\)/.test(gm) ||
   /createCharaCrescentQi\(l2PieceCenter\(d\.ownerId\) \|\| a, b, false, ks\)/.test(gm)));
report('A5 提示文案改为剑气光波',
  gm.includes('🗡️【真刀·一段】剑气光波！'));

/* ============ B. 真刀二段：位移斩击锐利直线快速闪现 ============ */
report('B1 二段使用 chara-dash-flash 锐利直线快速闪现',
  (gm.includes("beam(a, b, 'chara-qi-beam stage2 chara-dash-flash', 0)") ||
   gm.includes("'chara-qi-beam stage2 chara-dash-flash' + (ks ? ' shadow' : '')")));
report('B2 位移残影沿路径生成 chara-dash-ghost（封顶5道）',
  gm.includes("var ghosts = Math.min(d.path.length, 5)") &&
  (gm.includes("beam(pc, gp, 'chara-dash-ghost', gi * 28)") ||
   gm.includes("'chara-dash-ghost' + (ks ? ' shadow' : '')")));
report('B3 CSS 闪现 0.24s + 残影 keyframes',
  css.includes('@keyframes charaDashFlash') &&
  /\.chara-dash-flash\s*\{[\s\S]{0,400}?animation: charaDashFlash \.24s/.test(css) &&
  css.includes('@keyframes charaDashGhost'));
report('B4 二段提示文案改为位移斩击',
  gm.includes('🗡️【真刀·二段】位移斩击！'));

/* ============ C. 二技能一段：白色锐利直线交叉斩击 + 攻击距离2 ============ */
report('C1 服务端下发 hitIds 供前端画斩击',
  gm.includes('d.hitIds') &&
  srv.includes('event: \'chara_spin_burst\', ownerId: player.id, x: player.position.x, y: player.position.y, hitIds: spinHitIds'));
report('C2 攻击距离改为曼哈顿 2 格（旧切比雪夫已移除）',
  srv.includes("Math.abs(t.position.x - player.position.x) + Math.abs(t.position.y - player.position.y) > 2") &&
  !srv.includes("Math.max(Math.abs(t.position.x - player.position.x), Math.abs(t.position.y - player.position.y)) > 2"));
report('C3 前端按命中目标生成白色直线斩（每个2道交叉）',
  gm.includes("[-0.38, 0.38].forEach") &&
  (gm.includes("beam(sx, ex, 'chara-spin-linear', s.delay)") ||
   gm.includes("'chara-spin-linear' + (ks ? ' shadow' : '')")));
report('C4 空挥退化为十字斩（4道）',
  gm.includes("[0, 45, 90, 135].forEach"));
report('C5 CSS 白色锐利直线斩 keyframes（合成器 scaleX）',
  css.includes('@keyframes charaSpinLinear') &&
  /charaSpinLinear[\s\S]{0,120}scaleX/.test(css));
report('C6 技能描述文本更新为 2 格内锐利剑风',
  srv.includes('向2格内目标斩出锐利剑风（曼哈顿距离2格内）'));
report('C7 提示文案改为锐利剑风斩',
  gm.includes('🌀【旋刀·一段】锐利剑风斩！'));

/* ============ D. 二技能二段：红白涂鸦旋球撞击 ============ */
report('D1 二段投出改为红白旋球 + 直线拖尾',
  (gm.includes("beam(sf, st, 'chara-spin-trail', 0)") || gm.includes("'chara-spin-trail' + (ks ? ' shadow' : '')")) &&
  (gm.includes("orb.className = 'chara-spin-orb'") || gm.includes("orb.className = 'chara-spin-orb' + (ks ? ' shadow' : '')")));
report('D2 旋球宽度取自投掷路径长度（v33.39 用原始 span 重建，兼容旧 hypot）',
  (gm.includes("orb.style.width = Math.round(spinLen) + 'px';") ||
   gm.includes("orb.style.width = Math.round(Math.hypot(st.x - sf.x, st.y - sf.y)) + 'px'")) &&
  gm.includes("orb.style.setProperty('--cqa'"));
report('D3 CSS 旋球用 conic-gradient 涂鸦 + 拖尾 keyframes',
  css.includes('repeating-conic-gradient') &&
  css.includes('@keyframes charaSpinOrb') &&
  css.includes('@keyframes charaSpinTrail'));
report('D4 提示文案改为血刃旋球',
  gm.includes('🌀【旋刀·二段】血刃旋球！'));

/* ============ E. 大招斩击：红→黑→红 渐变 ============ */
report('E1 大招斩击使用 redblack 变体（保留 white 兼容）',
  gm.includes("(d.color === 'white' ? 'white' : 'redblack')"));
report('E2 服务端下发 seq 段序号供错峰',
  srv.includes('seq: i,') &&
  /seq: \(typeof opts\.seq === 'number'\) \? opts\.seq : -1/.test(srv));
report('E3 前端按 seq%3 写 --seq 自定义属性',
  gm.includes("el.style.setProperty('--seq', d.seq % 3)"));
report('E4 CSS 红→黑→红 keyframes（4 阶段）',
  css.includes('@keyframes charaRedBlackSlash') &&
  css.includes('#080808') &&
  (css.match(/#ff3348/g) || []).length >= 3);
report('E5 seq 错峰 animation-delay（1/2 相位不同）',
  css.includes("--seq: 1\"] { animation-delay: 60ms") &&
  css.includes("--seq: 2\"] { animation-delay: 120ms"));

/* ============ F. 渲染预算 / 平台分档 ============ */
report('F1 屏幕空间新特效全部进白名单（只 scale --fxm）',
  ['chara-dash-flash','chara-dash-ghost','chara-spin-linear','chara-spin-trail','chara-spin-orb']
    .every(function (k) { return css.includes('#effects-layer > .' + k); }));
report('F2 白名单未对屏幕空间特效应用 --fxz（防二次缩放）',
  !/#effects-layer > \.chara-spin-orb[^}]*fxz/.test(css));
report('F3 低配/无障碍降级块存在（prefers-reduced-motion）',
  css.includes('@media (prefers-reduced-motion: reduce)') &&
  css.includes('.chara-dash-ghost,'));
report('F4 降级时关闭装饰层但保留核心斩击',
  css.includes('.chara-crescent-qi .csw-trail,') &&
  css.includes('animation-duration: .3s'));
report('F5 波弹结构一次注入，无逐帧字符串拼接（transform/opacity 动画）',
  !/requestAnimationFrame[\s\S]{0,50}csw-/.test(gm) &&
  /@keyframes charaSwordWave[\s\S]{0,300}transform/.test(css));

/* ============ G. 语法/兼容 ============ */
report('G1 旧月牙 keyframes 已替换为光波（无残留引用）',
  !css.includes('@keyframes charaCrescentQi'));
report('G2 beam 函数仍设置 --cqa（新斩击依赖它）',
  gm.includes("el.style.setProperty('--cqa', ang + 'deg')"));

console.log('\n=== 结果 ===');
console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
