// 目标选择一致性诊断：前端选格/选子白名单 ↔ 高亮分支 ↔ 服务端技能表/单目标表
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const G = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const S = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');

function idsFromLine(text, startMarker) {
  const i = text.indexOf(startMarker);
  if (i < 0) return [];
  // 条件语句可能跨多行：一直扫到 "{" 结束
  let j = text.indexOf('{', i);
  const slice = text.slice(i, j < 0 ? Math.min(i + 4000, text.length) : j);
  const out = [];
  const re = /skillId === '([a-z0-9_]+)'/g;
  let m;
  while ((m = re.exec(slice))) out.push(m[1]);
  return out;
}

// 1) 进入 cell 选目标的白名单
const cellList = idsFromLine(G, "if (skillId === 'ender_pearl' || skillId === 'grant_shield'");
// 2) 进入 piece 选目标的白名单
const pieceList = idsFromLine(G, "if (skillId === 'flying_knife' || skillId === 'trident'");
// 3) 单独硬编码 fragment：form_strike smash / arrow_ult flash
// 4) 高亮分支里出现过的技能
const hlSeg = G.slice(G.indexOf('function highlightSkillTargets'), G.indexOf('function highlightSkillTargets') + 60000);
const hlSet = new Set();
{ const re = /skillId === '([a-z0-9_]+)'/g; let m; while ((m = re.exec(hlSeg))) hlSet.add(m[1]); }
// 5) 服务端全部技能 id（CHARACTER_DEFINITIONS 内的 skills 数组）
const allSkills = new Set();
{ const re = /\{ id: '([a-z0-9_]+)', name: '[^']*', cd: \d+/g; let m;
  while ((m = re.exec(S))) allSkills.add(m[1]); }
// 6) 服务端单目标表
const singleLine = S.slice(S.indexOf('const singleTargetSkills = ['), S.indexOf('const singleTargetSkills = [') + 400);
const singleSet = new Set();
{ const re = /'([a-z0-9_]+)'/g; let m; while ((m = re.exec(singleLine))) singleSet.add(m[1]); }
// 7) 服务端每个 case 是否读 targetX / targetId
function caseBody(id) {
  const i = S.indexOf("case '" + id + "':");
  if (i < 0) return '';
  let j = S.indexOf("\n    case '", i + 5);
  if (j < 0) j = i + 4000;
  return S.slice(i, Math.min(j, i + 6000));
}

const cellSet = new Set(cellList), pieceSet = new Set(pieceList);
const targSkills = new Set([...cellSet, ...pieceSet]);

console.log('== cell 白名单 (' + cellSet.size + ') ==\n' + [...cellSet].join(', '));
console.log('\n== piece 白名单 (' + pieceSet.size + ') ==\n' + [...pieceSet].join(', '));
console.log('\n== 服务端技能总数: ' + allSkills.size);

console.log('\n---- 问题1：进选目标流程但高亮函数无分支（玩家看不到可点范围） ----');
[...targSkills].forEach(id => { if (!hlSet.has(id)) console.log('  MISS-HL ' + id + (cellSet.has(id) ? ' [cell]' : ' [piece]')); });

console.log('\n---- 问题2：服务端标为 singleTarget 但前端走 cell 流程（可能传坐标但服务端要 id） ----');
[...cellSet].forEach(id => {
  if (singleSet.has(id)) {
    const b = caseBody(id);
    console.log('  ' + id + ' single=1 | case读targetX:' + /targetX/.test(b) + ' 读targetId:' + /targetId/.test(b));
  }
});

console.log('\n---- 问题3：piece 白名单技能，高亮分支是否存在 ----');
[...pieceSet].forEach(id => console.log('  ' + id + ' hl=' + hlSet.has(id) + ' single=' + singleSet.has(id)));

console.log('\n---- 问题4：高亮函数有分支但没进任何选目标白名单（高亮但点不动） ----');
[...hlSet].forEach(id => {
  if (!targSkills.has(id) && allSkills.has(id)) console.log('  ORPHAN-HL ' + id);
});

console.log('\n---- 问题5：服务端技能表里带"指向目标"关键词但前端完全没有选目标流程 ----');
const noTarget = [];
allSkills.forEach(id => {
  if (targSkills.has(id)) return;
  const i = S.indexOf("{ id: '" + id + "', name: '");
  if (i < 0) return;
  const line = S.slice(i, S.indexOf('\n', i));
  if (/一个目标|目标造成|对.{0,6}敌人|点击敌人|选择目标|对一个敌人/.test(line)) noTarget.push(id + ' :: ' + line.replace(/\s+/g, ' ').slice(0, 110));
});
noTarget.forEach(x => console.log('  ' + x));
