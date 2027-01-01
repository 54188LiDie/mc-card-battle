/* v34.20 专项测试：PVE 武器/护甲固定卡片（贴图+名字）+ 全屏详情效果与升级选项
 * 覆盖本批次：地狱空间视角修复 / 点券全突破材料 / 武器护甲 UI 优化
 * 用法: node tools/test_v3420.js（需先启动 8899 静态服务器）
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail !== undefined ? ' | ' + JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pv = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const pts = fs.readFileSync(path.join(WWW, 'js', 'points.js'), 'utf8');
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ===================== A. 静态断言 ===================== */
report('A1 版本串 bump v34.20+',
  /css\/pve\.css\?v=4[1-9]/.test(html) && /js\/pve\.js\?v=(5[89]|6[0-9])/.test(html) &&
  /js\/points\.js\?v=10/.test(html) && /js\/game\.js\?v=(21[0-9]|2[23][0-9])/.test(html) &&
  /mc-card-battle-v1\.3\.2[3-9][0-9]/.test(sw) && /v34\.(2[0-9]|3[0-9]) · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /versionCode 342[0-9]|versionCode 343[0-9]|versionCode (10[0-9])/.test(gradle) && /versionName "34\.(2[0-9]|3[0-9])"|versionName "1\.0(?:\.\d+)?"/.test(gradle));

report('A2 固定外框卡片 CSS（不随文字变化）+ 全屏弹窗样式',
  /\.pve-gear-grid \{[\s\S]{0,160}grid-template-columns: repeat\(auto-fill/.test(css) &&
  /\.pve-gear-card \{[\s\S]{0,240}height: 112px;/.test(css) &&
  /\.pve-gear-card \{[\s\S]{0,460}overflow: hidden;/.test(css) &&
  /\.pve-gear-card-name \{[\s\S]{0,180}text-overflow: ellipsis;/.test(css) &&
  /\.pve-modal\.fullscreen \{/.test(css) &&
  /\.pve-modal\.fullscreen \.pve-modal-panel \{[\s\S]{0,220}height: 100dvh;/.test(css));

report('A3 卡片只输出贴图与名字，点击打开全屏详情',
  /function gearCardHtml\(kind, id, cid, name, iconHtml, on, back\)/.test(pv) &&
  /PVE\.openGearDetail\('/.test(pv) &&
  /'<span class="pve-gear-card-img">'\s*\+\s*iconHtml/.test(pv) &&
  /'<span class="pve-gear-card-name">'\s*\+\s*esc\(name\)/.test(pv) &&
  /function gearDetailModal\(kind, id, cid, back\)/.test(pv) &&
  /openModal\(html, true\);/.test(pv) &&
  /具体效果/.test(pv) && /升级选项/.test(pv));

report('A4 角色详情/仓库/替换面板均已切换为固定卡片网格',
  /gearCardGridHtml\(wCards, '🗡️ 武器栏/.test(pv) &&
  /gearCardGridHtml\(gCards, '🥾 装备栏/.test(pv) &&
  /gearCardGridHtml\(wCards, '🗡️ 武器'/.test(pv) &&
  /gearCardGridHtml\(gCards, '🥾 护甲'/.test(pv) &&
  /isGearSlot \? 'pve-gear-grid' : 'pve-opt-list'/.test(pv));

report('A5 点券覆盖全部 6 种突破材料 + 地狱视角链路',
  ['iron1', 'iron2', 'gold', 'diamond', 'tpl1', 'tpl2'].every(id => new RegExp("matId: '" + id + "'").test(pts)) &&
  /if \(d\.hellDuel !== undefined\) State\.game\.hellDuel = d\.hellDuel;/.test(gm) &&
  /case 'dread_hell_enter':/.test(gm));

/* ===================== B. E2E 可视化与交互 ===================== */
let playwright, chromePath;
try {
  playwright = require('playwright-core');
  chromePath = [
    process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe'
  ].find(p => fs.existsSync(p));
} catch (e) {}

(async () => {
  if (!playwright || !chromePath) { report('B0 浏览器环境', false, 'missing'); return finish(); }
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 240)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelectorAll('.splash-overlay').forEach(el => el.style.display = 'none'));

  const setup = await page.evaluate(() => {
    window.PVE.resetSave();
    const s = window.PVE.state();
    s.giftTen = 0;
    window.PVE.grantWeapon(3);
    window.PVE.grantWeapon(6);
    window.PVE.grantGear(3);
    window.PVE.grantGear(6);
    s.exp = 9999;
    window.PVE.save();
    const cid = Object.keys(s.roster)[0];
    window.PVE.openChar(cid);
    return {
      cid,
      wCount: Object.keys(s.weapons).length,
      gCount: s.gearBag.length,
      names: Object.keys(s.weapons).map(k => window.PVE.weaponById(k).def.name)
    };
  });

  // B1：角色详情武器/护甲卡片固定外框，且只有贴图与名字
  const cards = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.pve-modal .pve-gear-card')];
    const rects = els.map(e => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
    const htmls = els.map(e => e.innerHTML);
    return {
      count: els.length,
      rects,
      onlyImgAndName: htmls.every(h => {
        const d = document.createElement('div'); d.innerHTML = h;
        return d.children.length === 2 &&
          d.children[0].classList.contains('pve-gear-card-img') &&
          d.children[1].classList.contains('pve-gear-card-name');
      }),
      noPassiveOrBtn: htmls.every(h => !/pve-wpn-passive|pve-mini-btn|pve-wlv-tag|升级|突破/.test(h))
    };
  });
  const fixed = cards.count >= 2 && cards.rects.every(r => r.w === cards.rects[0].w && r.h === cards.rects[0].h && r.h >= 100 && r.h <= 120);
  report('B1 角色详情固定外框卡片（仅贴图+名字，尺寸不随文字变化）',
    fixed && cards.onlyImgAndName && cards.noPassiveOrBtn, { count: cards.count, rects: cards.rects.slice(0, 4), onlyImgAndName: cards.onlyImgAndName, noPassiveOrBtn: cards.noPassiveOrBtn });

  // B2：点击卡片打开全屏详情，显示具体效果与升级选项
  const detail = await page.evaluate(() => {
    const card = document.querySelector('.pve-modal .pve-gear-card');
    card.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const modal = document.getElementById('pve-modal');
    const panel = document.querySelector('#pve-modal .pve-modal-panel');
    const txt = panel.textContent;
    return {
      fullscreen: modal.classList.contains('fullscreen'),
      panelH: Math.round(panel.getBoundingClientRect().height),
      hasHero: !!panel.querySelector('.pve-gd-hero'),
      hasEffects: txt.includes('具体效果') && txt.includes('基础属性'),
      hasActions: txt.includes('升级选项') && panel.querySelectorAll('.pve-gd-actions .pve-btn').length >= 2,
      back: !!panel.querySelector('[onclick^="PVE.gdBack"]')
    };
  });
  report('B2 点击卡片全屏展示具体效果与升级选项',
    detail.fullscreen && detail.panelH >= 700 && detail.hasHero && detail.hasEffects && detail.hasActions && detail.back, detail);

  // B3：全屏详情内升级按钮真实生效且保持全屏
  const upgraded = await page.evaluate(() => {
    const btn = document.querySelector('#pve-modal .pve-gd-actions .pve-btn-primary');
    const before = document.querySelector('#pve-modal .pve-gd-effects').textContent;
    if (btn) btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return {
      fullscreen: document.getElementById('pve-modal').classList.contains('fullscreen'),
      stillDetail: !!document.querySelector('#pve-modal .pve-gd-effects'),
      changed: document.querySelector('#pve-modal .pve-gd-effects').textContent !== before
    };
  });
  report('B3 全屏详情内升级生效并保持全屏',
    upgraded.fullscreen && upgraded.stillDetail && upgraded.changed, upgraded);

  // B4：仓库与替换面板同样使用固定卡片
  const other2 = await page.evaluate((cid) => {
    window.PVE.openWarehouse();
    const whCards = [...document.querySelectorAll('#pve-modal .pve-gear-card')];
    const whRects = whCards.map(e => Math.round(e.getBoundingClientRect().height));
    window.PVE.openEquipPicker(cid, 'weapon', 0);
    const pkCards = [...document.querySelectorAll('#pve-modal .pve-gear-card')];
    return { whCount: whCards.length, whSame: whRects.length > 0 && whRects.every(h => h === whRects[0]), pkCount: pkCards.length };
  }, setup.cid);
  report('B4 仓库与替换面板也使用固定卡片',
    other2.whCount >= 2 && other2.whSame && other2.pkCount >= 2, other2);

  report('B5 全程无前端运行时异常', errs.length === 0, errs);
  await browser.close();
  finish();
})();

function finish() {
  console.log('\n==== v34.20 专项：' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail === 0 ? 0 : 1);
}
