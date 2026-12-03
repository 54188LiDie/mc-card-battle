/**
 * v33.10 浏览器运行时专项：CG 播放器真实 DOM / 图片 / 流程验证
 * 前置: node tools/static-8899.js（127.0.0.1:8899）
 * 用法: node tools/test_v3310_e2e.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require(path.join(ROOT, 'node_modules', 'playwright-core')); }
const CHROME = [
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
].find(p => p && fs.existsSync(p));

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://127.0.0.1:8899/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.StoryCG && !!window.PVE, { timeout: 15000 });

  report('R0 页面加载无脚本错误', errors.length === 0, errors.slice(0, 3));

  // 五张图全部可加载
  const imgs = await page.evaluate(() => Promise.all(
    ['01_gate_descent.jpg', '02_moat_standoff.jpg', '03_ironleg_testimony.jpg', '04_throne_ledger.jpg', '05_crown_collapse.jpg']
      .map(n => new Promise(res => {
        const im = new Image();
        im.onload = () => res({ n, w: im.naturalWidth });
        im.onerror = () => res({ n, w: 0 });
        im.src = 'images/cg8/' + n;
      }))
  ));
  report('R1 五张 CG 插画浏览器加载成功', imgs.every(i => i.w > 200), imgs);

  // 分幕播放（幕一）
  await page.evaluate(() => {
    window.__cgDone = false;
    window.StoryCG.play({ act: 1, intro: false, onDone: () => { window.__cgDone = true; } });
  });
  report('R2 幕一 CG 覆盖层已挂载',
    await page.evaluate(() => !!document.getElementById('story-cg-root') &&
      document.getElementById('story-cg-root').getAttribute('data-act') === '1'));
  report('R3 幕一只排 3 个镜头进度段',
    await page.evaluate(() => document.querySelectorAll('#cg-progress .cg-seg').length === 3));

  await page.waitForTimeout(1400);
  const shot1 = await page.evaluate(() => {
    const a = document.getElementById('cg-img-a'), b = document.getElementById('cg-img-b');
    return {
      src: (a.getAttribute('src') || '') + '|' + (b.getAttribute('src') || ''),
      loaded: Math.max(a.naturalWidth || 0, b.naturalWidth || 0),
      subs: document.querySelectorAll('#cg-subs .cg-sub').length,
      time: document.getElementById('cg-time').textContent
    };
  });
  report('R4 第一镜头图片与字幕已呈现',
    shot1.src.indexOf('01_gate_descent.jpg') >= 0 && shot1.loaded > 200 && shot1.subs >= 1, shot1);

  // 暂停 / 继续
  await page.click('#cg-btn-play');
  const paused = await page.evaluate(() => document.getElementById('cg-pause').classList.contains('cg-show'));
  await page.click('#cg-btn-play');
  const resumed = await page.evaluate(() => !document.getElementById('cg-pause').classList.contains('cg-show'));
  report('R5 暂停 / 继续按钮可用', paused && resumed, { paused, resumed });

  // 跳过两镜头 → 片尾
  await page.click('#cg-btn-skip');
  await page.waitForTimeout(250);
  await page.click('#cg-btn-skip');
  await page.waitForTimeout(250);
  await page.click('#cg-btn-skip');
  await page.waitForTimeout(200);
  report('R6 跳过全部镜头出现片尾卡',
    await page.evaluate(() => document.getElementById('cg-outro').classList.contains('cg-show')));
  await page.click('#cg-next');
  await page.waitForTimeout(200);
  report('R7 点继续关闭 CG 并回调剧情',
    await page.evaluate(() => !document.getElementById('story-cg-root') && window.__cgDone === true));

  // 完整版 / 片头
  await page.evaluate(() => window.PVE.playChapterCg());
  report('R8 完整版显示片头与 15 段进度',
    await page.evaluate(() => !!document.getElementById('cg-intro') &&
      document.querySelectorAll('#cg-progress .cg-seg').length === 15));
  await page.click('#cg-start');
  await page.waitForTimeout(900);
  await page.click('#cg-btn-close');
  await page.waitForTimeout(150);
  report('R9 结束按钮可随时退出完整版',
    await page.evaluate(() => !document.getElementById('story-cg-root') && !window.StoryCG.isPlaying()));

  // 按关卡记录已看标记
  await page.evaluate(() => {
    window.__stageCgDone = false;
    window.PVE.playStageCg('8-2', false, () => { window.__stageCgDone = true; });
  });
  const seen = await page.evaluate(() => window.PVE.state().seenCinematic);
  report('R10 首次进入 8-2 记录已看标记', seen['cg8_8-2'] === true, seen);
  await page.evaluate(() => window.StoryCG.cancel());
  await page.waitForTimeout(150);
  report('R11 取消 CG 仍触发剧情回调',
    await page.evaluate(() => window.__stageCgDone === true && !document.getElementById('story-cg-root')));
  await page.evaluate(() => window.PVE.playStageCg('8-2', false, () => { window.__stageCgDone = false; }));
  await page.waitForTimeout(200);
  report('R12 再次进入同关不重播 CG',
    await page.evaluate(() => !window.StoryCG.isPlaying()));

  report('R13 全程无页面脚本错误', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  console.log('----');
  console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
