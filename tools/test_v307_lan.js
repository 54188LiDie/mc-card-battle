// v30.7 headless E2E：局域网直接联机
// ① 浏览器直开 http://host:port（无?ws=）→ 自动连接WS主机（手机扫码场景）
// ② 联机对战弹窗自动搜索 → 发现主机并一键连接
// ③ hostpc=1 主机面板 → 二维码渲染 + 地址 + 在线人数
// ④ 两台"设备"经搜索连接后真实匹配开局（1v1）
// 前置：host-server.js 独立运行于 3459
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');

const CHROME = 'C:/Users/admin/.agent-browser/browsers/chrome-154.0.8037.57/chrome.exe';
const PORT = process.argv[2] || '3459';
const HOSTIP = process.argv[3] || '127.0.0.1'; // host-info 上报的局域网IP
const results = [];
function report(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}

(async () => {
  const browser = await pw.chromium.launch({
    executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu']
  });

  // ===== ① 手机场景：浏览器直开主机地址（无 ?ws= 参数）=====
  const pPhone = await (await browser.newContext({ viewport: { width: 430, height: 932 } })).newPage();
  pPhone._errs = [];
  pPhone.on('pageerror', e => pPhone._errs.push(String(e)));
  await pPhone.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'load', timeout: 15000 });
  await pPhone.evaluate(() => {
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex', 'golem_golden', 'evoker', 'piglin_priest', 'blood_abyss', 'a_camp', 'wither', 'entity303']));
    localStorage.setItem('mc_nickname', '手机玩家');
  });
  await pPhone.reload({ waitUntil: 'load' });
  await pPhone.waitForTimeout(2500);
  const wsPhone = await pPhone.$eval('#ws-status', el => el.textContent).catch(() => '(no el)');
  report('①浏览器直开自动连接主机(无ws参数)', wsPhone.includes('已连接'), 'ws-status=' + wsPhone + ' errs=' + pPhone._errs.slice(0, 2).join(';'));

  // ===== ② 联机弹窗自动搜索 =====
  await pPhone.evaluate(() => { window.showJoinHostModal(); });
  // 等待扫描完成（最长45s；127.0.0.1 在首位，命中后UI即更新）
  let scanOk = false, scanText = '';
  try {
    await pPhone.waitForFunction(() => {
      const b = document.getElementById('host-scan-result');
      return b && (b.textContent.includes('🖥️') || b.textContent.includes('未找到'));
    }, { timeout: 45000 });
    scanOk = true;
    scanText = await pPhone.$eval('#host-scan-result', el => el.textContent.slice(0, 120));
  } catch (e) {
    scanText = await pPhone.$eval('#host-scan-result', el => el.textContent.slice(0, 120)).catch(() => '(no box)');
  }
  const foundIp = scanText.includes(HOSTIP) || scanText.includes('127.0.0.1');
  report('②自动搜索发现主机', scanOk && foundIp, 'result=' + scanText);

  // ===== ③ 搜索结果一键连接 =====
  if (scanOk && foundIp) {
    await pPhone.click('#host-scan-result .primary-btn');
    await pPhone.waitForTimeout(2000);
    const wsAfter = await pPhone.$eval('#ws-status', el => el.textContent).catch(() => '(no el)');
    report('③搜索结果一键连接', wsAfter.includes('已连接'), 'ws-status=' + wsAfter);
  }

  // ===== ④ 电脑端场景：hostpc=1 主机面板二维码 =====
  const pPc = await (await browser.newContext({ viewport: { width: 480, height: 820 } })).newPage();
  pPc._errs = [];
  pPc.on('pageerror', e => pPc._errs.push(String(e)));
  await pPc.goto('http://127.0.0.1:' + PORT + '/index.html?ws=127.0.0.1:' + PORT + '&hostpc=1', { waitUntil: 'load', timeout: 15000 });
  await pPc.evaluate(() => {
    localStorage.setItem('mc_characters', JSON.stringify(['steve', 'alex', 'golem_golden', 'evoker', 'piglin_priest', 'blood_abyss', 'a_camp', 'wither', 'entity303']));
    localStorage.setItem('mc_nickname', '电脑玩家');
  });
  await pPc.reload({ waitUntil: 'load' });
  await pPc.waitForTimeout(2000);
  // 主菜单注入了主机入口按钮
  const hasEntry = await pPc.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.main-content .action-card-title'));
    return cards.some(c => c.textContent.includes('联机主机运行中'));
  });
  report('④主机面板入口注入主菜单', hasEntry);
  await pPc.evaluate(() => { window.showHostPanelModal(); });
  await pPc.waitForFunction(() => {
    const b = document.getElementById('host-panel-body');
    return b && b.querySelector('img') && b.textContent.includes('在线玩家');
  }, { timeout: 8000 }).catch(() => {});
  const panel = await pPc.evaluate(() => {
    const b = document.getElementById('host-panel-body');
    if (!b) return { img: false, txt: '(no body)' };
    return { img: !!b.querySelector('img'), txt: b.textContent.slice(0, 150) };
  });
  report('⑤二维码渲染+地址+在线人数', panel.img && panel.txt.includes(HOSTIP) && panel.txt.includes('在线玩家'), 'img=' + panel.img + ' txt=' + panel.txt);

  // ===== ⑥ 手机+电脑 真实匹配开局 =====
  // 清理残留弹窗
  await pPhone.evaluate(() => document.querySelectorAll('.modal-overlay-v2').forEach(m => m.remove()));
  await pPc.evaluate(() => document.querySelectorAll('.modal-overlay-v2').forEach(m => m.remove()));
  // 手机端（已连主机）开始 1v1 真人匹配
  await pPhone.evaluate(() => { window.showModeSelect(); });
  await pPhone.waitForTimeout(300);
  await pPhone.evaluate(() => { window.selectMode('1v1', null); });
  await pPhone.waitForTimeout(300);
  await pPhone.evaluate(() => { window.selectMap('random', null); });
  await pPhone.waitForTimeout(300);
  await pPhone.click('.character-card[data-char-id="steve"]');
  await pPhone.waitForTimeout(250);
  await pPhone.evaluate(() => { window.confirmCharacter(); });
  await pPhone.waitForTimeout(300);
  await pPhone.click('#opponent-modal .primary-btn'); // 真人对战
  await pPhone.waitForTimeout(800);
  // 电脑端同样进入匹配
  await pPc.evaluate(() => { window.showModeSelect(); });
  await pPc.waitForTimeout(300);
  await pPc.evaluate(() => { window.selectMode('1v1', null); });
  await pPc.waitForTimeout(300);
  await pPc.evaluate(() => { window.selectMap('random', null); });
  await pPc.waitForTimeout(300);
  await pPc.click('.character-card[data-char-id="alex"]');
  await pPc.waitForTimeout(250);
  await pPc.evaluate(() => { window.confirmCharacter(); });
  await pPc.waitForTimeout(300);
  await pPc.click('#opponent-modal .primary-btn');
  // 等待开局
  let started = false;
  try {
    await pPhone.waitForFunction(() => {
      const s = document.getElementById('game-screen');
      return s && s.classList.contains('active');
    }, { timeout: 20000 });
    started = true;
  } catch (e) { /* ignore */ }
  const pcStarted = await pPc.evaluate(() => {
    const s = document.getElementById('game-screen');
    return !!(s && s.classList.contains('active'));
  });
  report('⑥双端真实匹配开局', started && pcStarted, 'phone=' + started + ' pc=' + pcStarted);

  const passCount = results.filter(r => r.pass).length;
  console.log('==== ' + passCount + '/' + results.length + ' PASS ====');
  await browser.close();
  process.exit(passCount === results.length ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
