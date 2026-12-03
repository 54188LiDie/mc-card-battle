/**
 * v33.13 浏览器运行时专项：幕选择交互 + 第二幕关卡显示 + 剧情含蓄化
 * 前置: node tools/static-8899.js（127.0.0.1:8899）
 * 用法: node tools/test_v3313_e2e.js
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
  await page.waitForFunction(() => !!window.PVE, { timeout: 15000 });
  report('R0 页面加载无脚本错误', errors.length === 0, errors.slice(0, 3));

  // 进入 PVE 主页并渲染星门 tab
  await page.evaluate(() => {
    localStorage.removeItem('mc_gos_save_v1');
    window.PVE.resetSave && window.PVE.resetSave();
    window.PVE.enter();
    window.PVE.tab('stage');
  });
  await page.waitForTimeout(300);

  report('R1 幕选择卡片渲染出 3 张',
    await page.evaluate(() => document.querySelectorAll('.pve-act-card').length === 3));
  report('R2 默认选中第一幕 · 星门重启',
    await page.evaluate(() => {
      const a = document.querySelector('.pve-act-card.active');
      return !!a && a.textContent.includes('星门重启');
    }));
  report('R3 第一幕显示第一章、不显示第二幕章节（用章节标题判断，排除幕卡片文本）',
    await page.evaluate(() => {
      const root = document.getElementById('pve-tab-stage').cloneNode(true);
      const sel = root.querySelector('.pve-act-select'); if (sel) sel.remove();
      const box = root.textContent;
      return box.includes('初入世界') && box.includes('遗页') && box.includes('秘境试炼') &&
        !box.includes('地下实验室') && !box.includes('培养舱回廊') && !box.includes('空王座');
    }));

  // 切到第二幕
  await page.evaluate(() => window.PVE.setAct(2));
  await page.waitForTimeout(200);
  report('R4 切到第二幕后卡片高亮切换',
    await page.evaluate(() => {
      const a = document.querySelector('.pve-act-card.active');
      return !!a && a.textContent.includes('村民王国');
    }));
  report('R5 第二幕显示村民王国/地下实验室章节与关卡',
    await page.evaluate(() => {
      const box = document.getElementById('pve-tab-stage').textContent;
      return box.includes('村民王国') && box.includes('地下实验室') &&
        box.includes('空王座') && box.includes('培养舱回廊') && box.includes('造物主之间');
    }));
  report('R6 第二幕显示专属副本（王国残骸试炼 / 培养舱试炼）',
    await page.evaluate(() => {
      const box = document.getElementById('pve-tab-stage').textContent;
      return box.includes('王国残骸试炼') && box.includes('培养舱试炼');
    }));
  report('R7 第二幕不显示第一幕章节（初入世界/下界之门）',
    await page.evaluate(() => {
      const box = document.getElementById('pve-tab-stage').textContent;
      return !box.includes('初入世界') && !box.includes('下界之门');
    }));
  report('R8 8-1 第一关默认解锁（出战按钮可用）',
    await page.evaluate(() => window.PVE.stageUnlocked('8-1') === true));
  report('R9 幕选择持久化到存档 currentAct=2',
    await page.evaluate(() => window.PVE.state().currentAct === 2));

  // 重新进入应记住第二幕
  await page.evaluate(() => window.PVE.enter());
  await page.waitForTimeout(200);
  report('R10 重进 PVE 记住第二幕选择',
    await page.evaluate(() => {
      const a = document.querySelector('.pve-act-card.active');
      return !!a && a.textContent.includes('村民王国');
    }));

  // 剧情文本含蓄化：检查对话脚本不包含被移除的直白点题句
  report('R11 剧情脚本含蓄化（无直白主题点题）',
    await page.evaluate(() => {
      const all = JSON.stringify(window.PVE.DIALOGUES);
      return !all.includes('穷人打穷人的战争') && !all.includes('真正该被推翻的') &&
        !all.includes('你第一次怀疑');
    }));

  await browser.close();
  console.log('----');
  console.log(`TOTAL ${pass + fail} | PASS ${pass} | FAIL ${fail}`);
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => {
  console.error('E2E ERROR', e);
  process.exit(1);
});
