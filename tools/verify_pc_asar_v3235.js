// v32.35 PC 版 asar 内容校验（德鲁伊+属性爆发+击杀特效）
const path = require('path');
const asar = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/@electron/asar');

const ASAR = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/desktop-app/dist/win-unpacked/resources/app.asar';

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name}${extra ? '  -> ' + extra : ''}`); }
}
function read(p) {
  try { return asar.extractFile(ASAR, p).toString('utf8'); }
  catch (e) { return null; }
}

const files = asar.listPackage(ASAR);
function findFile(re) {
  const hit = files.find(f => re.test(f.replace(/\\/g, '/')));
  if (!hit) return null;
  return hit.replace(/^[\\/]+/, '');
}
const fLocal = findFile(/\/www\/js\/local-server\.js$/);
const fGame = findFile(/\/www\/js\/game\.js$/);
const fIndex = findFile(/\/www\/index\.html$/);
const fSw = findFile(/\/www\/sw\.js$/);
const fBoardCss = findFile(/\/www\/css\/board\.css$/);
const fStyleCss = findFile(/\/www\/css\/style\.css$/);
const fDruidImg = findFile(/\/www\/images\/druid\.jpg$/);
const fSpiritImg = findFile(/\/www\/images\/spirit_archer\.png$/);

const lsrc = fLocal ? read(fLocal) : null;
const gsrc = fGame ? read(fGame) : null;
const isrc = fIndex ? read(fIndex) : null;
const swsrc = fSw ? read(fSw) : null;
const bcsrc = fBoardCss ? read(fBoardCss) : null;
const stsrc = fStyleCss ? read(fStyleCss) : null;

check('local-server.js 可读', !!lsrc);
check('game.js 可读', !!gsrc);
check('index.html 可读', !!isrc);
check('sw.js 可读', !!swsrc);
check('board.css 可读', !!bcsrc);
check('style.css 可读', !!stsrc);

// 版本
check('index.html 引用 local-server?v=54', isrc.includes('js/local-server.js?v=54'));
check('index.html 引用 game.js?v=56', isrc.includes('js/game.js?v=56'));
check('index.html 引用 board.css?v=47', isrc.includes('css/board.css?v=47'));
check('sw CACHE_NAME v1.3.44', swsrc.includes('mc-card-battle-v1.3.44'));

// v32.35 属性爆发/法术爆发
{
  const ls = lsrc || '';
  check('属性爆发：5次同属性→+10重置 + elem_burst广播', ls.includes('elemHitCounters') && ls.includes("event: 'elem_burst'") && /elemHitCounters\[dmgElement\] >= 5/.test(ls));
  check('法术爆发：同回合≥2属性→+6', ls.includes('_elemHitThisTurn') && /kinds >= 2/.test(ls));
}

// v32.35 德鲁伊
{
  const ls = lsrc || '';
  const gs = gsrc || '';
  check('德鲁伊定义（射手/攻3/甲2/血40/距4/贴图）', /'druid': \{ id: 'druid', name: '德鲁伊', rarity: 'epic', icon: '🌿', class: '射手', image: 'images\/druid\.jpg', hp: 40, maxHp: 40, attack: 3/.test(ls));
  check('四技能：毒箭/生长/协同/万物有灵', ['poison_arrow', 'growth', 'summon_spirits', 'nature_blessing'].every(s => ls.includes(`case '${s}':`)));
  check('AI 三处（池含druid/商店250/射程+优先级）', ls.includes("'ice_mage', 'druid']") && /id: 'druid', name: '德鲁伊'.*price: 250/.test(ls) && ls.includes("'poison_arrow': 4, 'growth': 1, 'summon_spirits': 0, 'nature_blessing': 0") && ls.includes("'poison_arrow': 1, 'summon_spirits': 2, 'growth': 3, 'nature_blessing': 4"));
  check('精灵射手 + natureBlessing + 中毒附加', ls.includes("type: 'spirit_archer'") && ls.includes('natureBlessing') && ls.includes('blessed'));
  check('森林回血 forest_heal 广播', ls.includes("event: 'forest_heal'"));
  check('前端技能名/图标注册', gs.includes("'poison_arrow': '毒箭', 'growth': '生长', 'summon_spirits': '协同', 'nature_blessing': '万物有灵'") && gs.includes("'poison_arrow': '🏹', 'growth': '🌱', 'summon_spirits': '🧚', 'nature_blessing': '🌳'"));
  check('贴图进包 druid.jpg / spirit_archer.png', !!fDruidImg && !!fSpiritImg);
}

// v32.35 召唤物被范围命中
{
  const ls = lsrc || '';
  check('isTargetableSummon / applySummonDamage', ls.includes('function isTargetableSummon') && ls.includes('function applySummonDamage'));
  check('三叉戟狂欢接入 applySummonDamage', /case 'trident_carnival':[\s\S]{0,3000}applySummonDamage/.test(ls));
}

// v32.35 击杀特效
{
  const ls = lsrc || '';
  const gs = gsrc || '';
  const bc = bcsrc || '';
  const st = stsrc || '';
  check('kill_feedback 服务端广播（≥3处击杀点）', ls.includes('function broadcastKillFeedback') && ls.includes("event: 'kill_feedback'") && (ls.match(/broadcastKillFeedback\(room, state, target, killer\)/g) || []).length >= 3);
  check('kill_feedback 前端特效分支', gs.includes("case 'kill_feedback':") && gs.includes("createFireworkBurst(d.victimId, true)") && gs.includes("💀击杀!") && gs.includes("kill-flash") && gs.includes("kill-pulse"));
  check('击杀特效CSS（红闪+金光）', bc.includes('.board-container.kill-flash::after') && bc.includes('.piece.kill-pulse'));
  check('AI思考指示器右上角（style.css）', /\.ai-thinking-indicator\s*\{[^}]*top:\s*8px[^}]*right:\s*8px/s.test(st));
}

// 与源码一致性抽查
const fs = require('fs');
const ROOT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www';
const pairs = [
  ['js/local-server.js', fLocal],
  ['js/game.js', fGame],
  ['index.html', fIndex],
  ['sw.js', fSw],
  ['css/board.css', fBoardCss],
  ['css/style.css', fStyleCss],
];
for (const [p, asarPath] of pairs) {
  const disk = fs.readFileSync(path.join(ROOT, p), 'utf8');
  const inAsar = asarPath ? read(asarPath) : null;
  const same = inAsar !== null && disk.replace(/\r\n/g, '\n') === inAsar.replace(/\r\n/g, '\n');
  check(`asar 与源码一致: ${p}`, same);
}

console.log(`\n==== ${pass} PASS / ${fail} FAIL ====`);
process.exit(fail === 0 ? 0 : 1);
