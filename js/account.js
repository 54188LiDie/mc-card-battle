/**
 * account.js —— v33.85 本地账号 / 多存档槽系统
 * 纯前端 localStorage：注册（自取名 + 密码 + 系统验证码）、登录（密码或验证码）、
 * 账号切换、每账号独立存档快照。
 *
 * 最小侵入：游戏各模块（game/pve/daily）继续读写原有固定 key，本系统不改动它们。
 * 登录/注册/切换时：snapshotTo() 把固定 key 打包进账号槽，
 * restoreSlot() 把目标账号槽写回固定 key，再 reload 让各模块重新 load。
 * 因此固定 key 始终等于「当前登录账号」的存档，正常运行零同步开销。
 *
 * 安全说明：纯本地无服务端，密码/验证码只做加盐哈希，防君子不防破解，
 * 不适合保存真实敏感凭据。
 */
(function (global) {
  'use strict';

  var ACCOUNTS_KEY = 'mc_accounts_v1';
  var CURRENT_KEY = 'mc_account_current';
  var SLOT_PREFIX = 'mc_account_slot_';
  // v1.0 双安装包统一走账号登录模式，避免游客存档与账号槽串档导致数据异常
  var BUILD_MODE = (global.UpdateBridge && typeof global.UpdateBridge.getBuildMode === 'function')
    ? String(global.UpdateBridge.getBuildMode() || 'player')
    : String(global.__BUILD_MODE__ || 'web');
  var FORCE_ACCOUNT = BUILD_MODE === 'player' || BUILD_MODE === 'author';
  global.__FORCE_ACCOUNT__ = FORCE_ACCOUNT;
  // 需要按账号隔离的游戏存档 key（设备级设置如音量/联机地址不隔离）
  var GAME_SAVE_KEYS = [
    'pkzs_gos_v1', 'mc_daily_v1',
    'mc_gems', 'mc_characters', 'mc_skins', 'mc_equipped_skin', 'mc_equipped_skins',
    'mc_nickname', 'mc_rank_v1', 'mc_win_stats', 'mc_skill_confirm', 'mc_ai_difficulty',
    // v33.86 点券余额 / 订单 / 成年承诺按账号隔离
    'mc_points_v1', 'mc_points_adult_v1'
  ];

  // ---------- 底层工具 ----------
  function readAccounts() {
    try {
      var raw = localStorage.getItem(ACCOUNTS_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function writeAccounts(arr) {
    try { localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(arr)); } catch (e) {}
  }
  function currentId() {
    try { return localStorage.getItem(CURRENT_KEY) || ''; } catch (e) { return ''; }
  }
  function hash(s) {
    var h = 2166136261, i, str = String(s);
    for (i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return 'h' + h.toString(36);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function rand6() { return String(Math.floor(100000 + Math.random() * 900000)); }

  // 把当前固定 key 的进度打包进指定账号槽
  function snapshotTo(id) {
    if (!id) return false;
    var slot = {};
    GAME_SAVE_KEYS.forEach(function (k) {
      try { var v = localStorage.getItem(k); if (v !== null) slot[k] = v; } catch (e) {}
    });
    try { localStorage.setItem(SLOT_PREFIX + id, JSON.stringify(slot)); } catch (e) { return false; }
    return true;
  }
  // 把指定账号槽写回固定 key；id 为空则清空全部游戏存档（回到全新游客）
  function restoreSlot(id) {
    var slot = {};
    if (id) {
      try {
        var raw = localStorage.getItem(SLOT_PREFIX + id);
        if (raw) slot = JSON.parse(raw) || {};
      } catch (e) {}
    }
    GAME_SAVE_KEYS.forEach(function (k) {
      try {
        if (Object.prototype.hasOwnProperty.call(slot, k) && slot[k] !== null) localStorage.setItem(k, slot[k]);
        else localStorage.removeItem(k);
      } catch (e) {}
    });
    return true;
  }
  function snapshot() { return currentId() ? snapshotTo(currentId()) : false; }

  // ---------- 公开 API ----------
  function list() {
    return readAccounts().map(function (a) {
      return { id: a.id, name: a.name, createdAt: a.createdAt, lastLogin: a.lastLogin || 0 };
    });
  }
  function current() {
    var id = currentId();
    if (!id) return null;
    var acc = readAccounts().find(function (a) { return a.id === id; });
    return acc ? { id: acc.id, name: acc.name, code: acc.code || '' } : null;
  }
  function findByName(name) {
    var nm = String(name || '').trim();
    return readAccounts().find(function (a) { return a.name === nm; }) || null;
  }

  // 注册：当前进度成为新账号初始存档
  function register(name, pwd) {
    var nm = String(name || '').trim();
    var pw = String(pwd || '');
    if (nm.length < 1 || nm.length > 16) return { ok: false, error: '玩家名需为 1-16 个字符' };
    if (pw.length < 4) return { ok: false, error: '密码至少 4 位' };
    if (findByName(nm)) return { ok: false, error: '该玩家名已存在' };
    var accounts = readAccounts();
    var salt = String(Date.now()) + '-' + Math.floor(Math.random() * 1e9);
    var code = rand6();
    var acc = {
      id: 'acc_' + Date.now() + '_' + Math.floor(Math.random() * 1e6),
      name: nm, salt: salt,
      passHash: hash(pw + '|' + salt),
      code: code, codeHash: hash(code + '|' + salt),
      createdAt: Date.now(), lastLogin: Date.now()
    };
    if (currentId()) snapshotTo(currentId());
    accounts.push(acc);
    writeAccounts(accounts);
    snapshotTo(acc.id); // 新账号继承当前进度
    localStorage.setItem(CURRENT_KEY, acc.id);
    try { localStorage.setItem('mc_nickname', nm); } catch (e) {}
    return { ok: true, id: acc.id, name: nm, code: code };
  }

  // 登录：密码或 6 位验证码任一正确即可
  function login(name, cred) {
    var acc = findByName(name);
    if (!acc) return { ok: false, error: '账号不存在' };
    var c = String(cred || '').trim();
    var ok = (hash(c + '|' + acc.salt) === acc.passHash) || (c === acc.code) ||
      (hash(c + '|' + acc.salt) === acc.codeHash);
    if (!ok) return { ok: false, error: '密码或验证码错误' };
    switchAccount(acc.id);
    return { ok: true, id: acc.id, name: acc.name };
  }

  // 切换账号：先存当前槽，再恢复目标槽
  function switchAccount(id) {
    var acc = readAccounts().find(function (a) { return a.id === id; });
    if (!acc) return false;
    if (currentId() && currentId() !== id) snapshotTo(currentId());
    restoreSlot(id);
    localStorage.setItem(CURRENT_KEY, id);
    acc.lastLogin = Date.now();
    writeAccounts(readAccounts());
    try { localStorage.setItem('mc_nickname', acc.name); } catch (e) {}
    return true;
  }

  // 退出登录：保存当前槽后清空游戏存档，回到全新游客
  function logout() {
    if (currentId()) snapshotTo(currentId());
    localStorage.removeItem(CURRENT_KEY);
    restoreSlot(null);
    return true;
  }

  // 删除账号：删记录与槽位，不影响当前固定 key 存档
  function removeAccount(id) {
    writeAccounts(readAccounts().filter(function (a) { return a.id !== id; }));
    try { localStorage.removeItem(SLOT_PREFIX + id); } catch (e) {}
    if (currentId() === id) localStorage.removeItem(CURRENT_KEY);
    return true;
  }

  var AccountSystem = {
    ACCOUNTS_KEY: ACCOUNTS_KEY, CURRENT_KEY: CURRENT_KEY, SLOT_PREFIX: SLOT_PREFIX,
    GAME_SAVE_KEYS: GAME_SAVE_KEYS,
    list: list, current: current, findByName: findByName,
    register: register, login: login, switchAccount: switchAccount,
    logout: logout, removeAccount: removeAccount,
    snapshot: snapshot, snapshotTo: snapshotTo, restoreSlot: restoreSlot, hash: hash,
    _test: {
      list: list, current: current, register: register, login: login,
      switchAccount: switchAccount, logout: logout, removeAccount: removeAccount,
      snapshot: snapshot, snapshotTo: snapshotTo, restoreSlot: restoreSlot,
      readAccounts: readAccounts, findByName: findByName, currentId: currentId, hash: hash
    }
  };

  /* ==================== 账号 UI ==================== */
  var AccountUI = (function () {
    var overlay = null, tab = 'login', forceRequired = false;

    function ensureDom() {
      if (overlay) return overlay;
      overlay = document.createElement('div');
      overlay.id = 'account-overlay';
      overlay.className = 'acct-overlay';
      overlay.style.display = 'none';
      overlay.innerHTML =
        '<div class="acct-panel">' +
          '<div class="acct-head"><div class="acct-title">🔐 账号 / 存档</div>' +
          '<button class="acct-close" id="acct-close-btn" onclick="AccountUI.close()">✕</button></div>' +
          '<div class="acct-tabs">' +
            '<button id="acct-tab-login" class="acct-tab" onclick="AccountUI.setTab(\'login\')">登录</button>' +
            '<button id="acct-tab-register" class="acct-tab" onclick="AccountUI.setTab(\'register\')">注册</button>' +
            '<button id="acct-tab-manage" class="acct-tab" onclick="AccountUI.setTab(\'manage\')">管理</button>' +
          '</div>' +
          '<div id="acct-body" class="acct-body"></div>' +
        '</div>';
      document.body.appendChild(overlay);
      return overlay;
    }

    function open(force) {
      ensureDom();
      forceRequired = !!(force && FORCE_ACCOUNT && !current());
      var closeBtn = overlay.querySelector('#acct-close-btn');
      if (closeBtn) closeBtn.style.display = forceRequired ? 'none' : '';
      overlay.style.display = 'flex';
      render();
    }
    function close() {
      if (forceRequired && !current()) return;
      if (overlay) overlay.style.display = 'none';
    }
    function setTab(t) { tab = t; render(); }

    function render() {
      if (!overlay) return;
      var body = overlay.querySelector('#acct-body');
      if (!body) return;
      ['login', 'register', 'manage'].forEach(function (t) {
        var el = overlay.querySelector('#acct-tab-' + t);
        if (el) el.className = 'acct-tab' + (tab === t ? ' active' : '');
      });
      var cur = current();
      var head = cur
        ? '<div class="acct-current">当前账号：<b>' + esc(cur.name) + '</b> <button class="acct-mini" onclick="AccountUI.doLogout()">退出登录</button></div>'
        : (forceRequired
          ? '<div class="acct-current acct-guest">🔐 本版本已启用账号登录模式 · 请先登录或注册账号后进入游戏</div>'
          : '<div class="acct-current acct-guest">当前为游客模式 · 登录可保存独立存档</div>');
      if (tab === 'login') {
        body.innerHTML = head +
          '<div class="acct-field"><label>玩家名</label><input id="acct-name" autocomplete="off" placeholder="输入你的玩家名"></div>' +
          '<div class="acct-field"><label>密码 / 验证码</label><input id="acct-cred" type="password" autocomplete="off" placeholder="密码或6位验证码"></div>' +
          '<div class="acct-hint">验证码为注册时系统发放的 6 位数字，可代替密码登录。</div>' +
          '<button class="acct-primary" onclick="AccountUI.doLogin()">登录并读取存档</button>';
      } else if (tab === 'register') {
        body.innerHTML = head +
          '<div class="acct-field"><label>玩家名</label><input id="acct-rname" autocomplete="off" placeholder="1-16个字符"></div>' +
          '<div class="acct-field"><label>设置密码</label><input id="acct-rpwd" type="password" autocomplete="off" placeholder="至少4位"></div>' +
          '<div class="acct-hint">注册后发放 6 位验证码，可代替密码登录。当前进度将成为此账号的初始存档。</div>' +
          '<button class="acct-primary" onclick="AccountUI.doRegister()">注册并保存存档</button>';
      } else {
        var accs = list();
        var rows = accs.length ? accs.map(function (a) {
          var isCur = cur && a.id === cur.id;
          return '<div class="acct-row"><span class="acct-row-name">' + esc(a.name) + (isCur ? ' <em>当前</em>' : '') + '</span>' +
            '<span class="acct-row-actions">' +
            (isCur ? '' : '<button class="acct-mini" onclick="AccountUI.doSwitch(\'' + esc(a.id) + '\')">切换</button>') +
            '<button class="acct-mini danger" onclick="AccountUI.doRemove(\'' + esc(a.id) + '\')">删除</button>' +
            '</span></div>';
        }).join('') : '<div class="acct-empty">暂无账号，请先注册。</div>';
        body.innerHTML = head + '<div class="acct-list">' + rows + '</div>' +
          '<div class="acct-hint">切换账号会自动保存当前进度，并读取目标账号的存档。</div>';
      }
    }

    function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }
    function msg(text, ok) {
      var body = document.getElementById('acct-body');
      if (!body) return;
      var m = body.querySelector('.acct-msg');
      if (!m) { m = document.createElement('div'); m.className = 'acct-msg'; body.insertBefore(m, body.firstChild); }
      m.textContent = text;
      m.style.color = ok ? '#7ee787' : '#ff8080';
    }
    function doLogin() {
      var r = login(val('acct-name'), val('acct-cred'));
      if (!r.ok) return msg(r.error, false);
      msg('登录成功，正在读取存档…', true);
      setTimeout(function () { location.reload(); }, 450);
    }
    function doRegister() {
      var r = register(val('acct-rname'), val('acct-rpwd'));
      if (!r.ok) return msg(r.error, false);
      var body = document.getElementById('acct-body');
      if (body) {
        body.innerHTML = '<div class="acct-code-box"><div class="acct-code-title">✅ 注册成功！你的登录验证码</div>' +
          '<div class="acct-code">' + esc(r.code) + '</div>' +
          '<div class="acct-hint">请截图或记下这 6 位数字，可代替密码登录。当前进度已保存为此账号存档。</div>' +
          '<button class="acct-primary" onclick="location.reload()">记住了，进入游戏</button></div>';
      }
    }
    function doLogout() { logout(); location.reload(); }
    function doSwitch(id) {
      if (!switchAccount(id)) return msg('切换失败：账号不存在', false);
      location.reload();
    }
    function doRemove(id) {
      var a = list().find(function (x) { return x.id === id; });
      if (!a) return;
      if (!window.confirm('确定删除账号「' + a.name + '」吗？该账号存档将被清除，无法恢复。')) return;
      removeAccount(id);
      render();
    }

    // 启动：若已登录但关键存档 key 缺失（被清理），自动恢复槽位
    function boot() {
      try {
        var id = currentId();
        if (id && localStorage.getItem('pkzs_gos_v1') === null && localStorage.getItem('mc_gems') === null) {
          restoreSlot(id);
        }
      } catch (e) {}
      updateBadge();
      setInterval(updateBadge, 1000);
      // APK 双安装包统一账号登录模式：未登录时强制弹出登录/注册，不允许游客进入
      if (FORCE_ACCOUNT && !currentId()) open(true);
    }
    function updateBadge() {
      try {
        var host = document.getElementById('player-name-display');
        if (!host) return;
        var badge = document.getElementById('account-badge');
        if (!badge) {
          badge = document.createElement('div');
          badge.id = 'account-badge';
          badge.className = 'acct-badge';
          badge.onclick = function () { open(); };
          if (host.parentNode) host.parentNode.insertBefore(badge, host.nextSibling);
        }
        var c = current();
        badge.textContent = c ? ('🔐 ' + c.name + ' · 管理') : (FORCE_ACCOUNT ? '🔓 请登录账号' : '🔓 游客 · 登录保存存档');
      } catch (e) {}
    }

    return {
      open: open, close: close, setTab: setTab, render: render,
      doLogin: doLogin, doRegister: doRegister, doLogout: doLogout,
      doSwitch: doSwitch, doRemove: doRemove, boot: boot, updateBadge: updateBadge,
      _test: { ensureDom: ensureDom, render: render }
    };
  })();

  global.AccountSystem = AccountSystem;
  global.AccountUI = AccountUI;
  if (typeof module !== 'undefined' && module.exports) module.exports = AccountSystem;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', AccountUI.boot);
    else AccountUI.boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
