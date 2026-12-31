/* v34.12 专项测试：局内字幕半透明纯文字 / 天气右上角 / 时间左上角 / 选人每页16角色
 * 用法: node tools/test_v3412.js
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
const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const bvCss = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const mv2Css = fs.readFileSync(path.join(WWW, 'css', 'mobile-v2.css'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

/* ===================== A. 静态断言 ===================== */
report('A1 局内字幕层与位置结构',
  /<div id="battle-subtitle" class="battle-subtitle"/.test(html) &&
  /<div class="battle-top-left">[\s\S]{0,260}id="daynight-indicator"/.test(html) &&
  /<div class="battle-top-right">[\s\S]{0,1200}id="weather-banner"/.test(html) &&
  !/id="board-container"[\s\S]{0,400}id="weather-banner"/.test(html) &&
  !/class="turn-info"[\s\S]{0,260}id="daynight-indicator"/.test(html));

report('A2 字幕半透明纯文字样式 + 旧方框 toast 局内隐藏',
  /#game-screen \.battle-subtitle-line \{[\s\S]*?background: transparent;[\s\S]*?border: none;[\s\S]*?color: rgba\(255, 255, 255, 0\.78\)/.test(bvCss) &&
  /#game-screen\.active ~ #toast \{ display: none !important; \}/.test(bvCss) &&
  /#game-screen \.chat-msg \{[\s\S]*?background: transparent;/.test(bvCss) &&
  /#game-screen \.log-entry \{[\s\S]*?border-bottom: none;/.test(bvCss));

report('A3 天气右上 / 时间左上 / 顶栏不增高 CSS',
  /#game-screen \.battle-top-left \{[\s\S]*?flex-direction: row;/.test(bvCss) &&
  /#game-screen \.battle-top-right \{[\s\S]*?flex-direction: row;/.test(bvCss) &&
  /#game-screen \.battle-top-right \.weather-banner \{[\s\S]*?position: relative;[\s\S]*?transform: none;/.test(bvCss) &&
  /#game-screen \.battle-left \{ top: calc\(env\(safe-area-inset-top, 0px\) \+ 56px\); \}/.test(bvCss) &&
  /@keyframes weatherFlashCorner/.test(bvCss));

report('A4 系统提示与聊天统一走字幕层 + 跨局清理',
  /function pushBattleSubtitle\(/.test(gm) &&
  /function clearBattleSubtitles\(/.test(gm) &&
  /pushBattleSubtitle\(msg, type \|\| 'system', duration\)/.test(gm) &&
  /pushBattleSubtitle\('💬 ' \+/.test(gm) &&
  /try \{ clearBattleSubtitles\(\); \} catch \(e\) \{\}/.test(gm) &&
  /syncSubtitleBottom\(\);/.test(gm));

report('A5 选人每页 16 个角色',
  /var CHAR_SELECT_PAGE_SIZE = 16;/.test(gm) &&
  /characters\.slice\(startIdx, startIdx \+ CHAR_SELECT_PAGE_SIZE\)/.test(gm) &&
  /<div id="character-pager" class="character-pager"/.test(html) &&
  /\.character-pager \{/.test(mv2Css) &&
  /window\.changeCharacterPage = function/.test(gm));

report('A7 商店/详情贴图统一 cover + 禁平铺 + 顶部预览显示贴图',
  /\.charinfo-img\.piece-img \{[\s\S]*?background-size: cover !important;[\s\S]*?background-repeat: no-repeat !important;/.test(fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8')) &&
  /\.preview-avatar\.piece-img \{[\s\S]*?background-repeat: no-repeat !important;/.test(fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8')) &&
  /previewEl\.style\.backgroundImage = "url\('" \+ equipped\.image \+ "'\)"/.test(gm) &&
  /window\.renderCharInfoModal = renderCharInfoModal/.test(gm) &&
  /window\.renderSkinShop = renderSkinShop/.test(gm));

report('A8 六职业标志贴图五端同步',
  /var CLASS_EMBLEMS = \[/.test(gm) &&
  ['assassin', 'mage', 'archer', 'warrior', 'tank', 'support'].every(role =>
    ['mobile-app/www', 'mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public']
      .every(d => fs.existsSync(path.join(ROOT, d, 'images', 'class_' + role + '.png')))) &&
  /\.char-class-tag \.class-emblem/.test(fs.readFileSync(path.join(WWW, 'css', 'style.css'), 'utf8')) &&
  /\.character-grid-v2 \.char-class-tag \.class-emblem/.test(mv2Css));

report('A6 版本串 bump 到 v34.12+',
  /css\/style\.css\?v=(2[4-9]|[3-9][0-9])/.test(html) &&
  /css\/battle-v3\.css\?v=(4[4-9]|[5-9][0-9])/.test(html) &&
  /js\/game\.js\?v=20[4-9]|js\/game\.js\?v=2[1-9][0-9]/.test(html) &&
  /v34\.1[2-9] · 点击检查更新|v34\.[2-9][0-9] · 点击检查更新|v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /mc-card-battle-v1\.3\.(2[2-9]|3[0-9])/.test(sw) &&
  /versionCode 34[1-9][0-9]|versionCode (10[0-2])/.test(fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8')));

/* ===================== B. 浏览器运行时 ===================== */
let playwright;
try { playwright = require('playwright-core'); }
catch (e) {
  const cand = [
    'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core',
    'C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core'
  ];
  for (const c of cand) { try { playwright = require(c); break; } catch (e2) {} }
  if (!playwright) { console.error('playwright-core not found'); process.exit(1); }
}
const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
];
const chromePath = CHROME_CANDIDATES.find(p => fs.existsSync(p));
if (!chromePath) { console.error('chrome not found'); process.exit(1); }
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 220)));
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    document.querySelectorAll('.splash-overlay').forEach(el => el.style.display = 'none');
  });

  // B1 选人分页：默认 16/页，共 3 页，翻页正确
  const p1 = await page.evaluate(() => {
    localStorage.removeItem('mc_char_select_all');
    window.setCharacterPage(1);
    const cards = Array.from(document.querySelectorAll('#character-grid .character-card'));
    return {
      count: cards.length,
      first: cards[0] && cards[0].dataset.charId,
      last: cards[cards.length - 1] && cards[cards.length - 1].dataset.charId,
      pager: getComputedStyle(document.getElementById('character-pager')).display,
      info: document.getElementById('char-page-info').textContent
    };
  });
  report('B1 第 1 页显示 16 个角色（steve→sha）',
    p1.count === 16 && p1.first === 'steve' && p1.last === 'sha' &&
    p1.pager === 'flex' && /第 1 \/ 3 页/.test(p1.info), p1);

  await page.evaluate(() => window.changeCharacterPage(1));
  const p2 = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('#character-grid .character-card'));
    return { count: cards.length, first: cards[0] && cards[0].dataset.charId,
      info: document.getElementById('char-page-info').textContent };
  });
  report('B2 第 2 页显示 16 个角色（baizhou→ssr）',
    p2.count === 16 && p2.first === 'baizhou' && /第 2 \/ 3 页/.test(p2.info), p2);

  await page.evaluate(() => window.changeCharacterPage(1));
  const p3 = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('#character-grid .character-card'));
    return { count: cards.length, ids: cards.map(c => c.dataset.charId),
      nextDisabled: document.getElementById('char-page-next').disabled };
  });
  report('B3 第 3 页显示剩余角色且下一页禁用',
    p3.count >= 5 && p3.ids.includes('null_lord') && p3.ids.includes('dread_lord') && p3.ids.includes('time_traveler') && p3.nextDisabled, p3);

  // B4 位置：天气右上 / 时间左上，不与血条和按钮重叠
  await page.evaluate(() => {
    window.showScreen('game-screen');
    document.getElementById('weather-banner').style.display = 'flex';
    document.getElementById('daynight-indicator').style.display = 'inline-flex';
  });
  await page.waitForTimeout(250);
  const pos = await page.evaluate(() => {
    const r = id => {
      const el = document.getElementById(id);
      return el ? el.getBoundingClientRect().toJSON() : null;
    };
    const w = r('weather-banner'), t = r('daynight-indicator'),
      self = r('self-slot'), set = r('battle-settings-btn');
    return { w, t, self, set, vw: innerWidth, vh: innerHeight };
  });
  const overlap = (a, b) => a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  report('B4 天气在右上角、时间在左上角且不遮挡血条/设置键',
    pos.w && pos.t && pos.w.right > pos.vw * 0.7 && pos.w.top < pos.vh * 0.2 &&
    pos.t.left < pos.vw * 0.3 && pos.t.top < pos.vh * 0.2 &&
    !overlap(pos.w, pos.set) && !overlap(pos.t, pos.self), pos);

  // B5 系统提示半透明纯文字字幕，旧方框 toast 局内隐藏
  const sub = await page.evaluate(() => {
    window.showToast('测试系统提示', 'info');
    const box = document.getElementById('battle-subtitle');
    const line = box.querySelector('.battle-subtitle-line');
    const cs = line ? getComputedStyle(line) : null;
    const tcs = getComputedStyle(document.getElementById('toast'));
    return {
      lines: box.children.length,
      text: line && line.textContent,
      bg: cs && cs.backgroundColor,
      border: cs && cs.borderTopStyle,
      color: cs && cs.color,
      toastDisplay: tcs.display,
      toastText: document.getElementById('toast').textContent
    };
  });
  report('B5 系统提示为半透明纯文字字幕且旧 toast 隐藏',
    sub.lines >= 1 && sub.text === '测试系统提示' &&
    sub.bg === 'rgba(0, 0, 0, 0)' && sub.border === 'none' &&
    /^rgba\(178, 222, 255, 0\.82\)$/.test(sub.color) &&
    sub.toastDisplay === 'none' && sub.toastText === '测试系统提示', sub);

  // B6 玩家聊天走同一字幕层，聊天面板也纯文字
  const chat = await page.evaluate(() => {
    window.appendChatMessage({ playerId: 'other-p', name: '对手', text: '来打一场', isAI: true });
    const box = document.getElementById('battle-subtitle');
    const lines = Array.from(box.querySelectorAll('.battle-subtitle-line'));
    const chatLine = lines.find(l => l.classList.contains('kind-chat'));
    const row = document.querySelector('#chat-messages .chat-msg.ai');
    const rcs = row ? getComputedStyle(row) : null;
    return {
      chatLine: chatLine && chatLine.textContent,
      chatBg: chatLine && getComputedStyle(chatLine).backgroundColor,
      rowExists: !!row,
      rowBg: rcs && rcs.backgroundColor,
      rowBorder: rcs && rcs.borderLeftStyle
    };
  });
  report('B6 玩家聊天半透明纯文字字幕 + 聊天面板纯文字',
    chat.chatLine === '💬 对手：来打一场' && chat.chatBg === 'rgba(0, 0, 0, 0)' &&
    chat.rowExists && chat.rowBg === 'rgba(0, 0, 0, 0)' && chat.rowBorder === 'none', chat);

  // B7 跨局清理字幕
  const cleared = await page.evaluate(() => {
    window.__resetBattlePresentation();
    return document.getElementById('battle-subtitle').children.length;
  });
  report('B7 局末清场清空字幕层', cleared === 0, { cleared });

  // B9 角色详情贴图：cover + 禁平铺
  const detail = await page.evaluate(() => {
    window.renderCharInfoModal('dread_lord', [
      { id: 'skin-test', name: '测试皮肤', icon: '✨', image: 'images/dread_lord.jpg', rarity: 'epic', owned: true }
    ]);
    const hero = document.querySelector('.charinfo-img');
    const skin = document.querySelector('.charinfo-skin-item .skin-preview-img');
    const h = getComputedStyle(hero), s = getComputedStyle(skin);
    return {
      heroImg: h.backgroundImage, heroSize: h.backgroundSize, heroRepeat: h.backgroundRepeat,
      skinImg: s.backgroundImage, skinSize: s.backgroundSize, skinRepeat: s.backgroundRepeat
    };
  });
  report('B9 角色详情主图与皮肤预览贴图 cover 且不重复',
    /dread_lord\.jpg/.test(detail.heroImg) && detail.heroSize === 'cover' && detail.heroRepeat === 'no-repeat' &&
    /dread_lord\.jpg/.test(detail.skinImg) && detail.skinSize === 'cover' && detail.skinRepeat === 'no-repeat', detail);

  // B10 皮肤商店顶部预览：装备皮肤显示贴图，卸下恢复默认
  const shopPreview = await page.evaluate(() => {
    const skins = (window.PKZS_SKIN_DEFS || []).map(s => Object.assign({}, s, {
      owned: true, equipped: s.id === 'skin-steve-angry', charUnlocked: true
    }));
    window.renderSkinShop({ gems: 9999, skins, ownedSkins: ['skin-steve-angry'], equippedSkins: { steve: 'skin-steve-angry' } });
    const el = document.getElementById('piece-preview');
    const cs = getComputedStyle(el);
    const equipped = { cls: el.classList.contains('piece-img'), bg: cs.backgroundImage,
      size: cs.backgroundSize, repeat: cs.backgroundRepeat, name: document.getElementById('skin-name-display').textContent };
    window.renderSkinShop({ gems: 9999, skins: skins.map(s => Object.assign({}, s, { equipped: false })), ownedSkins: ['skin-steve-angry'], equippedSkins: {} });
    return { equipped, cleared: { cls: el.classList.contains('piece-img'), bg: el.style.backgroundImage,
      text: el.textContent, name: document.getElementById('skin-name-display').textContent } };
  });
  report('B10 皮肤商店顶部预览显示装备皮肤贴图，卸下恢复默认',
    shopPreview.equipped.cls && /steve_angry\.jpg/.test(shopPreview.equipped.bg) &&
    shopPreview.equipped.size === 'cover' && shopPreview.equipped.repeat === 'no-repeat' &&
    shopPreview.equipped.name === '愤怒的史蒂夫' &&
    !shopPreview.cleared.cls && shopPreview.cleared.text === '🧙' && shopPreview.cleared.name === '默认皮肤', shopPreview);

  // B11 职业标志贴图：映射正确 + 选人卡片与详情弹窗实际加载成功
  const emblems = await page.evaluate(async () => {
    const roles = ['刺客', '法师', '射手', '战士', '坦克', '辅助'];
    const map = {};
    roles.forEach(r => { map[r] = window.classEmblemOf(r); });
    localStorage.setItem('mc_char_select_all', '1');
    window.setCharacterPage(1);
    await new Promise(r => setTimeout(r, 350));
    const imgs = Array.from(document.querySelectorAll('#character-grid .char-class-tag .class-emblem'));
    const loaded = imgs.filter(i => i.complete && i.naturalWidth > 0).length;
    window.renderCharInfoModal('dread_lord', []);
    const detailImg = document.querySelector('.charinfo-class-tag .class-emblem');
    return { map, total: imgs.length, loaded,
      detail: detailImg ? { src: detailImg.getAttribute('src'), ok: detailImg.complete && detailImg.naturalWidth > 0 } : null };
  });
  report('B11 六职业标志贴图映射正确且卡片/详情实际加载',
    Object.keys(emblems.map).length === 6 &&
    Object.values(emblems.map).every(v => /^images\/class_/.test(v)) &&
    new Set(Object.values(emblems.map)).size === 6 &&
    emblems.total >= 16 && emblems.loaded === emblems.total &&
    emblems.detail && emblems.detail.ok && /class_mage/.test(emblems.detail.src), emblems);

  // B12 角色商店角色贴图：全部角色头像正确加载、cover 禁平铺
  const shop = await page.evaluate(() => {
    const defs = window.CHARACTER_DEFINITIONS || {};
    const chars = Object.keys(defs).filter(id => defs[id].rarity !== 'boss').map((id, i) => ({
      id, name: defs[id].name, rarity: defs[id].rarity, price: 200,
      hp: defs[id].hp, attack: defs[id].attack, attackRange: defs[id].attackRange,
      description: defs[id].description, owned: i < 6, class: defs[id].class
    }));
    window.renderShop({ gems: 9999, characters: chars });
    const items = Array.from(document.querySelectorAll('#shop-grid .shop-item'));
    const bad = [];
    items.forEach((it, i) => {
      const av = it.querySelector('.shop-avatar');
      const cs = av && getComputedStyle(av);
      const expected = defs[chars[i].id].image;
      if (!av || !cs.backgroundImage.includes(expected.split('/').pop()) ||
          cs.backgroundSize !== 'cover' || cs.backgroundRepeat !== 'no-repeat') {
        bad.push({ id: chars[i].id, bg: cs && cs.backgroundImage, size: cs && cs.backgroundSize, repeat: cs && cs.backgroundRepeat });
      }
    });
    return { count: items.length, bad, emblems: document.querySelectorAll('#shop-grid .char-class-tag .class-emblem').length };
  });
  report('B12 角色商店全部角色贴图正确 cover 且不重复',
    shop.count >= 37 && shop.bad.length === 0 && shop.emblems === shop.count, shop);

  report('B8 无页面脚本错误', pageErrors.length === 0, pageErrors);
  await browser.close();
  console.log('\n===== v34.12 专项：' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('E2E ERROR', e); process.exit(1); });
