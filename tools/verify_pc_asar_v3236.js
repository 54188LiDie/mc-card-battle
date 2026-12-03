// v32.36 PC 版 asar 内容校验（跨网联机+服务器口令 + v32.35 回归）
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
const fHostServer = findFile(/host-server\.js$/);

const lsrc = fLocal ? read(fLocal) : null;
const gsrc = fGame ? read(fGame) : null;
const isrc = fIndex ? read(fIndex) : null;
const swsrc = fSw ? read(fSw) : null;
const hsrc = fHostServer ? read(fHostServer) : null;

check('local-server.js 可读', !!lsrc);
check('game.js 可读', !!gsrc);
check('index.html 可读', !!isrc);
check('sw.js 可读', !!swsrc);
check('host-server.js 可读', !!hsrc);

// 版本
check('index 引用 local-server?v=55', isrc.includes('js/local-server.js?v=55'));
check('index 引用 game.js?v=57', isrc.includes('js/game.js?v=57'));
check('sw CACHE_NAME v1.3.45', swsrc.includes('mc-card-battle-v1.3.45'));

// v32.36 服务器口令
check('服务端 getServerPassword', lsrc.includes('function getServerPassword'));
check('服务端 verify_password 分支', lsrc.includes("msg.type === 'verify_password'"));
check('服务端 auth_failed 发送', lsrc.includes("send(ws, 'auth_failed'"));
check('服务端 auth_required 一次性提示', lsrc.includes('player.authPrompted'));
check('服务端 未验证拦截 return', /if \(_srvPwd && !player\.authOk\) \{[\s\S]{0,900}return;/.test(lsrc));
check('离线模式 authOk=true 跳过', /createWebSocket[\s\S]{0,2500}playerInfo\.authOk = true/.test(lsrc));
check('host-server 口令解析（env/argv/文件）', hsrc.includes('pkzs_server_password') && hsrc.includes('server-password.txt') && hsrc.includes('PKZS_SERVER_PASSWORD'));
check('客户端 口令输入框', gsrc.includes('host-pwd-input'));
check('客户端 口令保存', gsrc.includes("localStorage.setItem('pkzs_client_password'"));
check('客户端 verify_password 自动发送', gsrc.includes("type: 'verify_password'"));
check('客户端 auth_required/auth_failed 分支', gsrc.includes("case 'auth_required':") && gsrc.includes("case 'auth_failed':"));

// v32.35 回归
check('德鲁伊定义+技能case', lsrc.includes("'druid': { id: 'druid', name: '德鲁伊'") && ['poison_arrow','growth','summon_spirits','nature_blessing'].every(s => lsrc.includes(`case '${s}':`)));
check('属性/法术爆发', lsrc.includes('elemHitCounters') && lsrc.includes("event: 'elem_burst'"));
check('kill_feedback', lsrc.includes('function broadcastKillFeedback') && gsrc.includes("case 'kill_feedback':"));
check('applySummonDamage', lsrc.includes('function applySummonDamage') && lsrc.includes('function isTargetableSummon'));
check('tickIceShards（v32.34）', lsrc.includes('function tickIceShards') && lsrc.includes('ice_shard_bounce'));
check('贴图进包', findFile(/\/www\/images\/druid\.jpg$/) && findFile(/\/www\/images\/spirit_archer\.png$/));

console.log('');
console.log(`========== v32.36 asar 校验: ${pass}/${pass + fail} ==========`);
process.exit(fail > 0 ? 1 : 0);
