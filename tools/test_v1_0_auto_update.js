/* v1.0.4 自动更新修复专项：
 *  - 版本递增（APK / Release / 热更清单 / 桌面云端包一致）
 *  - 检查源镜像回退（gh-proxy → ghfast → 直连）
 *  - v1.0.0 玩家版 E2E：检查到 v1.0.4 → 原生对比 → 自动开始增量下载 → 写 applied 版本
 *  - 已是最新版本 / 作者版不启动强制更新
 * 用法（先启 node tools/static-8899.js）: node tools/test_v1_0_auto_update.js
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const playwright = require('playwright-core');

const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const sha = s => crypto.createHash('sha1').update(s).digest('hex');
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? '  → ' + JSON.stringify(detail) : '')); }
}

const gradle = read('mobile-app/android/app/build.gradle');
const bridge = read('mobile-app/android/app/src/main/java/com/mccardbattle/app/UpdateBridge.java');
const game = read('mobile-app/www/js/game.js');
const html = read('mobile-app/www/index.html');
const manifest = JSON.parse(read('hotupdate/manifest.json'));
const desktopPkg = JSON.parse(read('desktop-app/package.json'));
const cloudPkg = JSON.parse(read('cloud/package.json'));
const buildScript = read('tools/build_dual_apk_v1_0.py');
const verNum = v => {
  const m = String(v || '').replace(/^v/i, '').match(/(\d+(?:\.\d+)*)/);
  if (!m) return 0;
  const p = m[1].split('.').map(x => parseInt(x, 10) || 0);
  return p[0] * 10000 + (p[1] || 0) * 100 + (p[2] || 0);
};

report('A1 Gradle 双 flavor 版本递增到 105 / 1.0.5',
  (gradle.match(/versionCode 105/g) || []).length >= 2 &&
  (gradle.match(/versionName ["']1\.0\.5["']/g) || []).length >= 2, gradle.match(/versionCode \d+|versionName ["'][^"']+["']/g));

report('A2 页面 / 桌面 / 云端版本与 1.0.5 一致',
  html.includes('v1.0.5 · 点击检查更新') &&
  desktopPkg.version === '1.0.5' && cloudPkg.version === '1.0.5');

report('A3 热更清单版本递增且原生修订不高于 APK（走增量而非整包）',
  manifest.version === '1.0.5' &&
  manifest.native <= (parseInt(bridge.match(/NATIVE_REV = (\d+)/)[1], 10) || 0) &&
  verNum(manifest.version) > verNum('1.0.0') &&
  verNum('1.0.5') > verNum('1.0.0'), { version: manifest.version, native: manifest.native });

report('A4 更新检查源增加镜像回退，热更镜像优先可用源',
  /var RELEASE_API_URLS = \['https:\/\/gh-proxy\.com\/', 'https:\/\/ghfast\.top\/', null\]/.test(game) &&
  /function fetchRelease\(i\)/.test(game) &&
  /return fetchRelease\(i \+ 1\)/.test(game) &&
  /var DL_MIRRORS = \['https:\/\/gh-proxy\.com\/', 'https:\/\/ghfast\.top\/', null\]/.test(game));

report('A5 构建脚本输出 v1.0.5 双 APK 文件名',
  buildScript.includes('破晓之战S7执行者-v1.0.5-玩家版.apk') &&
  buildScript.includes('破晓之战S7执行者-v1.0.5-作者工具版.apk'));

(async () => {
  if (!fs.existsSync(CHROME)) { report('E1 浏览器可用', false, CHROME); return finish(); }
  const browser = await playwright.chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(({ manifestText }) => {
    window.__auLog = { apiTried: [], fetch: null, compare: null, download: null, reload: 0, progress: [], applied: '' };
    window.UpdateBridge = {
      getAppVersion: () => window.__apkVer || '1.0.0',
      getBuildMode: () => window.__mode || 'player',
      getNativeRev: () => (window.__nativeRev || 3),
      getAppliedVersion: () => window.__auLog.applied,
      fetchText: (urls) => {
        window.__auLog.fetch = JSON.parse(urls);
        setTimeout(() => window.__hotFetch(manifestText), 30);
      },
      compare: (files) => {
        const list = JSON.parse(files);
        window.__auLog.compare = list.length;
        // 模拟 v1.0.0 安装包内置资源与线上清单有 2 个差异文件
        const need = list.slice(0, 2);
        setTimeout(() => window.__hotCompare({ need, skip: list.length - 2, total: need.reduce((a, f) => a + f[2], 0) }), 30);
      },
      download: (need, bases, meta) => {
        window.__auLog.download = { need: JSON.parse(need), bases: JSON.parse(bases), meta: JSON.parse(meta) };
        let i = 0;
        const total = window.__auLog.download.need.length;
        const t = setInterval(() => {
          i++;
          window.__auLog.progress.push(i * 50);
          window.__hotProgress(i, total, i * 50);
          if (i >= total) {
            clearInterval(t);
            window.__auLog.applied = JSON.parse(meta).version;
            setTimeout(() => window.__hotDone(true, ''), 30);
          }
        }, 40);
      },
      reloadApp: () => { window.__auLog.reload++; },
      downloadApk: (u) => { window.__auLog.apkDl = String(u); },
      installApk: () => {}
    };
    const realFetch = window.fetch.bind(window);
    window.fetch = (url, opts) => {
      const u = String(url);
      if (u.indexOf('api.github.com') >= 0) {
        window.__auLog.apiTried.push(u);
        // 前两个镜像故意失败，验证自动回退到直连
        if (u.indexOf('gh-proxy.com') >= 0 || u.indexOf('ghfast.top') >= 0) {
          return Promise.reject(new Error('mirror down'));
        }
        return Promise.resolve({
          ok: true, status: 200,
          json: () => Promise.resolve({
            tag_name: 'v1.0.5', body: '增量热更修复',
            assets: [{ name: 'S7-v1.0.5-player.apk', size: 71758270, browser_download_url: 'https://github.com/54188LiDie/mc-card-battle/releases/download/v1.0.5/S7-v1.0.5-player.apk' }]
          })
        });
      }
      return realFetch(url, opts);
    };
  }, { manifestText: read('hotupdate/manifest.json') });

  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.checkForUpdate && window.UpdateBridge, { timeout: 10000 });
  await page.evaluate(() => document.querySelectorAll('.splash-overlay').forEach(el => el.style.display = 'none'));

  // E1: v1.0.0 玩家版 → 检查源镜像回退 → 发现 v1.0.4 → 自动开始增量下载
  await page.evaluate(() => { window.__apkVer = '1.0.0'; window.__mode = 'player'; window.checkForUpdate(true); });
  await page.waitForFunction(() => /更新完成/.test(document.getElementById('update-info').textContent), { timeout: 10000 }).catch(() => {});
  const e1 = await page.evaluate(() => ({
    info: document.getElementById('update-info').textContent,
    diff: document.getElementById('update-diff').textContent,
    btn: document.querySelector('#update-download-btn .btn-text').textContent,
    log: window.__auLog
  }));
  report('E1 Release API 镜像失败自动回退并拿到 v1.0.5',
    e1.log.apiTried.length === 3 && e1.log.apiTried[0].indexOf('gh-proxy.com') > 0 && e1.log.apiTried[2].indexOf('api.github.com') > 0, e1.log.apiTried);
  report('E2 v1.0.0 玩家版检测到 v1.0.5 并自动开始增量下载',
    /资源对比完成：需下载 2 个新增\/变更文件/.test(e1.diff) &&
    e1.log.download && e1.log.download.meta.version === '1.0.5' &&
    e1.log.download.bases[0].indexOf('gh-proxy.com') > 0 &&
    e1.log.progress.join() === '50,100' && /更新完成，重启游戏后生效/.test(e1.info) && e1.btn === '立即重启',
    { info: e1.info, diff: e1.diff, btn: e1.btn, dl: e1.log.download, progress: e1.log.progress });

  // E3: 补丁生效后不再重复提示
  await page.evaluate(() => { window.checkForUpdate(true); });
  await page.waitForFunction(() => /当前已是最新版本/.test(document.getElementById('update-info').textContent), { timeout: 15000 }).catch(() => {});
  const e3 = await page.evaluate(() => ({ info: document.getElementById('update-info').textContent, applied: window.__auLog.applied, api: window.__auLog.apiTried.length }));
  report('E3 热更 applied=1.0.5 后不再重复提示', /当前已是最新版本（v1\.0\.5）/.test(e3.info), e3);

  // E6: 旧原生层（rev 2，拦截器从未生效的旧包）—— 清单 native=3 > 2 时必须改走整包下载
  await page.evaluate(() => { window.__nativeRev = 2; window.__apkVer = '1.0.2'; window.__auLog.applied = ''; window.__auLog.apkDl = ''; window.checkForUpdate(true); });
  await page.waitForFunction(() => /安装包本体/.test(document.getElementById('update-info').textContent), { timeout: 10000 }).catch(() => {});
  const e6 = await page.evaluate(() => ({ info: document.getElementById('update-info').textContent, dl: window.__auLog.apkDl || '' }));
  report('E6 旧原生版 rev2 命中 native=3 时改走完整安装包下载（不再假热更）',
    /本次更新涉及安装包本体/.test(e6.info) && /S7-v1\.0\.5-player\.apk/.test(e6.dl) && /v1\.0\.5/.test(e6.info), e6);

  // E4: 作者版启动不检查强制更新（BUILD_MODE 在启动时读取，需新页面加载）
  const authorPage = await browser.newPage({ viewport: { width: 844, height: 390 } });
  authorPage.on('pageerror', e => errors.push(String(e)));
  await authorPage.addInitScript(() => { window.__mode = 'author'; });
  await authorPage.addInitScript(({ manifestText }) => {
    window.__auLog = { apiTried: [], fetch: null, compare: null, download: null, applied: '' };
    window.UpdateBridge = {
      getAppVersion: () => '1.0.0',
      getBuildMode: () => 'author',
      getNativeRev: () => 3,
      getAppliedVersion: () => '',
      fetchText: (urls) => setTimeout(() => window.__hotFetch(manifestText), 20),
      compare: () => {}, download: () => {}, reloadApp: () => {},
      downloadApk: () => {}, installApk: () => {}
    };
    const rf = window.fetch.bind(window);
    window.fetch = (u, o) => {
      if (String(u).indexOf('api.github.com') >= 0) { window.__auLog.apiTried.push(String(u)); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ tag_name: 'v1.0.2', assets: [] }) }); }
      return rf(u, o);
    };
  }, { manifestText: read('hotupdate/manifest.json') });
  await authorPage.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await authorPage.waitForFunction(() => window.checkForUpdate && window.UpdateBridge, { timeout: 10000 });
  await authorPage.waitForTimeout(3600);
  const e4 = await authorPage.evaluate(() => ({ mode: window.__BUILD_MODE__, force: window.__FORCE_UPDATE__, api: window.__auLog.apiTried.length }));
  report('E4 作者版启动不检查强制更新', e4.mode === 'author' && e4.force === false && e4.api === 0, e4);
  await authorPage.close();

  report('E5 页面无 JS 异常', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  finish();
})().catch(e => { console.error(e); finish(); });

function finish() {
  console.log('\n==== v1.0.5 自动更新专项：' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail ? 1 : 0);
}
