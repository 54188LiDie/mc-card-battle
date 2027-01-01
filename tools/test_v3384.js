/* v33.84 专项：
   A. 19 把 6★武器圆形贴图：图片文件存在 + WEAPON_DEFS.image 字段 + 前端 weaponIconHtml 渲染 + CSS 圆形样式
   B. 创世之刃·锋芒：普攻命中每层+10%自身攻击（最多5层），持续5大回合后过期
   C. 版本 bump + 运行时探针 */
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
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ C. 版本 ============ */
report('VER v33.84 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.260') &&
  html.includes('js/local-server.js?v=201') && html.includes('js/pve.js?v=61') &&
  html.includes('css/pve.css?v=44') && html.includes('js/game.js?v=231') &&
  html.includes('css/board.css?v=124') && /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ============ A. 19 把武器贴图 ============ */
const WPN_IMGS = {
  w6_cangsha: '苍杀', w6_final: '终焉法杖', w15_blood_rage: '血怒', w6_emerald_trident: '电磁三叉戟',
  w6_genesis: '创世之刃', w6_judgment: '裁决', w6_fortress_bow: '守城重弓', w6_red_axe: '红斧',
  w12_silver_edge: '白银之刃', w9_lab_core: '无名核心', w13_grinn_edge: '破舰·格灵之刃',
  w14_grinn_core: '岛核·格灵之心', w6_butcher: '屠刀', w6_blood_shadow: '血影刀',
  w6_revival_staff: '复苏之杖', w6_emerald_orb: '绿宝石法球', w6_snake_blade: '蛇刃',
  w6_universe: '寰宇支配之剑', w6_heavenfall: '天堂陨落长弓'
};
const imgDir = path.join(WWW, 'images');
{
  const missing = Object.keys(WPN_IMGS).filter(id => !fs.existsSync(path.join(imgDir, id + '.jpg')));
  report('A1 19 张武器贴图文件存在', missing.length === 0, missing);
}
{
  const bad = Object.keys(WPN_IMGS).filter(id => !pv.includes("image: 'images/" + id + ".jpg'"));
  report('A2 WEAPON_DEFS 19 把武器均带 image 字段', bad.length === 0, bad);
}
report('A3 weaponIconHtml 圆形渲染 helper 存在且被各展示点调用',
  pv.includes('function weaponIconHtml(def, extraCls)') &&
  pv.includes("'<img class=\"pve-wpn-img'") &&
  (pv.match(/weaponIconHtml\(w\.def/g) || []).length >= 3);
report('A4 圆形贴图 CSS（border-radius:50% + object-fit:cover + 大中小尺寸）',
  pveCss.includes('.pve-wpn-img {') &&
  /border-radius:\s*50%/.test(pveCss.slice(pveCss.indexOf('.pve-wpn-img {'), pveCss.indexOf('.pve-opt-name {', pveCss.indexOf('.pve-wpn-img {')))) &&
  pveCss.includes('.pve-wpn-img.pve-wpn-img-lg') && pveCss.includes('.pve-wpn-img.pve-wpn-img-sm'));

/* ============ B. 创世之刃·锋芒 ============ */
report('B1 叠层常量：每层10% / 5层上限 / 5大回合',
  ls.includes('const GENESIS_STACK_MAX = 5;') &&
  ls.includes('const GENESIS_STACK_TURNS = 5;') &&
  ls.includes('const GENESIS_STACK_ATK = 0.10;'));
report('B2 genesisLiveStacks 过滤过期层 + genesisAddStack 叠层并广播',
  ls.includes('function genesisLiveStacks(player, state)') &&
  ls.includes('function genesisAddStack(room, state, player)') &&
  ls.includes("event: 'wpn_genesis_stack'"));
report('B3 普攻伤害基数吃叠层加成（每层+10%自身攻击）',
  ls.includes("if (wpnPassiveId === 'corrode') {") &&
  ls.includes('baseDamage += gBonus;') &&
  ls.includes('(player.attack || 0) * GENESIS_STACK_ATK * gStacks'));
report('B4 每次命中独立叠层（不依赖目标护甲）',
  ls.includes('var gStacksNow = genesisAddStack(room, state, player);') &&
  ls.includes('创世·锋芒'));
report('B5 玩家初始化 genesisStacks + 广播快照字段',
  ls.includes('genesisStacks: [],') &&
  (ls.match(/genesisStacks: gp\.character && gp\.character\.wpnPassive === 'corrode'/g) || []).length === 2);
report('B6 _test 导出创世之刃钩子',
  ls.includes('genesisLiveStacks: genesisLiveStacks, genesisAddStack: genesisAddStack'));

/* ============ 运行时探针 ============ */
{
  const sb = { console, setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, JSON, Set, Map,
    localStorage: { getItem: () => null, setItem: () => {} }, TextEncoder, TextDecoder };
  sb.window = sb; sb.globalThis = sb;
  vm.createContext(sb); vm.runInContext(ls, sb);
  const T = sb.LocalGameServer._test;

  // B7 叠层累加到 5 层封顶
  const p = { id: 'p1', genesisStacks: [], attack: 20 };
  const st = { turnProgress: 1 };
  for (let i = 0; i < 8; i++) T.genesisAddStack(null, st, p);
  report('B7 运行时：连续命中叠层封顶 5 层', T.genesisLiveStacks(p, st) === 5, { stacks: T.genesisLiveStacks(p, st) });

  // B8 攻击力加成：5 层 = +10% * 5 * attack
  const gBonus = Math.round(p.attack * T.GENESIS_STACK_ATK * T.genesisLiveStacks(p, st));
  report('B8 运行时：5 层攻击力加成 = attack*0.1*5', gBonus === 10, { gBonus, attack: p.attack });

  // B9 5 大回合后过期：turnProgress 推进到 7（第1回合叠层 expireTurn=6，>6 失效）
  report('B9 运行时：推进到大回合 7 后叠层过期归零',
    T.genesisLiveStacks(p, { turnProgress: 7 }) === 0,
    { at7: T.genesisLiveStacks(p, { turnProgress: 7 }), raw: p.genesisStacks.length });

  // B10 重新叠层可再次生效（过期清理后）
  const n = T.genesisAddStack(null, { turnProgress: 7 }, p);
  report('B10 运行时：过期后重新命中可再叠层', n === 1, { n });
}

console.log('V3384 TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail === 0 ? 0 : 1);
