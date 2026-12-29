/**
 * v33.21 专项测试：龙骨炮特效精修
 *  1) 用户透明贴图替换 CSS 绘制骷髅炮头（images/sans_blaster_skull.png，去黑底 alpha）
 *  2) 贴图朝向：rotate(-90deg) 把朝下的嘴转成朝右对准 --fxang 激光方向
 *  3) 激光加粗（24px + 9px 内芯 + 扩散光晕）
 *  4) 大招多重动态齐射：副炮位错落 + 副光束 + 中心汇聚 nova + 去重
 *  5) 地图选点高亮格用贴图骷髅水印
 *  6) 版本断言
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

const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const skullPath = path.join(WWW, 'images', 'sans_blaster_skull.png');

/* ================= 版本 ================= */
report('VER SW v1.3.250', swSrc.includes('mc-card-battle-v1.3.250'));
report('VER local-server.js?v=195 (未改)', idxSrc.includes('js/local-server.js?v=195'));
report('VER js/game.js?v=224', idxSrc.includes('js/game.js?v=224'));
report('VER board.css?v=118', idxSrc.includes('css/board.css?v=118'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ================= 贴图 ================= */
report('IMG1 骷髅贴图文件存在且非空', fs.existsSync(skullPath) && fs.statSync(skullPath).size > 2000);
// 校验是有效 PNG 且带 alpha 通道（IHDR 色彩类型 6 = RGBA）
if (fs.existsSync(skullPath)) {
  const buf = fs.readFileSync(skullPath);
  const isPng = buf.slice(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const colorType = isPng ? buf[25] : -1;
  report('IMG2 PNG 带 alpha 通道（已去黑底）', isPng && (colorType === 6 || colorType === 4), { isPng, colorType });
} else { report('IMG2 PNG 带 alpha 通道（已去黑底）', false, 'missing'); }

report('GB1 gbSkullHtml 用贴图 img 替代 CSS 骷髅',
  gameSrc.includes("'<img class=\"gb-skull-img\" src=\"images/sans_blaster_skull.png\" alt=\"\" draggable=\"false\">'") &&
  !gameSrc.includes('<div class="gb-skull">'));
report('GB2 CSS .gb-skull-img 引用贴图',
  bcss.includes('.gb-skull-img') && bcss.includes('sans_blaster_skull.png'));
report('GB3 贴图朝向 rotate(-90deg)（嘴朝下→右对准 --fxang）',
  /\.sans-gb-ghost \.gb-skull-img\s*\{[^}]*transform:\s*rotate\(-90deg\)/.test(bcss));
report('GB4 容器仍按 --fxang 旋转',
  /\.sans-gb-ghost\s*\{[^}]*transform:\s*rotate\(var\(--fxang, 0deg\)\)/.test(bcss));
report('GB5 炮头发光 drop-shadow + 悬停/发射/出场动画保留',
  bcss.includes('gbSkullHover') && bcss.includes('gbSkullFire') && bcss.includes('gbSkullAppear') &&
  /\.gb-skull-img\s*\{[^}]*drop-shadow/.test(bcss));

/* ================= 粗激光 ================= */
report('BEAM1 主激光加粗到 24px',
  /\.sans-gb-beam\s*\{[^}]*height:\s*24px/.test(bcss));
report('BEAM2 白色内芯加粗到 9px',
  /\.sans-gb-beam-core\s*\{[^}]*height:\s*9px/.test(bcss));
report('BEAM3 扩散光晕增强（26px/48px 双层）',
  bcss.includes('0 0 26px 9px') && bcss.includes('0 0 48px 16px'));
report('BEAM4 gbBeamFire 峰值 30px',
  /@keyframes gbBeamFire[\s\S]{0,140}?height:\s*30px/.test(bcss));

/* ================= 大招多重动态齐射 ================= */
report('ULT1 召唤阶段生成外圈错落副炮位',
  // v33.23 起改为旋转圆状：内圈副炮 gb-orbit-sub（保留旧外圈副炮兼容）
  (gameSrc.includes('gb-sub') && gameSrc.includes('[-9, 9].forEach') && bcss.includes('gbSubOrbit')) ||
  (gameSrc.includes('gb-orbit-sub') && bcss.includes('sans-orbit-disc')));
report('ULT2 副炮规模缩放入场（--gb-scale）',
  (gameSrc.includes("setProperty('--gb-scale', scale)") ||
   gameSrc.includes("setProperty('--gb-scale', '0.58')")) && bcss.includes('--gb-scale'));
report('ULT3 发射阶段多重副光束（4 条，off ±5/±11）',
  gameSrc.includes('var subDefs = [') && gameSrc.includes('off: -5') &&
  gameSrc.includes('off: 11') && gameSrc.includes("className = 'sans-gb-beam sub'"));
report('ULT4 中心汇聚 nova 爆发',
  gameSrc.includes('scheduleSansJudgeNova') && gameSrc.includes('sans-judge-nova') &&
  bcss.includes('novaBurst'));
report('ULT5 nova 去重（同 tick 六发只放一次）',
  /var _sansJudgeNovaPending = false;[\s\S]{0,420}?if \(_sansJudgeNovaPending\) return;/.test(gameSrc));
report('ULT6 nova 放射星芒样式（conic-gradient + mask）',
  /\.sans-judge-nova::after\s*\{[^}]*repeating-conic-gradient[^}]*mask-image/.test(bcss));

/* ================= 地图高亮贴图 ================= */
report('HL1 sans-origin ::after 用贴图背景',
  /\.board-cell\.sans-origin::after\s*\{[^}]*background:\s*url\('images\/sans_blaster_skull\.png'\)/.test(bcss));
report('HL2 已移除 emoji 💀 水印',
  !/sans-origin::after\s*\{[^}]*content:\s*'💀'/.test(bcss));

/* ================= 回归：旧机制字符串仍在 ================= */
report('REG1 服务端大招召唤/下回合齐射未回退',
  gameSrc.includes('sans_blaster_summon') && gameSrc.includes('clearSansBlasterRing'));
report('REG2 MISS 弹窗窗口动态未回退',
  gameSrc.includes('var winMs = (data && data.windowMs) || 500;'));

console.log('\nTOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
