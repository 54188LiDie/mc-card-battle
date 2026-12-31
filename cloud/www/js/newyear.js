/**
 * newyear.js —— 新年限定活动 v1.0.3
 * 限时活动：完成简单任务领取新年礼包（独立存档，活动期内进度永久保留）：
 *   - PVP 轨：完成 1 场对战 / 赢得 1 场对战 / 进入游戏（自动）
 *       → 全部完成后领取：战令勋章 ×12 + 绿宝石 ×2027
 *   - PVE 轨：完成 1 场 GOS 关卡 / 赢得 1 场 GOS 关卡 / 进入游戏（自动）
 *       → 全部完成后领取：限定 6★ 特殊饰品「新年夜」（基础数值+20%，技能伤害+50%）
 * 事件来源：复用 daily.js 的上报事件（report 内自动转发到 NewYearEvent.report），
 * 因此 PVE/PVP 结算（battle/win/kill）、技能释放、登录事件无需单独埋点。
 * 独立存档 key：mc_newyear_v1（事件礼包每轨限领 1 次，活动期内不随日期重置）。
 */
(function (global) {
  'use strict';

  var SAVE_KEY = 'mc_newyear_v1';

  // 活动时间窗（含首尾两天）：YYYY-MM-DD 字符串比较（todayStr 为 ISO 格式可直接比）
  var EVENT_START = '2026-12-31';
  var EVENT_END = '2027-02-15';

  // 新年礼包奖励
  var PVP_GIFT = { medals: 12, gems: 2027 };
  var PVE_GIFT_ACC = 'a_new_year_eve';

  // ============ 活动任务定义 ============
  // mode: 'pvp' | 'pve'；event: 上报事件名；auto: 进入游戏自动达成
  var QUEST_DEFS = [
    // ---------- PVP 轨 → 勋章 + 绿宝石 ----------
    { id: 'ny_pvp_login',  mode: 'pvp', event: 'login',      target: 1, icon: '🎮', name: '新年登陆',   desc: '进入对战大厅',        auto: true },
    { id: 'ny_pvp_battle', mode: 'pvp', event: 'pvp_battle', target: 1, icon: '⚔️', name: '辞旧迎新',   desc: '完成 1 场对战' },
    { id: 'ny_pvp_win',    mode: 'pvp', event: 'pvp_win',    target: 1, icon: '🏆', name: '新年首胜',   desc: '赢得 1 场对战' },
    // ---------- PVE 轨 → 限定饰品「新年夜」 ----------
    { id: 'ny_pve_login',  mode: 'pve', event: 'login',      target: 1, icon: '🌌', name: '跨年登陆',   desc: '进入 GOS 群星璀璨',  auto: true },
    { id: 'ny_pve_battle', mode: 'pve', event: 'pve_battle', target: 1, icon: '🗺️', name: '新年远征',   desc: '完成 1 场 GOS 关卡' },
    { id: 'ny_pve_win',    mode: 'pve', event: 'pve_win',    target: 1, icon: '🎆', name: '焰火贺岁',   desc: '赢得 1 场 GOS 关卡' }
  ];

  function todayStr() {
    var d = new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  // 活动是否进行中
  function isOnline() {
    var t = todayStr();
    return t >= EVENT_START && t <= EVENT_END;
  }

  // ============ 存档（localStorage 缺席时退化为内存存档，测试/SSR 安全） ============
  var _mem = {};
  function lsGet(k) {
    try { return global.localStorage ? global.localStorage.getItem(k) : _mem[k] || null; } catch (e) { return _mem[k] || null; }
  }
  function lsSet(k, v) {
    try { if (global.localStorage) global.localStorage.setItem(k, v); else _mem[k] = v; } catch (e) { _mem[k] = v; }
  }
  function lsDel(k) {
    try { if (global.localStorage) global.localStorage.removeItem(k); else delete _mem[k]; } catch (e) { delete _mem[k]; }
  }

  function defaultSave() {
    return {
      v: 1,
      progress: {},     // questId -> number
      giftPvp: false,   // PVP 新年礼包是否已领取
      giftPve: false    // PVE 新年礼包（新年夜）是否已领取
    };
  }

  var S = null;

  function load() {
    var d = defaultSave();
    try {
      var raw = lsGet(SAVE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.keys(d).forEach(function (k) {
            if (parsed[k] !== undefined && parsed[k] !== null) d[k] = parsed[k];
          });
        }
      }
    } catch (e) {}
    S = d;
    fillAuto();
    return S;
  }

  // 登录类任务在活动期内自动达成（无需手动领取）
  function fillAuto() {
    if (!isOnline() || !S) return 0;
    var n = 0;
    QUEST_DEFS.forEach(function (q) {
      if (q.auto && !(S.progress[q.id] >= q.target)) { S.progress[q.id] = q.target; n++; }
    });
    if (n) save();
    return n;
  }

  function save() {
    lsSet(SAVE_KEY, JSON.stringify(S));
  }

  function state() { return S || load(); }

  function questById(id) {
    for (var i = 0; i < QUEST_DEFS.length; i++) if (QUEST_DEFS[i].id === id) return QUEST_DEFS[i];
    return null;
  }

  // 上报进度事件（与 DailyQuest.report 同名事件兼容）：返回本次推进的任务数
  function report(event, amount) {
    if (!isOnline()) return 0;
    var s = state();
    amount = Math.max(1, parseInt(amount, 10) || 1);
    var n = 0;
    QUEST_DEFS.forEach(function (q) {
      if (q.event !== event || q.auto) return;
      var prev = s.progress[q.id] || 0;
      var next = Math.min(q.target, prev + amount);
      if (next !== prev) { s.progress[q.id] = next; n++; }
    });
    // 登录类任务自动达成（活动期内每次进入都补齐，无需领取）
    QUEST_DEFS.forEach(function (q) {
      if (q.auto && !(s.progress[q.id] >= q.target)) { s.progress[q.id] = q.target; n++; }
    });
    if (n) save();
    return n;
  }

  function trackDone(mode) {
    var s = state();
    return QUEST_DEFS.filter(function (q) { return q.mode === mode; })
      .every(function (q) { return (s.progress[q.id] || 0) >= q.target; });
  }

  function isGiftReady(mode) { return isOnline() && trackDone(mode); }
  function isGiftClaimed(mode) { return mode === 'pvp' ? !!state().giftPvp : !!state().giftPve; }

  // PVP 礼包：战令勋章 ×12（走 DailyQuest.grantMedals）+ PVP 绿宝石 ×2027（mc_gems）
  function grantPvpGift() {
    var r = { medals: 0, gems: 0 };
    try {
      if (global.DailyQuest && typeof global.DailyQuest.grantMedals === 'function') {
        global.DailyQuest.grantMedals(PVP_GIFT.medals);
        r.medals = PVP_GIFT.medals;
      }
    } catch (e) {}
    try {
      var cur = parseInt(lsGet('mc_gems'), 10) || 0;
      lsSet('mc_gems', String(cur + PVP_GIFT.gems));
      r.gems = PVP_GIFT.gems;
    } catch (e) {}
    return r;
  }

  // PVE 礼包：限定 6★ 饰品「新年夜」入 accBag（同款共享，不重复入包）
  function grantPveGift() {
    try {
      var PVE = global.PVE;
      if (PVE && PVE.state && PVE.save) {
        var st = PVE.state();
        if (!Array.isArray(st.accBag)) st.accBag = [];
        if (st.accBag.indexOf(PVE_GIFT_ACC) === -1) st.accBag.push(PVE_GIFT_ACC);
        PVE.save();
        return true;
      }
    } catch (e) {}
    return false;
  }

  // 领取某轨新年礼包：{ ok, reason?, reward? }
  function claimGift(mode) {
    if (!isOnline()) return { ok: false, reason: '活动未开放' };
    var claimed = mode === 'pvp' ? state().giftPvp : state().giftPve;
    if (claimed) return { ok: false, reason: '该礼包已领取' };
    if (!trackDone(mode)) return { ok: false, reason: '任务尚未全部完成' };
    var reward;
    if (mode === 'pvp') {
      reward = grantPvpGift();
      state().giftPvp = true;
    } else {
      reward = { acc: PVE_GIFT_ACC, granted: grantPveGift() };
      state().giftPve = true;
    }
    save();
    return { ok: true, mode: mode, reward: reward };
  }

  // 视图（UI 渲染用）
  function getView() {
    var s = state();
    var online = isOnline();
    return {
      online: online,
      start: EVENT_START, end: EVENT_END,
      pvpGift: PVP_GIFT, pveGiftAcc: PVE_GIFT_ACC,
      giftPvp: { ready: isGiftReady('pvp'), claimed: !!s.giftPvp },
      giftPve: { ready: isGiftReady('pve'), claimed: !!s.giftPve },
      quests: QUEST_DEFS.map(function (q) {
        return {
          id: q.id, mode: q.mode, icon: q.icon, name: q.name, desc: q.desc, auto: !!q.auto,
          target: q.target, progress: Math.min(q.target, s.progress[q.id] || 0),
          done: (s.progress[q.id] || 0) >= q.target
        };
      })
    };
  }

  function resetSave() {
    lsDel(SAVE_KEY);
    S = null;
    return load();
  }

  global.NewYearEvent = {
    SAVE_KEY: SAVE_KEY,
    EVENT_START: EVENT_START, EVENT_END: EVENT_END,
    QUEST_DEFS: QUEST_DEFS,
    PVP_GIFT: PVP_GIFT, PVE_GIFT_ACC: PVE_GIFT_ACC,
    load: load, save: save, state: state, resetSave: resetSave,
    isOnline: isOnline, report: report,
    isGiftReady: isGiftReady, isGiftClaimed: isGiftClaimed, claimGift: claimGift,
    getView: getView, todayStr: todayStr,
    // 测试钩子
    _test: {
      load: load, save: save, state: state, resetSave: resetSave,
      isOnline: isOnline, report: report, claimGift: claimGift, getView: getView,
      trackDone: trackDone, grantPvpGift: grantPvpGift, grantPveGift: grantPveGift
    }
  };
  // 测试可覆盖的时间窗（保持默认不动）
  global.NewYearEvent._test._setWindow = function (start, end) {
    EVENT_START = start; EVENT_END = end;
  };

  // ============ UI：嵌入每日任务弹窗的「🏮 新年活动」页签 ============
  global.NewYearEventUI = (function () {
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

    function renderBody() {
      var v = global.NewYearEvent.getView();
      var html = '';
      if (!v.online) {
        html += '<div class="ny-banner offline">🏮 新年活动当前未开放（' + esc(v.start) + ' ~ ' + esc(v.end) + '）</div>';
        return html;
      }
      html += '<div class="ny-banner">🏮 新年限定活动 <span class="ny-sub">2027 新春 · ' + esc(v.start) + ' ~ ' + esc(v.end) + ' · 完成简单任务领新年礼包</span></div>';
      // 任务列表（复用每日任务样式）
      html += '<div class="daily-quests">';
      v.quests.forEach(function (q) {
        var pct = Math.min(100, Math.round(q.progress / q.target * 100));
        var btn = q.done
          ? '<button class="daily-claim done" disabled>已完成</button>'
          : '<button class="daily-claim" disabled>' + q.progress + '/' + q.target + '</button>';
        var trackTag = q.mode === 'pvp' ? '<span class="ny-tag pvp">PVP</span>' : '<span class="ny-tag pve">PVE</span>';
        html += '<div class="daily-quest' + (q.done ? ' claimed' : '') + '">' +
          '<div class="dq-icon">' + q.icon + '</div>' +
          '<div class="dq-main">' +
          '<div class="dq-line1"><span class="dq-name">' + trackTag + esc(q.name) + '</span><span class="dq-desc">' + esc(q.desc) + '</span></div>' +
          '<div class="dq-bar"><i style="width:' + pct + '%"></i></div>' +
          '</div>' + btn + '</div>';
      });
      html += '</div>';
      // 两轨礼包
      html += '<div class="ny-gift-row' + (v.giftPvp.ready ? ' ready' : '') + '">' +
        '<div class="ny-gift-info"><span class="ny-gift-name">🎁 PVP 新年礼包</span>' +
        '<span class="ny-gift-desc">🏅 战令勋章 ×' + v.pvpGift.medals + '　💚 绿宝石 ×' + v.pvpGift.gems + '</span></div>' +
        (v.giftPvp.claimed
          ? '<button class="daily-claim done" disabled>已领取</button>'
          : (v.giftPvp.ready
            ? '<button class="daily-claim ready ny-gift-btn" onclick="NewYearEventUI.claimGift(\'pvp\')">领取</button>'
            : '<button class="daily-claim" disabled>未完成</button>')) +
        '</div>';
      html += '<div class="ny-gift-row' + (v.giftPve.ready ? ' ready' : '') + '">' +
        '<div class="ny-gift-info"><span class="ny-gift-name">🎁 PVE 新年礼包</span>' +
        '<span class="ny-gift-desc">🎆 限定 6★ 特殊饰品「新年夜」· 基础数值+20%、技能伤害+50%</span></div>' +
        (v.giftPve.claimed
          ? '<button class="daily-claim done" disabled>已领取</button>'
          : (v.giftPve.ready
            ? '<button class="daily-claim ready ny-gift-btn" onclick="NewYearEventUI.claimGift(\'pve\')">领取</button>'
            : '<button class="daily-claim" disabled>未完成</button>')) +
        '</div>';
      return html;
    }

    function refresh() {
      try { if (global.DailyQuestUI && global.DailyQuestUI.refresh) global.DailyQuestUI.refresh(); } catch (e) {}
    }

    return {
      renderBody: renderBody,
      claimGift: function (mode) {
        var r = global.NewYearEvent.claimGift(mode);
        if (!r.ok) { try { global.showToast(r.reason || '领取失败', 'error'); } catch (e) {} return; }
        if (mode === 'pvp') {
          try { global.showToast && global.showToast('🧧 新年快乐！勋章 ×' + r.reward.medals + '　绿宝石 ×' + r.reward.gems, 'success'); } catch (e) {}
        } else {
          try { global.showToast && global.showToast('🧧 新年快乐！获得限定饰品「新年夜」（请到 GOS 养成页装备）', 'success'); } catch (e) {}
        }
        try { global.AudioSystem && global.AudioSystem.play('coin'); } catch (e) {}
        refresh();
      }
    };
  })();

  if (typeof module !== 'undefined' && module.exports) module.exports = global.NewYearEvent;
})(typeof window !== 'undefined' ? window : globalThis);
