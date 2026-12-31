/**
 * daily.js —— 每日任务系统 v32.98
 * 与 PVE / PVP 双轨并行：
 *   - PVE 玩家：完成每日任务领取绿宝石 / 经验 / 突破材料（奖励由 PVE 存档落地）
 *   - PVP 玩家：完成每日任务积累「任务条」，满 100 点兑换 1 枚战令勋章，用于兑换角色 / 皮肤
 * 独立存档 key：mc_daily_v1（每日仅重置进度与领取状态，勋章 / 任务条 / 已兑换永久保留）
 */
(function (global) {
  'use strict';

  var SAVE_KEY = 'mc_daily_v1';

  // ============ 每日任务定义 ============
  // mode: 'pve' | 'pvp'；event: 上报事件名；target: 目标次数
  // reward(pve): { emeralds, exp, mats:{matId:n} }  reward(pvp): { bar:n }
  var QUEST_DEFS = [
    // ---------- PVE 轨：绿宝石 + 经验材料 ----------
    { id: 'pve_login',  mode: 'pve', event: 'login',      target: 1,  icon: '🌌', name: '每日登陆',       desc: '进入 GOS 群星璀璨',           auto: true,  reward: { emeralds: 60,  exp: 30 } },
    { id: 'pve_battle', mode: 'pve', event: 'pve_battle', target: 1,  icon: '⚔️', name: '星域远征',       desc: '完成 1 场 GOS 关卡',          reward: { emeralds: 100, exp: 40, mats: { iron1: 2 } } },
    { id: 'pve_win',    mode: 'pve', event: 'pve_win',    target: 1,  icon: '🏆', name: '首战告捷',       desc: '赢得 1 场 GOS 关卡',          reward: { emeralds: 150, exp: 60, mats: { gold: 1 } } },
    { id: 'pve_kill',   mode: 'pve', event: 'pve_kill',   target: 10, icon: '💀', name: '清剿怪物',       desc: '击败 10 个敌人',              reward: { emeralds: 120, exp: 50, mats: { iron2: 2 } } },
    { id: 'pve_skill',  mode: 'pve', event: 'pve_skill',  target: 15, icon: '✨', name: '技能熟练',       desc: '释放 15 次技能',              reward: { emeralds: 80,  exp: 40, mats: { tpl1: 1 } } },
    // ---------- PVP 轨：任务条 → 勋章 ----------
    { id: 'pvp_login',  mode: 'pvp', event: 'login',      target: 1,  icon: '🎮', name: '每日登陆',       desc: '进入对战大厅',               auto: true,  reward: { bar: 20 } },
    { id: 'pvp_battle', mode: 'pvp', event: 'pvp_battle', target: 1,  icon: '⚔️', name: '切磋武艺',       desc: '完成 1 场对战',              reward: { bar: 30 } },
    { id: 'pvp_win',    mode: 'pvp', event: 'pvp_win',    target: 1,  icon: '🏆', name: '旗开得胜',       desc: '赢得 1 场对战',              reward: { bar: 40 } },
    { id: 'pvp_kill',   mode: 'pvp', event: 'pvp_kill',   target: 5,  icon: '💀', name: '击溃敌军',       desc: '击败 5 个敌方单位',          reward: { bar: 30 } },
    { id: 'pvp_skill',  mode: 'pvp', event: 'pvp_skill',  target: 10, icon: '✨', name: '术法大师',       desc: '释放 10 次技能',              reward: { bar: 30 } }
  ];

  // ============ 战令兑换商店（勋章消耗） ============
  var SHOP = [
    // 角色
    { kind: 'character', id: 'alex',           name: '艾利克斯',     icon: '🏹', cost: 1 },
    { kind: 'character', id: 'golem_golden',   name: '金契傀儡',     icon: '🗿', cost: 1 },
    { kind: 'character', id: 'piglin_priest',  name: '猪灵祭司',     icon: '🐗', cost: 1 },
    { kind: 'character', id: 'creeper',        name: '苦力怕',       icon: '💥', cost: 1 },
    { kind: 'character', id: 'evoker',         name: '唤魔者',       icon: '🔮', cost: 2 },
    { kind: 'character', id: 'wither',         name: '凋灵',         icon: '💀', cost: 2 },
    { kind: 'character', id: 'twilight_lich',  name: '暮色巫妖王',   icon: '👑', cost: 2 },
    { kind: 'character', id: 'druid',          name: '德鲁伊',       icon: '🌿', cost: 2 },
    { kind: 'character', id: 'a_camp',         name: 'A营',          icon: '🗡️', cost: 3, legendary: true },
    { kind: 'character', id: 'ender_dragon',   name: '末影龙',       icon: '🐉', cost: 3, legendary: true },
    { kind: 'character', id: 'entity303',      name: '实体303',      icon: '🌐', cost: 4, legendary: true },
    // v33.50 战令徽章可兑换传说角色（普通商店仍不可购买，只能走勋章兑换/兑换码）
    { kind: 'character', id: 'sans',           name: 'Sans',         icon: '💀', cost: 6, legendary: true },
    { kind: 'character', id: 'chara',          name: 'Chara',        icon: '🗡️', cost: 6, legendary: true },
    { kind: 'character', id: 'banana_cat',     name: 'GOS会长香蕉猫', icon: '🐱', cost: 6, legendary: true },
    // v33.62 蛇刃Him：战令勋章专属兑换（售价 7）
    { kind: 'character', id: 'snake_him',       name: '蛇刃Him',        icon: '🐍', cost: 7, legendary: true },
    // v33.97 李蝶一号分身：6★传说，战令勋章兑换（售价 6，与 Sans/Chara/香蕉猫同档）
    { kind: 'character', id: 'lidie1',          name: '李蝶一号分身',   icon: '🥋', cost: 6, legendary: true },
    // 皮肤
    { kind: 'skin', id: 'skin-steve-angry',      name: '愤怒的史蒂夫', icon: '😤', cost: 2 },
    { kind: 'skin', id: 'skin-enderdragon-mcwar',name: 'MC战纪·末影龙',icon: '🦇', cost: 3 },
    { kind: 'skin', id: 'skin-wither-mcwar',     name: 'MC战纪·凋灵',  icon: '⚔️', cost: 3 },
    { kind: 'skin', id: 'skin-zuiye-netherlord', name: '下界领主',     icon: '👹', cost: 4 }
  ];

  function todayStr() {
    var d = new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function defaultSave() {
    return {
      v: 1,
      date: todayStr(),
      progress: {},   // questId -> number
      claimed: {},    // questId -> true
      barProgress: 0, // 当前任务条 0..99
      medals: 0,      // 可用战令勋章
      redeemed: []    // 已兑换的商店项 key（永久，防重复）
    };
  }

  var S = null;

  function load() {
    var d = defaultSave();
    try {
      var raw = global.localStorage && global.localStorage.getItem(SAVE_KEY);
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
    ensureToday();
    return S;
  }

  function save() {
    try { if (global.localStorage) global.localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {}
  }

  function state() { return S || load(); }

  // 跨天重置：仅清空进度 / 领取状态，保留任务条 / 勋章 / 已兑换
  function ensureToday() {
    // v33.08 修复退出重进进度重置：S 为空时必须先从 localStorage 读回存档，
    // 不能直接用 defaultSave() 造空档并在末尾 save() 覆盖磁盘上的真实进度。
    // load() 内部会合并存档后再调用 ensureToday()，此时 S 已赋值，递归安全终止。
    var s = S || load();
    var t = todayStr();
    if (s.date !== t) {
      s.date = t;
      s.progress = {};
      s.claimed = {};
    }
    // 登录类任务每天自动达成进度（仍需手动领取）
    QUEST_DEFS.forEach(function (q) {
      if (q.auto && !(s.progress[q.id] >= q.target)) s.progress[q.id] = q.target;
    });
    save();
    return s;
  }

  function questById(id) {
    for (var i = 0; i < QUEST_DEFS.length; i++) if (QUEST_DEFS[i].id === id) return QUEST_DEFS[i];
    return null;
  }

  // 上报进度事件：返回本次推进的任务数
  function report(event, amount) {
    var s = state();
    amount = Math.max(1, parseInt(amount, 10) || 1);
    var n = 0;
    QUEST_DEFS.forEach(function (q) {
      if (q.event !== event || q.auto) return;
      var prev = s.progress[q.id] || 0;
      var next = Math.min(q.target, prev + amount);
      if (next !== prev) { s.progress[q.id] = next; n++; }
    });
    if (n) save();
    // v1.0.3 新年限定活动：同名事件自动转发到 NewYearEvent（battle/win/kill/skill/login 全复用）
    try {
      if (global.NewYearEvent && typeof global.NewYearEvent.report === 'function') {
        global.NewYearEvent.report(event, amount);
      }
    } catch (e) {}
    return n;
  }

  function isReady(id) {
    var s = state(), q = questById(id);
    return !!(q && !s.claimed[id] && (s.progress[id] || 0) >= q.target);
  }

  // 领取任务奖励：返回 { ok, mode, reward, barGained, medalsGained }
  // PVE 奖励不在此落地（由调用方交给 PVE.applyDailyReward）；PVP 任务条在此累加并折算勋章
  function claim(id) {
    var s = state(), q = questById(id);
    if (!q || s.claimed[id] || (s.progress[id] || 0) < q.target) {
      return { ok: false, reason: !q ? '任务不存在' : (s.claimed[id] ? '已领取' : '未完成') };
    }
    s.claimed[id] = true;
    var out = { ok: true, mode: q.mode, reward: JSON.parse(JSON.stringify(q.reward)), barGained: 0, medalsGained: 0 };
    if (q.mode === 'pvp' && q.reward.bar) {
      out.barGained = q.reward.bar;
      s.barProgress += q.reward.bar;
      while (s.barProgress >= 100) { s.barProgress -= 100; s.medals += 1; out.medalsGained += 1; }
    }
    save();
    return out;
  }

  function redeemKey(kind, id) { return kind + ':' + id; }

  function shopItem(kind, id) {
    for (var i = 0; i < SHOP.length; i++) if (SHOP[i].kind === kind && SHOP[i].id === id) return SHOP[i];
    return null;
  }

  // 兑换角色 / 皮肤：仅扣除勋章并登记（实际授予由调用方经服务端同步到角色/皮肤存档）
  function redeem(kind, id) {
    var s = state(), item = shopItem(kind, id);
    if (!item) return { ok: false, reason: '兑换项不存在' };
    var key = redeemKey(kind, id);
    if ((s.redeemed || []).indexOf(key) >= 0) return { ok: false, reason: '已兑换过' };
    if (s.medals < item.cost) return { ok: false, reason: '战令勋章不足' };
    s.medals -= item.cost;
    if (!Array.isArray(s.redeemed)) s.redeemed = [];
    s.redeemed.push(key);
    save();
    return { ok: true, kind: kind, id: id, name: item.name, cost: item.cost };
  }

  // 视图：给 UI 用
  function getView(mode) {
    var s = state();
    return QUEST_DEFS.filter(function (q) { return !mode || q.mode === mode; }).map(function (q) {
      return {
        id: q.id, mode: q.mode, icon: q.icon, name: q.name, desc: q.desc,
        target: q.target, progress: Math.min(q.target, s.progress[q.id] || 0),
        claimed: !!s.claimed[q.id], ready: isReady(q.id), reward: q.reward
      };
    });
  }

  function getSummary() {
    var s = state();
    return { barProgress: s.barProgress, medals: s.medals, redeemed: (s.redeemed || []).slice() };
  }

  // v1.0 点券兑换战令勋章：仅允许正向整数发放，立即落盘
  function grantMedals(n) {
    var v = parseInt(n, 10);
    if (!(v > 0)) return { ok: false, error: '勋章数量无效' };
    var s = state();
    s.medals = (parseInt(s.medals, 10) || 0) + v;
    save();
    return { ok: true, medals: s.medals, gained: v };
  }

  function resetSave() {
    try { if (global.localStorage) global.localStorage.removeItem(SAVE_KEY); } catch (e) {}
    S = null;
    return load();
  }

  global.DailyQuest = {
    SAVE_KEY: SAVE_KEY,
    QUEST_DEFS: QUEST_DEFS,
    SHOP: SHOP,
    load: load, save: save, state: state, ensureToday: ensureToday,
    report: report, claim: claim, isReady: isReady, redeem: redeem, grantMedals: grantMedals,
    getView: getView, getSummary: getSummary, shopItem: shopItem, redeemKey: redeemKey,
    resetSave: resetSave, todayStr: todayStr,
    // v32.98 测试钩子
    _test: {
      load: load, save: save, state: state, ensureToday: ensureToday,
      report: report, claim: claim, redeem: redeem, getView: getView,
      getSummary: getSummary, resetSave: resetSave, QUEST_DEFS: QUEST_DEFS, SHOP: SHOP,
      _setDate: function (d) { state().date = d; save(); },
      _setProgress: function (id, n) { state().progress[id] = n; save(); },
      _grantMedals: grantMedals
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = global.DailyQuest;
})(typeof window !== 'undefined' ? window : globalThis);
