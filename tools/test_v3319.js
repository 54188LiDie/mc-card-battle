/**
 * v33.19 专项测试：Sans 交互与特效打磨
 *  1) 龙骨炮两段式：第一步高亮发射点 + Undertale 像素骷髅炮台；第二步直接释放（跳过确认条）
 *  2) 修复 originX/originY 被覆盖的 bug（发射点坐标真正传到服务端）
 *  3) MISS 技能可用时蓝光高亮（renderSkillBar + updateSkillBar 实时同步）
 *  4) 骨刺标记由环状旋转骨头改为方形包裹边框 + 轻量（移除 bmSpin/bm-bone）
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
const bvCss = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER SW v1.3.251', swSrc.includes('mc-card-battle-v1.3.251'));
report('VER js/game.js?v=225', idxSrc.includes('js/game.js?v=225'));
report('VER board.css?v=118', idxSrc.includes('css/board.css?v=118'));
report('VER battle-v3.css?v=50', idxSrc.includes('css/battle-v3.css?v=50'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ================= 需求1：龙骨炮第一步高亮 + Undertale 骷髅炮台 ================= */
report('BB1 highlightCell 支持 sans-origin 类型',
  gameSrc.includes("else if (type === 'sans-origin') cellEl.classList.add('sans-origin')"));
report('BB2 第一步 clearHighlights + highlightCell(sans-origin)',
  /State\.sansBlasterOrigin = \{ x: x, y: y \};\s*State\.pendingSkillTarget = null;\s*clearHighlights\(\);\s*highlightCell\(x, y, 'sans-origin'\)/.test(gameSrc));
report('BB3 第一步召唤像素骷髅炮台 spawnSansBlasterGhost',
  /function spawnSansBlasterGhost\(x, y\)/.test(gameSrc) &&
  /highlightCell\(x, y, 'sans-origin'\);\s*spawnSansBlasterGhost\(x, y\);/.test(gameSrc));
report('BB4 发射点高亮 CSS .board-cell.sans-origin',
  bcss.includes('.board-cell.sans-origin') && bcss.includes('sansOriginPulse'));
report('BB5 Undertale 骷髅炮台 CSS（v33.21 贴图版 gb-skull-img）',
  bcss.includes('.sans-gb-ghost') &&
  (bcss.includes('.gb-skull') || bcss.includes('.gb-skull-img')) &&
  (bcss.includes('gbHover') || bcss.includes('gbSkullHover')));

/* ================= 需求2：第二步直接释放 + originX bug 修复 ================= */
report('BB6 第二步直接 releaseSkillNow 并 return（不走确认条）',
  (function () {
    var s = gameSrc.indexOf("// 第二步：本次点击为方向参考点，直接释放");
    var seg = s >= 0 ? gameSrc.slice(s, s + 700) : '';
    return seg.includes('originX: bbOrigin.x, originY: bbOrigin.y') &&
      seg.includes('releaseSkillNow({ fromBoard: true })') &&
      /releaseSkillNow\(\{ fromBoard: true \}\);\s*return;/.test(seg) &&
      !seg.includes('showSkillConfirmBar');
  })());
report('BB7 originX/originY 在第二步设置后未被通用逻辑覆盖',
  (function () {
    // 找到 bone_blaster 分支末尾的 return，确认其后的通用赋值不被 bone_blaster 命中
    var idx = gameSrc.indexOf("if (State.skillTargetId === 'bone_blaster')");
    var seg = gameSrc.slice(idx, idx + 1400);
    // 两段式分支内部应以 return; 结束（第二步），从而跳过后面的 State.pendingSkillTarget 通用覆盖
    var secondStepReturn = /releaseSkillNow\(\{ fromBoard: true \}\);\s*return;/.test(seg);
    return secondStepReturn;
  })());
report('BB8 releaseSkillNow 仍带 origin 下发服务端',
  gameSrc.includes("if (skillId === 'bone_blaster' && target.originX !== undefined)") &&
  gameSrc.includes('_skillPayload.originX = target.originX'));
report('BB9 取消选点时清理炮台与发射点',
  gameSrc.includes('State.sansBlasterOrigin = null; // v33.19 取消时清空龙骨炮发射点') &&
  gameSrc.includes('removeSansBlasterGhost();        // v33.19 移除未发射的龙骨炮炮台'));
report('BB10 发射瞬间骷髅张口 + 粗蓝激光束',
  gameSrc.includes("'sans-gb-ghost gb-firing'") && gameSrc.includes("'sans-gb-beam'") &&
  (bcss.includes('gbFire') || bcss.includes('gbSkullFire')) && bcss.includes('gbBeamFire'));

/* ================= 需求3：MISS 技能蓝光高亮 ================= */
report('MS1 renderSkillBar 给 sans_miss 加 sans-miss-ready（未锁定时）',
  gameSrc.includes("if (ability.id === 'sans_miss' && !myPlayer.sansMissLocked) btn.classList.add('sans-miss-ready')"));
report('MS2 updateSkillBar 实时同步蓝光（锁定移除/解锁添加）',
  /if \(ability\.id === 'sans_miss'\) \{[\s\S]{0,140}?btn\.classList\.remove\('sans-miss-ready'\)[\s\S]{0,80}?btn\.classList\.add\('sans-miss-ready'\)/.test(gameSrc));
report('MS3 MISS 蓝光 CSS .sans-miss-ready + 动画',
  bvCss.includes('.skill-btn.sans-miss-ready') && bvCss.includes('sansMissReadyGlow'));

/* ================= 需求4：骨刺标记方形边框 + 轻量 ================= */
report('BM1 boneMarkHtml 骨刺印记（v33.20 起为头顶交叉骨头，兼容旧方形边框）',
  /function boneMarkHtml\(stacks\)[\s\S]{0,500}?(bm-cross-a|'<div class="bm-frame"><\/div>' \+ corners)/.test(gameSrc));
report('BM2 boneMarkHtml 已移除环状骨头元素 bm-orbit/bm-bone',
  !/function boneMarkHtml\(stacks\)[\s\S]{0,500}?bm-orbit/.test(gameSrc) &&
  !/function boneMarkHtml\(stacks\)[\s\S]{0,500}?bm-bone/.test(gameSrc));
report('BM3 CSS 骨刺印记（v33.20 头顶 bm-cross + 层数分级，兼容旧方形边框）',
  (bcss.includes('.piece-bone-mark .bm-cross') && bcss.includes('[data-stacks="5"] .bm-cross') && bcss.includes('.bm-count')) ||
  (bcss.includes('.piece-bone-mark .bm-frame') && bcss.includes('[data-stacks="5"] .bm-frame') &&
   bcss.includes('.bm-corner') && bcss.includes('bmFramePulse')));
report('BM4 环状旋转动画 bmSpin 已移除（轻量化）',
  !bcss.includes('@keyframes bmSpin') && !bcss.includes('.bm-orbit') && !bcss.includes('.bm-bone'));
report('BM5 审判眼保留', bcss.includes('.piece-judgement-eye') && gameSrc.includes('piece-judgement-eye'));

console.log('\nTOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
