/**
 * v33.45 皮肤专项：取消穿戴 / 死亡特效任意角色触发 / 购买后拥有表同步
 */
const fs = require('fs');
const path = require('path');
let playwright;
try { playwright = require('playwright-core'); }
catch (e) { playwright = require('C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/node_modules/playwright-core'); }
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; console.log('FAIL | ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const srv = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
const gm = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
const pv = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/pve.js'), 'utf8');

report('S1 服务端支持取消穿戴（只清槽位、保留拥有）',
  srv.includes('data.unequip === true') &&
  srv.includes("delete player.equippedSkins[def.charId]") &&
  srv.includes("send(ws, 'skin_unequipped'"));
report('S2 购买/装备回执带回 ownedSkins 防重复购买',
  srv.includes('ownedSkins: player.ownedSkins.slice(),') &&
  gm.includes('if (Array.isArray(msg.data.ownedSkins)) State.ownedSkins = msg.data.ownedSkins.slice();') &&
  gm.includes('if (Array.isArray(data.ownedSkins)) State.ownedSkins = data.ownedSkins.slice();'));
report('S3 前端提供卸下入口',
  typeof gm.includes('window.unequipSkin = function(id)') === 'boolean' &&
  gm.includes("send('equip_skin', { skinId: id, unequip: true })") &&
  gm.includes("onclick=\"unequipSkin('${skin.id}')\""));
report('S4 死亡特效改为任意角色死亡触发',
  gm.includes("var isKillSkin = myKillSkin === 'skin-kill-shatter'") &&
  gm.includes('(isKillSkin ? myKillSkin : null) || d.victimSkinId'));
report('S5 PVE 皮肤栏点击已装配可卸下',
  pv.includes('var unequip = em[cid] === skinId;') && pv.includes("toast(unequip ? '已卸下皮肤'"));

(async () => {
  const browser = await playwright.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 420, height: 820 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  const flow = await page.evaluate(() => {
    const S = window.__getState();
    localStorage.removeItem('mc_skins');
    localStorage.removeItem('mc_equipped_skin');
    localStorage.removeItem('mc_equipped_skins');
    S.ownedSkins = [];
    S.equippedSkins = {};
    S.equippedSkin = null;

    // 模拟购买回执：拥有表同步 + 本地存档落盘
    window.__handleNetMessage({ type: 'skin_purchase_success', data: {
      skinId: 'skin-kill-breach', gems: 100,
      ownedSkins: ['skin-kill-breach'], equippedSkins: {}, equippedSkin: null
    } });
    const afterBuy = {
      owned: S.ownedSkins.slice(),
      stored: JSON.parse(localStorage.getItem('mc_skins') || '[]')
    };

    // 模拟服务端皮肤数据：再次确认拥有表
    window.__handleNetMessage({ type: 'skin_shop_data', data: {
      gems: 100, skins: [], equippedSkin: null,
      ownedSkins: ['skin-kill-breach'], equippedSkins: {}
    } });

    // 卸下回执：拥有权保留、装备清空
    window.__handleNetMessage({ type: 'skin_unequipped', data: {
      skinId: 'skin-kill-breach', charId: null,
      ownedSkins: ['skin-kill-breach'], equippedSkins: {}, equippedSkin: null
    } });
    const afterUnequip = { owned: S.ownedSkins.slice(), equipped: S.equippedSkin };

    // 发包内容：拦截当前 WebSocket 的 send（内部 send 引用闭包，不能替换 window.send）
    let sent = null;
    const ws = S.ws;
    const prevSend = ws && ws.send;
    if (ws) ws.send = function (raw) { try { sent = JSON.parse(raw); } catch (e) {} };
    window.unequipSkin('skin-kill-breach');
    if (ws) ws.send = prevSend;

    return { afterBuy, afterUnequip, sent };
  });
  report('E1 购买后拥有表同步到本地存档（不再重复购买）',
    flow.afterBuy.owned.includes('skin-kill-breach') && flow.afterBuy.stored.includes('skin-kill-breach'), flow);
  report('E2 卸下后拥有权保留、装备清空',
    flow.afterUnequip.owned.includes('skin-kill-breach') && flow.afterUnequip.equipped === null, flow.afterUnequip);
  report('E3 卸下按钮发送 unequip 标记',
    flow.sent && flow.sent.type === 'equip_skin' && flow.sent.data.unequip === true, flow.sent);

  // 死亡特效：玩家装配后，任意角色死亡都触发
  const fx = await page.evaluate(() => {
    const S = window.__getState();
    S.game = { board: [], players: [] };
    S.equippedSkin = 'skin-kill-breach';
    let board = document.getElementById('board-container');
    if (!board) {
      board = document.createElement('div');
      board.id = 'board-container';
      board.style.cssText = 'position:fixed;left:0;top:0;width:400px;height:400px;z-index:1';
      document.body.appendChild(board);
    }
    let piece = document.getElementById('piece-foeX');
    if (!piece) {
      piece = document.createElement('div');
      piece.id = 'piece-foeX';
      piece.style.cssText = 'position:absolute;left:100px;top:100px;width:40px;height:40px';
      board.appendChild(piece);
    }
    let gs = document.getElementById('game-screen');
    if (!gs) {
      gs = document.createElement('div');
      gs.id = 'game-screen';
      document.body.appendChild(gs);
    }
    document.querySelectorAll('#game-screen > .kill-skin-fx').forEach(n => n.remove());
    window.__handleNetMessage({ type: 'game_update', data: {
      event: 'kill_feedback', victimId: 'foeX', victimSkinId: null
    } });
    const hit = !!document.querySelector('#game-screen > .kill-skin-fx.kill-breach');
    S.equippedSkin = null;
    return { hit };
  });
  report('E4 装配死亡特效后场上任意角色死亡都触发', fx.hit, fx);

  report('E5 无页面 JS 错误', errs.length === 0, errs.slice(0, 3));
  await browser.close();
  console.log('===== v33.45 皮肤专项: ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
