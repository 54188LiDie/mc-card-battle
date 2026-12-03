// v32.37 PC 版 asar 内容校验（平衡+觉醒PvP+UI表现 + 前版回归）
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
const fBoard = findFile(/\/www\/css\/board\.css$/);
const fHostServer = findFile(/host-server\.js$/);

const lsrc = fLocal ? read(fLocal) : null;
const gsrc = fGame ? read(fGame) : null;
const isrc = fIndex ? read(fIndex) : null;
const swsrc = fSw ? read(fSw) : null;
const bsrc = fBoard ? read(fBoard) : null;
const hsrc = fHostServer ? read(fHostServer) : null;

check('local-server.js 可读', !!lsrc);
check('game.js 可读', !!gsrc);
check('index.html 可读', !!isrc);
check('sw.js 可读', !!swsrc);
check('board.css 可读', !!bsrc);
check('host-server.js 可读', !!hsrc);

// 版本
check('index 引用 local-server?v=57', isrc.includes('js/local-server.js?v=57'));
check('index 引用 game.js?v=59', isrc.includes('js/game.js?v=59'));
check('index 引用 board.css?v=48', isrc.includes('css/board.css?v=48'));
check('sw CACHE_NAME v1.3.47', swsrc.includes('mc-card-battle-v1.3.47'));

// 平衡
check('执行之龙一阶段 400/10', /'execution_dragon': \{[^}]*hp: 400, maxHp: 400[^}]*armor: 10/.test(lsrc));
check('执行之龙二阶段 540/22/18', /hp: 540, attack: 22, armor: 18/.test(lsrc));
check('龙威冲撞 28/14', /dcDamage = kbMoved === 0 \? 28 : 14/.test(lsrc));
check('德鲁伊协同 SPIRIT_CAP=2 + cd3', /summon_spirits[\s\S]{0,400}SPIRIT_CAP = 2/.test(lsrc) && /id: 'summon_spirits', name: '协同', cd: 3/.test(lsrc));

// 觉醒PvP + 珍珠
check('觉醒PvP子队列 evolution_<mode>', lsrc.includes("evolution_' + evoMode") && lsrc.includes('evolutionMode: evoMode'));
check('forceStart 反查觉醒队列', /forceStartMatchmaking[\s\S]{0,1200}indexOf\('evolution_'\)/.test(lsrc));
check('珍珠价格3（服务端+前端）', /pearl_card[\s\S]{0,120}cost: 3/.test(lsrc) && /pearl_card[\s\S]{0,200}cost: 3/.test(gsrc));

// UI 表现
check('受击红闪 hitFlashScreen + CSS', gsrc.includes('function hitFlashScreen') && bsrc.includes('board-container.hit-flash::after'));
check('镜头跟随 cameraFollowPiece + 3秒还原', gsrc.includes('function cameraFollowPiece') && gsrc.includes('_camRevertTimer'));
check('移动曲线 setMoveCurve dash', gsrc.includes('function setMoveCurve') && gsrc.includes('cubic-bezier(0.75, 0, 1, 1)'));
check('职业配色 CLASS_COLORS/classTagStyle/classColorOf', gsrc.includes('CLASS_COLORS') && gsrc.includes('function classTagStyle') && gsrc.includes('function classColorOf'));
check('跳字图标已移除', !gsrc.includes('🌊激流!') && !gsrc.includes('⚡导电') && !gsrc.includes('🧊弹射'));

// 前版回归
check('服务器口令（v32.36）', lsrc.includes('function getServerPassword') && lsrc.includes("msg.type === 'verify_password'") && gsrc.includes('host-pwd-input'));
check('host-server 口令解析', hsrc.includes('pkzs_server_password') && hsrc.includes('PKZS_SERVER_PASSWORD'));
check('德鲁伊定义+爆发+击杀特效（v32.35）', lsrc.includes("'druid': { id: 'druid', name: '德鲁伊'") && lsrc.includes('elemHitCounters') && lsrc.includes('function broadcastKillFeedback'));
check('tickIceShards（v32.34）', lsrc.includes('function tickIceShards') && lsrc.includes('ice_shard_bounce'));
check('terrainHit（v32.30）', lsrc.includes('function terrainHit'));
check('贴图进包', findFile(/\/www\/images\/druid\.jpg$/) && findFile(/\/www\/images\/spirit_archer\.png$/));

console.log('');
console.log(`========== v32.37 asar 校验: ${pass}/${pass + fail} ==========`);
process.exit(fail > 0 ? 1 : 0);
