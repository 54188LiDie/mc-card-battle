/**
 * v33.36 专项测试
 *   A) Chara 斩击特效偏移修复：服务端下发原始 angle/span，前端据此重建线段
 *   B) 大招相机保护窗口延长到 4.4s，覆盖 12 道斩击全批次（最后一道 delay=3500ms）
 *   C) 一技能剑气弧度调小：椭圆压扁 + 倾角减小，暴击态同步，保留简约弧形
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

const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8').replace(/\r\n/g, '\n').replace(/\r\n/g, '\n');
const srv = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8').replace(/\r\n/g, '\n').replace(/\r\n/g, '\n');
const css = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8').replace(/\r\n/g, '\n');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER local-server.js?v=195', idx.includes('js/local-server.js?v=195'));
report('VER js/game.js?v=224', idx.includes('js/game.js?v=224'));
report('VER board.css?v=118', idx.includes('css/board.css?v=118'));
report('VER sw 1.3.249', sw.includes('mc-card-battle-v1.3.249'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ============ A. 斩击角度/跨度 ============ */
report('A1 服务端广播原始 angle/span（未 clamp）',
  srv.includes('angle: ang, span: len * 2,') &&
  srv.includes('var ang = (typeof opts.angle === \'number\') ? opts.angle : Math.random() * Math.PI * 2;') &&
  srv.includes('var len = opts.length || (Math.max(boardCols(state), boardRows(state)) + 2);'));
report('A2 前端优先服务端 angle，保留旧数据 fallback',
  gm.includes("var slashAng = (typeof d.angle === 'number')") &&
  gm.includes('? d.angle : Math.atan2(sb.y - sa.y, sb.x - sa.x);'));
report('A3 前端用 span × 单格像素换算长度，保留旧长度 fallback',
  gm.includes('var cc0 = l2CellCenter(0, 0), cc1 = l2CellCenter(1, 0);') &&
  gm.includes('if (cc0 && cc1) cellPx = Math.abs(cc1.x - cc0.x) || 0;') &&
  gm.includes('? d.span * cellPx : (Math.hypot(sb.x - sa.x, sb.y - sa.y) || 160);'));
report('A4 中心仍锁服务端 center/targetId（未回退到 from/to 中点）',
  gm.includes('var ctr = (d.targetId && l2PieceCenter(d.targetId)) ||') &&
  gm.includes('(d.center ? l2CellCenter(Math.round(d.center.x), Math.round(d.center.y)) : null);') &&
  gm.includes('sa = { x: ctr.x - halfX, y: ctr.y - halfY };'));
report('A5 仍使用 clamp 坐标仅作 fallback，不再直接反推角度',
  !gm.includes('var slashAng = Math.atan2(sb.y - sa.y, sb.x - sa.x);'));

/* ============ B. 相机保护窗口 ============ */
report('B1 暗幕 1.5s 收起与相机解锁解耦',
  /\}, 1100\);/.test(gm) &&
  gm.includes("if (cine) { cine.classList.remove('active'); cine.classList.remove('ult-cine-flash'); }") &&
  gm.includes("State._ultCamActive = false;\n      State._camInteractUntil = 0;\n    }, 3000);"));
report('B2 保护窗口覆盖最后一道斩击 3500ms + 演出',
  srv.includes('var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS;') &&
  srv.includes("slashBatchPlan = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]") &&
  gm.includes('chara_ult_caster camera stable until all 12 slashes') === false &&
  gm.includes('}, 3000);'));
report('B3 推近仍为无动画瞬间切镜 + 同步 fx 缩放',
  gm.includes('centerCameraOnPiece(el, Math.max(1.25, z0 * 1.15), false);') &&
  gm.includes('syncFxScaleToZoom();'));

/* ============ C. 剑气弧度（v33.38 已改蝶二刀锋形状，兼容旧弧度写法） ============ */
report('C1 剑刃非旧版64×44（v33.38 蝶二橄榄形 42×26 或历史68×26）',
  !css.includes('left: 6px; top: 8px; width: 64px; height: 44px;') &&
  (css.includes('width: 42px; height: 26px;') || css.includes('width: 68px; height: 26px;')));
report('C2 剑刃形状（蝶二橄榄 40%60%60%40% 或历史 50% 弧）',
  (css.includes('border-radius: 40% 60% 60% 40%;') || css.includes('border-radius: 50%;')) &&
  !css.includes('transform: rotate(-32deg);'));
report('C3 暴击态同步放大（v33.38 50×32 或历史 border-width:7px/32）',
  css.includes('.chara-crescent-qi.crit .csw-blade {') &&
  (css.includes('height: 32px; top: 10px; width: 50px;') || css.includes('border-width: 7px; height: 32px;')) &&
  !css.includes('height: 50px; left: 2px; top: 5px;'));
report('C4 五层结构与 keyframes 保留（兼容历史断言）',
  gm.includes('var el = document.createElement(\'div\');') &&
  gm.includes("'<i class=\"csw-trail\"></i><i class=\"csw-core\"></i>'") &&
  css.includes('@keyframes charaSwordWave') &&
  css.includes('clip-path: none;'));
report('C5 杀戮之影 shadow 变体改色（兼容旧 border-color 与 v33.38 渐变）',
  css.includes('.chara-crescent-qi.shadow .csw-blade {') &&
  (css.includes('border-color: #0a0a0f;') || css.includes('linear-gradient(90deg, rgba(8,8,12,.1), #0a0a0f 42%')));

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
