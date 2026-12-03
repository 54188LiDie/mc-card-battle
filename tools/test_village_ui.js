// S5 最终实测：完整走村庄流程 + 史蒂夫头像 computed style + 游戏内塔/贴图验证
const { chromium } = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';
const OUT = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/outputs/';

function mkClick(page) {
  return async (text) => {
    const r = await page.evaluate((t) => {
      const els = Array.from(document.querySelectorAll('button, .select-card, .character-card, div[class*="card"], div[class*="side"], div[class*="mode"]'));
      const el = els.find(e => e.offsetParent !== null && (e.textContent || '').replace(/\s+/g, ' ').includes(t));
      if (el) { el.click(); return (el.className || '').toString().slice(0, 36); }
      return null;
    }, text);
    if (!r) throw new Error('not visible: ' + text);
    return r;
  };
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage({ viewport: { width: 412, height: 892 } });
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text().slice(0, 160)); });
  const click = mkClick(page);

  await page.goto('http://127.0.0.1:8899/index.html', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1500);

  // 先在任意界面探测史蒂夫选人卡片（若可见）
  async function probeAvatar(tag) {
    const info = await page.evaluate(async () => {
      const cards = Array.from(document.querySelectorAll('.character-card')).filter(e => e.offsetParent);
      const steve = cards.find(c => c.textContent.includes('史蒂夫'));
      if (!steve) return null;
      const av = steve.querySelector('.character-avatar');
      const cs = av ? getComputedStyle(av) : null;
      const imgTest = await new Promise(res => {
        const i = new Image();
        i.onload = () => res('ok ' + i.naturalWidth + 'x' + i.naturalHeight);
        i.onerror = () => res('FAIL');
        i.src = 'images/steve.png?probe=' + Date.now(); // v29：史蒂夫贴图改像素画PNG
      });
      return {
        cardCls: steve.className.slice(0, 50),
        avCls: av ? av.className : null,
        inline: av ? av.getAttribute('style') : null,
        bgImage: cs ? cs.backgroundImage.slice(0, 60) : null,
        bgSize: cs ? cs.backgroundSize : null,
        bgPos: cs ? cs.backgroundPosition : null,
        filter: cs ? cs.filter : null,
        opacity: cs ? cs.opacity : null,
        size: av ? [av.offsetWidth, av.offsetHeight] : null,
        imgTest
      };
    });
    console.log(tag, JSON.stringify(info));
    return info;
  }

  await click('开始游戏'); await page.waitForTimeout(500);
  await click('保卫村庄'); await page.waitForTimeout(500);
  await click('攻方'); await page.waitForTimeout(500);
  // 村庄可能跳过地图 → 找"下一步"或"确认"
  try { await click('下一步：选角色'); await page.waitForTimeout(500); } catch (e) {}
  try { await click('确认选择'); await page.waitForTimeout(800); } catch (e) {}
  // 可能弹出选择对手 → AI 对战
  try { await click('AI 对战'); await page.waitForTimeout(500); } catch (e) { console.log('no ai dialog'); }
  await probeAvatar('BEFORE-STEVE-CLICK:');
  await click('史蒂夫'); await page.waitForTimeout(400);
  await probeAvatar('AFTER-STEVE-CLICK:');
  await page.screenshot({ path: OUT + 'f1_charselect.png' });
  try { await click('确认选择'); await page.waitForTimeout(500); } catch (e) {}
  // 可能再次弹 AI 对战
  try { await click('AI 对战'); } catch (e) {}
  await page.waitForTimeout(5000);
  await page.screenshot({ path: OUT + 'f2_game.png' });

  const state = await page.evaluate(() => {
    const g = (window.State && State.game) || {};
    const layer = document.getElementById('pieces-layer');
    const wrap = document.getElementById('board-wrapper');
    const lr = layer ? layer.getBoundingClientRect() : null;
    const wr = wrap ? wrap.getBoundingClientRect() : null;
    const board = document.getElementById('game-board');
    const br = board ? board.getBoundingClientRect() : null;
    const stevePiece = document.querySelector('[id^="piece-"] .piece-img');
    return {
      activeScreen: (document.querySelector('.screen.visible') || {}).id || 'none',
      cols: g.board && g.board[0] ? g.board[0].length : null,
      cellSize: window.State ? State.cellSize : null,
      villageBuildings: g.villageBuildings === undefined ? 'UNDEF' : (g.villageBuildings || []).map(b => `${b.id}@(${b.x},${b.y})alive=${b.alive}type=${b.type}`),
      buildingEls: Array.from(document.querySelectorAll('[id^="building-"]')).map(e => ({ id: e.id, left: e.style.left, top: e.style.top, cls: e.className, htmlLen: e.innerHTML.length, imgCls: !!(e.querySelector && e.querySelector('.building-img-tower,.building-img-core')) })),
      sizes: { layer: lr ? [Math.round(lr.width), Math.round(lr.height)] : null, wrapper: wr ? [Math.round(wr.width), Math.round(wr.height)] : null, board: br ? [Math.round(br.width), Math.round(br.height)] : null },
      boardChildren: board ? board.children.length : 0,
      stevePieceInline: stevePiece ? stevePiece.getAttribute('style') : null
    };
  });
  console.log('STATE:', JSON.stringify(state, null, 1));
  console.log('ERRORS:', errors.length ? errors.join('\n').slice(0, 1200) : 'none');

  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
