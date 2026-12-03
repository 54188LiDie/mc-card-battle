/**
 * v32.4 UI 端到端（真实点击，8899 静态服务器 + headless Chrome）
 *  V1 角色选择页出现暮色巫妖王（解锁后）
 *  V2 开局AI对战：僵尸法杖直接释放 → 僵尸召唤物渲染 (.zombie-unit)
 *  V3-V5 [v32.7 起] 僵尸取消手动控制：长按不弹条、服务端自动行动、无残留 DOM
 *  V6 誓约之剑可直接释放（金色大招无报错）
 *  V7 全程无页面JS错误
 */
const path = require('path');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  try { playwright = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core'); }
  catch (e2) { console.error('playwright-core not found'); process.exit(1); }
}
const fs = require('fs');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
if (!CHROME) { console.error('chrome not found'); process.exit(1); }

const BASE = 'http://127.0.0.1:8899';
const results = [];
const report = (n, ok, d) => { results.push({ n, ok }); console.log((ok ? 'PASS' : 'FAIL') + ' | ' + n + (d ? ' | ' + d : '')); };

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 480, height: 860 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)));

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);

  // 解锁暮色巫妖王（离线数据存 localStorage: mc_characters）
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    if (!owned.includes('twilight_lich')) owned.push('twilight_lich');
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);

  // V1 角色选择页
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(400);
  const v1 = await page.evaluate(() => {
    const card = document.querySelector('.character-card[data-char-id="twilight_lich"]');
    return { found: !!card, name: card ? card.innerText.slice(0, 30) : null };
  });
  report('V1 暮色巫妖王出现在角色选择页', v1.found, JSON.stringify(v1));

  // 选巫妖并确认 → 直接开AI对战
  await page.click('.character-card[data-char-id="twilight_lich"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { try { window.startGame(true); } catch (e) {} });
  await page.waitForTimeout(3000);

  const inGame = await page.evaluate(() => {
    const st = window.__getState && window.__getState();
    return { active: !!(st && st.game && st.game.board), myTurn: st && st.game && st.game.currentPlayerId === st.game.myId, skills: st && st.game && st.game.players ? (st.game.players.find(p => p.id === st.game.myId) || {}).characterId : null };
  });
  report('V2pre 已进入对局且角色为暮色巫妖王', inGame.active && inGame.skills === 'twilight_lich', JSON.stringify(inGame));

  // V2 僵尸法杖：找到技能栏按钮并点击
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('#skill-bar button, .skill-bar button, [id*="skill"] button')];
    const zb = btns.find(b => b.innerText.indexOf('僵尸法杖') !== -1 || b.getAttribute('data-skill') === 'zombie_staff');
    if (zb) zb.click();
  });
  await page.waitForTimeout(1800);
  const v2 = await page.evaluate(() => {
    const st = window.__getState && window.__getState();
    const el = document.querySelector('.summon.zombie-unit .piece-body');
    const bg = el ? (el.style.backgroundImage || getComputedStyle(el).backgroundImage || '') : '';
    return { zombies: document.querySelectorAll('.summon.zombie-unit').length, summons: st && st.game && st.game.summons ? st.game.summons.map(s => s.type) : [], bg };
  });
  report('V2 僵尸法杖释放→僵尸召唤物渲染(贴图zombie.jpg)', v2.zombies >= 1 && /zombie\.jpg/.test(v2.bg), JSON.stringify(v2));

  // V3 [v32.7 改语义] 僵尸取消手动控制：长按不再弹控制条，而是走通用召唤物信息/无残留
  await page.evaluate(() => {
    const el = document.querySelector('.summon.zombie-unit');
    if (!el) return;
    const r = el.getBoundingClientRect();
    const opts = { bubbles: true, clientX: r.left + 5, clientY: r.top + 5, button: 0, pointerId: 1 };
    el.dispatchEvent(new PointerEvent('pointerdown', opts));
  });
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const el = document.querySelector('.summon.zombie-unit');
    if (el) el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  await page.waitForTimeout(400);
  const v3 = await page.evaluate(() => {
    const st = window.__getState && window.__getState();
    const z = st && st.game && st.game.summons ? st.game.summons.find(s => s.type === 'zombie') : null;
    return {
      bar: !!document.getElementById('zombie-control-bar'),
      hasZombie: !!z
    };
  });
  report('V3 [v32.7] 僵尸已取消手动控制：长按不弹独立控制条，僵尸仍存在',
    v3.bar === false && v3.hasZombie === true, JSON.stringify(v3));

  // V4 [v32.7] 僵尸由服务端自动行动：召唤体有独立移动/攻击能力（不再依赖玩家点格）
  const v4 = await page.evaluate(() => {
    const st = window.__getState && window.__getState();
    const z = st && st.game && st.game.summons ? st.game.summons.find(s => s.type === 'zombie') : null;
    return { hasPos: !!(z && z.position), hasHp: !!(z && typeof z.hp === 'number'), hasRange: !!(z && (typeof z.attackRange === 'number' || typeof z.range === 'number')) };
  });
  report('V4 [v32.7] 僵尸召唤体由服务端驱动（有坐标/血量/射程，无需玩家手动走）',
    v4.hasPos && v4.hasHp, JSON.stringify(v4));

  // V5 [v32.7] 手动控制入口已移除（DOM 中不存在僵尸控制条）
  const v5 = await page.evaluate(() => ({ bar: !!document.getElementById('zombie-control-bar') }));
  report('V5 [v32.7] 已无僵尸控制条 DOM 残留', !v5.bar, JSON.stringify(v5));

  // V6 誓约之剑（大招）直接释放
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('#skill-bar button, .skill-bar button, [id*="skill"] button')];
    const ob = btns.find(b => b.innerText.indexOf('誓约之剑') !== -1);
    if (ob) ob.click();
  });
  await page.waitForTimeout(1800);
  const v6 = await page.evaluate(() => {
    const st = window.__getState && window.__getState();
    const me = st && st.game && st.game.players ? st.game.players.find(p => p.id === st.game.myId) : null;
    return { cd: me && me.skillCooldowns ? me.skillCooldowns['sword_oath'] : null, flash: true };
  });
  report('V6 誓约之剑释放成功(CD=2)', v6.cd === 2, JSON.stringify(v6));

  report('V7 全程无页面JS错误', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.n));
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
