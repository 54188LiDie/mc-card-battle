// v32.25 PC 版 asar 内容校验
const path = require('path');
const fs = require('fs');
const asar = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/@electron/asar');

const ASAR = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/desktop-app/dist/win-unpacked/resources/app.asar';
const ROOT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www';

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name}${extra ? '  -> ' + extra : ''}`); }
}
const files = asar.listPackage(ASAR);
function findFile(re) {
  const hit = files.find(f => re.test(f.replace(/\\/g, '/')));
  return hit ? hit.replace(/^[\\/]+/, '') : null;
}
const read = (p) => { try { return p ? asar.extractFile(ASAR, p).toString('utf8') : null; } catch (e) { return null; } };

const fLocal = findFile(/\/www\/js\/local-server\.js$/);
const fGame = findFile(/\/www\/js\/game\.js$/);
const fIndex = findFile(/\/www\/index\.html$/);
const fSw = findFile(/\/www\/sw\.js$/);

const lsrc = read(fLocal), gsrc = read(fGame), isrc = read(fIndex), swsrc = read(fSw);

check('asar 含 local-server.js / game.js / index.html / sw.js', !!(fLocal && fGame && fIndex && fSw));
check('local-server.js 可读', !!lsrc);
check('game.js 可读', !!gsrc);
check('index.html 可读', !!isrc);
check('sw.js 可读', !!swsrc);

// v32.25 特征
check('buildPathDistanceFn 存在', !!lsrc && lsrc.includes('function buildPathDistanceFn'));
check('pickPrimaryTarget 存在', !!lsrc && lsrc.includes('function pickPrimaryTarget'));
check('estimateEffectiveHpDamage 存在', !!lsrc && lsrc.includes('function estimateEffectiveHpDamage'));
check('killableNow 斩杀判定', !!lsrc && lsrc.includes('killableNow'));
check('0.48 破盾段', !!lsrc && lsrc.includes('0.48 v32.25 单挑'));
check('双距离 nearestDistM / nearestPathDist', !!lsrc && lsrc.includes('nearestDistM') && lsrc.includes('nearestPathDist'));
check('粘性 _aiFocusId', !!lsrc && lsrc.includes('_aiFocusId'));
check('visibleEnemyInRange', !!lsrc && lsrc.includes('visibleEnemyInRange'));
check('index.html 引用 local-server?v=45', !!isrc && isrc.includes('js/local-server.js?v=45'));
check('index.html 引用 game.js?v=46', !!isrc && isrc.includes('js/game.js?v=46'));
check('sw CACHE_NAME v1.3.34', !!swsrc && swsrc.includes('mc-card-battle-v1.3.34'));

// 与源码一致性
for (const [label, p, asarPath] of [
  ['local-server.js', 'js/local-server.js', fLocal],
  ['game.js', 'js/game.js', fGame],
  ['index.html', 'index.html', fIndex],
  ['sw.js', 'sw.js', fSw],
]) {
  const disk = fs.readFileSync(path.join(ROOT, p), 'utf8');
  const inAsar = read(asarPath);
  check(`asar 与源码一致: ${label}`, inAsar !== null && disk.replace(/\r\n/g, '\n') === inAsar.replace(/\r\n/g, '\n'));
}

console.log(`\n==== ${pass} PASS / ${fail} FAIL ====`);
process.exit(fail === 0 ? 0 : 1);
