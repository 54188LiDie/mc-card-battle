/* v34.24 专项：本地模拟网络延迟归零（异步保序、零同步重入） */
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
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ============ 静态 ============ */
report('A1 版本串 bump v34.24',
  /js\/local-server\.js\?v=(19[2-9]|2[0-9][0-9])/.test(html) &&
  /mc-card-battle-v1\.3\.2(3[89]|4[0-9])|mc-card-battle-v1\.3\.2[5-9][0-9]/.test(sw) &&
  /v34\.(2[456789]|3[0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^34\.(2[456789]|3[0-9])\.0$|^1\.0(?:\.\d+)?$/.test(pkg.version) && /^34\.(2[456789]|3[0-9])\.0$|^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode 342[456789]|versionCode 343[0-9]|versionCode (10[0-9])/.test(gradle) && /versionName "34\.(2[456789]|3[0-9])"|versionName "1\.0(?:\.\d+)?"/.test(gradle));

report('A2 模拟网络延迟常量清零（发包10ms/回包5ms/欢迎20ms）',
  /取消 10ms 模拟网络延迟[\s\S]{0,400}\}, 0\);/.test(ls) &&
  (ls.match(/setTimeout\(function\(\) \{\s*if \(ws\.onmessage\) \{[\s\S]{0,160}\}, 0\);/g) || []).length === 2 &&
  (ls.match(/createWebSocket[\s\S]{0,1500}?\}, 0\);/) || []).length === 1 &&
  !/模拟网络延迟[\s\S]{0,80}\}, (10|5|20)\);/.test(ls) &&
  !/setTimeout\(function\(\) \{[\s\S]{0,120}\}, (20)\);/.test(ls));

report('A3 保留异步调度（不改为同步，避免状态机重入）',
  /send\(data\) \{[\s\S]{0,80}\/\/ v34\.24[\s\S]{0,120}setTimeout\(\(\) => \{/.test(ls) &&
  /function sendRaw\(ws, msg\) \{[\s\S]{0,200}setTimeout\(function\(\)/.test(ls));

/* ============ 运行时 ============ */
(async function () {
  let s = 20261226;
  Math.random = function () {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  global.window = global; global.self = global;
  global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  eval(fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8'));

  const t0 = Date.now();
  const ws = window.LocalGameServer.createWebSocket();
  let welcomeAt = 0, lastRttAt = 0;
  const got = [];
  ws.onmessage = (evt) => {
    const msg = JSON.parse(evt.data);
    got.push(msg);
    if (msg.type === 'welcome' && !welcomeAt) welcomeAt = Date.now() - t0;
    if (msg.type === 'name_set') lastRttAt = Date.now();
  };
  await new Promise(r => setTimeout(r, 30));
  report('B1 欢迎消息零模拟延迟到达（<60ms）',
    got.some(m => m.type === 'welcome') && welcomeAt < 60, { welcomeAt });

  // 同步栈不重入：send 返回前不应收到任何回包
  const before = got.length;
  let syncReentry = false;
  for (let i = 1; i <= 5; i++) {
    ws.send(JSON.stringify({ type: 'set_name', data: { name: 'T' + i } }));
    if (got.length !== before) syncReentry = true;
  }
  report('B2 异步保序（无同步重入）', !syncReentry, { before, after: got.length });

  const t1 = Date.now();
  await new Promise(r => setTimeout(r, 60));
  const names = got.filter(m => m.type === 'name_set').map(m => m.data.name);
  const rtt = (lastRttAt || t1) - t1;
  report('B3 连续消息 FIFO 顺序',
    names.join(',') === 'T1,T2,T3,T4,T5', { names });

  report('B4 本地往返延迟显著降低（5次往返 <45ms，旧版仅模拟延迟即 75ms）',
    names.length === 5 && rtt < 45, { rtt, count: names.length });
})().catch(e => report('运行时异常', false, String(e && e.stack || e)))
  .finally(() => {
    console.log('\n==== v34.24 本地延迟优化专项：' + pass + ' PASS / ' + fail + ' FAIL ====');
    process.exit(fail ? 1 : 0);
  });
