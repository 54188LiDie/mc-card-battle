// v34.33 增量热更新专项测试：资源对比 → 只下载新增/变更文件 → sha1 校验 → 覆盖目录生效
// 运行：node tools/test_v3433.js
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const HU = require(path.join(ROOT, 'desktop-app', 'hot-update.js'));
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail ? '  → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); }
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hot3433-'));
  const www = path.join(tmp, 'www');        // 安装包内置资源
  const remote = path.join(tmp, 'remote');  // 仓库里的新版本资源
  const hot = path.join(tmp, 'hot');        // 覆盖目录（userData/hotupdate）
  const write = (base, rel, data) => { const p = path.join(base, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); };

  // 内置资源：a 未变化 / b 内容变化 / c 将被删除；远端新增 d
  write(www, 'index.html', 'v1 index');
  write(www, 'js/game.js', 'v1 game');
  write(www, 'js/old.js', 'v1 old');
  write(www, 'images/a.bin', Buffer.alloc(3000, 7));
  write(remote, 'index.html', 'v1 index');
  write(remote, 'js/game.js', 'v2 game changed');
  write(remote, 'images/a.bin', Buffer.alloc(3000, 7));
  write(remote, 'voice/new.mp3', Buffer.alloc(5000, 9));
  const sha = b => crypto.createHash('sha1').update(b).digest('hex');
  const manifest = { version: '1.0.0', native: 1, files: {}, deleted: ['js/old.js'] };
  const walk = (base, rel) => fs.readdirSync(path.join(base, rel), { withFileTypes: true }).forEach(d => {
    const r = rel ? rel + '/' + d.name : d.name;
    if (d.isDirectory()) return walk(base, r);
    const b = fs.readFileSync(path.join(base, r));
    manifest.files[r] = [sha(b), b.length];
  });
  walk(remote, '');

  // 本地 HTTP 服务模拟资源源（记录实际被请求的文件）
  const requested = [];
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
    requested.push(rel);
    const p = path.join(remote, rel);
    if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
    res.writeHead(200); res.end(fs.readFileSync(p));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';

  const hu = HU.createHotUpdate({ wwwRoot: www, hotRoot: hot });

  // 1. 资源对比：只挑出新增 + 变更
  const cmp = await hu.compare(manifest.files);
  const needRel = cmp.need.map(f => f.rel).sort();
  report('C1 资源对比只挑出新增/变更文件', JSON.stringify(needRel) === JSON.stringify(['js/game.js', 'voice/new.mp3']), needRel);
  report('C2 未变化文件被跳过且字节数正确', cmp.skip === 2 && cmp.total === 5000 + 'v2 game changed'.length, { skip: cmp.skip, total: cmp.total });

  // 2. 下载：未变化的文件不会被请求
  let prog = [];
  await hu.download(cmp.need, [base], { version: manifest.version, native: 1, deleted: manifest.deleted }, (d, t, p) => prog.push(p));
  report('D1 只下载了清单里的差异文件（源站只收到 2 个请求）', requested.length === 2 && requested.indexOf('images/a.bin') < 0 && requested.indexOf('index.html') < 0, requested);
  report('D2 进度回调到 100%', prog.length === 2 && prog[1] === 100, prog);
  report('D3 下载内容逐字节一致且已写入覆盖目录', fs.readFileSync(path.join(hot, 'www', 'js/game.js'), 'utf8') === 'v2 game changed' && fs.readFileSync(path.join(hot, 'www', 'voice/new.mp3')).length === 5000);
  const applied = hu.applied();
  report('D4 生效记录 applied.json 版本/删除清单正确', applied && applied.version === '1.0.0' && applied.deleted[0] === 'js/old.js', applied);

  // 3. 生效解析：补丁优先、删除回 404、未打补丁走内置
  const r1 = hu.resolve('js/game.js'), r2 = hu.resolve('index.html'), r3 = hu.resolve('js/old.js'), r4 = hu.resolve('voice/new.mp3');
  report('R1 变更文件优先取补丁目录', r1 && r1.hot && fs.readFileSync(r1.path, 'utf8') === 'v2 game changed', r1);
  report('R2 未变化文件仍取安装包内置', r2 && !r2.hot && r2.path.indexOf(path.join('www', 'index.html')) >= 0, r2);
  report('R3 新增文件可解析到补丁目录', r4 && r4.hot, r4);
  report('R4 清单标记删除的文件返回 deleted（静态服务回 404）', r3 && r3.deleted === true, r3);

  // 4. 已打补丁后再次对比：无需下载
  const cmp2 = await hu.compare(manifest.files);
  report('C3 补丁生效后再次对比无需下载', cmp2.need.length === 0 && cmp2.skip === 4, { need: cmp2.need.length, skip: cmp2.skip });

  // 5. 篡改/校验失败：不写生效记录、不落盘
  const hu2 = HU.createHotUpdate({ wwwRoot: www, hotRoot: path.join(tmp, 'hot2') });
  const bad = [{ rel: 'js/game.js', hash: '0'.repeat(40), size: 17 }];
  let threw = false;
  try { await hu2.download(bad, [base], { version: '9.9.9' }); } catch (e) { threw = true; }
  report('S1 sha1 不符时拒绝写入且不生成生效记录', threw && !hu2.applied() && !fs.existsSync(path.join(tmp, 'hot2', 'www', 'js/game.js')), { threw, applied: hu2.applied() });

  // 6. 路径安全
  let safe = false;
  try { HU.safeRel('../../etc/passwd'); } catch (e) { safe = true; }
  let safe2 = false;
  try { HU.safeRel('C:/Windows/x'); } catch (e) { safe2 = true; }
  report('S2 拒绝上跳路径与盘符绝对路径', safe && safe2);

  // 7. 全部地址失败 → 抛错，不生效
  let offline = false;
  try { await hu2.download([{ rel: 'x.bin', hash: sha('x'), size: 1 }], ['https://127.0.0.1:1/'], { version: '1' }); } catch (e) { offline = true; }
  report('S3 所有源不可用时失败且不生效', offline && !hu2.applied());

  // 8. 源码接线检查
  const main = read('desktop-app/main.js'), preload = read('desktop-app/preload.js'), host = read('desktop-app/host-server.js');
  const game = read('mobile-app/www/js/game.js');
  const java = read('mobile-app/android/app/src/main/java/com/mccardbattle/app/UpdateBridge.java');
  const act = read('mobile-app/android/app/src/main/java/com/mccardbattle/app/MainActivity.java');
  const html = read('mobile-app/www/index.html');
  const man = JSON.parse(read('hotupdate/manifest.json'));

  report('W1 PC 静态服务取资源时补丁优先', /const hit = hot\.resolve\(urlPath\)/.test(main) && /hit && hit\.deleted/.test(main));
  report('W2 PC 主进程暴露热更新 IPC', ['hot:native-rev', 'hot:applied-version', 'hot:fetch-text', 'hot:compare', 'hot:download', 'hot:reload'].every(k => main.indexOf(k) >= 0));
  report('W3 preload 桥接热更新方法', ['hotNativeRev', 'hotAppliedVersion', 'hotFetchText', 'hotCompare', 'hotDownload', 'hotReload'].every(k => preload.indexOf(k + ':') >= 0));
  report('W4 主机逻辑可切换到补丁版 local-server.js', /PKZS_HOT_LOCAL_SERVER/.test(host) && /PKZS_HOT_LOCAL_SERVER = r\.path/.test(main));
  report('W5 前端：支持的平台先做资源对比', /if \(hotSupported\(\)\) \{[\s\S]{0,420}tryHotUpdate\(latest, ver, rel\)/.test(game));
  report('W6 前端：清单版本须等于发布版，否则回退整包', /verNum\(man\.version\) !== verNum\(latest\)/.test(game) && /本次更新涉及安装包本体/.test(game));
  report('W7 前端：只把 need 列表交给原生下载', /hotNative\('download', \{ need: h\.need, bases: HOT_FILE_BASES/.test(game));
  report('W8 前端：增量失败自动回退整包提示', /增量更新失败（' \+ reason \+ '），已切换为完整安装包/.test(game) && /function presentFullUpdate\(latest, ver, rel, reason\)/.test(game));
  report('W9 前端：已生效补丁版本计入当前版本', /verNum\(hv\) > verNum\(v0\) \? hv : v0/.test(game));
  report('W10 Android：super.load() 建好 Bridge 后再接管 WebViewClient（v1.0.6 修复：此前在 super.load() 前取 bridge 恒为 null）',
  /protected void load\(\)\s*\{\s*super\.load\(\);\s*try\s*\{[\s\S]{0,400}bridge\.setWebViewClient\(new com\.getcapacitor\.BridgeWebViewClient\(bridge\)[\s\S]{0,600}updateBridge\.intercept\(request\)/.test(act) &&
  /web\.loadUrl\(appUrl\)/.test(act));
  report('W10b Android：入口路径 / 映射到 index.html（补丁版首页可命中）', /"\/".equals\(rawPath\)\) rawPath = "\/index\.html"/.test(java));
  report('W11 Android：对比/下载/校验/Range/重载接口齐全', ['public void compare(', 'public void download(', 'public void fetchText(', 'public void reloadApp(', 'public WebResourceResponse intercept(', 'MessageDigest.getInstance("SHA-1")', '"Content-Range"'].every(k => java.indexOf(k) >= 0));
  report('W12 原生修订号三处一致', HU.NATIVE_REV === 3 && /NATIVE_REV = 3;/.test(java) && fs.readFileSync(path.join(ROOT, 'hotupdate/native.rev'), 'utf8').trim() === '3');
  report('W17 Android：升级 APK 后旧补丁自动失效（appliedActive + 过期目录清理）', /private boolean appliedActive\(JSONObject a\)/.test(java) && /appliedActive\(a\)\) return null/.test(java) && /if \(!overlay\) purgeHotDir\(\);/.test(java) && /if \(overlay && hot\.isFile\(\)\)/.test(java));
  report('W13 仓库清单覆盖 www 全部文件', Object.keys(man.files).length >= 500 && man.files['js/game.js'] && man.files['js/local-server.js'] && man.native === 3, Object.keys(man.files).length);
  const htmlHas = /id="update-diff"/.test(html);
  report('W14 更新弹窗含资源对比结果栏', htmlHas);
  report('W15 发现更新即自动开始下载（增量与整包，无需点击）', /showUpdateOverlay\(true\);\s*\/\/ 发现更新即自动开始下载（无需再点按钮）\s*startHotDownload\(\);/.test(game) && /if \(state\.asset\) \{\s*startDownloadAttempt\(\);/.test(game));
  report('W16 Android 原生下载兼容对象/数组两种列表格式', /JSONObject fo = need\.optJSONObject\(i\)/.test(java) && /fo\.optString\("rel"\)/.test(java));

  server.close();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  console.log('\n==== v34.33 增量热更新测试：' + pass + '/' + (pass + fail) + ' 通过 ====');
  if (fail) process.exit(1);
}
main().catch(e => { console.log('FAIL  运行异常', e && e.stack || e); process.exit(1); });
