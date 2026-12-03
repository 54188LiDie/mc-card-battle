/**
 * v32.5 UI 端到端（真实点击，8899 静态服务器 + headless Chrome）
 *  U1 进入对局（暮色巫妖王 AI 对战）
 *  U2 释放僵尸法杖 → 1 只僵尸渲染 (images/zombie.jpg)
 *  U3 服务端注入第2只僵尸 → 客户端渲染 2 只
 *  U4-U5 [v32.7 起] 僵尸取消手动控制：无控制条 / 无切换按钮，由服务端统一驱动
 *  U6 护盾法杖直接释放（无选目标）→ 自己获得10盾（v32.24）+ CD=2
 *  U7 聊天栏输入「终焉之力」→ 变身执行之龙
 *  U8 全程无页面JS错误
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

const SKILL_BTN = `[...document.querySelectorAll('#skill-bar button, .skill-bar button, [id*="skill"] button')]`;

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 480, height: 860 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)));

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await page.evaluate(() => {
    let owned = [];
    try { owned = JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) {}
    if (!owned.includes('twilight_lich')) owned.push('twilight_lich');
    localStorage.setItem('mc_characters', JSON.stringify(owned));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { window.selectMode('1v1', null); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.selectMap('random', null); });
  await page.waitForTimeout(400);
  await page.click('.character-card[data-char-id="twilight_lich"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.confirmCharacter(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { try { window.startGame(true); } catch (e) {} });
  await page.waitForTimeout(3000);

  const u1 = await page.evaluate(() => {
    const st = window.__getState && window.__getState();
    const me = st && st.game && st.game.players ? st.game.players.find(p => p.id === st.game.myId) : null;
    return { active: !!(st && st.game && st.game.board), ch: me ? me.characterId : null, myTurn: st && st.game && st.game.currentPlayerId === st.game.myId };
  });
  report('U1 进入对局(暮色巫妖王)', u1.active && u1.ch === 'twilight_lich' && u1.myTurn, JSON.stringify(u1));

  // U2 僵尸法杖
  await page.evaluate((sel) => {
    const btns = eval(sel);
    const zb = btns.find(b => b.innerText.indexOf('僵尸法杖') !== -1 || b.getAttribute('data-skill') === 'zombie_staff');
    if (zb) zb.click();
  }, SKILL_BTN);
  await page.waitForTimeout(1600);
  const u2 = await page.evaluate(() => {
    const el = document.querySelector('.summon.zombie-unit .piece-body');
    return { n: document.querySelectorAll('.summon.zombie-unit').length, bg: el ? (el.style.backgroundImage || '') : '' };
  });
  report('U2 僵尸法杖→1只僵尸渲染(贴图)', u2.n === 1 && /zombie\.jpg/.test(u2.bg), JSON.stringify(u2));

  // U3 服务端注入第2只僵尸（清零CD后直接调服务端技能）
  await page.evaluate(() => {
    const lobby = window.LocalGameServer._lobby;
    const myId = window.__getState().game.myId;
    let room = null;
    for (const r of lobby.rooms.values()) { if (r.players.some(p => p.id === myId)) { room = r; break; } }
    if (!room) return;
    const me = room.state.players.find(p => p.id === myId);
    me.skillCooldowns['zombie_staff'] = 0;
    window.LocalGameServer._test.handleUseSkill(room, me, { skillId: 'zombie_staff' });
  });
  await page.waitForTimeout(1500);
  const u3 = await page.evaluate(() => ({ n: document.querySelectorAll('.summon.zombie-unit').length }));
  report('U3 注入第2只僵尸→渲染2只', u3.n === 2, JSON.stringify(u3));

  // U4 [v32.7 改语义] 僵尸取消手动控制：长按不弹控制条，改为验证服务端驱动 + 无残留 DOM
  await page.evaluate(() => {
    const el = document.querySelector('.summon.zombie-unit');
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.left + 5, clientY: r.top + 5, button: 0, pointerId: 1 }));
  });
  await page.waitForTimeout(900);
  await page.evaluate(() => { const el = document.querySelector('.summon.zombie-unit'); if (el) el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); });
  await page.waitForTimeout(400);
  const u4 = await page.evaluate(() => {
    const st = window.__getState();
    const zs = (st.game.summons || []).filter(s => s.type === 'zombie');
    const bar = document.getElementById('zombie-control-bar');
    return { bar: !!bar, zombieCount: zs.length, allServerside: zs.every(z => z.position && typeof z.hp === 'number') };
  });
  report('U4 [v32.7] 僵尸取消手动控制：无控制条、多僵尸由服务端统一驱动',
    u4.bar === false && u4.zombieCount >= 2 && u4.allServerside === true, JSON.stringify(u4));

  // U5 [v32.7] 切换控制按钮已随控制条一起移除
  const u5 = await page.evaluate(() => {
    const bar = document.getElementById('zombie-control-bar');
    const btns = bar ? [...bar.querySelectorAll('button')].filter(b => b.textContent.indexOf('🧟') !== -1) : [];
    return { bar: !!bar, switchCount: btns.length };
  });
  report('U5 [v32.7] 切换控制按钮已移除（DOM 不存在）', u5.bar === false && u5.switchCount === 0, JSON.stringify(u5));

  // U6 护盾法杖直接释放
  await page.evaluate((sel) => {
    const btns = eval(sel);
    const sb = btns.find(b => b.innerText.indexOf('护盾法杖') !== -1 || b.getAttribute('data-skill') === 'shield_staff');
    if (sb) sb.click();
  }, SKILL_BTN);
  await page.waitForTimeout(1400);
  const u6 = await page.evaluate(() => {
    const st = window.__getState();
    const me = st.game.players.find(p => p.id === st.game.myId);
    return { shield: me.shield, cd: me.skillCooldowns ? me.skillCooldowns['shield_staff'] : null, targetMode: !!st.actionMode };
  });
  // v32.24 改为：2格内全体友军各+10盾（原20改10）
  report('U6 护盾法杖直接释放(自己+10盾/CD=2/无选目标)', u6.shield >= 10 && u6.cd === 2 && !u6.targetMode, JSON.stringify(u6));

  // U7 聊天栏「终焉之力」→ 变身执行之龙
  await page.evaluate(() => {
    const inp = document.getElementById('chat-input');
    if (inp) { inp.value = '终焉之力'; }
    window.sendChatMessage();
  });
  await page.waitForTimeout(1500);
  const u7 = await page.evaluate(() => {
    const st = window.__getState();
    const me = st.game.players.find(p => p.id === st.game.myId);
    return { ch: me.characterId, name: me.characterName, hp: me.hp, phase: me.bossPhase };
  });
  report('U7 终焉之力→变身执行之龙', u7.ch === 'execution_dragon', JSON.stringify(u7));

  report('U8 全程无页面JS错误', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n=== SUMMARY ===');
  const pass = results.filter(r => r.ok).length;
  console.log(pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAILED: ' + r.n));
  await browser.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
