// v33.04 专项：第七章《遗页》PVE 关卡整合
// 覆盖：章节/关卡/剧情对白/编年史/怪物图鉴/武器/服务端Boss技能/素材/场景样式
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, cond, detail) {
  if (cond) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const pve = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const srv = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');

/* ============ 1. 章节与关卡 ============ */
report('S1 CHAPTERS 新增第七章遗页且开放',
  /\{\s*id:\s*7,\s*name:\s*'遗页',\s*icon:\s*'📖',\s*open:\s*true/.test(pve));
const stagesBlock = pve.slice(pve.indexOf("id: '7-1'"), pve.indexOf("id: '7-1'") + 3200);
report('S2 STAGES 含 7-1 ~ 7-5 五关',
  ['7-1','7-2','7-3','7-4','7-5'].every(id => stagesBlock.includes("id: '" + id + "'")));
report('S3 五关全部使用 archive 地图',
  (stagesBlock.match(/map:\s*'archive'/g) || []).length === 5,
  { count: (stagesBlock.match(/map:\s*'archive'/g) || []).length });
report('S4 7-5 为章末Boss关且发放无名之羽',
  /id:\s*'7-5'[\s\S]*?boss:\s*true[\s\S]*?weapon:\s*'w7_nameless_quill'/.test(stagesBlock));
report('S5 7-5 CG 使用入场关键帧图片',
  /id:\s*'7-5'[\s\S]*?cg:\s*\{[\s\S]*?image:\s*'images\/ch7_entry_cg\.jpg'/.test(stagesBlock));
report('S6 每关均配置前/后剧情',
  ['s7_1_pre','s7_1_post','s7_2_pre','s7_2_post','s7_3_pre','s7_3_post','s7_4_pre','s7_4_post','s7_5_pre','s7_5_post']
    .every(k => stagesBlock.includes(k)));

/* ============ 2. 剧情对白与编年史 ============ */
const dlgKeys = ['s7_1_pre','s7_1_post','s7_2_pre','s7_2_post','s7_3_pre','s7_3_post','s7_4_pre','s7_4_post','s7_5_pre','s7_5_post'];
report('D1 DIALOGUES 含 10 段第七章对白',
  dlgKeys.every(k => new RegExp("(^|\\s)" + k + "\\s*:").test(pve)));
report('D2 核心主题句「被记住，是恩赐，也是判词」在场',
  pve.includes('被记住，是恩赐，也是判词'));
report('D3 「四十九轮」执笔者设定在场',
  pve.includes('四十九轮'));
report('D4 「灰，去了哪里」世界观钩子在场',
  pve.includes('灰，去了哪里'));
report('D5 结尾「有人替你记得，你曾存在」在场',
  pve.includes('有人替你记得'));
report('D6 对白使用 archive 场景氛围',
  (pve.match(/scene:\s*'archive'/g) || []).length >= 10,
  { count: (pve.match(/scene:\s*'archive'/g) || []).length });
report('D7 CHRONICLE_ORDER 追加 epic_ch7',
  /\{\s*key:\s*'epic_ch7'/.test(pve));
report('D8 EPIC_CHRONICLE 含 epic_ch7 标题卡',
  /epic_ch7\s*:\s*\[[\s\S]*?THE UNWRITTEN PAGE/.test(pve));
report('D9 epic_ch7 并入 DIALOGUES 供 runDialogue 消费',
  /CHRONICLE_ORDER\.forEach\(function \(c\) \{ DIALOGUES\[c\.key\] = EPIC_CHRONICLE\[c\.key\]; \}\)/.test(pve));

/* ============ 3. 怪物图鉴与武器 ============ */
const mobBlock = pve.slice(pve.indexOf('boss_enderdragon: {'), pve.indexOf('boss_enderdragon: {') + 3000);
report('M1 MONSTER_DEFS 追加 3 小怪 + 3 Boss',
  ['ash_zombie','page_wraith','ink_blot','boss_index_silent','boss_ink_queen','boss_nameless']
    .every(id => new RegExp("(^|\\s)" + id + "\\s*:").test(mobBlock)));
report('M2 执笔者图鉴使用裁切立绘',
  /boss_nameless:[\s\S]*?image:\s*'images\/mob_boss_nameless\.jpg'/.test(mobBlock));
report('M3 新增 6★武器「无名之羽」定义',
  /w7_nameless_quill:\s*\{[\s\S]*?star:\s*6/.test(pve));
report('M4 无名之羽进入 6★武器池',
  /WEAPON_POOL[\s\S]*?'w7_nameless_quill'/.test(pve));

/* ============ 4. 服务端地图与Boss ============ */
report('L1 MAP_DEFINITIONS 新增 archive 灰烬圣所地图',
  /'archive':\s*\{[\s\S]*?name:\s*'灰烬圣所'/.test(srv));
const srvMob = srv.slice(srv.indexOf('ash_zombie:'), srv.indexOf('ash_zombie:') + 3000);
report('L2 PVE_MONSTER_DEFS 追加 6 种敌人',
  ['ash_zombie','page_wraith','ink_blot','boss_index_silent','boss_ink_queen','boss_nameless']
    .every(id => srvMob.includes(id + ':')));
report('L3 三个Boss均配置 bossSkills',
  (srvMob.match(/bossSkills:\s*\[/g) || []).length === 3,
  { count: (srvMob.match(/bossSkills:\s*\[/g) || []).length });
report('L4 执笔者含无视护甲/范围/治疗三技能',
  /boss_nameless:[\s\S]*?ignoreArmor:\s*true[\s\S]*?kind:\s*'nova'[\s\S]*?kind:\s*'heal'/.test(srvMob));
report('L5 服务端实现 heal 类型Boss技能（目标自身）',
  /ready\.kind === 'heal'[\s\S]*?targets\.push\(me\)/.test(srv));
report('L6 heal 技能只回血、不误伤玩家',
  /if \(ready\.kind === 'heal'\)[\s\S]*?me\.hp \+= amt[\s\S]*?return;/.test(srv));
report('L7 heal 回血有上限且广播 heal 事件',
  /Math\.min\(want,\s*Math\.max\(0,\s*me\.maxHp - me\.hp\)\)/.test(srv) &&
  /source:\s*'pve_boss_skill'/.test(srv));

/* ============ 5. 场景样式与CG ============ */
report('C1 pve.css 新增 scene-archive 氛围',
  /\.gos-dlg\.scene-archive \.gos-dlg-atmos\s*\{/.test(css));
report('C2 archive 氛围使用星紫顶光+余烬微光+墨黑底',
  /rgba\(106,\s*76,\s*147/.test(css) && /rgba\(198,\s*83,\s*42/.test(css) && /#0c0a14/.test(css));
report('C3 CG 图片层 .gos-cg-art 已定义',
  /\.gos-cg-art\s*\{[\s\S]*?background-size:\s*cover/.test(css));
report('C4 有图CG隐藏emoji避免遮挡立绘',
  /\.gos-cg\.has-art \.gos-cg-icon\s*\{\s*display:\s*none/.test(css));
report('C5 showBossCg 支持 cg.image 并加 has-art 类',
  /cg\.image \? '\s*has-art'\s*:/.test(pve) && /cg\.image \? '<div class="gos-cg-art"/.test(pve));

/* ============ 6. 素材文件 ============ */
const IMGS = [
  ['mobile-app/www/images/mob_boss_nameless.jpg', '执笔者立绘'],
  ['mobile-app/www/images/ch7_entry_cg.jpg', '入场CG'],
  ['mobile-app/www/images/ch7_archive_bg.jpg', '灰烬圣所背景'],
  ['desktop-app/www/images/mob_boss_nameless.jpg', 'PC 执笔者立绘'],
  ['desktop-app/www/images/ch7_entry_cg.jpg', 'PC 入场CG']
];
IMGS.forEach(([rel, label]) => {
  const fp = path.join(ROOT, rel);
  let ok = false;
  try { ok = fs.existsSync(fp) && fs.statSync(fp).size > 10000; } catch (e) {}
  report('F 素材存在: ' + label, ok);
});
report('F6 概念图水印已裁切（立绘高度<原图1536）', (() => {
  try {
    const b = fs.readFileSync(path.join(ROOT, 'mobile-app/www/images/mob_boss_nameless.jpg'));
    // JPEG SOF0 高度解析
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xFF) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
        return b.readUInt16BE(i + 5) < 1536;
      }
      i += 2 + b.readUInt16BE(i + 2);
    }
  } catch (e) {}
  return false;
})());

console.log('\n==== v33.04 专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
process.exit(fail ? 1 : 0);
