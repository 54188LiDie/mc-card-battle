/**
 * v33.04 运行时验证 + 截图：第七章《遗页》
 * 用法: node tools/shot_v3304.js  (需先启 static-8899)
 */
const fs = require('fs');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const OUT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/_shots';

let pass = 0, fail = 0;
function report(name, cond, detail) {
  if (cond) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

async function main() {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const sp = document.querySelector('.splash-overlay'); if (sp) sp.style.display = 'none';
    window.__gosSkipStory = true;
    const g = document.querySelector('.pve-gift-box'); if (g) g.style.display = 'none';
  });

  // ---- 1. 章节列表出现第七章 ----
  await page.evaluate(() => { window.PVE.resetSave(); window.PVE.enter(); window.PVE.closeModal(); window.PVE.tab('stage'); window.PVE.renderStages(); });
  await page.waitForTimeout(400);
  const stageUI = await page.evaluate(() => {
    const box = document.getElementById('pve-tab-stage');
    const txt = box ? box.innerText : '';
    return {
      hasCh7: txt.includes('第 7 章') && txt.includes('遗页'),
      stage71: txt.includes('落灰之阶'), stage75: txt.includes('终页'),
      archiveMap: txt.includes('灰烬圣所'),
      ch7Btn: !!box && !!Array.from(box.querySelectorAll('button')).find(b => b.getAttribute('onclick') && b.getAttribute('onclick').includes("'7-1'"))
    };
  });
  console.log('STAGE_UI:', JSON.stringify(stageUI));
  report('R1 关卡界面显示第七章与遗页', stageUI.hasCh7);
  report('R2 显示 7-1 落灰之阶', stageUI.stage71);
  report('R3 显示 7-5 终页', stageUI.stage75);
  report('R4 显示灰烬圣所地图名', stageUI.archiveMap);
  report('R5 7-1 关卡按钮存在', stageUI.ch7Btn);
  await page.screenshot({ path: OUT + '/v3304_chapter_list.png' });

  // ---- 2. epic_ch7 编年史对白渲染 + scene-archive ----
  await page.evaluate(() => { try { window.PVE.playChronicle('epic_ch7'); } catch (e) {} });
  await page.waitForTimeout(500);
  const dlg = await page.evaluate(() => {
    const root = document.querySelector('.gos-dlg');
    return {
      exists: !!root,
      sceneArchive: !!(root && root.classList.contains('scene-archive')),
      moodVoid: !!(root && root.classList.contains('mood-void')),
      text: root ? root.innerText.slice(0, 220) : '',
      boxBg: root ? getComputedStyle(root.querySelector('.gos-dlg-atmos')).backgroundImage.slice(0, 120) : ''
    };
  });
  console.log('CHRONICLE:', JSON.stringify(dlg));
  report('R6 编年史弹窗打开', dlg.exists);
  report('R7 使用 archive 场景氛围', dlg.sceneArchive);
  report('R8 氛围含紫/橙渐变', /gradient/.test(dlg.boxBg));
  report('R9 显示遗页标题', dlg.text.includes('遗') || dlg.text.includes('UNWRITTEN'));
  await page.screenshot({ path: OUT + '/v3304_chronicle_archive.png' });

  // ---- 3. Boss CG 图片显示（7-5 入场） ----
  await page.evaluate(() => {
    const root = document.querySelector('.gos-dlg'); if (root && root.parentNode) root.parentNode.removeChild(root);
    try {
      window.PVE.showBossCg({
        name: '执笔者·无名', icon: '🪶',
        image: 'images/ch7_entry_cg.jpg',
        title: 'CHAPTER BOSS · 第七章 · 终页',
        line: '“我记得四十九轮里的每一个人。没有一个记得我。”'
      }, function () {});
    } catch (e) {}
  });
  await page.waitForTimeout(1600);
  const cg = await page.evaluate(() => {
    const root = document.querySelector('.gos-cg');
    const art = root && root.querySelector('.gos-cg-art');
    const icon = root && root.querySelector('.gos-cg-icon');
    return {
      hasArtClass: !!(root && root.classList.contains('has-art')),
      artExists: !!art,
      bg: art ? getComputedStyle(art).backgroundImage : '',
      iconHidden: icon ? getComputedStyle(icon).display === 'none' : false,
      text: root ? root.innerText.slice(0, 150) : ''
    };
  });
  console.log('CG:', JSON.stringify(cg));
  report('R10 Boss CG 有 has-art 类', cg.hasArtClass);
  report('R11 CG 图片层存在', cg.artExists);
  report('R12 CG 背景加载入场图', /ch7_entry_cg\.jpg/.test(cg.bg));
  report('R13 CG 隐藏 emoji 避免遮挡立绘', cg.iconHidden);
  report('R14 CG 显示执笔者名字', cg.text.includes('执笔者'));
  await page.screenshot({ path: OUT + '/v3304_boss_cg.png' });

  // ---- 4. 图鉴含新 Boss ----
  await page.evaluate(() => {
    const root = document.querySelector('.gos-cg'); if (root && root.parentNode) root.parentNode.removeChild(root);
    window.PVE.goScreen('dex'); window.PVE.renderDex();
  });
  await page.waitForTimeout(350);
  const dex = await page.evaluate(() => {
    const list = window.PVE.MONSTER_LIST;
    return {
      nameless: !!(list && list.boss_nameless),
      img: list && list.boss_nameless ? list.boss_nameless.image : '',
      count: list ? Object.keys(list).length : 0
    };
  });
  console.log('DEX:', JSON.stringify(dex));
  report('R15 图鉴含执笔者·无名', dex.nameless);
  report('R16 图鉴立绘指向裁切素材', /mob_boss_nameless\.jpg/.test(dex.img));

  report('R17 无运行时 JS 错误', errors.length === 0, errors);
  console.log('\n==== v33.04 运行时：' + pass + ' PASS / ' + fail + ' FAIL ====');
  await browser.close();
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
