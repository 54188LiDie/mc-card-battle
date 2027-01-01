/* v33.71 专项：九张新 BOSS 贴图 + 岛主二阶段突脸/剧情杀 + 开战 Jump Scare + 登录后健康提示 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const au = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8');
const pcss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const scss = fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 版本 ============ */
report('VER v33.71 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.259') &&
  html.includes('js/game.js?v=230') && html.includes('js/local-server.js?v=201') &&
  html.includes('js/pve.js?v=61') && html.includes('js/audio.js?v=33') &&
  html.includes('css/pve.css?v=44') && html.includes('css/style.css?v=27') &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ============ ① 九张贴图落地（五端）============ */
const IMAGES = [
  'boss_tide_centurion.jpg', 'boss_mist_hunter.jpg', 'boss_iron_admiral.jpg',
  'boss_mire_matron.jpg', 'boss_landslide_giant.jpg', 'boss_flame_marquis.jpg',
  'boss_dual_priest.jpg', 'boss_grinn_lord_p1.jpg', 'boss_grinn_lord_p2.jpg'
];
const ENDPOINTS = [
  'mobile-app/www',
  'mobile-app/android/app/src/main/assets/public',
  'desktop-app/www', 'cloud/www', 'public'
];
IMAGES.forEach(function (img) {
  var ok = ENDPOINTS.every(function (d) {
    return fs.existsSync(path.join(ROOT, d, 'images', img));
  });
  report('IMG ' + img + ' 五端齐备', ok);
});

/* ============ ② pve.js 图鉴 + CG 引用 ============ */
const PVE_MAP = {
  boss_tide_centurion: 'boss_tide_centurion.jpg',
  boss_mist_hunter: 'boss_mist_hunter.jpg',
  boss_iron_admiral: 'boss_iron_admiral.jpg',
  boss_mire_matron: 'boss_mire_matron.jpg',
  boss_landslide_giant: 'boss_landslide_giant.jpg',
  boss_flame_marquis: 'boss_flame_marquis.jpg',
  boss_dual_priest: 'boss_dual_priest.jpg',
  boss_grinn_lord: 'boss_grinn_lord_p1.jpg'
};
Object.keys(PVE_MAP).forEach(function (id) {
  var needle = "id: '" + id + "', name:";
  var idx = pv.indexOf(needle);
  var line = idx >= 0 ? pv.slice(idx, idx + 220) : '';
  report('PVE ' + id + ' 图鉴贴图', line.includes("images/" + PVE_MAP[id]), { line: line.slice(0, 140) });
});
// CG image（八关 cg 行）
const CG_NAMES = {
  '滩头百夫长': 'boss_tide_centurion.jpg', '雾影猎手': 'boss_mist_hunter.jpg',
  '铁壁提督': 'boss_iron_admiral.jpg', '腐沼母巫': 'boss_mire_matron.jpg',
  '山崩巨汉': 'boss_landslide_giant.jpg', '烈焰侯爵': 'boss_flame_marquis.jpg',
  '双相神官': 'boss_dual_priest.jpg', '格灵之主': 'boss_grinn_lord_p1.jpg'
};
Object.keys(CG_NAMES).forEach(function (name) {
  var needle = "cg: { name: '" + name + "'";
  var idx = pv.indexOf(needle);
  var line = idx >= 0 ? pv.slice(idx, idx + 220) : '';
  report('CG ' + name + ' 贴图', line.includes("images/" + CG_NAMES[name]), { line: line.slice(0, 140) });
});
report('CG 13-8 标记 jumpScare', /cg: \{ name: '格灵之主'[^}]*jumpScare: true/.test(pv));

/* ============ ③ local-server.js BOSS 贴图 ============ */
const LS_MAP = {
  boss_tide_centurion: 'boss_tide_centurion.jpg',
  boss_mist_hunter: 'boss_mist_hunter.jpg',
  boss_iron_admiral: 'boss_iron_admiral.jpg',
  boss_mire_matron: 'boss_mire_matron.jpg',
  boss_landslide_giant: 'boss_landslide_giant.jpg',
  boss_flame_marquis: 'boss_flame_marquis.jpg',
  boss_dual_priest: 'boss_dual_priest.jpg',
  boss_grinn_lord: 'boss_grinn_lord_p1.jpg'
};
Object.keys(LS_MAP).forEach(function (id) {
  var mobId = 'mob_' + id; // 服务端 mob_id = mob_ + boss_xxx
  var re = new RegExp(id + ":\\s*\\{ id: '" + mobId + "'[^\\n]*images/" + LS_MAP[id].replace(/\./g, '\\.'));
  report('LS ' + id + ' 服务端贴图', re.test(ls));
});

/* ============ ④ 二阶段换图 + 剧情杀 ============ */
report('P2 二阶段换图 boss_grinn_lord_p2.jpg',
  ls.includes("const P2_IMAGE = 'images/boss_grinn_lord_p2.jpg'") &&
  ls.includes('lord.character.image = P2_IMAGE'));
report('P2 广播带 image/jumpScare/victims',
  /event: 'island_phase2'[\s\S]{0,160}image: P2_IMAGE[\s\S]{0,120}jumpScare: true/.test(ls) &&
  ls.includes('victims: storyVictims'));
report('P2 剧情杀全员血量减半',
  ls.includes('var after = Math.max(1, Math.floor(before / 2))') &&
  ls.includes('p.hp = after;') && ls.includes('p.team !== 0'));
report('P2 剧情杀施加流血3层',
  /applyBleed\(p, 3, state, lord, 4\)/.test(ls));
report('P2 剧情杀显式走死亡判定（铁律）',
  /checkDeath\(room, state, p, lord\)/.test(ls));
report('P2 剧情杀清空护盾',
  /p\.shield = 0;[\s\S]{0,80}applyBleed/.test(ls));

/* ============ ⑤ 前端 Jump Scare + 事件 ============ */
report('FE island_phase2 事件分发',
  gj.includes("case 'island_phase2':") && gj.includes('handleIslandPhase2Event(d)'));
report('FE 二阶段突脸调用 showJumpScare',
  /function handleIslandPhase2Event[\s\S]{0,400}showJumpScare\(image, \{ duration: 1500, scream: true/.test(gj));
report('FE 通用 Jump Scare 函数导出',
  gj.includes('window.showJumpScare = function') && gj.includes('gos-jumpscare'));
report('FE CG 开战 Jump Scare 接入',
  pv.includes('cg.jumpScare && typeof window.showJumpScare') && pv.includes("window.showJumpScare(cg.image"));
report('FE 剧情杀 Toast 提示',
  gj.includes('全军血量减半，陷入流血'));
report('FE 棋子贴图刷新（二阶段换图即时生效）',
  /function handleIslandPhase2Event[\s\S]{0,600}scheduleUIRender\(\)/.test(gj));

/* ============ ⑥ 鬼叫音效 ============ */
report('SFX ghost_scream.wav 五端齐备',
  ENDPOINTS.every(function (d) { return fs.existsSync(path.join(ROOT, d, 'sounds', 'ghost_scream.wav')); }));
report('SFX SAMPLE_LIB 注册 ghostScream',
  au.includes("ghostScream: 'sounds/ghost_scream.wav'"));
report('SFX 突脸超大声播放（volume 2.4）',
  gj.includes("AudioSystem.play('ghostScream', 2.4)"));

/* ============ ⑦ CSS 样式 ============ */
report('CSS Jump Scare 动画类齐备',
  pcss.includes('.gos-jumpscare') && pcss.includes('@keyframes jsFaceZoom') &&
  pcss.includes('@keyframes jsFlash') && pcss.includes('@keyframes jsShake'));
report('CSS 二阶段震屏类',
  gj.includes('island-phase2-shake') && pcss.includes('@keyframes jsShake'));

/* ============ ⑧ 登录后健康提示 ============ */
report('INFO welcome 调用健康提示',
  /case 'welcome'[\s\S]{0,2600}showHealthWarningOnce\(\)/.test(gj));
report('INFO 健康提示文案完整',
  gj.includes('本游戏含有少量恐怖元素，心脏病、高血压、光敏性癫痫等患者请勿游玩。'));
report('INFO 会话内仅提示一次（sessionStorage）',
  gj.includes("'s7_health_warning_shown'") && gj.includes('sessionStorage.getItem(KEY)') &&
  gj.includes('sessionStorage.setItem(KEY'));
report('INFO 健康提示确认按钮',
  gj.includes('我已了解，继续游戏') && gj.includes('health-warning-btn'));
report('CSS 健康提示样式',
  scss.includes('.health-warning-overlay') && scss.includes('.health-warning-box'));

/* ============ ⑨ 残留占位贴图检查 ============ */
report('CLEAN 十三章 BOSS 不再用占位贴图',
  !/boss_tide_centurion[^\n]*boss_grinn_commander/.test(ls + pv) &&
  !/boss_grinn_lord[^\n]*boss_grinn_flagship/.test(ls + pv) &&
  !/cg: \{ name: '格灵之主'[^\n]*boss_grinn_flagship/.test(pv));

console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
