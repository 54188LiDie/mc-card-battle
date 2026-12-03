// v30.8 探针3：_electron.launch 打包exe（清env），测兑换码键盘输入
const pw = require('C:/Users/admin/.workbuddy/binaries/node/workspace/node_modules/playwright-core');
const cleanEnv = {};
for (const [k, v] of Object.entries(process.env)) {
  if (!/^ELECTRON_/i.test(k)) cleanEnv[k] = v;
}
(async () => {
  const app = await pw._electron.launch({
    executablePath: 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/desktop-app/dist/win-unpacked/破晓之战S5虚拟之战赛季.exe',
    args: [],
    env: cleanEnv
  });
  const win = await app.firstWindow();
  await win.waitForLoadState('load', { timeout: 20000 });
  await win.waitForTimeout(2500);
  console.log('url:', win.url());
  console.log('ws-status:', await win.$eval('#ws-status', el => el.textContent).catch(e => 'ERR'));

  await win.evaluate(() => { window.showRedeemCode(); });
  await win.waitForTimeout(400);
  console.log('overlay:', await win.$eval('#redeem-overlay', el => el.style.display));

  await win.click('#redeem-input');
  await win.waitForTimeout(200);
  console.log('activeElement:', JSON.stringify(await win.evaluate(() => {
    const el = document.activeElement;
    return { tag: el && el.tagName, id: el && el.id };
  })));
  await win.type('#redeem-input', 'ld7891', { delay: 60 });
  console.log('input value after type:', JSON.stringify(await win.$eval('#redeem-input', el => el.value)));

  await win.click('#redeem-overlay .mc-btn-green').catch(e => console.log('click err', e.message));
  await win.waitForTimeout(1500);
  const toasts = await win.evaluate(() => Array.from(document.querySelectorAll('.toast, [class*="toast"]')).map(t => t.textContent.trim()).filter(Boolean));
  console.log('toasts:', JSON.stringify(toasts));
  console.log('gems:', await win.$eval('#player-gems', el => el.textContent).catch(() => '?'));
  await app.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(2); });
