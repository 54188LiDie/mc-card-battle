/**
 * v33.03 运行时验证 + 截图：技能图标流转光环 + 皮肤常驻光环
 * 用法: node tools/shot_v3303.js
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

async function run(browser, charId, tag) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 620 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    const sp = document.querySelector('.splash-overlay'); if (sp) sp.style.display = 'none';
    window.__gosSkipStory = true;
  });
  await page.evaluate((cid) => {
    window.PVE.resetSave();
    const s = window.PVE.state();
    s.roster[cid] = s.roster[cid] || { star: 5, level: 1, awaken: 0, weapon: null, gear: null };
    s.team[0] = cid;
    if (!s.team[1]) { s.roster['steve'] = s.roster['steve'] || { star: 5, level: 1 }; s.team[1] = 'steve'; }
    window.PVE.save();
    window.PVE.enter(); window.PVE.closeModal();
  }, charId);
  await page.waitForTimeout(300);
  await page.evaluate(() => { try { window.PVE.startStage('1-1'); } catch (e) {} });
  await page.waitForTimeout(2400);
  // 关闭遮挡截图的上线好礼弹窗
  await page.evaluate(() => {
    document.querySelectorAll('.pve-gift-box, .modal-mask, .pve-modal-mask').forEach(e => { e.style.display = 'none'; });
  });

  const info = await page.evaluate(() => {
    const bar = document.getElementById('skills-bar');
    const icon = bar && bar.querySelector('.skill-icon');
    const before = icon ? getComputedStyle(icon, '::before') : null;
    const after = icon ? getComputedStyle(icon, '::after') : null;
    return {
      barChar: bar ? bar.dataset.char : null,
      mainVar: bar ? bar.style.getPropertyValue('--char-main').trim() : null,
      iconCount: bar ? bar.querySelectorAll('.skill-icon').length : 0,
      beforeAnim: before ? before.animationName : null,
      beforeBorderTop: before ? before.borderTopColor : null,
      beforeContent: before ? before.content : null,
      afterAnim: after ? after.animationName : null,
      afterDir: after ? after.animationDirection : null
    };
  });
  const prefix = tag.toUpperCase();
  report(prefix + '1 技能栏含流转图标', info.iconCount > 0, info);
  report(prefix + '2 图标::before 流转动画启用', info.beforeAnim === 'skillIconFlow', info);
  report(prefix + '3 图标::after 反向动画启用', info.afterAnim === 'skillIconFlow' && info.afterDir === 'reverse', info);
  report(prefix + '4 流转环有可见边框色', !!info.beforeBorderTop && info.beforeBorderTop !== 'rgba(0, 0, 0, 0)', info);

  await page.screenshot({ path: OUT + '/v3303_flow_' + tag + '.png' });
  report(prefix + '5 无运行时报错', errors.length === 0, errors);
  await ctx.close();
  return info;
}

// 皮肤光环：直接在页面构造一个棋子 DOM 验证光环渲染可见
async function runSkin(browser, skinId, tag) {
  const ctx = await browser.newContext({ viewport: { width: 620, height: 420 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    const sp = document.querySelector('.splash-overlay'); if (sp) sp.style.display = 'none';
    document.querySelectorAll('.pve-gift-box, .modal-mask, .pve-modal-mask').forEach(e => { e.style.display = 'none'; });
  });
  const info = await page.evaluate((sid) => {
    const html = (window.__v3303 && window.__v3303.skinAuraHtml) ? window.__v3303.skinAuraHtml(sid) : null;
    if (!html) return { hasFn: !!(window.__v3303 && window.__v3303.skinAuraHtml), html: null };
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:40px;top:40px;width:90px;height:90px;background:#223;z-index:9999;--cell-size:90px';
    host.className = 'piece';
    host.innerHTML = html + '<div class="piece-body piece-img" style="background:#456;width:70px;height:70px"></div>';
    document.body.appendChild(host);
    const aura = host.querySelector('.skin-aura');
    const ring = host.querySelector('.sa-ring-a');
    const sparks = host.querySelectorAll('.sa-spark');
    const cs = aura ? getComputedStyle(aura) : null;
    const rc = ring ? getComputedStyle(ring) : null;
    return {
      hasFn: true,
      aura: !!aura,
      anim: cs ? cs.animationName : null,
      main: aura ? aura.style.getPropertyValue('--sa-main').trim() : null,
      ringBorder: rc ? rc.borderTopColor : null,
      ringAnim: rc ? rc.animationName : null,
      sparks: sparks.length,
      sparkTransform: sparks.length ? getComputedStyle(sparks[0]).transform : null
    };
  }, skinId);
  report(tag.toUpperCase() + 'A 皮肤光环函数可用', info.hasFn === true, info);
  report(tag.toUpperCase() + 'B 光环元素生成', info.aura === true, info);
  report(tag.toUpperCase() + 'C 光环公转动画启用', info.anim === 'saSpin', info);
  report(tag.toUpperCase() + 'D 环旋转+主题色', info.ringAnim === 'saSpin' && !!info.main, info);
  report(tag.toUpperCase() + 'E 环绕光点数量正确', info.sparks >= 4, info);
  await page.screenshot({ path: OUT + '/v3303_skin_' + tag + '.png' });
  await ctx.close();
  return info;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const a = await run(browser, 'steve', 'steve');
  const b = await run(browser, 'wither', 'wither');
  report('COLOR 不同角色流转色不同', a.mainVar !== b.mainVar && a.beforeBorderTop !== b.beforeBorderTop,
    { a: [a.mainVar, a.beforeBorderTop], b: [b.mainVar, b.beforeBorderTop] });
  await runSkin(browser, 'skin-enderdragon-mcwar', 'endydragon');
  await runSkin(browser, 'skin-wither-mcwar', 'wither');
  console.log('\n==== v33.03 运行时验证: PASS ' + pass + ' | FAIL ' + fail + ' ====');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(String(e)); process.exit(1); });
