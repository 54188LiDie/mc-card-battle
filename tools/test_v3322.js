/**
 * v33.22 专项测试：MISS 技能按钮脱离回合限制，随时可用
 *  1) useSkill 入口对 sans_miss 跳过 !isMyTurn 拦截
 *  2) updateSkillBar：MISS 按钮非回合不置灰，仅锁定/CD 时禁用
 *  3) MISS 显示 ready 不受 isMyTurn 限制
 *  4) 服务端 case 'sans_miss' / handleSansMissResponse 不检查回合（未改，防回退）
 *  5) 版本断言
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
const srvSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER SW v1.3.249', swSrc.includes('mc-card-battle-v1.3.249'));
report('VER js/game.js?v=224', idxSrc.includes('js/game.js?v=224'));
report('VER local-server.js?v=195 (未改)', idxSrc.includes('js/local-server.js?v=195'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ================= useSkill 入口放行 ================= */
report('MISS1 useSkill 回合拦截对 sans_miss 放行',
  /if \(!isMyTurn && skillId !== 'sans_miss' && (skillId !== 'ld1_guard'|!_guardFree)\) \{\s*showToast\('不是你的回合', 'error'\);\s*return;\s*\}/.test(gameSrc));
report('MISS2 放行注释说明（受击响应技）',
  gameSrc.includes('MISS 是受击响应技') && gameSrc.includes('跳过回合拦截'));

/* ================= 技能栏按钮状态 ================= */
report('MISS3 按钮非回合不置灰（ready 分支含 sans_miss）',
  /else if \(isMyTurn \|\| ability\.id === 'sans_miss'\)/.test(gameSrc) &&
  gameSrc.includes('MISS 为非回合可用的受击响应技'));
report('MISS4 按钮 disabled 仅看锁定/CD，不看回合',
  /btn\.disabled = \(ability\.id === 'sans_miss'\)\s*\?\s*\(!!myPlayer\.sansMissLocked \|\| cd > 0\)\s*:\s*\(!isMyTurn \|\| cd > 0 \|\| usedThisTurn\)/.test(gameSrc));
report('MISS5 蓝光高亮仍随锁定状态同步',
  gameSrc.includes("if (ability.id === 'sans_miss')") &&
  gameSrc.includes("btn.classList.remove('sans-miss-ready')") &&
  gameSrc.includes("btn.classList.add('sans-miss-ready')"));

/* ================= 服务端防回退 ================= */
report('SRV1 case sans_miss 受击窗口内直接响应',
  /case 'sans_miss':[\s\S]{0,260}?handleSansMissResponse\(ws, player, \{\}\)/.test(srvSrc));
report('SRV2 handleSansMissResponse 不检查回合',
  /function handleSansMissResponse\(ws, player, data\) \{[\s\S]{0,300}?if \(!pd \|\| pd\.targetId !== player\.id\) return;/.test(srvSrc) &&
  !/function handleSansMissResponse[\s\S]{0,400}?currentPlayerIndex/.test(srvSrc));
report('SRV3 锁定中仍给提示（保留2秒惩罚）',
  srvSrc.includes("send(ws, 'error', { message: '【MISS】锁定中，2秒后恢复' })"));

/* ================= 前端响应链路 ================= */
// v33.28 起技能按钮 onclick 带第三参数（Chara 双段 stage），MISS 仍走 use_skill 路径
report('FE1 MISS 点击走 use_skill（非直接 response，交给服务端统一判定）',
  /btn\.onclick = \(\) => useSkill\(ability\.id/.test(gameSrc));
report('FE2 弹窗按钮仍走 sans_miss_response',
  gameSrc.includes("send('sans_miss_response', {})"));

console.log('\nTOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
