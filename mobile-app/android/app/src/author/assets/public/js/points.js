/**
 * points.js —— v33.87 点券充值 / 消费系统
 *
 * 设计约束：
 * 1. 纯前端 localStorage。点券余额、订单、成年承诺都进账号槽，随账号切换隔离。
 * 2. 不伪造支付成功：玩家扫码付款后，把订单号与付款截图发给作者，作者用
 *    tools/gen_points_code_v3386.js 生成一次性兑换码，玩家在游戏内核销到账。
 * 3. 未成年人禁止充值：每次下单前必须申报出生年份并勾选已满 18 周岁承诺；
 *    未满 18 周岁直接拒绝，且内置完整法规告示。
 * 4. 点券用途：PVP 模式兑换 PVP 绿宝石（角色 / 皮肤商店）与战令勋章（10点券=1勋章），
 *    PVE 模式兑换 PVE 绿宝石 / 钻石（共鸣）。v33.88 起 PVE 角色只能共鸣获取，
 *    点券中心不再展示 PVE 角色直购界面（底层接口保留给历史测试兼容）。
 * 5. v33.87：绿宝石按 1 点券 = 100 兑换；传说英雄定价 50 点券；
 *    充值档位越大赠送越多；每账号首单 5 折。v33.88 充值界面按模式分开。
 *
 * 安全边界：离线本地程序无法接入公安实名与服务端鉴权，兑换码校验采用源码内
 * 固定盐的 FNV-1a 摘要，只防误操作和随手改存档，不防专业破解。
 */
(function (global) {
  'use strict';

  var POINTS_KEY = 'mc_points_v1';
  var CONSENT_KEY = 'mc_points_adult_v1';
  var MAC_SECRET = 'pdzs7-3386-lidie';
  var QR_IMAGE = 'images/recharge_qr.jpg';
  // v1.0 双安装包：玩家版不含作者兑换码生成工具；作者工具版（及网页/PC 开发版）内置
  var BUILD_MODE = (global.UpdateBridge && typeof global.UpdateBridge.getBuildMode === 'function')
    ? String(global.UpdateBridge.getBuildMode() || 'player')
    : String(global.__BUILD_MODE__ || 'web');
  var HAS_AUTHOR_TOOL = BUILD_MODE !== 'player';
  global.__HAS_AUTHOR_TOOL__ = HAS_AUTHOR_TOOL;

  // 1 元 = 10 点券；档位越大赠送越多（v33.87）
  var PACKAGES = [
    { id: 'p6', cny: 6, basePoints: 60, bonusPoints: 0, points: 60, label: '小试牛刀' },
    { id: 'p30', cny: 30, basePoints: 300, bonusPoints: 30, points: 330, label: '超值推荐' },
    { id: 'p68', cny: 68, basePoints: 680, bonusPoints: 80, points: 760, label: '十连优选' },
    { id: 'p128', cny: 128, basePoints: 1280, bonusPoints: 180, points: 1460, label: '角色预算' },
    { id: 'p328', cny: 328, basePoints: 3280, bonusPoints: 520, points: 3800, label: '星域通行' },
    { id: 'p648', cny: 648, basePoints: 6480, bonusPoints: 1200, points: 7680, label: '典藏至尊' }
  ];

  // 兑换比例：1 点券 = 100 绿宝石（10 点券 = 1000，以此类推）
  var EXCHANGES = [
    { id: 'gem10', points: 10, gain: 1000, target: 'pveGem', label: 'PVE 绿宝石 ×1000', desc: '1点券=100绿宝石' },
    { id: 'gem50', points: 50, gain: 5000, target: 'pveGem', label: 'PVE 绿宝石 ×5000', desc: '按比例兑换' },
    { id: 'gem100', points: 100, gain: 10000, target: 'pveGem', label: 'PVE 绿宝石 ×10000', desc: '按比例兑换' },
    { id: 'dia5', points: 25, gain: 5, target: 'pveDia', label: 'PVE 钻石 ×5', desc: '本源共鸣（5点券=1钻）' },
    { id: 'dia10', points: 50, gain: 10, target: 'pveDia', label: 'PVE 钻石 ×10', desc: '本源十连（5点券=1钻）' },
    // v33.97 / v34.19 PVE 升级资源：点券可直接购买经验与全部 6 种突破材料（写入 PVE 存档）
    { id: 'exp500', points: 5, gain: 500, target: 'pveExp', label: 'PVE 经验 ×500', desc: '角色 / 装备升级经验' },
    { id: 'exp2000', points: 18, gain: 2000, target: 'pveExp', label: 'PVE 经验 ×2000', desc: '批量升级经验（更划算）' },
    { id: 'matIron1', points: 2, gain: 3, target: 'pveMat', matId: 'iron1', label: '1阶铁锭 ×3', desc: '突破材料' },
    { id: 'matIron2', points: 5, gain: 3, target: 'pveMat', matId: 'iron2', label: '2阶铁锭 ×3', desc: '突破材料' },
    { id: 'matGold', points: 8, gain: 3, target: 'pveMat', matId: 'gold', label: '金锭 ×3', desc: '突破材料' },
    { id: 'matDiamond', points: 12, gain: 2, target: 'pveMat', matId: 'diamond', label: '钻石 ×2', desc: '高阶突破材料' },
    { id: 'matTpl1', points: 5, gain: 2, target: 'pveMat', matId: 'tpl1', label: '锻造模板 ×2', desc: '突破材料' },
    { id: 'matTpl2', points: 8, gain: 2, target: 'pveMat', matId: 'tpl2', label: '2阶锻造模板 ×2', desc: '高阶突破材料' },
    { id: 'pvp50', points: 50, gain: 5000, target: 'pvpGem', label: 'PVP 绿宝石 ×5000', desc: '角色商店 / 皮肤商店' },
    { id: 'pvp200', points: 200, gain: 20000, target: 'pvpGem', label: 'PVP 绿宝石 ×20000', desc: '按新人首单优惠可更快攒齐' },
    // v1.0 PVP 点券兑换战令勋章（10 点券 = 1 勋章，与 6★ 传说角色 60 点券 / 6 勋章定价对齐）
    { id: 'pvp_medal1', points: 10, gain: 1, target: 'pvpMedal', label: '战令勋章 ×1', desc: '战令商店兑换传说角色 / 皮肤' },
    { id: 'pvp_medal5', points: 50, gain: 5, target: 'pvpMedal', label: '战令勋章 ×5', desc: '10点券=1勋章 · 批量兑换' }
  ];

  // 传说英雄（6★/legendary）约 50 点券；其余品质按阶梯下调，保持稀有度递增
  var CHAR_PRICE = { 3: 5, 4: 10, 5: 25, 6: 50 };
  var RARITY_STAR = { common: 3, rare: 4, epic: 5, legendary: 6 };
  // v33.97 PVP 点券直购传说角色定价（用户指定：李蝶一号 60 点券）
  var PVP_CHAR_POINT_PRICE = { lidie1: 60 };

  /* ---------------- 底层工具 ---------------- */
  function fnv1a(s) {
    var h = 2166136261, i, str = String(s);
    for (i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return ('00000000' + h.toString(16)).slice(-8).toUpperCase();
  }
  function macOf(orderId, points) { return fnv1a(MAC_SECRET + '|' + orderId + '|' + points); }
  // v33.92 作者码专用摘要：作者端签发、发给玩家在其独立存档核销，玩家端无本地订单。
  // 用带 AUTHOR 标记的独立摘要与「玩家自下单码」区分，redeem 据此决定是否要求本地订单存在。
  function authorMacOf(orderId, points) { return fnv1a(MAC_SECRET + '|AUTHOR|' + orderId + '|' + points); }
  // 作者口令只存摘要，不落 localStorage；权限仅保存在当前内存会话，重启/刷新后失效。
  var AUTHOR_HASH = '19734F61'; // fnv1a('pd-author|' + 作者口令)
  var authorUnlocked = false;
  function unlockAuthor(phrase) {
    if (fnv1a('pd-author|' + String(phrase || '').trim()) !== AUTHOR_HASH) {
      return { ok: false, error: '作者口令错误' };
    }
    authorUnlocked = true;
    return { ok: true };
  }
  function lockAuthor() { authorUnlocked = false; return { ok: true }; }
  function isAuthorUnlocked() { return authorUnlocked; }
  function authorCode(orderId, points) {
    if (!authorUnlocked) return { ok: false, error: '请先验证作者权限' };
    var id = String(orderId || '').trim().toUpperCase().replace(/\s+/g, '');
    var n = parseInt(points, 10);
    if (!/^PZ[A-Z0-9]+$/.test(id)) return { ok: false, error: '订单号格式不正确（应形如 PZ...）' };
    if (!n || n <= 0 || n > 1000000) return { ok: false, error: '点券数需为 1 - 1000000 的整数' };
    // v33.92：作者签发的码用 AUTHOR 摘要，玩家端无需本地订单即可核销
    var code = 'PD-' + id + '-' + n + '-' + authorMacOf(id, n);
    return { ok: true, id: id, points: n, code: code, author: true };
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function blankData() { return { balance: 0, lifetime: 0, orders: [], logs: [], newbieUsed: false, claimedCodes: [] }; }
  function readData() {
    var d;
    try { d = JSON.parse(localStorage.getItem(POINTS_KEY) || 'null'); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') d = blankData();
    d.balance = Math.max(0, parseInt(d.balance, 10) || 0);
    d.lifetime = Math.max(0, parseInt(d.lifetime, 10) || 0);
    if (!Array.isArray(d.orders)) d.orders = [];
    if (!Array.isArray(d.logs)) d.logs = [];
    // v33.92 已核销兑换码的订单号列表：作者码在玩家端无本地订单时用它防重放
    if (!Array.isArray(d.claimedCodes)) d.claimedCodes = [];
    // 老存档按“已有订单或累计充值”视为已用过新人优惠，避免重复 5 折
    if (typeof d.newbieUsed !== 'boolean') d.newbieUsed = d.lifetime > 0 || d.orders.length > 0;
    return d;
  }
  function writeData(d) {
    try { localStorage.setItem(POINTS_KEY, JSON.stringify(d)); return true; } catch (e) { return false; }
  }
  function appendLog(d, type, delta, note) {
    d.logs.unshift({ ts: Date.now(), type: type, delta: delta, note: String(note || '') });
    if (d.logs.length > 100) d.logs.length = 100;
  }
  function pkgOf(id) {
    for (var i = 0; i < PACKAGES.length; i++) if (PACKAGES[i].id === id) return PACKAGES[i];
    return null;
  }
  function exchangeOf(id) {
    for (var i = 0; i < EXCHANGES.length; i++) if (EXCHANGES[i].id === id) return EXCHANGES[i];
    return null;
  }

  /* ---------------- 订单 / 兑换码 ---------------- */
  function redeem(code) {
    var raw = String(code || '').trim().toUpperCase().replace(/\s+/g, '');
    var m = /^PD-([A-Z0-9]+)-(\d+)-([A-F0-9]{8})$/.exec(raw);
    if (!m) return { ok: false, error: '兑换码格式不正确（应形如 PD-PZ...-60-XXXXXXXX）' };
    var orderId = m[1], points = parseInt(m[2], 10), mac = m[3];
    // v33.92 两类码：①玩家自下单码=macOf（要求本地订单存在，兼容历史）
    // ②作者签发码=authorMacOf（作者端生成发给玩家，玩家端独立存档无需本地订单）
    var isAuthorCode = (mac === authorMacOf(orderId, points));
    var isOrderCode = (mac === macOf(orderId, points));
    if (!isAuthorCode && !isOrderCode) return { ok: false, error: '兑换码校验失败，请核对后重试' };
    var d = readData();
    var claimKey = (isAuthorCode ? 'A:' : 'O:') + orderId + ':' + points;
    if (d.claimedCodes.indexOf(claimKey) >= 0) return { ok: false, error: '该兑换码已兑换，请勿重复输入' };
    var order = null;
    for (var i = 0; i < d.orders.length; i++) if (d.orders[i].id === orderId) { order = d.orders[i]; break; }
    // 玩家自下单码：保留历史校验语义（必须存在订单、面额匹配、状态写回 claimed，兼容 A6/A7/A8/A9/R5）
    if (isOrderCode && !isAuthorCode) {
      if (!order) return { ok: false, error: '未找到对应订单，请确认订单号与兑换码匹配' };
      if (order.status === 'claimed') return { ok: false, error: '该订单已兑换，请勿重复输入' };
      if (parseInt(order.points, 10) !== points) return { ok: false, error: '兑换码面额与订单不符' };
      order.status = 'claimed';
      order.redeemedAt = Date.now();
    }
    // 作者码若玩家端恰好也有同订单，同样写回 claimed，避免两处状态不一致
    if (isAuthorCode && order && order.status !== 'claimed' && parseInt(order.points, 10) === points) {
      order.status = 'claimed';
      order.redeemedAt = Date.now();
    }
    d.claimedCodes.push(claimKey);
    d.balance += points;
    d.lifetime += points;
    d.logs.unshift({ ts: Date.now(), type: 'recharge', delta: points, note: '订单 ' + orderId + ' 兑换到账' });
    writeData(d);
    return { ok: true, points: points, balance: d.balance, authorCode: isAuthorCode };
  }
  function spend(points, reason) {
    var n = parseInt(points, 10);
    if (!n || n <= 0) return { ok: false, error: '消费数额无效' };
    var d = readData();
    if (d.balance < n) return { ok: false, error: '点券不足（需要 ' + n + '，现有 ' + d.balance + '）' };
    d.balance -= n;
    d.logs.unshift({ ts: Date.now(), type: 'spend', delta: -n, note: reason || '点券消费' });
    writeData(d);
    return { ok: true, balance: d.balance };
  }

  /* ---------------- 成年门槛 ---------------- */
  function confirmAdult(birthYear) {
    var y = parseInt(birthYear, 10);
    var g = ageGate(y);
    if (!g.ok) return g;
    try { localStorage.setItem(CONSENT_KEY, JSON.stringify({ birthYear: y, confirmedAt: Date.now() })); } catch (e) {}
    return { ok: true, age: g.age };
  }
  function ageGate(birthYear) {
    var y = parseInt(birthYear, 10);
    var nowY = new Date().getFullYear();
    if (!y || isNaN(y) || y < 1900 || y > nowY) return { ok: false, error: '请填写有效出生年份（1900 - ' + nowY + '）' };
    var age = nowY - y;
    if (age < 18) return { ok: false, error: '未满 18 周岁，禁止充值。未成年人不得使用他人账号或支付工具绕过限制。', age: age };
    return { ok: true, age: age };
  }
  function isAdultConfirmed() {
    var c;
    try { c = JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null'); } catch (e) { c = null; }
    if (!c || !c.birthYear) return false;
    return ageGate(c.birthYear).ok;
  }
  function revokeAdult() {
    try { localStorage.removeItem(CONSENT_KEY); } catch (e) {}
    return true;
  }

  /* ---------------- 下单 / 兑换 ---------------- */
  function isNewbieEligible() { return readData().newbieUsed !== true; }
  function createOrder(pkgId) {
    if (!isAdultConfirmed()) return { ok: false, error: '请先完成成年身份确认；未成年人禁止充值' };
    var pkg = PACKAGES.find(function (p) { return p.id === pkgId; });
    if (!pkg) return { ok: false, error: '充值档位不存在' };
    var d = readData();
    var newbie = d.newbieUsed !== true;
    var payCny = newbie ? pkg.cny / 2 : pkg.cny;
    var id = 'PZ' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 100000).toString(36).toUpperCase();
    d.orders.unshift({
      id: id, pkgId: pkg.id, cny: payCny, originalCny: pkg.cny,
      discount: newbie ? 0.5 : 1, newbie: newbie,
      basePoints: pkg.basePoints, bonusPoints: pkg.bonusPoints, points: pkg.points,
      status: 'pending', createdAt: Date.now()
    });
    if (d.orders.length > 50) d.orders.length = 50;
    // 首单优惠在创建订单时即锁定，避免同一账号重复创建半价订单
    d.newbieUsed = true;
    writeData(d);
    return {
      ok: true, id: id, cny: payCny, originalCny: pkg.cny, discount: newbie ? 0.5 : 1,
      newbie: newbie, basePoints: pkg.basePoints, bonusPoints: pkg.bonusPoints, points: pkg.points,
      qr: QR_IMAGE, code: 'PD-' + id + '-' + pkg.points + '-' + macOf(id, pkg.points)
    };
  }
  function orders() { return readData().orders.slice(); }
  function logs() { return readData().logs.slice(0, 30); }
  function balance() { return readData().balance; }

  /* ---------------- 点券消费 ---------------- */
  function exchange(exchangeId) {
    var ex = EXCHANGES.find(function (e) { return e.id === exchangeId; });
    if (!ex) return { ok: false, error: '兑换项不存在' };
    if (ex.target === 'pvpMedal' && !(global.DailyQuest && global.DailyQuest.grantMedals)) {
      return { ok: false, error: '战令模块未加载，无法兑换勋章' };
    }
    var paid = spend(ex.points, ex.label);
    if (!paid.ok) return paid;
    var gain = ex.gain;
    if (ex.target === 'pvpGem') {
      var cur = parseInt(localStorage.getItem('mc_gems'), 10) || 0;
      localStorage.setItem('mc_gems', String(cur + gain));
    } else if (ex.target === 'pvpMedal') {
      global.DailyQuest.grantMedals(gain);
    } else {
      var st = global.PVE && global.PVE.state && global.PVE.state();
      if (!st) return { ok: false, error: 'PVE 存档未加载，无法兑换' };
      if (ex.target === 'pveGem') st.emeralds = (parseInt(st.emeralds, 10) || 0) + gain;
      else if (ex.target === 'pveDia') st.diamonds = (parseInt(st.diamonds, 10) || 0) + gain;
      else if (ex.target === 'pveExp') st.exp = (parseInt(st.exp, 10) || 0) + gain;
      else if (ex.target === 'pveMat') {
        var mid = ex.matId;
        if (!mid) return { ok: false, error: '材料类型缺失' };
        if (!st.mats || typeof st.mats !== 'object') st.mats = {};
        st.mats[mid] = (parseInt(st.mats[mid], 10) || 0) + gain;
      }
      global.PVE.save();
    }
    return { ok: true, gain: gain, target: ex.target, matId: ex.matId, balance: paid.balance };
  }

  function charPriceOf(def) {
    var star = (def && RARITY_STAR[def.rarity]) || 3;
    return { star: star, price: CHAR_PRICE[star] || CHAR_PRICE[3] };
  }
  function buyPveCharacter(charId) {
    var PVE = global.PVE;
    if (!PVE || !PVE.charDef || !PVE.grantChar) return { ok: false, error: 'PVE 模块未加载' };
    var def = PVE.charDef(charId);
    if (!def) return { ok: false, error: '角色不存在' };
    var info = charPriceOf(def);
    var st = PVE.state();
    if (st.roster && st.roster[charId]) return { ok: false, error: '该角色已拥有' };
    var paid = spend(info.price, '点券解锁角色：' + (def.name || charId));
    if (!paid.ok) return paid;
    PVE.grantChar(def, info.star);
    PVE.save();
    return { ok: true, id: charId, name: def.name || charId, price: info.price, balance: paid.balance };
  }
  function pveCharacterShop() {
    var PVE = global.PVE;
    if (!PVE || !PVE.allCharDefs) return [];
    var st = PVE.state && PVE.state();
    return PVE.allCharDefs().filter(function (d) { return !st || !(st.roster && st.roster[d.id]); }).map(function (d) {
      var info = charPriceOf(d);
      return { id: d.id, name: d.name, rarity: d.rarity, star: info.star, price: info.price, image: d.image || '' };
    });
  }

  // v33.97 PVP 点券直购传说角色：本地点券扣费 + 写 mc_characters，再通知服务端授予。
  // 服务端 daily_redeem 同款「前端已扣、服务端授予」模式（离线本地，点券为 localStorage，服务端无法校验）。
  function ownedPvpChars() {
    try { return JSON.parse(localStorage.getItem('mc_characters') || '["steve"]'); }
    catch (e) { return ['steve']; }
  }
  function pvpCharPointPrice(charId) { return PVP_CHAR_POINT_PRICE[charId] || null; }
  function buyPvpCharacter(charId) {
    var price = PVP_CHAR_POINT_PRICE[charId];
    if (!price) return { ok: false, error: '该角色不支持点券直购' };
    var owned = ownedPvpChars();
    if (owned.indexOf(charId) >= 0) return { ok: false, error: '该角色已拥有' };
    var def = (global.CHARACTER_DEFINITIONS || {})[charId] || {};
    var paid = spend(price, '点券解锁 PVP 角色：' + (def.name || charId));
    if (!paid.ok) return paid;
    owned.push(charId);
    try { localStorage.setItem('mc_characters', JSON.stringify(owned)); } catch (e) {}
    // 通知服务端把角色并入 player.ownedCharacters（与 daily_redeem 同链路）
    try { if (global.send) global.send('points_buy_character', { characterId: charId }); } catch (e) {}
    return { ok: true, id: charId, name: def.name || charId, price: price, balance: paid.balance };
  }

  /* ---------------- 未成年人禁充告示（法规原文要点） ---------------- */
  var NOTICE_HTML =
    '<div class="pts-notice-warn">⛔ 本作不向未满 18 周岁的未成年人提供任何充值、点券或付费道具服务</div>' +
    '<p>为保护未成年人身心健康，维护家庭财产安全，本站执行<b>严格禁充</b>政策：未满 18 周岁不得以任何形式充值、购买点券或借用成年人账号 / 支付工具变相付费。监护人发现未成年人误充值的，请凭订单号与支付凭证联系作者核实，核实后原路退款并回收对应点券与道具。</p>' +
    '<h4>一、本项目的核验边界</h4>' +
    '<p>本作是<b>本地单机 / 离线演示版本</b>，未接入国家新闻出版署网络游戏防沉迷实名验证系统，无法在客户端完成公安实名比对。因此充值前采用「出生年份申报 + 已满 18 周岁承诺」方式拦截，并通过订单号与人工兑换码二次核验。该措施<b>不等同于法定实名认证</b>，成年人不得为未成年人代充值，监护人应妥善保管支付密码。</p>' +
    '<h4>二、相关法规依据</h4>' +
    '<ol>' +
    '<li>《中华人民共和国未成年人保护法》（2020 年修订，2021 年 6 月 1 日起施行）第七十四条：网络产品和服务提供者不得向未成年人提供诱导其沉迷的产品和服务；网络游戏等网络服务提供者应当针对未成年人设置相应的时间管理、权限管理、消费管理等功能。第七十五条：网络游戏服务提供者应当要求未成年人以真实身份信息注册并登录，不得在每日二十二时至次日八时向未成年人提供网络游戏服务。</li>' +
    '<li>《未成年人网络保护条例》（国务院令第 766 号，2024 年 1 月 1 日起施行）第四十二条：网络产品和服务提供者应当建立健全防沉迷制度，不得向未成年人提供诱导其沉迷的产品和服务；第四十三条：应当设置未成年人模式，在使用时段、时长、功能和内容等方面提供相应服务，并为监护人提供时间管理、权限管理、消费管理等功能；第四十四条：应当合理限制不同年龄阶段未成年人的单次消费数额和单日累计消费数额，不得向未成年人提供与其民事行为能力不符的付费服务；第四十六条：网络游戏服务提供者应当通过统一的未成年人网络游戏电子身份认证系统等必要手段验证未成年人用户真实身份信息，不得为未成年人提供游戏账号租售服务。</li>' +
    '<li>国家新闻出版署《关于防止未成年人沉迷网络游戏的通知》（国新出发〔2019〕34 号，2019 年 11 月 1 日起施行）第三条：网络游戏企业不得为未满 8 周岁的用户提供游戏付费服务；8 周岁以上未满 16 周岁用户单次充值不得超过 50 元、每月累计不得超过 200 元；16 周岁以上未满 18 周岁用户单次不得超过 100 元、每月累计不得超过 400 元。</li>' +
    '<li>国家新闻出版署《关于进一步严格管理 切实防止未成年人沉迷网络游戏的通知》（国新出发〔2021〕14 号，2021 年 9 月 1 日起施行）：所有网络游戏企业仅可在周五、周六、周日和法定节假日每日 20 时至 21 时向未成年人提供 1 小时网络游戏服务；所有网络游戏用户必须使用真实有效身份信息注册并登录，不得以任何形式（含游客体验模式）向未实名注册和登录的用户提供游戏服务。</li>' +
    '<li>《中华人民共和国民法典》第十九条：八周岁以上的未成年人为限制民事行为能力人，实施民事法律行为由其法定代理人代理或者经其法定代理人同意、追认；第二十条：不满八周岁的未成年人为无民事行为能力人，由其法定代理人代理实施民事法律行为。</li>' +
    '</ol>' +
    '<h4>三、家长与未成年人须知</h4>' +
    '<ul>' +
    '<li>请未成年人不要尝试绕过年龄门槛，不要用家长手机、支付密码或他人账号充值。</li>' +
    '<li>请监护人开启设备的应用锁 / 支付密码保护，定期检查支付记录，发现异常及时联系作者处理。</li>' +
    '<li>本作所有充值均为自愿行为，点券一经兑换为游戏内道具原则上不支持退换；未成年人误充值、系统故障或作者原因导致的异常除外。</li>' +
    '<li>投诉举报渠道：文化市场举报 <b>12318</b>，网络违法和不良信息举报 <b>12377</b>，消费者权益投诉 <b>12315</b>。</li>' +
    '</ul>' +
    '<p class="pts-notice-foot">参考来源：中国政府网 gov.cn、国家新闻出版署 nppa.gov.cn、最高人民检察院 spp.gov.cn 公开文本。本告示仅作项目内提示，不构成法律意见。</p>';

  /* ---------------- 系统对象 ---------------- */
  var PointsSystem = {
    POINTS_KEY: POINTS_KEY, CONSENT_KEY: CONSENT_KEY, QR_IMAGE: QR_IMAGE,
    PACKAGES: PACKAGES, EXCHANGES: EXCHANGES, CHAR_PRICE: CHAR_PRICE, RARITY_STAR: RARITY_STAR,
    NOTICE_HTML: NOTICE_HTML, MAC_SECRET: MAC_SECRET, AUTHOR_HASH: AUTHOR_HASH,
    unlockAuthor: unlockAuthor, lockAuthor: lockAuthor, isAuthorUnlocked: isAuthorUnlocked,
    authorCode: authorCode,
    macOf: macOf, authorMacOf: authorMacOf, ageGate: ageGate, confirmAdult: confirmAdult, isAdultConfirmed: isAdultConfirmed,
    revokeAdult: revokeAdult, isNewbieEligible: isNewbieEligible,
    createOrder: createOrder, redeem: redeem, spend: spend,
    exchange: exchange, balance: balance, orders: orders, logs: logs,
    buyPveCharacter: buyPveCharacter, pveCharacterShop: pveCharacterShop, charPriceOf: charPriceOf,
    buyPvpCharacter: buyPvpCharacter, pvpCharPointPrice: pvpCharPointPrice,
      _test: {
      readData: readData, writeData: writeData, fnv1a: fnv1a, macOf: macOf, authorMacOf: authorMacOf,
      ageGate: ageGate, confirmAdult: confirmAdult, isAdultConfirmed: isAdultConfirmed,
      createOrder: createOrder, redeem: redeem, spend: spend, exchange: exchange,
      buyPveCharacter: buyPveCharacter, pveCharacterShop: pveCharacterShop,
      buyPvpCharacter: buyPvpCharacter, pvpCharPointPrice: pvpCharPointPrice,
      EXCHANGES: EXCHANGES, PVP_CHAR_POINT_PRICE: PVP_CHAR_POINT_PRICE,
      isNewbieEligible: isNewbieEligible, unlockAuthor: unlockAuthor,
      lockAuthor: lockAuthor, isAuthorUnlocked: isAuthorUnlocked, authorCode: authorCode
    }
  };

  /* ==================== 充值 UI ==================== */
  var PointsUI = (function () {
    var overlay = null, tab = 'recharge', currentOrder = null, msg = '';
    // v33.88 模式域：pvp / pve，充值商城只展示当前模式可用的兑换项
    var scope = 'pvp';

    function ensureDom() {
      if (overlay) return overlay;
      overlay = document.createElement('div');
      overlay.id = 'points-overlay';
      overlay.className = 'pts-overlay';
      overlay.style.display = 'none';
      document.body.appendChild(overlay);
      return overlay;
    }
    function toast(t) {
      try {
        if (typeof global.toast === 'function') global.toast(t);
        else console.log(t);
      } catch (e) { console.log(t); }
    }
    function setMsg(t) { msg = t || ''; }
    function fmtTs(ts) {
      try { return new Date(ts).toLocaleString('zh-CN', { hour12: false }); } catch (e) { return String(ts); }
    }
    function open(which, mode) {
      ensureDom();
      scope = mode === 'pve' ? 'pve' : 'pvp';
      tab = which || 'recharge';
      if (tab !== 'pay') currentOrder = null;
      setMsg('');
      render();
      overlay.style.display = 'flex';
    }
    function close() {
      if (overlay) overlay.style.display = 'none';
    }
    function setTab(t, mode) {
      if (mode === 'pvp' || mode === 'pve') scope = mode;
      tab = t; setMsg(''); currentOrder = null; render();
    }
    function currentScope() { return scope; }

    function render() {
      if (!overlay) return;
      var d = readData();
      var scopeLabel = scope === 'pve' ? 'PVE 远征' : 'PVP 对战';
      var html = '<div class="pts-panel">' +
        '<div class="pts-head"><div><div class="pts-title">💎 点券中心<span class="pts-scope">' + scopeLabel + '</span></div>' +
        '<div class="pts-sub">余额 <b>' + d.balance + '</b> 点券 · 累计充值 ' + d.lifetime + ' · PVE / PVP 共用同一余额</div></div>' +
        '<button class="pts-close" onclick="PointsUI.close()">✕</button></div>' +
        '<div class="pts-tabs">' +
        '<button class="pts-tab' + (tab === 'recharge' ? ' on' : '') + '" onclick="PointsUI.setTab(\'recharge\')">充值</button>' +
        '<button class="pts-tab' + (tab === 'shop' ? ' on' : '') + '" onclick="PointsUI.setTab(\'shop\')">点券商城</button>' +
        '<button class="pts-tab' + (tab === 'orders' ? ' on' : '') + '" onclick="PointsUI.setTab(\'orders\')">订单记录</button>' +
        (HAS_AUTHOR_TOOL ? '<button class="pts-tab' + (tab === 'author' ? ' on' : '') + '" onclick="PointsUI.setTab(\'author\')">作者工具</button>' : '') +
        '<button class="pts-tab' + (tab === 'notice' ? ' on' : '') + '" onclick="PointsUI.setTab(\'notice\')">未成年人告示</button>' +
        '</div>';

      if (msg) html += '<div class="pts-msg">' + esc(msg) + '</div>';

      if (tab === 'recharge') html += renderRecharge(d);
      else if (tab === 'pay') html += renderPay(d);
      else if (tab === 'shop') html += renderShop(d);
      else if (tab === 'orders') html += renderOrders(d);
      else if (tab === 'author') html += renderAuthor(d);
      else html += '<div class="pts-notice">' + NOTICE_HTML + '</div>';

      html += '</div>';
      overlay.innerHTML = html;
    }

    function renderRecharge(d) {
      var confirmed = isAdultConfirmed();
      var h = '<div class="pts-warn">⛔ <b>未成年人禁止充值</b>　请勿使用他人账号或支付工具绕过限制。<button class="pts-link" onclick="PointsUI.setTab(\'notice\')">查看规定</button></div>';
      h += '<div class="pts-consent' + (confirmed ? ' done' : '') + '">' +
        '<div class="pts-consent-title">' + (confirmed ? '✅ 已完成成年身份确认' : '🔞 成年身份确认（充值前必填）') + '</div>' +
        '<div class="pts-consent-row"><label>出生年份 <input id="pts-birth" type="number" min="1900" max="' + new Date().getFullYear() + '" placeholder="例如 1998"></label>' +
        '<button class="pts-mini" onclick="PointsUI.doAdult()">确认成年身份</button>' +
        (confirmed ? '<button class="pts-mini ghost" onclick="PointsUI.doRevoke()">撤销</button>' : '') + '</div>' +
        '<div class="pts-consent-note">本作为本地离线版本，采用出生年份申报 + 承诺方式拦截；不等同于法定实名认证。成年人不得代未成年人充值。</div></div>';
      var newbie = isNewbieEligible();
      if (newbie) {
        h += '<div class="pts-newbie">🎁 <b>新人首单 5 折</b>：当前账号首次充值，实付半价，到账点券与赠送全额保留。未成年人禁止使用本优惠。</div>';
      }
      h += '<div class="pts-section-title">选择充值档位 <span>1 元 = 10 点券 · 买得越多赠送越多</span></div><div class="pts-pkgs">';
      PACKAGES.forEach(function (p) {
        var pay = newbie ? p.cny / 2 : p.cny;
        h += '<button class="pts-pkg' + (p.id === 'p30' ? ' hot' : '') + '" onclick="PointsUI.selectPkg(\'' + p.id + '\')">' +
          '<b>¥' + pay + (newbie ? '<s>¥' + p.cny + '</s>' : '') + '</b>' +
          '<span>' + p.points + ' 点券' + (p.bonusPoints ? '<em>+' + p.bonusPoints + '赠送</em>' : '') + '</span>' +
          '<small>' + p.label + '</small></button>';
      });
      var useTip = scope === 'pve'
        ? 'PVE 点券用于兑换绿宝石 / 钻石并参与共鸣；PVE 角色不提供点券直购。'
        : 'PVP 点券用于兑换 PVP 绿宝石，在 PVP 角色商店与皮肤商店使用。';
      h += '</div><div class="pts-foot-note">点券兑换比例：1 点券 = 100 绿宝石（10 点券 = 1000）。' + useTip +
        '付款方式为微信扫码（见下单后的收款码）。付款后请把订单号与支付凭证发给作者，获取一次性兑换码；本程序不会自动判定支付成功。</div>';
      return h;
    }

    function renderPay(d) {
      var o = currentOrder;
      if (!o) return '<div class="pts-empty">订单已关闭</div>';
      return '<div class="pts-pay">' +
        '<div class="pts-pay-head">订单 ' + esc(o.id) + '　<b>¥' + o.cny + '</b>' +
        (o.newbie ? '<s>¥' + o.originalCny + '</s> <em>新人5折</em>' : '') +
        '　' + o.points + ' 点券' + (o.bonusPoints ? '（含赠送 ' + o.bonusPoints + '）' : '') + '</div>' +
        '<img class="pts-qr" src="' + QR_IMAGE + '" alt="充值收款二维码">' +
        '<div class="pts-pay-tip">请使用微信扫码付款 <b>¥' + o.cny + '</b><br>付款备注建议填写：<b>' + esc(o.id) + '</b></div>' +
        '<button class="pts-mini" onclick="PointsUI.copyOrder()">复制订单号</button>' +
        '<div class="pts-pay-divider">付款后填写作者发放的兑换码</div>' +
        '<input id="pts-code" class="pts-input" placeholder="PD-PZ...-60-XXXXXXXX" autocomplete="off">' +
        '<div class="pts-pay-actions"><button class="pts-primary" onclick="PointsUI.doRedeem()">兑换点券</button>' +
        '<button class="pts-mini ghost" onclick="PointsUI.setTab(\'orders\')">查看订单</button></div>' +
        '<div class="pts-foot-note">兑换码由作者根据订单号生成，一个订单仅可兑换一次；未成年人禁止充值。</div></div>';
    }

    function renderShop(d) {
      var isPve = scope === 'pve';
      var title = isPve ? 'PVE 点券兑换' : 'PVP 点券兑换';
      var tip = isPve ? '共用余额 · 绿宝石 / 钻石 / 升级经验 / 突破材料' : '共用余额 · 绿宝石 / 战令勋章';
      var h = '<div class="pts-section-title">' + title + ' <span>' + tip + '</span></div><div class="pts-exchange">';
      var list = EXCHANGES.filter(function (e) {
        return isPve
          ? (e.target === 'pveGem' || e.target === 'pveDia' || e.target === 'pveExp' || e.target === 'pveMat')
          : (e.target === 'pvpGem' || e.target === 'pvpMedal');
      });
      list.forEach(function (e) {
        h += '<button class="pts-ex" onclick="PointsUI.doExchange(\'' + e.id + '\')"><b>' + e.label + '</b><span>' + e.points + ' 点券</span><small>' + e.desc + '</small></button>';
      });
      h += '</div><div class="pts-shop-links">';
      if (isPve) {
        h += '<button class="pts-mini" onclick="PointsUI.gotoGacha()">前往 PVE 共鸣</button>';
        h += '<div class="pts-foot-note">PVE 角色只能通过共鸣获取；点券与 PVP 共用余额，可兑换绿宝石 / 钻石 / 升级经验 / 突破材料。</div>';
      } else {
        h += '<button class="pts-mini" onclick="PointsUI.gotoCharShop()">前往 PVP 角色商店</button>';
        h += '<button class="pts-mini" onclick="PointsUI.gotoPvpSkinShop()">前往 PVP 皮肤商店</button>';
        h += '<button class="pts-mini" onclick="PointsUI.gotoPvpPass()">前往 PVP 战令</button>';
        // v33.97 PVP 点券直购传说角色（当前：李蝶一号 60 点券）
        var owned = ownedPvpChars();
        Object.keys(PVP_CHAR_POINT_PRICE).forEach(function (cid) {
          var def = (global.CHARACTER_DEFINITIONS || {})[cid] || { name: cid };
          var price = PVP_CHAR_POINT_PRICE[cid];
          var has = owned.indexOf(cid) >= 0;
          h += '<button class="pts-ex pts-ex-char"' + (has ? ' disabled' : '') + ' onclick="PointsUI.doBuyPvpChar(\'' + cid + '\')">'
            + '<b>🌟 传说 · ' + (def.name || cid) + '</b><span>' + (has ? '已拥有 ✅' : price + ' 点券') + '</span><small>点券直购 · 6★传说角色</small></button>';
        });
      }
      h += '</div>';
      return h;
    }

    function renderOrders(d) {
      var h = '<div class="pts-section-title">订单记录 <span>最多保留 50 条</span></div>';
      if (!d.orders.length) return h + '<div class="pts-empty">暂无订单</div>';
      h += '<div class="pts-orders">';
      d.orders.forEach(function (o) {
        h += '<div class="pts-order"><div><b>' + esc(o.id) + '</b>　¥' + o.cny +
          (o.newbie ? '<s>¥' + o.originalCny + '</s> <em>新人5折</em>' : '') +
          ' → ' + o.points + ' 点券' + (o.bonusPoints ? '（含赠送 ' + o.bonusPoints + '）' : '') + '</div>' +
          '<div class="pts-order-meta">' + fmtTs(o.createdAt) + ' · ' + (o.status === 'claimed' ? '✅ 已兑换' : '⏳ 待付款/待兑换') + '</div>' +
          '<button class="pts-mini" onclick="PointsUI.copy(\'' + esc(o.id) + '\')">复制订单号</button></div></div>';
      });
      h += '</div><div class="pts-section-title">点券流水</div><div class="pts-orders">';
      if (!d.logs.length) h += '<div class="pts-empty">暂无流水</div>';
      d.logs.slice(0, 20).forEach(function (l) {
        h += '<div class="pts-order"><div>' + esc(l.note) + '</div><div class="pts-order-meta">' + fmtTs(l.ts) + ' · <b style="color:' + (l.delta > 0 ? '#7ad17a' : '#ff8a8a') + '">' + (l.delta > 0 ? '+' : '') + l.delta + '</b></div></div>';
      });
      return h + '</div>';
    }

    function renderAuthor(d) {
      if (!HAS_AUTHOR_TOOL) return '<div class="pts-empty">作者工具仅在作者工具安装包提供。</div>';
      var unlocked = isAuthorUnlocked();
      var pending = d.orders.filter(function (o) { return o.status !== 'claimed'; }).slice(0, 12);
      var h = '<div class="pts-author-panel">';
      if (!unlocked) {
        h += '<div class="pts-author-lock">🔒 <b>作者专用工具</b>' +
          '<div class="pts-consent-note">请输入作者口令解锁。权限只保存在当前运行内存，刷新或重启后自动失效；口令不会写入存档。</div>' +
          '<div class="pts-consent-row"><input id="pts-author-pass" class="pts-input" type="password" placeholder="作者口令" autocomplete="off">' +
          '<button class="pts-primary" onclick="PointsUI.doUnlockAuthor()">解锁作者权限</button></div></div>';
        return h + '</div>';
      }
      h += '<div class="pts-author-ok">✅ 作者权限已开启 <span>（仅本次运行有效）</span>' +
        '<button class="pts-mini ghost" onclick="PointsUI.doLockAuthor()">立即锁定</button></div>' +
        '<div class="pts-section-title">生成兑换码 <span>按订单号与到账点券生成，只有作者可操作</span></div>' +
        '<div class="pts-author-form">' +
        '<label>订单号 <input id="pts-author-order" class="pts-input" placeholder="PZ..." autocomplete="off"></label>' +
        '<label>到账点券 <input id="pts-author-points" class="pts-input" type="number" min="1" max="1000000" placeholder="例如 330"></label>' +
        '<button class="pts-primary" onclick="PointsUI.doGenerateAuthorCode()">生成兑换码</button></div>' +
        '<input id="pts-author-code" class="pts-input pts-code-out" readonly placeholder="生成的兑换码显示在这里">';
      h += '<div class="pts-section-title">待兑换订单 <span>点击自动填入订单号与点券</span></div>';
      if (!pending.length) h += '<div class="pts-empty">暂无待兑换订单</div>';
      else {
        h += '<div class="pts-orders">';
        pending.forEach(function (o) {
          h += '<button class="pts-order pts-order-btn" onclick="PointsUI.fillAuthorOrder(\'' + esc(o.id) + '\',' + o.points + ')">' +
            '<div><b>' + esc(o.id) + '</b>　¥' + o.cny + ' → ' + o.points + ' 点券</div>' +
            '<div class="pts-order-meta">' + fmtTs(o.createdAt) + ' · ' + (o.newbie ? '新人5折' : '原价') + ' · 点击填入</div></button>';
        });
        h += '</div>';
      }
      h += '<div class="pts-foot-note">生成的兑换码与玩家端订单号、点券面额绑定；一个订单只能兑换一次。请将兑换码发给对应玩家，由玩家在「点券中心」内核销。</div></div>';
      return h;
    }

    function doAdult() {
      var el = document.getElementById('pts-birth');
      var r = confirmAdult(el ? el.value : '');
      setMsg(r.ok ? '成年身份已确认，年龄 ' + r.age + ' 岁。' : r.error);
      render();
      if (!r.ok) toast(r.error);
    }
    function doRevoke() { revokeAdult(); setMsg('已撤销成年确认，未成年人禁止充值。'); render(); }
    function doUnlockAuthor() {
      var el = document.getElementById('pts-author-pass');
      var r = unlockAuthor(el ? el.value : '');
      setMsg(r.ok ? '作者权限已开启，仅本次运行有效。' : r.error);
      if (r.ok) toast('🔓 作者权限已开启');
      else toast(r.error);
      render();
    }
    function doLockAuthor() { lockAuthor(); setMsg('作者权限已锁定。'); render(); toast('🔒 作者权限已锁定'); }
    function doGenerateAuthorCode() {
      var o = document.getElementById('pts-author-order');
      var p = document.getElementById('pts-author-points');
      var r = authorCode(o ? o.value : '', p ? p.value : '');
      setMsg(r.ok ? '兑换码已生成，请复制后发给玩家。' : r.error);
      render();
      if (r.ok) {
        var out = document.getElementById('pts-author-code');
        if (out) { out.value = r.code; out.focus(); out.select(); }
        copy(r.code);
      } else toast(r.error);
    }
    function fillAuthorOrder(id, points) {
      var o = document.getElementById('pts-author-order');
      var p = document.getElementById('pts-author-points');
      if (o) o.value = String(id || '');
      if (p) p.value = String(points || '');
      setMsg('已填入订单 ' + id + '，请核对点券数后生成。');
      var out = document.getElementById('pts-author-code');
      if (out) out.value = '';
      render();
      var o2 = document.getElementById('pts-author-order');
      var p2 = document.getElementById('pts-author-points');
      if (o2) o2.value = String(id || '');
      if (p2) p2.value = String(points || '');
    }
    function selectPkg(id) {
      var r = createOrder(id);
      if (!r.ok) { setMsg(r.error); toast(r.error); render(); return; }
      currentOrder = {
        id: r.id, cny: r.cny, originalCny: r.originalCny, points: r.points,
        newbie: r.newbie, bonusPoints: r.bonusPoints
      };
      tab = 'pay';
      setMsg('订单已创建，请扫码付款并把订单号发给作者。');
      render();
    }
    function doRedeem() {
      var el = document.getElementById('pts-code');
      var r = redeem(el ? el.value : '');
      setMsg(r.ok ? '兑换成功！到账 ' + r.points + ' 点券，当前余额 ' + r.balance + '。' : r.error);
      if (r.ok) { currentOrder = null; tab = 'shop'; }
      render();
      toast(r.ok ? '💎 点券已到账' : r.error);
    }
    function doExchange(id) {
      var r = exchange(id);
      var label = r.ok && r.target === 'pveMat' ? (MAT_LABEL[r.matId] || r.matId)
        : (r.ok && r.target === 'pveExp' ? '经验'
          : (r.ok && r.target === 'pvpMedal' ? '战令勋章' : '游戏内货币'));
      setMsg(r.ok ? '兑换成功：获得 ' + r.gain + ' ' + label + '。' : r.error);
      render();
      toast(r.ok ? '✅ 兑换成功' : r.error);
    }
    var MAT_LABEL = { iron1: '1阶铁锭', iron2: '2阶铁锭', gold: '金锭', diamond: '钻石', tpl1: '锻造模板', tpl2: '2阶锻造模板' };
    function doBuyChar(id) {
      var r = buyPveCharacter(id);
      setMsg(r.ok ? '角色【' + r.name + '】已解锁，剩余 ' + r.balance + ' 点券。' : r.error);
      render();
      toast(r.ok ? '🎉 ' + r.name + ' 已加入队伍' : r.error);
    }
    function doBuyPvpChar(id) {
      var r = buyPvpCharacter(id);
      setMsg(r.ok ? 'PVP 传说角色【' + r.name + '】已解锁，剩余 ' + r.balance + ' 点券。' : r.error);
      render();
      toast(r.ok ? '🌟 ' + r.name + ' 已加入 PVP 阵容' : r.error);
    }
    function copy(t) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(String(t));
        else {
          var ta = document.createElement('textarea'); ta.value = String(t); document.body.appendChild(ta);
          ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
        }
        toast('已复制订单号：' + t);
      } catch (e) { toast('复制失败，请手动记录：' + t); }
    }
    function copyOrder() { if (currentOrder) copy(currentOrder.id); }
    function gotoGacha() {
      close();
      try { window.PVE.enter && window.PVE.enter(); window.PVE.tab && window.PVE.tab('gacha'); } catch (e) { toast('请前往 PVE 共鸣页'); }
    }
    function gotoCharShop() {
      close();
      try { window.showPvpMode && window.showPvpMode(); } catch (e) {}
      try { window.showShop && window.showShop(); } catch (e) { toast('请前往 PVP 角色商店'); }
    }
    function gotoPvpSkinShop() {
      close();
      try { window.showPvpMode && window.showPvpMode(); } catch (e) {}
      try { window.showSkinShop && window.showSkinShop('pvp'); } catch (e) { toast('请前往 PVP 皮肤商店'); }
    }
    function gotoPvpPass() {
      close();
      try { window.DailyQuestUI && window.DailyQuestUI.open && window.DailyQuestUI.open(); } catch (e) {}
      try { window.DailyQuestUI && window.DailyQuestUI.switchTab && window.DailyQuestUI.switchTab('pvp'); } catch (e) {}
    }

    return {
      open: open, close: close, setTab: setTab, render: render, currentScope: currentScope,
      doAdult: doAdult, doRevoke: doRevoke,
      doUnlockAuthor: doUnlockAuthor, doLockAuthor: doLockAuthor,
      doGenerateAuthorCode: doGenerateAuthorCode, fillAuthorOrder: fillAuthorOrder,
      selectPkg: selectPkg, doRedeem: doRedeem,
      doExchange: doExchange, doBuyChar: doBuyChar, doBuyPvpChar: doBuyPvpChar, copy: copy, copyOrder: copyOrder,
      gotoPvpPass: gotoPvpPass,
      gotoGacha: gotoGacha, gotoCharShop: gotoCharShop, gotoPvpSkinShop: gotoPvpSkinShop
    };
  })();

  global.PointsSystem = PointsSystem;
  global.PointsUI = PointsUI;
  if (typeof module !== 'undefined' && module.exports) module.exports = PointsSystem;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { PointsUI.render(); });
    else PointsUI.render();
  }
})(typeof window !== 'undefined' ? window : globalThis);
