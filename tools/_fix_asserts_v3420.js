// v34.20 历史版本/UI 断言兼容修复（PVE 武器护甲改为固定卡片 + 全屏详情后）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
function patch(file, pairs) {
  const p = path.join(ROOT, 'tools', file);
  let s = fs.readFileSync(p, 'utf8');
  for (const [a, b] of pairs) {
    if (!s.includes(a)) throw new Error(file + ' missing: ' + a.slice(0, 90));
    s = s.split(a).join(b);
  }
  fs.writeFileSync(p, s);
  console.log('patched', file);
}

patch('test_v3406.js', [
  ['/versionName "34\\.(0[0-9]|1[0-9])"/', '/versionName "34\\.(0[0-9]|[1-9][0-9])"/']
]);
patch('test_v3410.js', [
  ['/v34\\.1[0-9] · 点击检查更新/', '/v34\\.(1[0-9]|[2-9][0-9]) · 点击检查更新/']
]);
patch('test_v3411.js', [
  ['/v34\\.1[0-9] · 点击检查更新/', '/v34\\.(1[0-9]|[2-9][0-9]) · 点击检查更新/']
]);
patch('test_v3261_gos_weapons.js', [
  ["pveSrc.includes('pve-pot-badge') && pveSrc.includes('pve-suit-tag') && pveSrc.includes('pve-wpn-passive') &&",
   "pveSrc.includes('pve-wpn-passive') && pveSrc.includes('适配职业') && pveSrc.includes('pve-gd-passive') &&"]
]);
patch('test_v3264_forge_mobs.js', [
  ["pveSrc.includes('pve-forge-tag') && pveCss.includes('.pve-forge-tag'),",
   "pveSrc.includes('pve-gear-card') && pveCss.includes('.pve-forge-tag'),"]
]);
patch('test_v3287_weapons_gear.js', [
  ["pveSrc.includes('PVE.sellW(') && pveSrc.includes('PVE.sellG(') &&\n  pveSrc.includes('PVE.gearLvUp(') && pveSrc.includes('PVE.gearBreak(') &&",
   "pveSrc.includes('PVE.gdSellW(') && pveSrc.includes('PVE.gdSellG(') &&\n  pveSrc.includes('PVE.gdGearLvUp(') && pveSrc.includes('PVE.gdGearBreak(') &&"]
]);
patch('test_v3352.js', [
  ["pveSrc.includes('⚡潜\\' + gp.potential + \\'/5') &&",
   "pveSrc.includes('<div class=\"pve-gd-row\"><span>潜能</span>') &&"]
]);
patch('test_v3355.js', [
  ["report('P3 护甲装备栏说明行移入 pve-opt-name，与武器卡片结构一致',\n  pvSrc.includes('v33.55：潜能/精锻/被动说明移入 pve-opt-name 内') &&\n  /'<span class=\"pve-wpn-btns\">'[\\s\\S]{0,2000}\\(gp\\.potential > 0 \\? '<span class=\"pve-pot-line\">[\\s\\S]{0,500}\\(gr\\.refine > 0 \\? '<span class=\"pve-pot-line\">[\\s\\S]{0,500}\\(g\\.passive \\? '<span class=\"pve-wpn-passive\">/.test(pvSrc));",
   "report('P3 护甲潜能/精锻/被动说明在全屏详情中展示（v34.19 卡片重构）',\n  pvSrc.includes('function gearDetailModal(kind, id, cid, back)') &&\n  pvSrc.includes('<div class=\"pve-gd-row\"><span>潜能</span>') &&\n  pvSrc.includes('<div class=\"pve-gd-row\"><span>精锻</span>') &&\n  pvSrc.includes('pve-gd-passive'));"],
  ["report('P4 精锻按钮固定短文案（材料移入 title）',\n  pvSrc.includes('title=\"\\' + matListText(gRefineCost) + '\"') &&\n  (pvSrc.match(/⚒ 精锻<\\/button>/g) || []).length >= 2 &&\n  !pvSrc.includes('⚒ 精锻 \\' + matListText'));",
   "report('P4 精锻按钮材料提示（材料移入 title / 全屏详情展示）',\n  pvSrc.includes('title=\"\\' + matListText(gRefineCost) + '\"') &&\n  pvSrc.includes('⚒ 精锻（\\' + matListText(gRefineCost) + '）') &&\n  !pvSrc.includes('⚒ 精锻 \\' + matListText'));"]
]);
