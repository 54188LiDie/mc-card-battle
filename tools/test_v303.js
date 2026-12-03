// v30.3 headless 实测：村庄选人不变史蒂夫 + 长按技能详情 + cell类技能点敌人棋子
// 运行前置：python -m http.server 8899 --bind 127.0.0.1 (cwd = mobile-app/www)
const path = require('path');
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';
const BASE = 'http://127.0.0.1:8899/index.html';
const results = [];
function report(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

(async () => {
  const browser = await pw.chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--window-size=430,932']
  });
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));

  await page.goto(BASE, { waitUntil: 'load', timeout: 15000 });
  // 注入全角色拥有（模拟老玩家），否则凋灵卡是锁定态点不了
  await page.evaluate(() => {
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex', 'golem_golden', 'evoker', 'piglin_priest', 'blood_abyss', 'a_camp', 'wither', 'entity303']));
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(1800); // 等待 LocalGameServer welcome + 主菜单

  // ===== 测试1：村庄模式选人（凋灵）→ 进游戏后技能栏应为凋灵之首（未变成史蒂夫）=====
  try {
    await page.evaluate(() => { window.selectMode('village', null); });
    await page.waitForTimeout(450);
    await page.evaluate(() => { window.selectVillageSide('attack', null); });
    await page.waitForTimeout(450);
    await page.click('.character-card[data-char-id="wither"]');
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.confirmCharacter(); });
    await page.waitForTimeout(250);
    // 对手弹窗：点 AI 对战（v30.4起村庄模式弹窗只有AI对战一个按钮）
    await page.click('#opponent-modal .primary-btn');
    // 等待 game_start + 棋盘/技能栏渲染
    await page.waitForSelector('#skills-bar .skill-btn, #ult-slot .skill-btn', { timeout: 15000 });
    const skillNames = await page.$$eval('#skills-bar .skill-name', els => els.map(e => e.textContent));
    const hasWitherSkill = skillNames.some(n => n.includes('凋灵之首'));
    report('村庄选人-凋灵生效', hasWitherSkill, '技能栏=' + skillNames.join(','));
  } catch (e) {
    report('村庄选人-凋灵生效', false, e.message);
  }

  // ===== 测试2：长按技能600ms弹出详情浮层 =====
  try {
    const btn = await page.$('#skills-bar .skill-btn, #ult-slot .skill-btn');
    const box = await btn.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(800);
    const popVisible = await page.$('#skill-detail-pop');
    report('长按技能弹出详情', !!popVisible, popVisible ? '' : '600ms后未出现#skill-detail-pop');
    // 关闭浮层：点击空白处
    await page.mouse.up();
    await page.waitForTimeout(120);
    await page.mouse.click(215, 300); // 点击棋盘区域关闭
    await page.waitForTimeout(350);
    const popGone = await page.$('#skill-detail-pop');
    report('浮层点击关闭', !popGone, popGone ? '浮层未关闭' : '');
    // 长按后技能按钮仍可点击（lpFired 重置验证）：点技能进入选目标模式
    const btn2 = await page.$('#skills-bar .skill-btn, #ult-slot .skill-btn');
    await btn2.click();
    await page.waitForTimeout(300);
    const hint = await page.$eval('#hint-text', el => el.textContent).catch(() => '');
    const inTargetMode = hint.includes('凋灵之首') || hint.includes('落点');
    report('长按后技能仍可点击', inTargetMode, 'hint=' + hint);
  } catch (e) {
    report('长按技能弹出详情', false, e.message);
  }

  // ===== 测试3：cell类技能（凋灵之首）选目标——点击敌方棋子也能设置目标 =====
  try {
    // 当前应处于凋灵之首选目标模式（上一步已点击）。守方棋子 team-1 在右侧
    const enemyPiece = await page.$('#pieces-layer .piece.team-1');
    if (!enemyPiece) throw new Error('未找到守方棋子');
    const ebox = await enemyPiece.boundingBox();
    await page.mouse.click(ebox.x + ebox.width / 2, ebox.y + ebox.height / 2);
    await page.waitForTimeout(300);
    const confirmBar = await page.$eval('#skill-confirm-bar', el => el.style.display);
    const confirmEnabled = await page.$eval('#btn-skill-confirm', el => !el.disabled);
    report('cell类技能点敌人棋子可选目标', confirmBar === 'flex' && confirmEnabled,
      'confirmBar=' + confirmBar + ' enabled=' + confirmEnabled);
  } catch (e) {
    report('cell类技能点敌人棋子可选目标', false, e.message);
  }

  // ===== 汇总 =====
  const fails = results.filter(r => !r.pass);
  console.log('===== 结果: ' + (results.length - fails.length) + '/' + results.length + ' PASS =====');
  if (pageErrors.length) console.log('PAGE ERRORS: ' + pageErrors.slice(0, 5).join(' || '));
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('SCRIPT ERROR:', e); process.exit(2); });
