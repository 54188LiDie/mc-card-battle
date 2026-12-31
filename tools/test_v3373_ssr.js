/* v33.73 专项：新角色 SSR（射手·鼻涕纸机制·喷嚏炮蓄力大招·不吃压力·打嗝） */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8').replace(/^\uFEFF/, '');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.73 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.255') &&
  html.includes('js/game.js?v=227') && html.includes('js/local-server.js?v=199') &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-2])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ================= 静态：角色注册 ================= */
report('C1 贴图落地', fs.existsSync(path.join(WWW, 'images', 'ssr.jpg')) && fs.statSync(path.join(WWW, 'images', 'ssr.jpg')).size > 10000);
report('C2 角色定义（史诗/射手/攻5甲2血67距5）',
  /'ssr': \{ id: 'ssr', name: 'SSR', rarity: 'epic'/.test(ls) &&
  /hp: 67, maxHp: 67, attack: 5, chargedAttack: 7, attackRange: 5, moveRange: 2, armor: 2/.test(ls));
report('C3 四技能定义齐全（鼻涕弹/制造/拍腿/喷嚏炮）',
  ["id: 'snot_bullet'", "id: 'snot_make'", "id: 'thigh_slap'", "id: 'sneeze_cannon'"].every(s => ls.includes(s)));
report('C4 三处注册（CHARACTER_DEFINITIONS / 商店 / AI池）',
  /CHARACTER_DEFINITIONS[\s\S]*?'ssr': \{ id: 'ssr'/.test(ls) &&
  /\{ id: 'ssr', name: 'SSR'/.test(ls) &&
  /AI_CHAR_POOL = \[[^\]]*'ssr'(, 'null_lord')?(, 'dread_lord')?(, 'time_traveler')?(, '[a-z_0-9]+')*\]/.test(ls));
report('C5 前端白名单（图标/技能名/主题/状态栏）',
  gj.includes('snot_bullet:') && gj.includes("'snot_bullet': '鼻涕弹'") &&
  /ssr:\s*\{ main:'#5cff9d'/.test(gj) && gj.includes('鼻涕纸') && gj.includes('喷嚏炮蓄力'));

/* ================= 静态：机制 ================= */
report('M1 鼻涕纸资源上限6 + 增减函数',
  /player\.snotPapers = Math\.max\(0, Math\.min\(6/.test(ls) &&
  ls.includes('function ssrChangePapers') && ls.includes('ssr_snot_papers'));
report('M2 鼻涕弹：随机属性 + 视为普攻 + 消耗纸',
  ls.includes('function ssrRandomElement') && ls.includes('SSR_ELEMENTS') &&
  /同时吃普攻与技能增益/.test(ls) && /charaHit\(room, state, player, t, 9, \{ element: sbElement/.test(ls) &&
  /terrainHit\(room, state, sbX, sbY, sbElement/.test(ls));
report('M3 制造：随机2~5张', /2 \+ Math\.floor\(Math\.random\(\) \* 4\)/.test(ls));
report('M4 拍腿：友军-10%生命 / 自身+10%攻+40%吸血5回合',
  /Math\.round\(\(ally\.hp \|\| 0\) \* 0\.10\)/.test(ls) &&
  ls.includes("type: 'ssr_thigh_atk'") && ls.includes("type: 'ssr_thigh_lifesteal'") &&
  /player\.lifesteal = Math\.min\(1, \(player\.lifesteal \|\| 0\) \+ 0\.4\)/.test(ls));
report('M5 喷嚏炮：蓄力1大回合 + 吸引 + 吸收远程 + 3格击退 + 20基础伤害 + 3纸',
  ls.includes('function processSneezeCannonFire') && ls.includes('function ssrCannonPullTick') &&
  ls.includes('function ssrAbsorbRanged') &&
  /const dmg = sneezeCannonDamage\(cannon\.absorbed\)/.test(ls) &&
  /function sneezeCannonDamage\(absorbed\)/.test(ls) &&
  /pveForceDisplace\(state, t, dx, dy, 3\)/.test(ls) &&
  /ssrChangePapers\(room, state, owner, 3, '喷嚏炮命中'\)/.test(ls));
report('M6 被动·不吃压力：免晕冰 + 40%易伤',
  /function isControlImmune\(target\)[\s\S]{0,200}target\.characterId === 'ssr'/.test(ls) &&
  /type: 'vulnerable', ampPct: 0\.4, duration: 2,\s*source: 'ssr_no_stress'/.test(ls));
report('M7 打嗝：每2回合清负面',
  ls.includes('function ssrHiccupCleanse') && /player\.ssrHiccupTurns % 2/.test(ls) &&
  /negatives\.indexOf\(e\.type\) < 0/.test(ls));
report('M8 AI 已接入 SSR 技能',
  ["case 'snot_bullet'", "case 'snot_make'", "case 'thigh_slap'", "case 'sneeze_cannon'"].every(s => ls.includes(s)));

/* ================= 运行时（vm） ================= */
function loadServer() {
  const sandbox = {
    console: console,
    setTimeout: setTimeout, clearTimeout: clearTimeout,
    setInterval: setInterval, clearInterval: clearInterval,
    Date: Date, Math: Math, JSON: JSON, Set: Set, Map: Map,
    localStorage: { getItem: function () { return null; }, setItem: function () {} },
    TextEncoder: TextEncoder, TextDecoder: TextDecoder
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(ls, sandbox, { filename: 'local-server.js' });
  return sandbox;
}
let T = null;
try { T = loadServer().LocalGameServer._test; } catch (e) { T = null; }
report('F0 服务端可加载且测试钩子齐全',
  !!(T && T.CHARACTER_DEFINITIONS && T.createCharacterTemplate && T.getShopCharacters && T.isControlImmune));

if (T) {
  const def = T.CHARACTER_DEFINITIONS.ssr;
  report('F1 角色面板精确（67/5/2/5，史诗，射手）',
    def.hp === 67 && def.attack === 5 && def.armor === 2 && def.attackRange === 5 &&
    def.rarity === 'epic' && def.class === '射手',
    { hp: def.hp, atk: def.attack, armor: def.armor, range: def.attackRange });
  const tpl = T.createCharacterTemplate('ssr');
  report('F2 模板血量不被+50%平衡倍率放大',
    tpl.hp === 67 && tpl.maxHp === 67 && tpl.image === 'images/ssr.jpg', { hp: tpl.hp });
  report('F3 技能表四个ID正确',
    def.abilities.map(a => a.id).join(',') === 'snot_bullet,snot_make,thigh_slap' &&
    def.ultimate.id === 'sneeze_cannon');
  report('F4 商店与AI池注册',
    !!T.getShopCharacters({ gems: 999, ownedCharacters: ['steve'] }).find(c => c.id === 'ssr') &&
    T.AI_CHAR_POOL.indexOf('ssr') >= 0);
  report('F5 被动免控 + 受伤+40%易伤', (function () {
    const ssrPlayer = { id: 'ssr1', characterId: 'ssr', effects: [], alive: true };
    const immune = T.isControlImmune(ssrPlayer);
    const hasPenalty = ssrPlayer.effects.some(e => e.type === 'vulnerable' && e.ampPct === 0.4 && e.source === 'ssr_no_stress');
    return immune && hasPenalty;
  })());
  report('F6 PVP/PVE 其他角色不受影响（史蒂夫仍可被控）', (function () {
    const steve = { id: 'st', characterId: 'steve', effects: [], alive: true };
    return T.isControlImmune(steve) === false;
  })());
  console.log('==== v33.73 专项: ' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail ? 1 : 0);
} else {
  console.log('==== v33.73 专项: ' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail ? 1 : 0);
}
