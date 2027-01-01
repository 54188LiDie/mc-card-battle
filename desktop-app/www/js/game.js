/**
 * Minecraft风格卡牌对战游戏 - 前端游戏逻辑
 */
(function() {
  'use strict';

  // ============ v32.50 通用工具（必须定义在最前，供下方所有回调使用）============
  // 关键修复：快捷键处理器 / 点击处理器里直接调 AudioSystem.play()，而音频在"尚未被用户手势解锁"
  // （浏览器 & WebView 自动播放策略）时会抛异常，异常直接中断整个回调 →
  // 表现就是"快捷键偶尔完全没反应""点技能没反应"。统一包一层，音效失败绝不影响功能。
  function safeSfx(name) {
    try {
      if (typeof AudioSystem !== 'undefined' && AudioSystem && AudioSystem.play) AudioSystem.play(name);
    } catch (e) { /* 音效失败静默，绝不阻断游戏逻辑 */ }
  }

  // ============ v1.0 技能方向统一工具 ============
  // 棋盘坐标：x 向右为正，y 向下为正；方向用 (-1,0)/(1,0)/(0,-1)/(0,1) 或八向 (-1,-1) 等表示。
  // 之前各处自己写 Math.sign / Math.abs 比较，纵向方向还被 `dirX || 1` 兜底改成 1，
  // 导致「点上方却朝右下 45° 出特效」等方向偏差。这里统一四向/八向归一化 + 角度换算。
  function normalizeFourDir(dx, dy) {
    dx = Number(dx) || 0; dy = Number(dy) || 0;
    if (dx === 0 && dy === 0) return { dirX: 0, dirY: 0 };
    // 主轴优先；完全相等（正对角）时优先横向，与服务端保持一致
    return Math.abs(dx) >= Math.abs(dy)
      ? { dirX: Math.sign(dx), dirY: 0 }
      : { dirX: 0, dirY: Math.sign(dy) };
  }
  function normalizeEightDir(dx, dy) {
    dx = Number(dx) || 0; dy = Number(dy) || 0;
    return { dirX: Math.sign(dx), dirY: Math.sign(dy) };
  }
  // 方向向量 → CSS rotate 角度（deg）。dx=0 必须保留 0，不能写成 dx || 1。
  // 只有 (0,0) 这种无效方向才兜底为水平向右。
  function fxSkillAngle(dx, dy) {
    dx = Number(dx) || 0; dy = Number(dy) || 0;
    if (dx === 0 && dy === 0) dx = 1;
    return Math.atan2(dy, dx) * 180 / Math.PI;
  }
  window.__skillDirection = {
    normalizeFourDir: normalizeFourDir,
    normalizeEightDir: normalizeEightDir,
    angle: fxSkillAngle
  };
  // v1.0：以「方向格」而非落点/敌人为目标的技能；点自身所在格无法推出方向，统一拦截
  var DIRECTION_SKILL_IDS = {
    minecart: 1, fangs: 1, bone_spike: 1, blade_edge: 1, flame_slash: 1,
    sneeze_cannon: 1, ld1_dash: 1, ld1_flame_dash: 1, ld1_thunder_thrust: 1,
    chara_true_blade: 1, chara_spin_blade: 1, tv_charged_fist: 1, gale_dash: 1
  };

  // v33.45 手机震动反馈：桌面/无震动权限时静默降级，绝不影响逻辑
  function vibrateDevice(pattern) {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(pattern);
    } catch (e) { /* 不支持震动时静默 */ }
  }

  // v33.47 云端联机：Render 部署后的默认云服务器地址（wss://域名，不带路径）。
  // 玩家在弹窗里填一次后保存到 localStorage(mc_cloud_server)，以后一键直连；
  // 若留空则用它推导：页面同源(部署在云端)时连当前 host，否则提示填写。
  var CLOUD_SERVER_DEFAULT = ''; // 例如部署后填：wss://poxzs-s7-executor.onrender.com
  function getCloudServer() {
    try {
      var saved = localStorage.getItem('mc_cloud_server');
      if (saved) return saved;
    } catch (e) {}
    if (CLOUD_SERVER_DEFAULT) return CLOUD_SERVER_DEFAULT;
    // 页面本身通过 https/http 提供（例如已部署在云端）→ 连同源
    if (location.protocol === 'https:' || location.protocol === 'http:') return location.host;
    return '';
  }

  // v32.50 释放确认开关（设置里可关/开；默认关 = 点目标即释放）
  var SKILL_CONFIRM_KEY = 'mc_skill_confirm';
  function isSkillConfirmEnabled() {
    try { return localStorage.getItem(SKILL_CONFIRM_KEY) === '1'; } catch (e) { return false; }
  }

  // v34.08 极简特效模式：所有角色特效统一为「极简线条 + 粒子」，减少 DOM 节点与卡顿。
  // 默认开启（'1'）；设置里可关，关后回落原角色专属 DOM 特效。
  var MINIMAL_FX_KEY = 'mc_minimal_fx';
  function isMinimalFxEnabled() {
    try { return localStorage.getItem(MINIMAL_FX_KEY) !== '0'; } catch (e) { return true; }
  }
  function toggleMinimalFx() {
    var next = !isMinimalFxEnabled();
    try { localStorage.setItem(MINIMAL_FX_KEY, next ? '1' : '0'); } catch (e) {}
    if (window.FX && typeof window.FX.setMinimal === 'function') window.FX.setMinimal(next);
    if (typeof showToast === 'function') showToast(next ? '✨ 极简特效已开启：线条+粒子，更流畅' : '🎬 极简特效已关闭：恢复角色专属演出', 'info');
    return next;
  }
  window.isMinimalFxEnabled = isMinimalFxEnabled;
  window.toggleMinimalFx = toggleMinimalFx;

  // v34.07 自动索敌：锁定类技能/普攻点击即自动选敌释放，无需手动点目标
  var AUTO_TARGET_KEY = 'mc_auto_target';                 // '1' 开启 / '0' 关闭
  var AUTO_TARGET_MODE_KEY = 'mc_auto_target_mode';       // distance | relHp | absHp | shield
  // 索敌优先级（可循环切换）：距离最近 / 相对血量最低 / 绝对血量最低 / 护盾值高
  var AUTO_TARGET_MODES = [
    { id: 'distance', name: '距离最近', icon: '📍' },
    { id: 'relHp', name: '相对血量低', icon: '💔' },
    { id: 'absHp', name: '绝对血量低', icon: '🩸' },
    { id: 'shield', name: '护盾值高', icon: '🛡️' }
  ];
  function isAutoTargetEnabled() {
    try { return localStorage.getItem(AUTO_TARGET_KEY) === '1'; } catch (e) { return false; }
  }
  function autoTargetMode() {
    try { var m = localStorage.getItem(AUTO_TARGET_MODE_KEY); return AUTO_TARGET_MODES.some(x => x.id === m) ? m : 'distance'; }
    catch (e) { return 'distance'; }
  }
  // 自动索敌候选评分：返回排序键（越小越优先）。排除自己/队友/死亡/迷雾，按射程过滤由调用方处理。
  function autoTargetScore(t, me, mode) {
    var dist = (t.position && me.position)
      ? Math.abs(t.position.x - me.position.x) + Math.abs(t.position.y - me.position.y) : 99;
    var hp = t.hp || 0, maxHp = t.maxHp || 1, shield = t.shield || 0;
    if (mode === 'relHp') return hp / maxHp;           // 相对血量低优先
    if (mode === 'absHp') return hp;                    // 绝对血量低优先
    if (mode === 'shield') return -(shield);            // 护盾高优先（取负）
    return dist;                                        // 默认距离最近
  }

  // ============ 全局状态 ============
  const State = {
    ws: null,
    playerId: null,
    playerName: '玩家',
    gems: 100,
    ownedCharacters: [],
    ownedSkins: [],
    equippedSkin: null,
    equippedSkinIcon: '🧙',
    equippedSkins: {}, // v32.67 每角色皮肤装备表 { charId: skinId }
    selectedMode: null,
    selectedMap: null,
    selectedCharacter: null,
    evolutionMode: '1v1', // v32.19 终极进化子模式：'1v1' | '2v2' | 'ffa'
    brawlMode: '1v1', // v33.79 无极限乱斗子模式：'1v1' | '2v2' | '5v5' | 'ffa4' | 'ffa8'
    brawlMapId: null, // v34.32 5v5 团战固定地图：'brawl_ocean_temple' | 'brawl_nether_lava' | 'brawl_fog_swamp'
    aiDifficulty: 'normal', // v32.26 AI 难度：'easy' | 'normal' | 'hard'
    isAIGame: false,
    _gameActive: false,  // 游戏中标记，控制加载动画显示
    
    // 游戏状态
    game: {
      board: null,
      players: [],
      myId: null,
      myHand: [],
      turn: 1,
      currentPlayerId: null,
      actionUsed: { move: false, attack: false, card: false, charge: false },
      log: []
    },
    
    // UI 状态
    actionMode: null, // 'move', 'attack', 'card'
    selectedCard: null,
    selectedCardUid: null,
    cardTargetMode: false,
    skillTargetId: null,
    pendingSkillTarget: null, // 待确认的技能目标 {type:'cell',x,y} 或 {type:'piece',targetId}
    zoomLevel: 1,
    cellSize: 50,
    panX: 0,
    panY: 0,

    // v32.96 自定义开局站位：deployPos=单人/PVP 站位；v32.98 deployTeamPos=PVE 全小队站位（按槽位索引）
    deployPos: null,
    deployTeamPos: [null, null, null, null],
    deploySelMember: 0,   // 部署面板当前编辑的小队成员槽位
    deployTeamCount: 1,   // 当前部署面板的成员数（PVE=小队人数，PVP=1）

    // 回合计时器
    turnTimeLeft: 30,
    _turnTimerInterval: null,
    _turnTimerStart: 0
  };

  // ============ v30.8 本地数据持久化（PC/联机模式的存档兜底） ============
  // 背景：联机模式下玩家数据存在主机端，此前客户端从不写localStorage——
  //       电脑端重启后 State.gems 回到默认100，set_user_data 会把主机存档覆盖掉
  // 方案：客户端同步写一份本地存档（键名与服务端 savePlayerData 完全一致），双向兜底
  function saveLocalPlayerData() {
    try {
      localStorage.setItem('mc_gems', String(State.gems));
      if (State.ownedCharacters && State.ownedCharacters.length > 0) {
        localStorage.setItem('mc_characters', JSON.stringify(State.ownedCharacters));
      }
      if (State.ownedSkins && State.ownedSkins.length > 0) {
        localStorage.setItem('mc_skins', JSON.stringify(State.ownedSkins));
      }
      if (State.equippedSkin) {
        localStorage.setItem('mc_equipped_skin', State.equippedSkin);
      }
      if (State.equippedSkins && Object.keys(State.equippedSkins).length > 0) {
        localStorage.setItem('mc_equipped_skins', JSON.stringify(State.equippedSkins));
      }
      if (State.playerName) {
        localStorage.setItem('mc_nickname', State.playerName);
      }
    } catch (e) { /* 存储不可用时静默（隐私模式等） */ }
  }

  // 启动时从本地存档恢复（联机前 State 即持有真实数据，welcome 到达后再校正）
  (function loadLocalPlayerData() {
    try {
      var g = parseInt(localStorage.getItem('mc_gems'), 10);
      if (!isNaN(g) && g >= 0) State.gems = g;
      var c = JSON.parse(localStorage.getItem('mc_characters') || 'null');
      if (Array.isArray(c) && c.length > 0) State.ownedCharacters = c;
      var s = JSON.parse(localStorage.getItem('mc_skins') || 'null');
      if (Array.isArray(s) && s.length > 0) State.ownedSkins = s;
      var es = localStorage.getItem('mc_equipped_skin');
      if (es) State.equippedSkin = es;
      var esm = JSON.parse(localStorage.getItem('mc_equipped_skins') || 'null');
      if (esm && typeof esm === 'object') State.equippedSkins = esm;
      var n = localStorage.getItem('mc_nickname');
      if (n) State.playerName = n;
    } catch (e) { /* ignore */ }
  })();

  // ============ 工具函数 ============
  function $(id) { return document.getElementById(id); }
  function $$(sel) { return document.querySelectorAll(sel); }

  // ============ v34.12 局内字幕：系统提示与玩家聊天统一半透明纯文字 ============
  function syncSubtitleBottom() {
    const box = $('battle-subtitle');
    if (!box) return;
    try {
      const dim = getChromeDims();
      if (dim && dim.bh > 0) {
        const _sb = (dim.bh + 6) + 'px';
        if (box.style.bottom !== _sb) box.style.bottom = _sb;
      }
    } catch (e) {}
  }
  function dropSubtitleLine(line) {
    if (!line) return;
    if (line._subTimer) { clearTimeout(line._subTimer); line._subTimer = null; }
    if (line.parentNode) line.parentNode.removeChild(line);
  }
  function clearBattleSubtitles() {
    const box = $('battle-subtitle');
    if (!box) return;
    while (box.firstChild) dropSubtitleLine(box.firstChild);
  }
  function pushBattleSubtitle(msg, kind, duration) {
    const text = String(msg == null ? '' : msg).trim();
    if (!text) return;
    const box = $('battle-subtitle');
    const screen = $('game-screen');
    if (!box || !screen || !screen.classList.contains('active')) return;
    syncSubtitleBottom();
    const line = document.createElement('div');
    const k = String(kind || 'system');
    line.className = 'battle-subtitle-line' + (k === 'system' ? '' : ' kind-' + k);
    line.textContent = text;
    box.appendChild(line);
    while (box.children.length > 4) dropSubtitleLine(box.firstChild);
    const life = duration || (k === 'chat' || k === 'chat-mine' ? 4200 : 3000);
    line._subTimer = setTimeout(function () {
      line.classList.add('fading');
      line._subTimer = setTimeout(function () { dropSubtitleLine(line); }, 360);
    }, Math.max(400, life - 360));
  }
  window.pushBattleSubtitle = pushBattleSubtitle;
  window.clearBattleSubtitles = clearBattleSubtitles;

  function showToast(msg, type = '', duration) {
    const toast = $('toast');
    toast.textContent = msg;
    toast.className = 'toast show ' + type;
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => toast.className = 'toast', duration || 2500);
    // v34.12 局内所有系统提示走半透明纯文字字幕层（#toast 文本保留供测试读取）
    if ($('game-screen') && $('game-screen').classList.contains('active')) {
      pushBattleSubtitle(msg, type || 'system', duration);
    }
  }
  window.showToast = showToast;

  function showScreen(id) {
    $$('.screen').forEach(s => s.classList.remove('active'));
    $(id).classList.add('active');
    AudioSystem.play('click');
    bgmForScreen(id);
    // v33.10 用户表现出进局意图（模式选择/选角/选关）立刻预热，抢在出战点击前完成
    if (id === 'playmode-select' || id === 'pve-home' || id === 'character-select' || id === 'gos-home') {
      try { if (window.BattlePreload) window.BattlePreload.warm('intent:' + id); } catch (e) {}
    }
    // v32.44/v32.52 横屏锁定：进入对局即申请横屏（含全屏兜底），离开对局恢复竖屏
    lockBattleLandscape(id === 'game-screen' || id === 'dead-overlay' || id === 'victory-screen');
  }

  // ============ v33.88 顶层模式导航：PVP / PVE 独立运营 ============
  window.showRootModeSelect = function () { showScreen('main-menu'); };
  window.showPvpMode = function () { showScreen('playmode-select'); };
  window.showPveMode = function () { showScreen('pve-home'); };

  // ============ v32.52 手机端开局自动切横屏 ============
  // 三重保障：
  //  ① Android 原生层 MainActivity 覆写 setRequestedOrientation（setLandscape / setPortrait）
  //  ② 浏览器/WebView 的 screen.orientation.lock('landscape')（需全屏才生效，失败静默）
  //  ③ 全屏请求兜底：部分 WebView 只在 fullscreen 下才允许锁定方向
  var _appliedOrient = null;
  var _fsRequested = false;   // 自己维护全屏标记：部分 WebView 的 fullscreenElement 不可靠
  function _bridge() {
    // v32.52 原生桥：Capacitor 会把 addJavascriptInterface 的对象包进 nativeBridge
    return window.AndroidBridge || (window.Capacitor && window.Capacitor.nativeBridge) || null;
  }
  function _nativeOrientation(on) {
    try {
      // ① Capacitor ScreenOrientation 插件（若后续安装）
      var C = window.Capacitor;
      var S = C && C.Plugins && C.Plugins.ScreenOrientation;
      if (S) {
        if (on) { if (S.lock) { var p = S.lock({ orientation: 'landscape' }); if (p && p.catch) p.catch(function () {}); } }
        else if (S.unlock) { var q = S.unlock(); if (q && q.catch) q.catch(function () {}); }
        return true;
      }
      // ② MainActivity 注入的 AndroidBridge（APK 实际走的路径）
      var B = _bridge();
      if (B && B.setBattleLandscape) { B.setBattleLandscape(on); return true; }
    } catch (e) {}
    return false;
  }
  function _domFullscreen(on) {
    try {
      if (on) {
        var el = document.documentElement;
        if (!_fsRequested && el.requestFullscreen) {
          _fsRequested = true;
          var p = el.requestFullscreen({ navigationUI: 'hide' });
          if (p && p.catch) p.catch(function () { _fsRequested = false; });
        }
      } else if (_fsRequested && document.exitFullscreen) {
        _fsRequested = false;
        var q = document.exitFullscreen();
        if (q && q.catch) q.catch(function () {});
      }
    } catch (e) { _fsRequested = false; }
  }
  function lockBattleLandscape(on) {
    on = !!on;
    if (_appliedOrient === on) return;   // 幂等：屏幕切换频繁时避免重复申请
    _appliedOrient = on;
    var nativeHandled = _nativeOrientation(on);
    // v33.47 竖屏也能玩：普通手机浏览器无法强制横屏，且其 screen.orientation.lock
    // 需要全屏才生效——弹全屏反而遮挡触摸、体验更差。无原生桥(APK)时不请求全屏/锁定，
    // 直接走竖屏自适应布局。APK 有 AndroidBridge/Capacitor 插件则照旧锁定横屏。
    if (nativeHandled) {
      try {
        if (on) {
          _domFullscreen(true);
          if (window.screen && screen.orientation && screen.orientation.lock) {
            var p = screen.orientation.lock('landscape');
            if (p && p.catch) p.catch(function () {});
          }
        } else if (window.screen && screen.orientation && screen.orientation.unlock) {
          // 离开对局：先解锁方向，再退出全屏（顺序反了部分机型会留在横屏）
          var q = screen.orientation.unlock();
          if (q && q.catch) q.catch(function () {});
          _domFullscreen(false);
        }
      } catch (e) {}
    }
  }
  window.__lockBattleLandscape = lockBattleLandscape;  // 测试/调试入口
  // 首次进入页面若已在对局中（刷新续战），补一次横屏申请
  setTimeout(function () {
    try {
      var gs = $('game-screen');
      if ((State._gameActive || State.game) && gs && gs.classList.contains('active')) lockBattleLandscape(true);
    } catch (e) {}
  }, 1200);

  // ============ v32.22 背景音乐（BGM）============
  // v33.60 曲库：李蝶原创曲目（含豆包《破晓向前》）可在设置中循环切换，选择后覆盖全部场景（含局内）。
  var BGM_TRACKS = [
    ['', '默认'],
    ['the_end', 'The End'],
    ['shenjiao', '神教'],
    ['fen', '焚'],
    ['blood_cross', '血色十字架'],
    ['dawn_forward', '破晓向前']
  ];
  var _bgmOverride = null;
  function bgmOverride() {
    if (_bgmOverride !== null) return _bgmOverride;
    try { _bgmOverride = localStorage.getItem('mc_bgm_override') || ''; } catch (e) { _bgmOverride = ''; }
    return _bgmOverride;
  }
  function bgmTrackLabel(name) {
    var hit = BGM_TRACKS.find(function (t) { return t[0] === (name || ''); });
    return hit ? hit[1] : '默认';
  }
  function updateBgmTrackLabel() {
    var el = $('settings-track-name');
    if (el) el.textContent = bgmTrackLabel(bgmOverride());
  }
  window.cycleBgmTrack = function () {
    AudioSystem.play('click');
    var cur = bgmOverride();
    var idx = BGM_TRACKS.findIndex(function (t) { return t[0] === cur; });
    var next = BGM_TRACKS[(idx + 1) % BGM_TRACKS.length];
    _bgmOverride = next[0];
    try { localStorage.setItem('mc_bgm_override', _bgmOverride); } catch (e) {}
    updateBgmTrackLabel();
    AudioSystem.playBgm(_bgmOverride || 'menu', { volume: 0.45 });
    showToast('🎵 背景音乐：' + next[1], 'info');
  };

  // 按屏幕切换：对局=热血战斗曲 / BOSS战=史诗曲 / 其余界面=菜单曲
  function bgmForScreen(id) {
    try {
      var ov = bgmOverride();
      if (ov && id !== 'loading-screen' && id !== 'splash-overlay' && id !== 'victory-screen') {
        AudioSystem.playBgm(ov, { volume: 0.45 });
        return;
      }
      if (id === 'game-screen') {
        const gm = State.game || {};
        // v33.46 场景化 BGM：BOSS→史诗 / PVE→星门战斗 / 排位→紧张 / 其余→热血
        if (gm.mode === 'boss' || gm.pveBossChallenge) AudioSystem.playBgm('boss');
        else if (gm.mode === 'pve') {
          const stageId = String(State._pveStageId || '');
          AudioSystem.playBgm(/^12-2/.test(stageId) ? 'dungeon' : (/^12-/.test(stageId) ? 'silver_city' : 'pve_battle'));
        } else if (State.pvpQueueType === 'ranked') AudioSystem.playBgm('ranked');
        else AudioSystem.playBgm('battle');
      } else if (id === 'loading-screen' || id === 'splash-overlay' || id === 'victory-screen') {
        // 加载/开屏/结算：保持当前音乐或留白，不打断胜负音效的戏剧感
      } else if (id === 'gos-home') {
        AudioSystem.playBgm('pve_hub');
      } else {
        AudioSystem.playBgm('menu');
      }
    } catch (e) {}
  }

  function updateMusicButtons() {
    let on = true;
    try { on = AudioSystem.isBgmEnabled(); } catch (e) {}
    ['music-toggle', 'music-toggle-game'].forEach(function(bid) {
      const el = document.getElementById(bid);
      if (!el) return;
      const target = el.querySelector('.btn-text') || el;
      target.textContent = on ? '🎵' : '🔇';
      if (on) el.classList.remove('music-off'); else el.classList.add('music-off');
      el.title = on ? '背景音乐：开（点击关闭）' : '背景音乐：关（点击开启）';
    });
    if (typeof syncBattleSettingsIcons === 'function') syncBattleSettingsIcons();
  }

  function initMusicPref() {
    let on = true;
    try { const v = localStorage.getItem('mc_music_enabled'); if (v === '0') on = false; } catch (e) {}
    try { if (!on && AudioSystem.isBgmEnabled()) AudioSystem.toggleBgm(); } catch (e) {}
    updateMusicButtons();
  }

  window.toggleMusic = function() {
    let on = true;
    try { on = AudioSystem.toggleBgm(); } catch (e) {}
    try { localStorage.setItem('mc_music_enabled', on ? '1' : '0'); } catch (e) {}
    updateMusicButtons();
    try { AudioSystem.play('click'); } catch (e) {}
    showToast(on ? '🎵 背景音乐已开启' : '🔇 背景音乐已关闭', on ? 'success' : 'info');
  };

  // ============ 开屏Logo贴图（点击跳过）============
  function dismissSplash() {
    var splash = $('splash-overlay');
    if (!splash || splash.classList.contains('force-hidden')) return;
    // 强制 0.5s 淡出后用 class 隐藏（不靠 animation 保证 100% 消失）
    splash.style.animation = 'none';
    splash.style.transition = 'opacity 0.4s ease-in';
    splash.style.opacity = '0';
    // 加载画面在 splash 期间是被覆盖的，需要在 splash 消失后再"复活"
    var loading = $('loading-screen');
    if (loading) {
      // v32.89：解除 splash 期间的动画冻结 class
      loading.classList.remove('splash-hidden');
      loading.style.transition = 'opacity 0.4s ease-in';
      loading.style.opacity = '';
      loading.style.visibility = '';
    }
    setTimeout(function() {
      if (splash) splash.classList.add('force-hidden');
    }, 450);
  }
  // 3.5秒后自动消失（CSS动画 2.5s+0.8s=3.3s，留点缓冲）
  setTimeout(dismissSplash, 3500);
  document.addEventListener('DOMContentLoaded', function() {
    var splash = $('splash-overlay');
    if (splash) {
      splash.addEventListener('click', dismissSplash);
    }
  });

  // splash 显示期间，把 loading 完全藏起来（避免 splash 视觉上"覆盖"了 loading）
  if (document.readyState === 'loading') {
    var _hideLoadingUntilSplash = function() {
      var splash = document.getElementById('splash-overlay');
      var loading = document.getElementById('loading-screen');
      if (splash && !splash.classList.contains('force-hidden')) {
        if (loading) {
          // v32.89：splash 覆盖期间用普通 class 冻结加载层动画（避免 :has() 全文档重算）
          loading.classList.add('splash-hidden');
          loading.style.opacity = '0';
          loading.style.visibility = 'hidden';
          loading.style.pointerEvents = 'none';
        }
      } else if (loading) {
        loading.classList.remove('splash-hidden');
        loading.style.opacity = '';
        loading.style.visibility = '';
        loading.style.pointerEvents = '';
      }
    };
    document.addEventListener('DOMContentLoaded', _hideLoadingUntilSplash);
    // 立即执行一次
    _hideLoadingUntilSplash();
  }

  function manhattanDist(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  // ============ v34.09 视野机制（纯显示层，全模式生效） ============
  // 正午 6 格 → 午夜 2 格，越接近午夜视野越小；观察者在迷雾中再 -1（最低 2 格）。
  // v34.26：山脉(mountain)与迷雾(fog)地形遮挡其后方 1 格视野；最小视野 2 格。
  // 视野外的其他玩家（队友 + 敌人）棋子与信息面板均不显示；自己始终可见。
  var VISION_RADIUS_BY_PHASE = {
    morning: 4, forenoon: 5, noon: 6, afternoon: 5,
    dusk: 4, ziye: 3, midnight: 2, dawn: 3
  };
  // v1.0.4 性能：渲染帧级视野缓存。renderBoard 内 begin/end 之间，观察点列表、逐格判定、
  // 逐格射线遮挡结果各只算一次（此前每帧 100+ 格 × 观察点重复 find/射线，是局内掉帧主因之一）。
  // 帧外直接调用（测试/单点查询）保持原逐次计算语义，不读缓存。
  var _visionFrame = null;
  function visionFrameBegin() {
    var prev = _visionFrame;
    _visionFrame = { obsList: null, cells: Object.create(null), players: Object.create(null), block: Object.create(null) };
    return prev;
  }
  function visionFrameEnd(prev) { _visionFrame = prev; }
  function visionRadiusForPhase(phaseId) {
    var r = VISION_RADIUS_BY_PHASE[phaseId];
    return (typeof r === 'number') ? r : 6; // 未知时段回退正午视野，避免误隐藏
  }
  // 计算"我"当前视野半径：基础半径按时间，我在迷雾中 -1，最低 2
  function myVisionRadius() {
    var g = State.game || {};
    var me = (g.players || []).find(function (p) { return p.id === g.myId; });
    return unitVisionRadius(me);
  }
  // v1.0.3 队友共享视野：单个观察者的视野半径（迷雾中 -1，最低 2）
  function unitVisionRadius(p) {
    var g = State.game || {};
    var dn = g.dayNight || {};
    var base = visionRadiusForPhase(dn.id);
    if (p && p.fogHidden) base = base - 1;
    return Math.max(2, base);
  }
  // v1.0.3 队友共享视野：观察点集合 = 自己 + 存活队友（同队模式：2v2/5v5/PVE/村庄/BOSS 等）。
  // 乱斗/1v1 无队友概念（feSameTeam 除自己外全 false），行为不变。
  function visionObservers() {
    if (_visionFrame && _visionFrame.obsList) return _visionFrame.obsList;
    var g = State.game || {};
    var me = (g.players || []).find(function (p) { return p.id === g.myId; });
    var obs = [];
    if (me && me.position && me.alive !== false) obs.push(me);
    (g.players || []).forEach(function (p) {
      if (!p || p.id === g.myId) return;
      if (!me || !feSameTeam(p, me)) return;
      if (p.isBoss || p.inHellDuel || p.isWildMonster) return; // BOSS/地狱单挑/野怪不算队友视野
      if (p.alive === false || !p.position || p.fogHidden) return;
      obs.push(p);
    });
    if (_visionFrame) _visionFrame.obsList = obs;
    return obs;
  }
  // v34.26 视线遮挡：山脉与迷雾地形会遮挡其后方 1 格视野（地形本身可见）。
  // 沿观察者→目标格中心画网格射线，若中途存在 mountain/fog，且目标距该遮挡格 ≤1 步，则不可见。
  function visionBlockerTerrain(cell) {
    return !!(cell && (cell.id === 'mountain' || cell.id === 'fog'));
  }
  function visionRayCells(ox, oy, tx, ty) {
    var cells = [];
    var x0 = ox + 0.5, y0 = oy + 0.5, x1 = tx + 0.5, y1 = ty + 0.5;
    var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    var err = dx - dy, cx = Math.floor(x0), cy = Math.floor(y0);
    var guard = 0;
    while (guard++ < 64) {
      cells.push({ x: cx, y: cy });
      if (cx === tx && cy === ty) break;
      var e2 = 2 * err;
      if (e2 > -dy) { err -= dy; cx += sx; }
      if (e2 < dx) { err += dx; cy += sy; }
    }
    return cells;
  }
  function isVisionBlockedByTerrain(x, y, fromPos) {
    var g = State.game || {};
    var board = g.board;
    // v1.0.4：指定观察点时不再做 players.find（此前每次射线都白找一遍 me）
    var origin = (fromPos && typeof fromPos.x === 'number') ? fromPos : null;
    if (!origin) {
      var me = (g.players || []).find(function (p) { return p.id === g.myId; });
      origin = me && me.position;
    }
    if (!origin || !board || !board.length) return false;
    var ox = Math.round(origin.x), oy = Math.round(origin.y);
    if (ox === x && oy === y) return false;
    var _vf = _visionFrame;
    var _bk = _vf ? (ox + ',' + oy + '>' + x + ',' + y) : null;
    if (_vf && _bk in _vf.block) return _vf.block[_bk];
    var path = visionRayCells(ox, oy, x, y);
    var hit = false;
    for (var i = 1; i < path.length - 1; i++) {
      var c = path[i];
      var row = board[c.y];
      if (!row || !visionBlockerTerrain(row[c.x])) continue;
      // 遮挡格后方 1 格内（含紧邻格）被挡住；更远的目标继续检查近端遮挡格
      if ((path.length - 1 - i) <= 1) { hit = true; break; }
    }
    if (_vf) _vf.block[_bk] = hit;
    return hit;
  }
  // v34.21 火/电磁属性攻击击中地图块点亮的额外视野（本局有效，新局清空）
  function isCellRevealed(x, y) {
    return !!(State.visionRevealed && State.visionRevealed[x + ',' + y]);
  }
  function revealVisionAround(x, y, r) {
    r = (typeof r === 'number' && r >= 0) ? r : 1;
    if (!State.visionRevealed) State.visionRevealed = {};
    var added = false;
    for (var dx = -r; dx <= r; dx++) {
      for (var dy = -r; dy <= r; dy++) {
        var k = (x + dx) + ',' + (y + dy);
        if (!State.visionRevealed[k]) { State.visionRevealed[k] = 1; added = true; }
      }
    }
    return added;
  }
  // 判断玩家 p 是否在我视野内（自己永远可见；数据不全时保守显示避免误隐藏）
  // v1.0.3 队友共享视野：任一存活队友能看到的单位/格子，我也视为可见
  function isPlayerInMyVision(p) {
    if (!p) return false;
    var g = State.game || {};
    if (p.id === g.myId) return true;
    if (!p.position) return true;
    // v1.0.4 性能：帧内按单位 id 缓存结果，同一帧内重复查询（棋子/面板/侧栏/特效）零重复计算
    var _vf = _visionFrame;
    var _pk = (_vf && p.id != null) ? ('p' + p.id) : null;
    if (_vf && _pk && _pk in _vf.players) return _vf.players[_pk];
    var obsList = visionObservers();
    if (!obsList.length) return true;
    var _vr = false;
    for (var i = 0; i < obsList.length; i++) {
      var o = obsList[i];
      if (manhattanDist(o.position, p.position) <= unitVisionRadius(o) &&
        !isVisionBlockedByTerrain(p.position.x, p.position.y, o.position)) { _vr = true; break; }
    }
    if (!_vr) _vr = isCellRevealed(p.position.x, p.position.y);
    if (_vf && _pk) _vf.players[_pk] = _vr;
    return _vr;
  }
  // v34.11 地块是否在视野内（视野外的地块变暗；数据不全时保守显示）
  // v1.0.3 队友共享视野：先查自己，未命中再遍历存活队友的观察点
  function isCellInMyVision(x, y) {
    var g = State.game || {};
    if (typeof x !== 'number' || typeof y !== 'number') return true;
    // v1.0.4 性能：帧内按格缓存（renderTerrainStates 每帧对全盘 64~140 格各查一次，只算一次）
    var _vf = _visionFrame;
    var _vk = _vf ? (x + ',' + y) : null;
    if (_vf && _vk in _vf.cells) return _vf.cells[_vk];
    var obsList = visionObservers();
    var _vr;
    if (!obsList.length) {
      _vr = true;
    } else {
      _vr = false;
      for (var i = 0; i < obsList.length; i++) {
        var o = obsList[i];
        if (manhattanDist(o.position, { x: x, y: y }) <= unitVisionRadius(o) &&
          !isVisionBlockedByTerrain(x, y, o.position)) { _vr = true; break; }
      }
      if (!_vr) _vr = isCellRevealed(x, y);
    }
    if (_vf) _vf.cells[_vk] = _vr;
    return _vr;
  }
  // v34.11 范围类技能可以攻击视野外目标（只要在技能攻击距离内）：
  // 地块类技能走 onCellClick(skill_target) 不受 vision-dark 限制；自动索敌按技能射程筛选，也不受视野限制。
  function canRangeSkillHitOutsideVision(skillId) {
    return !!skillId;
  }
  window.VISION_RADIUS_BY_PHASE = VISION_RADIUS_BY_PHASE;
  window.visionRadiusForPhase = visionRadiusForPhase;
  window.myVisionRadius = myVisionRadius;
  window.unitVisionRadius = unitVisionRadius;
  window.visionObservers = visionObservers;
  window.isCellRevealed = isCellRevealed;
  window.revealVisionAround = revealVisionAround;
  window.isPlayerInMyVision = isPlayerInMyVision;
  window.isCellInMyVision = isCellInMyVision;
  window.isVisionBlockedByTerrain = isVisionBlockedByTerrain;
  window.canRangeSkillHitOutsideVision = canRangeSkillHitOutsideVision;
  window.visionFrameBegin = visionFrameBegin;
  window.visionFrameEnd = visionFrameEnd;

  // ============ v34.15 视野外特效过滤与位置优化 ============
  // 所有特效（极简线条+粒子、DOM 光效、跳字、飞溅）统一走视野门禁：
  //   - 有坐标的特效：任一落点在我视野内才显示；跨视野线段裁掉视野外端点；
  //   - 找不到单位的保守放行（兼容临时特效/测试夹具）；
  //   - 屏幕坐标统一夹到棋盘容器内，避免缩放/平移时特效飞出棋盘。
  function fxPosInVision(pos) {
    if (!pos || typeof pos.x !== 'number' || typeof pos.y !== 'number' ||
        !isFinite(pos.x) || !isFinite(pos.y)) return false;
    // v34.16：仅对半格容差内（如 7.5）做取整夹取；明显越界坐标直接视为视野外
    var board = State.game && State.game.board;
    var maxX = (board && board[0] && board[0].length) ? board[0].length - 1 : null;
    var maxY = (board && board.length) ? board.length - 1 : null;
    if (maxX !== null && (pos.x < -0.5 || pos.x > maxX + 0.5 || pos.y < -0.5 || pos.y > maxY + 0.5)) return false;
    var x = maxX !== null ? Math.max(0, Math.min(maxX, Math.round(pos.x))) : Math.round(pos.x);
    var y = maxY !== null ? Math.max(0, Math.min(maxY, Math.round(pos.y))) : Math.round(pos.y);
    return isCellInMyVision(x, y);
  }
  function fxUnitPosition(id) {
    if (id == null) return null;
    var g = State.game || {};
    var u = (g.players || []).find(function (p) { return p && p.id === id; })
      || (g.summons || []).find(function (s) { return s && s.id === id; })
      || (g.buildings || []).find(function (b) { return b && b.id === id; });
    return u && u.position ? u.position : null;
  }
  function fxUnitInVision(id) {
    var pos = fxUnitPosition(id);
    return pos ? fxPosInVision(pos) : true;
  }
  function fxEventVisPoints(d) {
    if (!d) return [];
    var pts = [];
    if (d.from) pts.push(d.from);
    if (d.to) pts.push(d.to);
    if (typeof d.x === 'number' && typeof d.y === 'number') pts.push({ x: d.x, y: d.y });
    ['ownerId', 'targetId', 'playerId', 'attackerId', 'defenderId', 'sourceId'].forEach(function (k) {
      var pos = fxUnitPosition(d[k]);
      if (pos) pts.push(pos);
    });
    return pts;
  }
  function fxEventInVision(d) {
    if (!d) return false;
    if (!(State.game && State.game.myId)) return true; // 非战斗态保守放行
    var pts = fxEventVisPoints(d);
    if (!pts.length) return true;
    return pts.some(fxPosInVision);
  }
  // v34.16 修复「特效错误指向左上角」：此前把坐标硬夹进 [2, bc.clientWidth-2]，
  // 当棋子被视野隐藏(display:none)或棋盘平移/缩放后 rect 为 0 / 负值时，
  // 会被强行拉到 (2,2) 左上角。这里只做有限数值校验，不再改写有效坐标。
  function fxClampBoardPoint(p) {
    if (!p || typeof p.x !== 'number' || typeof p.y !== 'number' ||
        !isFinite(p.x) || !isFinite(p.y)) return null;
    return { x: p.x, y: p.y };
  }
  window.fxPosInVision = fxPosInVision;
  window.fxUnitInVision = fxUnitInVision;
  window.fxEventInVision = fxEventInVision;
  window.fxClampBoardPoint = fxClampBoardPoint;
  window.pieceCenterInLayer = pieceCenterInLayer;

  // ============ WebSocket 连接 ============
  State._reconnectAttempt = 0;
  State._reconnectTimer = null;
  State._connectTimer = null;
  State._msgQueue = [];

  function connectWS() {
    // 清除所有之前的定时器（防止双重重连）
    if (State._connectTimer) { clearTimeout(State._connectTimer); State._connectTimer = null; }
    if (State._reconnectTimer) { clearTimeout(State._reconnectTimer); State._reconnectTimer = null; }
    // 清除客户端心跳超时检测
    if (State._heartbeatTimer) { clearTimeout(State._heartbeatTimer); State._heartbeatTimer = null; }

    // 仅在主菜单时显示完整加载动画，游戏中重连只显示状态指示器
    if (!State._gameActive) {
      LoadingScreen.show();
    }

    // 支持 ?ws= 参数指定WebSocket服务器地址（用于前端和服务器分离部署）
    const wsParam = new URLSearchParams(location.search).get('ws');
    let wsUrl;
    var useLocalServer = false;

    if (State._remoteServer) {
      // v30.5: 联机对战模式——连接到电脑端本地服务器
      wsUrl = State._remoteServer.startsWith('ws') ? State._remoteServer : `ws://${State._remoteServer}`;
    } else if (wsParam) {
      wsUrl = wsParam.startsWith('ws') ? wsParam : `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${wsParam}`;
    } else if (typeof window.LocalGameServer !== 'undefined') {
      // v30.7: 页面经 http(s) 提供（手机扫码/浏览器直接打开主机地址）时，
      // 优先连接「提供本页面的那台主机」；失败自动回退离线模式（未在对局中时）
      if (!State._autoRemoteFailed && (location.protocol === 'http:' || location.protocol === 'https:')) {
        useLocalServer = false;
        State._autoRemote = true;
        wsUrl = (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host;
      } else {
        // 离线模式：使用本地服务器，无需外接服务器
        useLocalServer = true;
        wsUrl = null;
      }
    } else {
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl = `${protocol}//${location.host}`;
    }

    // 关闭旧WebSocket（防止引用泄露）
    if (State.ws) {
      try {
        State.ws.onopen = null;
        State.ws.onclose = null;
        State.ws.onerror = null;
        State.ws.onmessage = null;
        if (State.ws.readyState !== WebSocket.CLOSED) {
          State.ws.close();
        }
      } catch (e) { /* 忽略关闭旧连接时的错误 */ }
    }

    if (useLocalServer) {
      // 离线模式：使用本地服务器
      State.ws = window.LocalGameServer.createWebSocket();
      State._isLocalServer = true;
    } else {
      State.ws = new WebSocket(wsUrl);
      State._isLocalServer = false;
    }

    // 连接超时检测（5秒内必须连上）
    State._connectTimer = setTimeout(() => {
      if (State.ws && State.ws.readyState !== WebSocket.OPEN) {
        console.log('[WS] Connection timeout');
        // 只关闭连接，重连由 onclose 统一处理（避免双重重连）
        try { State.ws.close(); } catch (e) { /* ignore */ }
      }
    }, 5000);

    State.ws.onopen = () => {
      clearTimeout(State._connectTimer);
      State._reconnectAttempt = 0;
      console.log('[WS] Connected');
      
      // 完成加载动画
      LoadingScreen.complete();

      const indicator = $('ws-status');
      if (indicator) {
        indicator.textContent = State._isLocalServer ? '🎮 本地运行' : '🟢 已连接';
        indicator.className = 'ws-status connected';
      }

      // 发送缓存的消息
      if (State._msgQueue.length > 0) {
        console.log(`[WS] Sending ${State._msgQueue.length} queued messages`);
        const queue = State._msgQueue.splice(0);
        queue.forEach(item => {
          if (State.ws && State.ws.readyState === WebSocket.OPEN) {
            State.ws.send(JSON.stringify(item));
          }
        });
      }
      // v32.36: 联机模式——自动发送已保存的服务器口令（主机未设口令时会静默忽略）
      if (!State._isLocalServer && State.ws && State.ws.readyState === WebSocket.OPEN) {
        var _savedPwd = '';
        try { _savedPwd = localStorage.getItem('pkzs_client_password') || ''; } catch (e) {}
        if (_savedPwd) State.ws.send(JSON.stringify({ type: 'verify_password', data: { password: _savedPwd } }));
      }
      // v30.5: 联机模式——把本地玩家数据同步到主机（服务端set_user_data会更新并回发welcome）
      if (!State._isLocalServer && State.ws && State.ws.readyState === WebSocket.OPEN) {
        try {
          // 昵称优先取本地存储的真实昵称（State.playerName此时还是默认值）
          var _localNick = localStorage.getItem('mc_nickname') || '';
          // 角色列表：State为空数组时读localStorage兜底；仍为空则不发（服务端不采用空列表）
          var _chars = (State.ownedCharacters && State.ownedCharacters.length > 0)
            ? State.ownedCharacters
            : (function() { try { return JSON.parse(localStorage.getItem('mc_characters') || '[]'); } catch (e) { return []; } })();
          var _payload = { nickname: _localNick, gems: State.gems };
          if (_chars && _chars.length > 0) _payload.characters = _chars;
          State.ws.send(JSON.stringify({ type: 'set_user_data', data: _payload }));
        } catch (e) { /* ignore */ }
      }
      // 游戏中重连时尝试恢复状态
      if (State._gameActive && State.playerId && State.game && State.game.roomId) {
        console.log('[WS] Attempting to rejoin game...');
        State.ws.send(JSON.stringify({
          type: 'rejoin_game',
          data: { playerId: State.playerId, roomId: State.game.roomId }
        }));
      }
    };

    State.ws.onmessage = (event) => {
      // 收到任何消息都刷新客户端心跳超时计时器
      resetClientHeartbeat();

      // 仅处理文本消息
      if (typeof event.data !== 'string') return;

      // 处理心跳消息
      if (event.data === 'ping') {
        if (State.ws && State.ws.readyState === WebSocket.OPEN) {
          State.ws.send('pong');
        }
        return;
      }
      try {
        const msg = JSON.parse(event.data);
        handleMessage(msg);
      } catch (e) {
        console.error('[WS] Parse error:', e);
      }
    };

    State.ws.onclose = (event) => {
      clearTimeout(State._connectTimer);
      clearTimeout(State._heartbeatTimer);
      State._heartbeatTimer = null;
      console.log(`[WS] Disconnected (code:${event.code})`);
      // v30.7: 自动联机（扫码/直开地址）失败且未在对局中 → 回退离线模式
      if (State._autoRemote && !State._autoRemoteFailed && !State._gameActive) {
        State._autoRemoteFailed = true;
        showToast('无法连接主机，已切换离线模式', 'info');
      }
      // 对局中掉线：明确告知玩家正在重连（v30.6），避免看起来像卡死
      if (!State._isLocalServer && State._gameActive) {
        showToast('与主机断开连接，正在尝试重连...', 'error');
      }
      // 离线模式不需要重连UI
      if (!State._isLocalServer) {
        const indicator = $('ws-status');
        if (indicator) {
          indicator.textContent = '🔴 重连中...';
          indicator.className = 'ws-status disconnected';
        }
        scheduleReconnect();
      }
    };

    State.ws.onerror = (err) => {
      console.error('[WS] Error:', err);
      if (!State._isLocalServer) {
        const indicator = $('ws-status');
        if (indicator) {
          indicator.textContent = '🔴 连接错误';
          indicator.className = 'ws-status disconnected';
        }
      }
    };
  }

  // 客户端心跳超时检测：40秒内未收到任何服务端消息则认为断连
  function resetClientHeartbeat() {
    if (State._heartbeatTimer) clearTimeout(State._heartbeatTimer);
    State._heartbeatTimer = setTimeout(() => {
      console.log('[WS] Client heartbeat timeout, forcing reconnect');
      const indicator = $('ws-status');
      if (indicator) {
        indicator.textContent = '🟡 连接超时...';
        indicator.className = 'ws-status connecting';
      }
      if (State.ws) {
        try { State.ws.close(); } catch (e) { /* ignore */ }
      }
    }, 40000);
  }

  function scheduleReconnect() {
    // 离线模式不需要重连
    if (State._isLocalServer) {
      console.log('[WS] Local server mode, skipping reconnect');
      return;
    }
    if (State._reconnectTimer) clearTimeout(State._reconnectTimer);
    State._reconnectAttempt++;
    
    // 指数退避: 200ms → 300ms → 450ms → ... → 最大8秒
    // 超过10次后每8秒重试
    let delay;
    if (State._reconnectAttempt <= 10) {
      delay = Math.min(200 * Math.pow(1.5, State._reconnectAttempt), 8000);
    } else {
      delay = 8000;
    }
    
    console.log(`[WS] Reconnecting in ${Math.round(delay)}ms (attempt #${State._reconnectAttempt})`);
    
    const indicator = $('ws-status');
    if (indicator) {
      indicator.textContent = `🔴 重连(#${State._reconnectAttempt})...`;
      indicator.className = 'ws-status disconnected';
    }
    
    State._reconnectTimer = setTimeout(connectWS, delay);
  }

  function send(type, data) {
    if (window.__sentActions) window.__sentActions.push({ type: type, data: data }); // v34.25 测试钩子
    if (State.ws && State.ws.readyState === WebSocket.OPEN) {
      State.ws.send(JSON.stringify({ type, data }));
    } else {
      // 未连接时缓存消息，重连后发送（最多缓存50条）
      if (State._msgQueue.length < 50) {
        State._msgQueue.push({ type, data });
      } else {
        console.warn('[WS] Message queue full, dropping:', type);
        // 对关键操作给出提示
        if (type === 'end_turn' || type === 'game_action' || type === 'use_skill') {
          showToast('网络断开，操作无法发送', 'error');
        }
      }
    }
  }
  window.send = send; // v32.16：暴露给headless测试走真实消息路径

  // ============ 消息处理 ============
  function handleMessage(msg) {
    // v34.15 视野外特效不显示：极简模式与非极简回落都在入口先过滤视野外事件
    if (msg && msg.type === 'fx_event' && !fxEventInVision(msg.data)) return;
    // v34.23 角色 3D 特效：极简/非极简模式共用，按事件类型触发立体光环/光柱/晶体碎片
    if (msg && msg.type === 'fx_event' && window.Role3DFX) {
      var _d = msg.data || {};
      var _ev = String(_d.event || '');
      var _rid = _d.playerId || _d.ownerId || _d.targetId;
      if (_rid && fxUnitInVision(_rid) && /attack|hit|damage|slash|skill|cast|ult|burst|laser|beam|explosion|parry|strike|shoot|fire|ice|thunder|wither|blood|heal/i.test(_ev)
          && !/cooldown|draw|move|turn|exp|level|shield/i.test(_ev)) {
        var _type = 'classic';
        if (/fire|flame|burn|meteor|lieyan/.test(_ev)) _type = 'fire';
        else if (/ice|frost|snow|chill/.test(_ev)) _type = 'ice';
        else if (/thunder|lightning|bolt|zidian/.test(_ev)) _type = 'thunder';
        else if (/nature|heal|leaf|poison/.test(_ev)) _type = 'nature';
        else if (/wither|dark|void|black|dread/.test(_ev)) _type = 'wither';
        else if (/blood|chara|blade/.test(_ev)) _type = 'blood';
        else if (/gold|holy|light/.test(_ev)) _type = 'gold';
        var _kind = /ult|transcend|big/.test(_ev) ? 'ultimate'
          : (/cast|skill|parry|slash/.test(_ev) ? 'cast' : 'hit');
        try { window.Role3DFX[_kind](_rid, _d.element || _type); } catch (e) {}
      }
    }
    // v34.22 恐惧魔王【死亡弹反】专属演出：极简模式下也保留暗影爆环+双发黑色激光（池化 DOM，零新增定时器）
    if (msg && msg.type === 'fx_event' && playDreadParryFx(msg.data)) return;
    // v34.08 极简模式：fx_event 在 switch 之前统一走「线条+粒子」演出并 return，
    // 短路下方所有角色专属重 DOM 演出；case 'fx_event' 块完整保留供关闭模式时回落。
    if (msg && msg.type === 'fx_event' && isMinimalFxEnabled() && playMinimalFx(msg.data)) return;
    switch (msg.type) {
      case 'welcome':
        // 游戏中重连时不覆盖游戏状态
        if (!State._gameActive) {
          // v30.5: seq防乱序——旧welcome不覆盖新数据
          if (typeof msg.data.seq === 'number') {
            if (State._welcomeSeq && msg.data.seq < State._welcomeSeq) break;
            State._welcomeSeq = msg.data.seq;
          }
          State.playerId = msg.data.playerId;
          // v30.5: 统一从welcome同步数据——离线模式下服务器读的也是同一份localStorage，值一致；
          // 联机模式下服务端已通过set_user_data采用本机数据，回发的welcome即为最新值
          if (typeof msg.data.gems === 'number') State.gems = msg.data.gems;
          if (Array.isArray(msg.data.ownedCharacters)) State.ownedCharacters = msg.data.ownedCharacters;
          if (msg.data.ownedSkins) State.ownedSkins = msg.data.ownedSkins;
          if (msg.data.equippedSkin) {
            State.equippedSkin = msg.data.equippedSkin;
            State.equippedSkinIcon = getSkinIcon(msg.data.equippedSkin);
          }
          if (msg.data.equippedSkins && typeof msg.data.equippedSkins === 'object') {
            State.equippedSkins = msg.data.equippedSkins; // v32.67 每角色皮肤表
          }
          // v30.8: welcome数据落地本地存档（PC/联机模式存档兜底）
          saveLocalPlayerData();
        }
        updatePlayerInfo();
        // v33.71 登录后健康提示：恐怖元素警告（每个浏览器会话仅提示一次）
        showHealthWarningOnce();
        // v32.98 每日任务：登录进度（PVE/PVP 两条 login 任务在 ensureToday 中自动达成）
        try { if (window.DailyQuest) window.DailyQuest.ensureToday(); } catch (e) {}
        break;

      // v32.36: 服务器口令验证流程
      case 'auth_required':
        State._needPassword = true;
        showToast(msg.data && msg.data.message || '该主机已设置口令，请输入服务器口令', 'error');
        showJoinHostModal();
        break;

      case 'auth_failed':
        showToast('❌ ' + (msg.data && msg.data.message || '服务器口令错误') + '（' + (msg.data && msg.data.fails || 0) + '/5）', 'error');
        break;

      case 'name_set':
        State.playerName = msg.data.name;
        $('player-name-display').textContent = State.playerName;
        saveLocalPlayerData(); // v30.8
        break;

      case 'matchmaking_started':
        $('match-mode').textContent = modeName(State.selectedMode);
        showScreen('matching');
        break;

      case 'matchmaking_status':
        $('match-status').textContent = `等待中... (${msg.data.current}/${msg.data.required})`;
        // v32.7：立即开始按钮显示当前已匹配人数，避免误触导致按部分人数开局
        State.matchCurrent = msg.data.current;
        State.matchRequired = msg.data.required;
        var _fsBtn = $('btn-force-start');
        if (_fsBtn) { var _t = _fsBtn.querySelector('.btn-text'); if (_t) _t.textContent = '⚡ 立即开始（当前' + msg.data.current + '人+AI补齐）'; }
        break;

      case 'matchmaking_cancelled':
        hideGameLoading();
        showScreen('mode-select');
        break;

      case 'match_found':
        AudioSystem.play('matchFound');
        // v33.44 以服务端队列标记为准，避免跨端选择不一致
        if (msg.data && msg.data.queueType) State.pvpQueueType = msg.data.queueType;
        // S5修复：opponent-select弹窗可能未显示（村庄AI流程），加null守卫避免崩溃跳过加载画面
        var _oppSel = $('opponent-select');
        if (_oppSel) _oppSel.style.display = 'none';
        showGameLoading('正在加载战场...');
        break;

      case 'game_start':
        resetFxLog(); // v32.74 新对局清空战斗效果面板
        onGameStart(msg.data);
        break;

      case 'game_update':
        onGameUpdate(msg.data);
        break;

      // v32.84 李蝶二号分身：轻量演出事件（服务器走 broadcastFx，仅下发事件字段，不触发全量重渲染）
      case 'fx_event':
        playSansFx(msg.data);
        // v33.97 李蝶一号大招局内特效（动画播完、伤害结算时下发）
        playLidie1UltFx(msg.data);
        playLidie2Fx(msg.data);
        // v33.78 李蝶三号分身：脉冲震荡波 / 吸能 / 法球命中演出
        playLidie3Fx(msg.data);
        playCharaFx(msg.data);
        playBananaCatFx(msg.data);
        // v33.54 河豚乔 / 芥末：轻量演出（水域弹跳、浪涛、傀儡召唤/重砸）
        playPufferMustardFx(msg.data);
        // v33.45 史蒂夫大招：手机端震动强化打击感
        if (msg.data && msg.data.event === 'steve_ult_cast') vibrateDevice([45, 35, 110]);
        // v33.58【战神之刃】：蓝色横扫 + 金色击晕粒子
        playSteveWarGodFx(msg.data);
        // v33.61 蛇刃Him：形态爆发 / 蛇刃链 / 风暴刀片
        playSnakeHimFx(msg.data);
        // v33.82 溺尸王战神之刃变身 / 唤魔者不死图腾中央金字
        playDrownedWarGodFx(msg.data);
        playTotemAwakenFx(msg.data);
        // v33.85 战神之刃被溺尸王夺取（金色大字 + 史蒂夫大招退化提示）
        playBladeStolenFx(msg.data);
        // v33.83 SSR 喷嚏炮：蓄力旋涡 / 吸收护盾 / 方向性巨炮光束 + 命中爆发
        playSsrCannonFx(msg.data);
        // v34.10 NULL 黑暗君主：黑雾 / 湮灭层数 / 引爆 / 君临（极简模式下已被 playMinimalFx 短路）
        playNullFx(msg.data);
        // v34.11 恐惧魔王：红紫特效（凋灵法球 / 死亡之手 / 恐惧之眼 / 黑色穿透激光 / 地狱空间）
        playDreadFx(msg.data);
        // v34.18 时间行者：时空演出
        playTimeTravelerFx(msg.data);
        // v33.49 香蕉猫：陨石/斩击手机震动
        if (msg.data && msg.data.event === 'bc_meteor') vibrateDevice([30, 25, 60]);
        if (msg.data && msg.data.event === 'bc_star_burst') vibrateDevice([25, 20, 45]);
        break;

      case 'game_over':
        removeBossHpBar();
        onGameOver(msg.data);
        break;

      case 'player_dead':
        onPlayerDead(msg.data);
        break;

      // v32.83 PVE：接管队友成功
      case 'pve_takeover_done':
        onPveTakeoverDone(msg.data);
        break;

      case 'rejoin_success':
        // 重连成功，恢复游戏状态
        onGameStart(msg.data);
        showToast('已重新连接！', 'success');
        break;

      case 'rejoin_failed':
        hideGameLoading();
        showToast('无法恢复游戏，返回主菜单', 'error');
        returnToMenu();
        break;
        
      case 'room_closed':
        // v33.46：服务端已关房，前端只记录；不打断正在展示的结算面板
        break;

      case 'craft_result':
        if (msg.data.success) {
          showToast('✨ 合成成功！获得【' + (msg.data.name || '卡牌') + '】', 'success');
          AudioSystem.play('victory');
        } else {
          showToast(msg.data.message || '合成失败', 'error');
        }
        break;

      case 'error':
        hideGameLoading();
        showToast(msg.data.message, 'error');
        break;

      case 'shop_data':
        renderShop(msg.data);
        break;

      case 'purchase_success':
        AudioSystem.play('purchase');
        State.gems = msg.data.gems;
        if (msg.data.characterId && !State.ownedCharacters.includes(msg.data.characterId)) {
          State.ownedCharacters.push(msg.data.characterId);
        }
        showToast('购买成功!', 'success');
        updatePlayerInfo();
        saveLocalPlayerData(); // v30.8
        break;

      case 'redeem_success':
        AudioSystem.play('purchase');
        State.gems = msg.data.gems;
        if (msg.data.allCharacters && Array.isArray(msg.data.ownedCharacters)) {
          // v32.62 全角色兑换码：服务端直接下发完整角色库
          State.ownedCharacters = msg.data.ownedCharacters;
          showToast('兑换成功! ' + (msg.data.desc || '全角色已解锁'), 'success');
        } else if (msg.data.character) {
          if (!State.ownedCharacters) State.ownedCharacters = [];
          if (State.ownedCharacters.indexOf(msg.data.character) === -1) State.ownedCharacters.push(msg.data.character);
          showToast('兑换成功! 获得角色' + (msg.data.desc ? '：' + msg.data.desc : ''), 'success');
        } else {
          showToast('兑换成功! 获得 ' + msg.data.reward + ' 绿宝石', 'success');
        }
        updatePlayerInfo();
        saveLocalPlayerData(); // v30.8
        break;

      case 'redeem_error':
        showToast(msg.data.message, 'error');
        break;

      // v32.98 每日任务战令兑换：服务端发放角色/皮肤后回执
      case 'daily_redeem_success':
        (function () {
          var d = msg.data || {};
          if (Array.isArray(d.ownedCharacters)) State.ownedCharacters = d.ownedCharacters;
          if (Array.isArray(d.ownedSkins)) State.ownedSkins = d.ownedSkins;
          if (typeof d.gems === 'number') State.gems = d.gems;
          updatePlayerInfo();
          try { saveLocalPlayerData(); } catch (e) {}
          showToast('🎉 兑换成功：' + (d.name || d.id), 'success');
          AudioSystem.play('purchase');
          try { if (window.DailyQuestUI && window.DailyQuestUI.refresh) window.DailyQuestUI.refresh(); } catch (e) {}
        })();
        break;
      case 'daily_redeem_error':
        showToast((msg.data && msg.data.message) || '兑换失败', 'error');
        break;

      case 'character_selected':
        break;

      case 'skin_shop_data':
        renderSkinShop(msg.data);
        // v32.67 角色详情弹窗等待皮肤数据
        if (State._charInfoPending) {
          renderCharInfoModal(State._charInfoPending, msg.data.skins || []);
          State._charInfoPending = null;
        }
        break;

      case 'skin_purchase_success':
        AudioSystem.play('purchase');
        State.gems = msg.data.gems;
        // v33.45：购买成功必须用服务端回执刷新拥有表，否则本地旧存档会把新皮肤覆盖掉，
        // 表现为「死亡特效切换后又要重新购买」
        if (Array.isArray(msg.data.ownedSkins)) State.ownedSkins = msg.data.ownedSkins.slice();
        if (msg.data.equippedSkins && typeof msg.data.equippedSkins === 'object') State.equippedSkins = msg.data.equippedSkins;
        if (typeof msg.data.equippedSkin !== 'undefined') State.equippedSkin = msg.data.equippedSkin;
        showToast('皮肤购买成功!', 'success');
        updatePlayerInfo();
        saveLocalPlayerData(); // v30.8
        break;

      case 'skin_equipped':
        State.equippedSkin = msg.data.skinId;
        State.equippedSkinIcon = msg.data.skinIcon;
        // v32.67 每角色皮肤表同步（charId 皮肤写入映射，刷新角色详情/PVE 皮肤栏状态）
        if (msg.data.charId) {
          State.equippedSkins = State.equippedSkins || {};
          State.equippedSkins[msg.data.charId] = msg.data.skinId;
        }
        if (Array.isArray(msg.data.ownedSkins)) State.ownedSkins = msg.data.ownedSkins.slice();
        if (msg.data.equippedSkins && typeof msg.data.equippedSkins === 'object') State.equippedSkins = msg.data.equippedSkins;
        showToast(`已装备: ${msg.data.skinName}`, 'success');
        saveLocalPlayerData(); // v30.8
        break;

      case 'skin_unequipped':
        // v33.45 取消穿戴：以服务端装备表为准刷新，拥有权保持不变
        if (Array.isArray(msg.data.ownedSkins)) State.ownedSkins = msg.data.ownedSkins.slice();
        State.equippedSkins = (msg.data.equippedSkins && typeof msg.data.equippedSkins === 'object')
          ? msg.data.equippedSkins : {};
        State.equippedSkin = msg.data.equippedSkin || null;
        State.equippedSkinIcon = State.equippedSkin ? getSkinIcon(State.equippedSkin) : '🧙';
        showToast('已卸下皮肤', 'info');
        updatePlayerInfo();
        saveLocalPlayerData();
        break;

      case 'chat':
        // v31：聊天显示（作弊码变身由服务端处理后另行广播）
        // v32.51：进聊天面板持久显示；AI 挑衅用不用颜色的气泡 + Toast 提示
        appendChatMessage(msg.data);
        break;

      case 'dodge_prompt':
        showDodgePrompt(msg.data);
        break;

      // v33.17 Sans【MISS】受击闪避窗口
      case 'sans_miss_prompt':
        showSansMissPrompt(msg.data);
        break;
      case 'sans_miss_result':
        if (msg.data && msg.data.ok) hideSansMissPrompt(true);
        break;

      // v32.50 闪避按键反馈（服务端 dodge_request 结果）
      case 'dodge_result':
        if (msg.data && msg.data.ok) {
          if (msg.data.armed !== undefined) updateDodgeArmedUI(msg.data.armed);
          showToast('💨 ' + (msg.data.message || '闪避就绪'), 'success');
          AudioSystem.play('cardPlay');
        } else {
          showToast('💨 ' + ((msg.data && msg.data.message) || '无法闪避'), 'error');
          AudioSystem.play('error');
        }
        break;

      // 待闪避状态同步（自己的或队友的）
      case 'dodge_armed':
        if (msg.data && msg.data.playerId === State.playerId) {
          updateDodgeArmedUI(!!msg.data.armed);
        }
        break;
    }
  }

  // ============ 界面导航 ============
  window.showModeSelect = function() {
    try { AudioSystem.init(); } catch(e) {}
    try { AudioSystem.play('click'); } catch(e) {}
    const oppSelect = $('opponent-select');
    if (oppSelect) oppSelect.style.display = 'none';
    State.selectedCharacter = null;
    showScreen('mode-select');
  };

  // ============ v33.44 PVP 排位赛：段位 / 积分 / 排位-休闲分流 ============
  var RANK_KEY = 'mc_rank_v1';
  var RANK_STEP = 100;          // 每颗星 100 排位积分
  var RANK_WIN = 90;            // 胜利基础分
  var RANK_KILL = 20;           // 每击杀额外分
  var RANK_LOSE = -60;          // 失败扣分（失败不掉到 0 以下）
  var RANK_TIERS = [
    { name: '木板', stars: 3 }, { name: '原石', stars: 3 }, { name: '粗铜', stars: 3 },
    { name: '粗铁', stars: 4 }, { name: '黄金', stars: 4 }, { name: '青金石', stars: 4 },
    { name: '钻石', stars: 5 }, { name: '绿宝石', stars: 5 }, { name: '红石', stars: 5 },
    { name: '紫水晶', stars: 5 }, { name: '黑曜石', stars: 5 }, { name: '基岩', stars: Infinity }
  ];
  function rankInfo(points) {
    var p = Math.max(0, Math.floor(Number(points) || 0));
    var acc = 0;
    for (var i = 0; i < RANK_TIERS.length; i++) {
      var t = RANK_TIERS[i];
      var span = isFinite(t.stars) ? t.stars * RANK_STEP : Infinity;
      if (p >= acc + span) { acc += span; continue; }
      var star = Math.floor((p - acc) / RANK_STEP) + 1;
      return { tier: t.name, star: star, maxStars: t.stars, points: p,
               tierStart: acc, index: i, label: t.name + ' ' + star + '★' };
    }
    return { tier: '基岩', star: Math.floor(p / RANK_STEP) + 1, maxStars: Infinity,
             points: p, tierStart: acc, index: RANK_TIERS.length - 1, label: '基岩 ' + (Math.floor(p / RANK_STEP) + 1) + '★' };
  }
  function loadRank() {
    var d = { points: 0, wins: 0, losses: 0, rankedGames: 0, kills: 0 };
    try {
      var s = JSON.parse(localStorage.getItem(RANK_KEY) || 'null');
      if (s && typeof s === 'object') {
        ['points','wins','losses','rankedGames','kills'].forEach(function (k) {
          if (typeof s[k] === 'number' && !isNaN(s[k])) d[k] = s[k];
        });
      }
    } catch (e) {}
    return d;
  }
  function saveRank(d) { try { localStorage.setItem(RANK_KEY, JSON.stringify(d)); } catch (e) {} }
  function renderRankBadge() {
    var el = $('rank-badge');
    if (!el) return;
    var r = rankInfo(loadRank().points);
    el.textContent = '🏆 当前段位：' + r.label + '（' + r.points + ' 分）';
  }
  window.showPvpQueueSelect = function () {
    try { AudioSystem.play('click'); } catch (e) {}
    State.pvpQueueType = State.pvpQueueType || 'casual';
    renderRankBadge();
    showScreen('pvp-queue-select');
  };
  window.selectPvpQueue = function (type) {
    State.pvpQueueType = (type === 'ranked') ? 'ranked' : 'casual';
    try { AudioSystem.play('click'); } catch (e) {}
    showToast(State.pvpQueueType === 'ranked' ? '🏆 已进入排位赛匹配' : '🎮 已进入休闲模式匹配', 'info');
    window.showModeSelect();
  };
  function settleRank(isWin, kills) {
    var d = loadRank();
    var before = rankInfo(d.points);
    var delta = isWin ? (RANK_WIN + Math.max(0, kills || 0) * RANK_KILL) : RANK_LOSE;
    d.points = Math.max(0, d.points + delta);
    d.rankedGames += 1;
    if (isWin) d.wins += 1; else d.losses += 1;
    d.kills += Math.max(0, kills || 0);
    saveRank(d);
    renderRankBadge();
    var after = rankInfo(d.points);
    showToast('🏆 排位结算 ' + (delta >= 0 ? '+' : '') + delta + ' 分 · ' +
      before.label + (before.label === after.label ? '' : ' → ' + after.label) + '（' + d.points + ' 分）',
      isWin ? 'success' : 'info');
    return { delta: delta, before: before, after: after, data: d };
  }
  window.RANKED = {
    rankInfo: rankInfo, load: loadRank, settle: settleRank,
    constants: { step: RANK_STEP, win: RANK_WIN, kill: RANK_KILL, lose: RANK_LOSE, tiers: RANK_TIERS }
  };

  window.showShop = function() {
    AudioSystem.play('click');
    send('get_shop', {});
    showScreen('shop-screen');
  };

  // v33.88 皮肤界面按模式拆分：PVP 用原商店屏，PVE 用独立远征皮肤屏
  window.showSkinShop = function(mode) {
    AudioSystem.play('click');
    State.skinShopMode = mode === 'pve' ? 'pve' : 'pvp';
    send('get_skin_shop', {});
    showScreen(State.skinShopMode === 'pve' ? 'pve-skin-shop-screen' : 'skin-shop-screen');
  };

  window.showRules = function() {
    AudioSystem.play('click');
    showScreen('rules-screen');
  };

  // ============ 兑换码 ============
  window.showRedeemCode = function() {
    AudioSystem.play('click');
    $('redeem-input').value = '';
    $('redeem-overlay').style.display = 'flex';
    // v30.8: 电脑端(Electron)焦点加固——多次尝试聚焦，防偶发聚焦失败导致"输入不了"
    setTimeout(function() { try { $('redeem-input').focus({ preventScroll: true }); } catch (e) { $('redeem-input').focus(); } }, 50);
    setTimeout(function() { try { $('redeem-input').focus({ preventScroll: true }); } catch (e) {} }, 350);
  };

  // v30.8: 键盘输入兜底——兑换码弹窗打开期间，即使输入框未获得焦点
  // （Electron偶发焦点丢失/被其他元素抢占），也在捕获阶段把按键写入输入框
  (function initRedeemKeyboardFallback() {
    document.addEventListener('keydown', function(e) {
      var overlay = document.getElementById('redeem-overlay');
      if (!overlay || overlay.style.display === 'none') return;
      var input = document.getElementById('redeem-input');
      if (!input) return;
      if (document.activeElement === input) return; // 正常聚焦走原生输入
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        window.submitRedeemCode();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        input.value = input.value.slice(0, -1);
      } else if (e.key && e.key.length === 1) {
        e.preventDefault();
        input.value += e.key;
      }
    }, true);
  })();

  window.closeRedeemCode = function() {
    AudioSystem.play('click');
    $('redeem-overlay').style.display = 'none';
  };

  window.submitRedeemCode = function() {
    // v33.50：保留原始大小写（GOS是最强的工会 等码需大写匹配），服务端仍兼容小写旧码
    var code = $('redeem-input').value.trim();
    if (!code) {
      showToast('请输入兑换码', 'error');
      return;
    }
    AudioSystem.play('click');
    send('redeem_code', { code: code });
    $('redeem-overlay').style.display = 'none';
  };

  // 回车键提交
  document.addEventListener('DOMContentLoaded', function() {
    var input = $('redeem-input');
    if (input) {
      input.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          window.submitRedeemCode();
        }
      });
    }
  });

  // ============ 脱离卡死 ============
  window.unstuck = function() {
    if (!confirm('确定要脱离卡死吗？\n\n游戏将强制重新加载，回到初始加载画面，所有未保存的进度将丢失。')) {
      return;
    }
    AudioSystem.play('click');
    
    // 关闭WebSocket
    if (State.ws) {
      try {
        State.ws.onopen = null;
        State.ws.onclose = null;
        State.ws.onerror = null;
        State.ws.onmessage = null;
        State.ws.close();
      } catch(e) {}
    }
    
    // 显示简短提示
    showToast('正在重启游戏...', 'info');
    
    // 200ms 后强制整页刷新（从服务器重新加载，不用缓存）
    setTimeout(function() {
      window.location.reload(true);
    }, 200);
  };

  window.showScreen = showScreen;

  function modeName(mode) {
    if (mode === 'brawl') {
      return { '1v1': '无极限乱斗·1v1', '2v2': '无极限乱斗·2v2', '5v5': '无极限乱斗·5v5',
        'ffa4': '无极限乱斗·4人', 'ffa8': '无极限乱斗·8人' }[(State.game && State.game.brawlMode) || State.brawlMode || '1v1'] || '无极限乱斗';
    }
    return { '1v1': '1v1 对战', '2v2': '2v2 配合', '5v5': '5v5 团战', 'ffa': '4人乱斗', 'village': '保卫村庄', 'boss': '风暴猎人', 'end': '终末之诗', 'evolution': '终极进化', 'genesis': '创造进化', 'pve': 'GOS 远征' }[mode] || mode;
  }

  function updatePlayerInfo() {
    $('player-gems').textContent = State.gems;
    $('shop-gems-count').textContent = State.gems;
    $('skin-shop-gems-count').textContent = State.gems;
    $('player-name-display').textContent = State.playerName;
  }

  // ============ 模式选择 ============
  window.selectMode = function(mode, el) {
    AudioSystem.play('click');
    State.selectedMode = mode;
    State.selectedCharacter = null;
    State.selectedMap = null;
    State.villageSide = null;
    // 隐藏对手选择（之前可能显示过）
    const oppSelect = $('opponent-select');
    if (oppSelect) oppSelect.style.display = 'none';
    // 重置确认按钮
    const confirmBtn = $('confirm-character');
    if (confirmBtn) confirmBtn.disabled = true;
    // v2: 高亮选中的卡
    if (el) {
      const parent = el.parentElement;
      if (parent) {
        parent.querySelectorAll('.select-card').forEach(c => c.classList.remove('selected'));
        el.classList.add('selected');
      }
      // 短暂高亮后自动前进
      setTimeout(() => {
        // V25 保卫村庄：跳过地图选择，进入阵营选择
        if (mode === 'village') {
          showScreen('village-side-select');
        } else if (mode === 'evolution') {
          showScreen('evolution-mode-select'); // v32.19
        } else if (mode === 'brawl') {
          showScreen('brawl-mode-select'); // v33.79 古城固定地图，先选规模
        } else {
          showScreen('map-select');
        }
        if (el.parentElement) {
          el.parentElement.querySelectorAll('.select-card').forEach(c => c.classList.remove('selected'));
        }
      }, 220);
    } else {
      if (mode === 'village') {
        showScreen('village-side-select');
      } else if (mode === 'evolution') {
        showScreen('evolution-mode-select'); // v32.19
      } else if (mode === 'brawl') {
        showScreen('brawl-mode-select'); // v33.79
      } else {
        showScreen('map-select');
      }
    }
  };

  // ============ v33.79 无极限乱斗：对局规模选择（v34.32：5v5 进入三张固定地图选择） ============
  window.selectBrawlMode = function(m, el) {
    AudioSystem.play('click');
    State.brawlMode = m || '1v1';
    State.selectedMap = 'ancient_city';
    State.brawlMapId = State.brawlMode === '5v5' ? (State.brawlMapId || 'brawl_ocean_temple') : null;
    const advance = function () {
      if (State.brawlMode === '5v5') {
        showScreen('brawl-map-select');
      } else {
        renderCharacterSelect();
        showScreen('character-select');
      }
    };
    if (el) {
      const parent = el.parentElement;
      if (parent) parent.querySelectorAll('.select-card').forEach(c => c.classList.remove('selected'));
      el.classList.add('selected');
      setTimeout(() => {
        advance();
        if (parent) parent.querySelectorAll('.select-card').forEach(c => c.classList.remove('selected'));
      }, 220);
    } else {
      advance();
    }
  };

  // ============ v34.32 5v5 团战固定 10x10 三选一地图 ============
  window.selectBrawlMap = function(mapId, el) {
    AudioSystem.play('click');
    State.brawlMapId = mapId || 'brawl_ocean_temple';
    State.selectedMap = State.brawlMapId;
    if (el) {
      const parent = el.parentElement;
      if (parent) parent.querySelectorAll('.select-card').forEach(c => c.classList.remove('selected'));
      el.classList.add('selected');
      setTimeout(() => {
        renderCharacterSelect();
        showScreen('character-select');
        if (parent) parent.querySelectorAll('.select-card').forEach(c => c.classList.remove('selected'));
      }, 220);
    } else {
      renderCharacterSelect();
      showScreen('character-select');
    }
  };

  // ============ V25 保卫村庄：阵营选择 ============
  window.selectVillageSide = function(side, el) {
    AudioSystem.play('click');
    State.villageSide = side;
    State.selectedMap = 'village';
    if (el) {
      const parent = el.parentElement;
      if (parent) {
        parent.querySelectorAll('.select-card').forEach(c => c.classList.remove('selected'));
        el.classList.add('selected');
      }
      setTimeout(() => {
        renderCharacterSelect();
        showScreen('character-select');
        if (el.parentElement) {
          el.parentElement.querySelectorAll('.select-card').forEach(c => c.classList.remove('selected'));
        }
      }, 220);
    } else {
      renderCharacterSelect();
      showScreen('character-select');
    }
  };

  // ============ v32.19 终极进化：对局规模选择 ============
  window.selectEvolutionMode = function(m, el) {
    AudioSystem.play('click');
    State.evolutionMode = m || '1v1';
    if (el) {
      const parent = el.parentElement;
      if (parent) {
        parent.querySelectorAll('.select-card').forEach(c => c.classList.remove('selected'));
        el.classList.add('selected');
      }
      setTimeout(() => {
        showScreen('map-select');
        if (parent) parent.querySelectorAll('.select-card').forEach(c => c.classList.remove('selected'));
      }, 220);
    } else {
      showScreen('map-select');
    }
  };

  // ============ 地图选择 ============
  window.selectMap = function(mapId, el) {
    AudioSystem.play('click');
    State.selectedMap = mapId;
    // v2: 高亮选中的卡
    if (el) {
      const parent = el.parentElement;
      if (parent) {
        parent.querySelectorAll('.select-card').forEach(c => c.classList.remove('selected'));
        el.classList.add('selected');
      }
      setTimeout(() => {
        renderCharacterSelect();
        showScreen('character-select');
        if (el.parentElement) {
          el.parentElement.querySelectorAll('.select-card').forEach(c => c.classList.remove('selected'));
        }
      }, 220);
    } else {
      renderCharacterSelect();
      showScreen('character-select');
    }
  };

  // ============ v32.96/v32.98 自定义开局站位面板（仅下方2行可选，v32.98 支持小队全部成员） ============
  function deployTeamSource() {
    // PVE 小队成员来自 PVE 队伍编成；5v5 = 我 + 4 AI队友；其余 PVP 只有本人 1 名
    var names = ['我'];
    if (State._deployFor5v5 && State.selectedMode === '5v5') {
      try {
        var defs = window.CHARACTER_DEFINITIONS || {};
        (State.team5v5AITeam || []).forEach(function (cid) {
          names.push(defs[cid] ? defs[cid].name : cid);
        });
      } catch (e) {}
      while (names.length < 5) names.push('队友' + names.length);
      return names.slice(0, 5);
    }
    try {
      if (window.PVE && typeof window.PVE.teamChars === 'function') {
        var team = window.PVE.teamChars() || [];
        var filled = team.filter(Boolean);
        if (filled.length > 0) {
          names = filled.map(function (cid) {
            var d = window.PVE.charDef && window.PVE.charDef(cid);
            return d ? d.name : cid;
          });
        }
      }
    } catch (e) {}
    return names;
  }
  function updateDeployEntryLabel() {
    var el = $('deploy-entry-label');
    if (!el) return;
    var pos = State.deployPos;
    var n = (State.deployTeamPos || []).filter(Boolean).length;
    if (n > 1) el.textContent = n + ' 人已设';
    else el.textContent = pos ? ('(' + pos.x + ',' + pos.y + ')') : '默认';
  }
  window.openDeployPanel = function () {
    var modal = $('deploy-modal');
    var grid = $('deploy-grid');
    if (!modal || !grid) return;
    var names = deployTeamSource();
    State.deployTeamCount = Math.max(1, Math.min(5, names.length)); // v33.00 支持5人小队站位
    if (State.deploySelMember >= State.deployTeamCount) State.deploySelMember = 0;
    if (!Array.isArray(State.deployTeamPos)) State.deployTeamPos = [null, null, null, null, null];

    // v32.98 成员选择条：点击切换当前要布置的小队成员
    var bar = $('deploy-member-bar');
    if (bar) {
      bar.innerHTML = '';
      if (State.deployTeamCount > 1) {
        bar.style.display = 'flex';
        for (var m = 0; m < State.deployTeamCount; m++) {
          (function (idx) {
            var b = document.createElement('button');
            var occupied = State.deployTeamPos[idx];
            b.className = 'deploy-member-btn' + (idx === State.deploySelMember ? ' sel' : '');
            b.textContent = (idx + 1) + '.' + names[idx] + (occupied ? ' 🎯' : '');
            b.onclick = function () { State.deploySelMember = idx; window.openDeployPanel(); };
            bar.appendChild(b);
          })(m);
        }
      } else {
        bar.style.display = 'none';
      }
    }

    grid.innerHTML = '';
    // 8×8 网格：y 从 0(上) 到 7(下)，仅 y=6,7 可选
    for (var y = 0; y < 8; y++) {
      for (var x = 0; x < 8; x++) {
        var can = y >= 6;
        // 当前成员选中的格
        var cur = State.deployTeamPos[State.deploySelMember];
        var sel = cur && cur.x === x && cur.y === y;
        // 其他成员已占用的格（显示序号，避免重复布置）
        var other = -1;
        for (var k = 0; k < State.deployTeamCount; k++) {
          if (k === State.deploySelMember) continue;
          var op = State.deployTeamPos[k];
          if (op && op.x === x && op.y === y) { other = k; break; }
        }
        var cell = document.createElement('div');
        cell.className = 'deploy-cell' + (can ? ' can' : '') + (sel ? ' sel' : '') + (other >= 0 ? ' taken' : '');
        cell.textContent = sel ? '🎯' : (other >= 0 ? String(other + 1) : (can ? (y === 7 ? '▴' : '') : ''));
        if (can) {
          (function (cx, cy) {
            cell.onclick = function () { selectDeployCell(cx, cy); };
          })(x, y);
        }
        grid.appendChild(cell);
      }
    }
    var tip = $('deploy-tip');
    if (tip) tip.textContent = State.deployTeamCount > 1
      ? ('先选上方的小队成员，再点击棋盘下方 2 行为其指定初始位置（数字=其他成员已占位）')
      : '点击棋盘下方的 2 行选择你的初始位置（靠近己方）';
    modal.style.display = 'flex';
  };
  window.closeDeployPanel = function () {
    var modal = $('deploy-modal');
    if (modal) modal.style.display = 'none';
    // 同步 deployPos = 首位成员，保持旧链路（PVP / 单人）兼容
    State.deployPos = (State.deployTeamPos && State.deployTeamPos[0]) || null;
    updateDeployEntryLabel();
    // v33.00 5v5：从站位面板返回队伍配置弹窗
    if (State._deployFor5v5) {
      State._deployFor5v5 = false;
      try { show5v5TeamModal && show5v5TeamModal(); } catch (e) {}
    }
  };
  window.selectDeployCell = function (x, y) {
    if (!Array.isArray(State.deployTeamPos)) State.deployTeamPos = [null, null, null, null, null];
    // 若该格被其他成员占用，先清空对方，保证一人一格
    for (var k = 0; k < State.deployTeamPos.length; k++) {
      if (k === State.deploySelMember) continue;
      var op = State.deployTeamPos[k];
      if (op && op.x === x && op.y === y) State.deployTeamPos[k] = null;
    }
    State.deployTeamPos[State.deploySelMember] = { x: x, y: y };
    State.deployPos = State.deployTeamPos[0] || null;
    window.openDeployPanel(); // 重绘高亮
    showToast('队员' + (State.deploySelMember + 1) + ' 开局站位已设为 (' + x + ',' + y + ')', 'success');
  };
  window.resetDeployPos = function () {
    State.deployTeamPos = [null, null, null, null, null];
    State.deployPos = null;
    State.deploySelMember = 0;
    window.openDeployPanel();
    showToast('已恢复默认站位', 'info');
  };
  // 供 PVE 队伍页读取全队站位展示
  window.__getDeployTeamPos = function () { return State.deployTeamPos || []; };

  window.startGame = function(isAI) {
    AudioSystem.play('click');
    State.isAIGame = isAI;
    
    if (!State.selectedCharacter) {
      showToast('请先选择角色', 'error');
      return;
    }
    
    // 检查WebSocket连接
    if (!State.ws || State.ws.readyState !== WebSocket.OPEN) {
      showToast('网络未连接，请稍候重试...', 'error');
      return;
    }
    
    // 显示加载界面
    showGameLoading(isAI ? '正在召唤AI对手...' : '正在匹配对手...');
    
    // 重置前端游戏状态
    State._gameActive = false;
    stopTurnTimer();
    State.actionMode = null;
    State.selectedCard = null;
    State.selectedCardUid = null;
    State.skillTargetId = null;
    State.pendingSkillTarget = null;
    State.cardTargetMode = false;
    hideSkillConfirmBar();
    
    if (isAI) {
      send('create_ai_game', {
        // v32.3：终末之诗复用BOSS挑战链路——服务端模式为boss，bossType=dragon
        mode: State.selectedMode === 'end' ? 'boss' : State.selectedMode,
        bossType: State.selectedMode === 'end' ? 'dragon' : undefined,
        character: State.selectedCharacter,
        mapId: State.selectedMap || 'random',
        side: State.villageSide || 'attack',
        evolutionMode: State.selectedMode === 'evolution' ? (State.evolutionMode || '1v1') : undefined, // v32.19
        // v33.79 无极限乱斗子模式（v34.32：5v5 携带固定地图）
        brawlMode: State.selectedMode === 'brawl' ? (State.brawlMode || '1v1') : undefined,
        brawlMapId: State.selectedMode === 'brawl' && State.brawlMode === '5v5' ? (State.brawlMapId || 'brawl_ocean_temple') : undefined,
        // v31.2：BOSS挑战可自选3名AI队友角色；v32.7：村庄AI对战可自选2名AI队友；v33.00 5v5 自选4名AI队友
        aiCharacters: (State.selectedMode === 'boss' || State.selectedMode === 'end') ? (State.bossAITeam || []) : undefined,
        aiAllies: (State.selectedMode === 'village') ? (State.villageAITeam || [])
          : (State.selectedMode === '5v5' ? (State.team5v5AITeam || []) : undefined),
        // v32.26 AI 难度三档
        aiDifficulty: State.aiDifficulty || 'normal',
        // v33.50 排位打人机也可上分：把当前排位/休闲选择随人机房下发（AI 全属性 +50% 平衡）
        queueType: State.pvpQueueType === 'ranked' ? 'ranked' : 'casual',
        // v32.96 自定义开局站位（服务端校验后生效）
        spawnPos: State.deployPos || null,
        // v33.00 5v5 全队站位（5名队员逐个指定）
        teamSpawnPos: (State.selectedMode === '5v5' && State.deployTeamPos && State.deployTeamPos.some(Boolean))
          ? State.deployTeamPos.slice() : null
      });
    } else {
      send('matchmaking', {
        mode: State.selectedMode,
        bossType: State.selectedMode === 'end' ? 'dragon' : undefined,
        character: State.selectedCharacter,
        mapId: State.selectedMap || 'random',
        // v32.2：保卫村庄联机需带上所选阵营，供主机按攻/守分配队伍
        side: State.villageSide || 'attack',
        // v32.36：觉醒之战联机按子模式（1v1/2v2/ffa）分队列
        evolutionMode: State.selectedMode === 'evolution' ? (State.evolutionMode || '1v1') : undefined,
        // v33.79 无极限乱斗联机子队列（v34.32：5v5 按固定地图分队）
        brawlMode: State.selectedMode === 'brawl' ? (State.brawlMode || '1v1') : undefined,
        brawlMapId: State.selectedMode === 'brawl' && State.brawlMode === '5v5' ? (State.brawlMapId || 'brawl_ocean_temple') : undefined,
        // v32.96 自定义开局站位（服务端按 playerId 关联并校验）
        spawnPos: State.deployPos || null,
        // v33.44 排位/休闲分流（真人匹配；AI 对战由 create_ai_game 单独下发 queueType）
        queueType: State.pvpQueueType === 'ranked' ? 'ranked' : 'casual'
      });
    }
  };

  // ============ v32.57 GOS 群星璀璨：关卡战斗入口（复用 PVP 棋盘战斗） ============
  // cfg = { stageId, stageName, team:[{id,star}], enemies:[{kind}], difficulty, playerLevel }
  // ============ v34.26 金坷垃：多形态角色开局自选形态 ============
  var START_FORM_CHOICES = {
    lidie1: [
      { form: 'wudao',  name: '武道',   desc: '攻4/血50/甲2/距1 · 无畏冲锋/锋芒/武术格挡', icon: '🥋', default: true },
      { form: 'lieyan', name: '烈炎',   desc: '攻7/血69/甲4/距2 · 烈焰冲锋/火圈/极炎霸体', icon: '🔥' },
      { form: 'zidian', name: '紫电',   desc: '攻9/血40/甲2/距3 · 雷光突刺/凤穿花/雷影乱枪', icon: '⚡' }
    ],
    snake_him: [
      { form: 'black',     name: '黑刃',           desc: '攻8/血20/甲2/距1 · 疾斩/横扫', icon: '🗡️' },
      { form: 'liberated', name: '蛇刃-解放',      desc: '攻12/血40/甲3/距2 · 重斩/突进/束缚', icon: '🐍', default: true },
      { form: 'devoured',  name: '噬魂·蛇刃-解放', desc: '攻8/血60/甲4/距5 · 延伸/缠绕/钩索', icon: '🐉' },
      { form: 'yohun',     name: '曜魂',           desc: '攻7/血20/甲2/距2/移3 · 无技能', icon: '👁️' }
    ]
  };
  function eligibleStartFormMembers(cfg) {
    var out = [];
    (cfg && cfg.team || []).forEach(function (m, idx) {
      if (!m || !m.id || !START_FORM_CHOICES[m.id]) return;
      if ((m.accPassives || []).indexOf('acc_form_choice') < 0) return;
      out.push({ idx: idx, id: m.id, name: m.name || m.id, choices: START_FORM_CHOICES[m.id] });
    });
    return out;
  }
  function showStartFormModal(cfg) {
    var members = eligibleStartFormMembers(cfg);
    if (!members.length) return false;
    var old = document.getElementById('start-form-overlay');
    if (old) old.remove();
    var overlay = document.createElement('div');
    overlay.id = 'start-form-overlay';
    overlay.className = 'start-form-overlay';
    var html = '<div class="sf-panel"><div class="sf-title">🌾 金坷垃 · 开局形态选择</div>' +
      '<div class="sf-sub">佩戴【金坷垃】的多形态角色可在出战前选定初始形态</div>';
    members.forEach(function (m) {
      html += '<div class="sf-group"><div class="sf-char">' + m.name + '</div><div class="sf-choices">';
      m.choices.forEach(function (c) {
        html += '<button class="sf-choice' + (c.default ? ' selected' : '') + '" data-idx="' + m.idx + '" data-form="' + c.form + '">' +
          '<span class="sf-icon">' + c.icon + '</span><span class="sf-cname">' + c.name + '</span>' +
          '<span class="sf-desc">' + c.desc + '</span></button>';
      });
      html += '</div></div>';
    });
    html += '<div class="sf-actions"><button class="mc-btn sf-confirm" id="sf-confirm-btn">确认出战</button></div></div>';
    overlay.innerHTML = html;
    document.body.appendChild(overlay);
    overlay.querySelectorAll('.sf-choice').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var grp = btn.closest('.sf-group');
        grp.querySelectorAll('.sf-choice').forEach(function (b) { b.classList.remove('selected'); });
        btn.classList.add('selected');
      });
    });
    var confirmBtn = overlay.querySelector('#sf-confirm-btn');
    confirmBtn.addEventListener('click', function () {
      var forms = {};
      overlay.querySelectorAll('.sf-group').forEach(function (grp) {
        var sel = grp.querySelector('.sf-choice.selected');
        if (sel) forms[sel.dataset.idx] = sel.dataset.form;
      });
      overlay.remove();
      cfg.startForms = forms;
      window.startPveBattle(cfg);
    });
    return true;
  }
  window.START_FORM_CHOICES = START_FORM_CHOICES;
  window.startFormChoicesOf = eligibleStartFormMembers;
  window.showStartFormModal = showStartFormModal;

  // v32.78：difficulty + playerLevel 透传给本地服，由服务端换算困难模式怪物强化倍率
  window.startPveBattle = function (cfg) {
    cfg = cfg || {};
    if (!State.ws || State.ws.readyState !== WebSocket.OPEN) {
      showToast('尚未连接服务器，请稍候重试...', 'error');
      return;
    }
    if (!cfg.team || !cfg.team.length) { showToast('请先配置队伍', 'error'); return; }
    // v34.26：金坷垃开局形态选择（未确认过时先弹窗，确认后回填 cfg.startForms 再进入）
    if (!cfg.startForms && showStartFormModal(cfg)) return;

    State.isAIGame = true;
    State.selectedMode = 'pve';
    State.selectedCharacter = cfg.team[0].id;
    State._pveStageId = cfg.stageId || '';
    State._pveBattleActive = true;
    State._pveContract = cfg.contract || null;
    State._pveTaskBrief = cfg.taskBrief || null; // v33.79 每关任务说明（进战斗时弹出）
    // v32.59 测试/调试：每次出战的序号（房间 id 在本地服可能复用，用它判断"新战斗"更可靠）
    window.__pveBattleSeq = (window.__pveBattleSeq || 0) + 1;

    // 收起 GOS 界面（game-screen 由 game_start 接管）
    var gos = document.getElementById('gos-home');
    if (gos) gos.classList.remove('active');
    var pveModal = document.getElementById('pve-modal');
    if (pveModal) pveModal.classList.remove('active');

    showGameLoading('正在进入关卡...');
    send('create_ai_game', {
      mode: 'pve',
      character: cfg.team[0].id,
      // v32.96 关卡主题地图（服务端据此生成对应地形）
      mapId: cfg.mapId || 'random',
      // v33.11 PVE 地图尺寸/形状（关卡配置；未配置则服务端默认 8x8）
      boardW: cfg.boardW, boardH: cfg.boardH, boardShape: cfg.boardShape,
      aiDifficulty: 'normal',
      // v32.96 自定义开局站位（PVE 玩家本人，服务端校验后生效）
      spawnPos: State.deployPos || null,
      // v32.98 PVE 全小队自定义站位（按槽位索引，服务端逐位校验）
      teamSpawnPos: (State.deployTeamPos && State.deployTeamPos.some(Boolean)) ? State.deployTeamPos.slice() : null,
      pve: {
        stageId: cfg.stageId || '',
        stageName: cfg.stageName || '',
        // v33.76 PVE BOSS 挑战入口
        bossChallenge: cfg.bossChallenge || null,
        team: cfg.team,
        enemies: cfg.enemies || [],
        difficulty: cfg.difficulty || 'normal',
        playerLevel: cfg.playerLevel || 1,
        // v32.88 队友托管偏好（false = 队友回合由玩家亲自操作）
        autoAlly: cfg.autoAlly !== false,
        // v33.53 危机合约配置（null = 普通剧情关卡）
        contract: cfg.contract || null,
        // v33.67 避水咒：剧情永久解锁后，格灵岛五关在水中可普攻
        waterCharm: !!cfg.waterCharm,
        // v33.67 格灵岛五关专属机制配置
        fleet: cfg.fleet || null,
        // v33.70 第十三章 · 格灵岛反攻八关专属地形机制配置
        island: cfg.island || null,
        isIsland: !!cfg.isIsland,
        // v34.26 金坷垃：开局自选形态（按小队槽位索引）
        startForms: cfg.startForms || null
      }
    });
  };

  // ============ 游戏加载界面 ============
  function showGameLoading(text) {
    // v33.10 提前预热引擎/资源，加载动画复用分段经验条
    try { if (window.BattlePreload) window.BattlePreload.warm('battle'); } catch (e) {}
    try { if (window.BattleLoading) { window.BattleLoading.show(text); return; } } catch (e) {}
    var overlay = $('game-loading-overlay');
    if (!overlay) return;
    overlay.style.display = 'flex';
    var textEl = $('game-loading-text');
    if (textEl && text) textEl.textContent = text;
  }

  function hideGameLoading() {
    try { if (window.BattleLoading) { window.BattleLoading.hide(); return; } } catch (e) {}
    var overlay = $('game-loading-overlay');
    if (!overlay) return;
    overlay.style.display = 'none';
  }

  // ============ 角色选择 ============
  // v32.36 职业配色：职业标签按职业着色（战士红/法师紫/射手绿/刺客蓝/坦克橙/辅助金）
  var CLASS_COLORS = [
    ['战士', '#e05a4a'], ['法师', '#a86ae0'], ['射手', '#6ac86a'], ['刺客', '#4aa8e0'],
    ['坦克', '#c88a3a'], ['辅助', '#e8b830'], ['BOSS', '#c03030']
  ];
  // v34.12 职业标志贴图（刺客/法师/射手/战士/坦克/辅助）
  var CLASS_EMBLEMS = [
    ['刺客', 'images/class_assassin.png'],
    ['法师', 'images/class_mage.png'],
    ['射手', 'images/class_archer.png'],
    ['战士', 'images/class_warrior.png'],
    ['坦克', 'images/class_tank.png'],
    ['辅助', 'images/class_support.png']
  ];
  function classEmblemOf(className) {
    var cls = String(className || '');
    for (var i = 0; i < CLASS_EMBLEMS.length; i++) {
      if (cls.indexOf(CLASS_EMBLEMS[i][0]) !== -1) return CLASS_EMBLEMS[i][1];
    }
    return '';
  }
  function classBadgeHtml(className, extraClass) {
    var cls = String(className || '');
    if (!cls) return '';
    var img = classEmblemOf(cls);
    return '<span class="char-class-tag' + (extraClass ? ' ' + extraClass : '') + '" style="' + classTagStyle(cls) + '">' +
      (img ? '<img class="class-emblem" src="' + img + '" alt="">' : '') +
      cls + '</span>';
  }
  window.classEmblemOf = classEmblemOf;
  function classTagStyle(className) {
    var cls = String(className || '');
    for (var i = 0; i < CLASS_COLORS.length; i++) {
      if (cls.indexOf(CLASS_COLORS[i][0]) !== -1) {
        var c = CLASS_COLORS[i][1];
        return 'color:' + c + ';border-color:' + c + ';background:' + c + '22;';
      }
    }
    return '';
  }
  // v32.36 棋子职业配色：按 characterId 查服务端角色定义的 class 字段取职业色
  function classColorOf(characterId) {
    var defs = (typeof window !== 'undefined' && window.CHARACTER_DEFINITIONS) || null;
    var cls = (defs && defs[characterId] && defs[characterId].class) || '';
    for (var i = 0; i < CLASS_COLORS.length; i++) {
      if (cls.indexOf(CLASS_COLORS[i][0]) !== -1) return CLASS_COLORS[i][1];
    }
    return '';
  }
  // ============ v34.12 选人分页：每页 16 个角色 ============
  var CHAR_SELECT_PAGE_SIZE = 16;
  var _charSelectPage = 1;
  function charSelectAllMode() {
    try { return localStorage.getItem('mc_char_select_all') === '1'; } catch (e) { return false; }
  }
  window.changeCharacterPage = function(delta) {
    _charSelectPage = Math.max(1, _charSelectPage + (delta || 0));
    renderCharacterSelect();
  };
  window.setCharacterPage = function(page) {
    _charSelectPage = Math.max(1, Number(page) || 1);
    renderCharacterSelect();
  };
  window.gotoCharacterPageOf = function(charId) {
    var defs = window.CHARACTER_DEFINITIONS || {};
    var ids = Object.keys(defs).filter(function (id) { return defs[id] && defs[id].rarity !== 'boss'; });
    var idx = ids.indexOf(charId);
    if (idx < 0) return false;
    _charSelectPage = Math.floor(idx / CHAR_SELECT_PAGE_SIZE) + 1;
    renderCharacterSelect();
    return true;
  };

  function renderCharacterSelect() {
    const grid = $('character-grid');
    if (!grid) { console.error('character-grid not found'); return; }
    grid.innerHTML = '';
    // v32.26：恢复 AI 难度选择 UI
    try { restoreDifficultyUI(); } catch (e) {}
    
    // 确保ownedCharacters有值（防止WebSocket未连接时为空）
    const owned = (State.ownedCharacters && State.ownedCharacters.length > 0)
      ? State.ownedCharacters
      : ['steve'];
    
    // 角色定义（v30.6 架构：优先从服务端 CHARACTER_DEFINITIONS 单一数据源派生，
    // 数值/技能/贴图自动同步，新增角色无需再改前端；local-server.js 未加载时用硬编码兜底）
    let characters = null;
    const defs = (typeof window !== 'undefined' && window.CHARACTER_DEFINITIONS) || null;
    if (defs) {
      characters = Object.keys(defs).map(id => {
        const d = defs[id];
        if (d.rarity === 'boss') return null; // BOSS角色（凋灵风暴）不进入普通选人列表
        const desc = (d.abilities || []).map(a => a.name).join('/') +
          (d.ultimate ? '/' + d.ultimate.name : '') +
          (d.passive ? `（被动：${d.passive}）` : '');
        return {
          id: d.id, name: d.name, rarity: d.rarity, icon: d.icon,
          hp: d.hp, atk: d.attack, range: d.attackRange,
          desc, className: d.class, image: d.image
        };
      }).filter(Boolean);
    }
    if (!characters || characters.length === 0) {
      characters = [
      { id: 'steve', name: '史蒂夫', rarity: 'common', icon: '⚔️', hp: 45, atk: 3, range: 3, desc: '多技能战士', className: '战士', image: 'images/steve.png' },
      { id: 'golem_golden', name: '金契傀儡', rarity: 'rare', icon: '🗿', hp: 75, atk: 3, range: 1, desc: '坦克型·多技能', className: '坦克', image: 'images/golem.jpg' },
      { id: 'alex', name: '艾利克斯', rarity: 'rare', icon: '🏹', hp: 38, atk: 3, range: 4, desc: '远程射手·三叉戟/散射/盾击/烟花火箭', className: '射手', image: 'images/alex.jpg' },
      { id: 'evoker', name: '唤魔者', rarity: 'epic', icon: '🔮', hp: 32, atk: 3, range: 3, desc: '法师·尖牙/恼鬼/强化/不死图腾', className: '法师', image: 'images/evoker.jpg' },
      { id: 'piglin_priest', name: '猪灵祭司', rarity: 'rare', icon: '🐗', hp: 40, atk: 2, range: 3, desc: '辅助·光灵箭/光环/闪现/光辉岁月', className: '辅助', image: 'images/piglin_priest.jpg' },
      { id: 'blood_abyss', name: 'BloodAbyss', rarity: 'epic', icon: '🩸', hp: 39, atk: 5, range: 2, desc: '刺客·弹反/血袭/魔眼/血袭突刺', className: '刺客', image: 'images/blood_abyss.jpg' },
      { id: 'a_camp', name: 'A营', rarity: 'legendary', icon: '🗡️', hp: 40, atk: 4, range: 1, desc: '战士·破防/横扫/剑锋/心流', className: '战士', image: 'images/a_camp.jpg' },
      { id: 'wither', name: '凋灵', rarity: 'epic', icon: '💀', hp: 50, atk: 3, range: 3, desc: '法师·凋灵之首/冲撞/凋灵之力/凋灵风暴', className: '法师', image: 'images/wither.jpg' },
      { id: 'entity303', name: '实体303', rarity: 'legendary', icon: '🌐', hp: 50, atk: 3, range: 1, desc: '传说限定·战士/刺客双形态：镰刀⇄太刀，血蚀共生被动', className: '战士/刺客', image: 'images/entity303_form1.jpg' }
      ];
    }
    
    // v34.12 每页 16 个角色（测试环境可通过 mc_char_select_all=1 展开全部）
    const allMode = charSelectAllMode();
    const totalPages = Math.max(1, Math.ceil(characters.length / CHAR_SELECT_PAGE_SIZE));
    if (_charSelectPage > totalPages) _charSelectPage = totalPages;
    const startIdx = (_charSelectPage - 1) * CHAR_SELECT_PAGE_SIZE;
    const visibleChars = allMode ? characters : characters.slice(startIdx, startIdx + CHAR_SELECT_PAGE_SIZE);
    const pager = $('character-pager');
    if (pager) {
      pager.style.display = (!allMode && totalPages > 1) ? 'flex' : 'none';
      const info = $('char-page-info');
      if (info) info.textContent = '第 ' + _charSelectPage + ' / ' + totalPages + ' 页（共 ' + characters.length + ' 个角色）';
      const prevBtn = $('char-page-prev');
      const nextBtn = $('char-page-next');
      if (prevBtn) { prevBtn.disabled = _charSelectPage <= 1; prevBtn.style.opacity = _charSelectPage <= 1 ? '0.45' : '1'; }
      if (nextBtn) { nextBtn.disabled = _charSelectPage >= totalPages; nextBtn.style.opacity = _charSelectPage >= totalPages ? '0.45' : '1'; }
    }

    visibleChars.forEach(char => {
      const isOwned = owned.includes(char.id);
      const card = document.createElement('div');
      card.className = 'character-card' + (isOwned ? '' : ' locked');
      if (char.id === State.selectedCharacter) card.classList.add('selected');
      card.dataset.charId = char.id;
      
      // 如果有贴图，显示贴图（S5统一.piece-img类渲染）；否则显示emoji
      const avatarHTML = char.image
        ? `<div class="character-avatar piece-img" style="background-image:url('${char.image}')"></div>`
        : `<div class="character-avatar">${char.icon}</div>`;
      
      const classBadge = classBadgeHtml(char.className);
      
      card.innerHTML = `
        ${avatarHTML}
        <div class="character-name">${char.name}</div>
        <div class="rarity-badge rarity-${char.rarity}">${rarityName(char.rarity)}</div>
        ${classBadge}
        <div class="character-stats">HP:${char.hp} ATK:${char.atk} 距离:${char.range}</div>
        <div class="character-desc">${char.desc}</div>
        ${isOwned ? '' : '<div class="lock-overlay">🔒</div>'}
      `;
      
      if (isOwned) {
        card.addEventListener('click', function() {
          try {
            AudioSystem.play('click');
          } catch(e) {}
          $$('.character-card').forEach(c => c.classList.remove('selected'));
          card.classList.add('selected');
          State.selectedCharacter = char.id;
          const confirmBtn = $('confirm-character');
          if (confirmBtn) confirmBtn.disabled = false;
          // 隐藏对手选择（之前可能显示过），等确认后再显示
          const oppSelect = $('opponent-select');
          if (oppSelect) oppSelect.style.display = 'none';
        });
      }
      
      grid.appendChild(card);
    });
  }

  function rarityName(r) {
    return { common: '普通', rare: '稀有', epic: '史诗', legendary: '传说', mythic: '神话', boss: 'BOSS' }[r] || r;
  }

  // ============ v32.26 AI 难度选择 ============
  window.selectDifficulty = function(diff, el) {
    try { AudioSystem.play('click'); } catch(e) {}
    State.aiDifficulty = diff;
    try { localStorage.setItem('mc_ai_difficulty', diff); } catch(e) {}
    const row = $('ai-difficulty-row');
    if (row) {
      row.querySelectorAll('.difficulty-btn').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-diff') === diff);
      });
    }
  };

  // v32.26 进入角色选择时恢复上次选择的难度
  function restoreDifficultyUI() {
    var saved = 'normal';
    try { saved = localStorage.getItem('mc_ai_difficulty') || 'normal'; } catch(e) {}
    if (['easy', 'normal', 'hard'].indexOf(saved) === -1) saved = 'normal';
    State.aiDifficulty = saved;
    var row = $('ai-difficulty-row');
    if (row) {
      row.querySelectorAll('.difficulty-btn').forEach(function(b) {
        b.classList.toggle('active', b.getAttribute('data-diff') === saved);
      });
    }
  }

  window.confirmCharacter = function() {
    AudioSystem.play('click');

    if (!State.selectedCharacter) {
      showToast('请先选择一个角色', 'error');
      return;
    }

    // v31.2 BOSS挑战-风暴猎人 / v32.3 终末之诗：选完角色后选择「真人联机」或「AI队友」
    if (State.selectedMode === 'boss' || State.selectedMode === 'end') {
      showBossModeChoiceModal();
      return;
    }
    // v33.00 5v5 团战：选完角色后配置 4 名 AI 队友 + _self 站位
    if (State.selectedMode === '5v5') {
      show5v5TeamModal();
      return;
    }

    // v2: 显示对手选择弹窗
    showOpponentModal();
  };

  // ============ v32.2/v32.3：BOSS挑战——真人联机 / AI队友 二选一（风暴猎人/终末之诗共用） ============
  function showBossModeChoiceModal() {
    const isEnd = State.selectedMode === 'end';
    const existing = $('boss-mode-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'boss-mode-modal';
    modal.className = 'modal-overlay-v2';
    modal.innerHTML = `
      <div class="modal-box-v2" onclick="event.stopPropagation()">
        <div class="modal-title-v2">${isEnd ? '🐉 终末之诗' : '🌪️ 风暴猎人'}</div>
        <div class="modal-desc-v2">${isEnd
          ? '执行之龙降临终末——集结小队挑战它！<br>可与真人在线组队，或带上AI队友出征'
          : '凋灵风暴降临——集结猎人小队讨伐它！<br>可与真人猎人在线组队，或带上AI队友出征'}</div>
        <button class="primary-btn" id="boss-mode-online" style="width:100%;margin-bottom:8px;">
          🌐 真人对战（匹配其他玩家）
        </button>
        <button class="primary-btn" id="boss-mode-ai" style="width:100%;background:linear-gradient(180deg,#4a7ad0 0%,#2a4a90 100%);border-top-color:#6a9ae8;border-left-color:#6a9ae8;border-bottom-color:#1a2a4a;border-right-color:#1a2a4a;">
          🤖 AI队友（自选3名）
        </button>
        <button class="secondary-btn" id="boss-mode-cancel" style="width:100%;margin-top:8px;">取消</button>
      </div>
    `;
    modal.addEventListener('click', () => modal.remove());
    document.body.appendChild(modal);

    // 注意：按钮事件必须用 JS 绑定——内联 onclick 作用域在 window，
    // 而 showBossTeamModal 是 IIFE 内部函数，内联调用会 ReferenceError
    const onlineBtn = $('boss-mode-online');
    if (onlineBtn) onlineBtn.onclick = (e) => { e.stopPropagation(); modal.remove(); startGame(false); };
    const aiBtn = $('boss-mode-ai');
    if (aiBtn) aiBtn.onclick = (e) => { e.stopPropagation(); modal.remove(); showBossTeamModal(); };
    const cancelBtn = $('boss-mode-cancel');
    if (cancelBtn) cancelBtn.onclick = (e) => { e.stopPropagation(); modal.remove(); };
  }

  // ============ v31.2：风暴猎人——自选AI队友 ============
  function showBossTeamModal() {
    const existing = $('boss-team-modal');
    if (existing) existing.remove();

    const defs = (typeof window !== 'undefined' && window.CHARACTER_DEFINITIONS) || {};
    const candidates = Object.keys(defs).filter(id => defs[id].rarity !== 'boss' && id !== State.selectedCharacter);
    State.bossAITeam = (State.bossAITeam || []).filter(id => candidates.includes(id)).slice(0, 3);

    const modal = document.createElement('div');
    modal.id = 'boss-team-modal';
    modal.className = 'modal-overlay-v2';
    modal.innerHTML = `
      <div class="modal-box-v2" style="max-height:88vh;overflow-y:auto;" onclick="event.stopPropagation()">
        <div class="modal-title-v2">🌪️ 组建猎人小队</div>
        <div class="modal-desc-v2">凋灵风暴即将降临——挑选 <b style="color:#c77dff;">3</b> 名AI队友与你并肩作战<br>
          <span id="boss-team-count" style="color:#c77dff;">已选 0/3</span></div>
        <div id="boss-team-grid" class="boss-team-grid"></div>
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button class="secondary-btn" style="flex:1;" id="boss-team-random">🎲 随机</button>
          <button class="primary-btn" style="flex:1.4;" id="boss-team-start">开始挑战</button>
        </div>
        <button class="secondary-btn" style="width:100%;margin-top:8px;" onclick="document.getElementById('boss-team-modal').remove();">取消</button>
      </div>
    `;
    modal.addEventListener('click', () => modal.remove());
    document.body.appendChild(modal);

    function renderTeamGrid() {
      const grid = $('boss-team-grid');
      if (!grid) return;
      grid.innerHTML = '';
      candidates.forEach(id => {
        const d = defs[id];
        const picked = State.bossAITeam.includes(id);
        const card = document.createElement('div');
        card.className = 'boss-team-card' + (picked ? ' picked' : '');
        card.innerHTML = `
          ${d.image ? `<div class="boss-team-avatar piece-img" style="background-image:url('${d.image}')"></div>`
                    : `<div class="boss-team-avatar">${d.icon || '❓'}</div>`}
          <div class="boss-team-name">${d.name}</div>
          ${picked ? '<div class="boss-team-check">✓</div>' : ''}
        `;
        card.onclick = (e) => {
          e.stopPropagation();
          const idx = State.bossAITeam.indexOf(id);
          if (idx >= 0) {
            State.bossAITeam.splice(idx, 1);
          } else if (State.bossAITeam.length >= 3) {
            showToast('最多只能选择3名队友', 'error');
            return;
          } else {
            State.bossAITeam.push(id);
          }
          try { AudioSystem.play('click'); } catch (err) {}
          renderTeamGrid();
        };
        grid.appendChild(card);
      });
      const cnt = $('boss-team-count');
      if (cnt) cnt.textContent = `已选 ${State.bossAITeam.length}/3`;
    }
    renderTeamGrid();

    const randBtn = $('boss-team-random');
    if (randBtn) {
      randBtn.onclick = (e) => {
        e.stopPropagation();
        const pool = candidates.slice();
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
        }
        State.bossAITeam = pool.slice(0, 3);
        try { AudioSystem.play('click'); } catch (err) {}
        renderTeamGrid();
      };
    }

    const startBtn = $('boss-team-start');
    if (startBtn) {
      startBtn.onclick = (e) => {
        e.stopPropagation();
        if ((State.bossAITeam || []).length !== 3) {
          showToast('请选择3名队友（当前 ' + State.bossAITeam.length + '/3）', 'error');
          return;
        }
        modal.remove();
        startGame(true);
      };
    }
  }

  // ============ v33.00：5v5 团战——自选4名AI队友 + 全队站位 ============
  function show5v5TeamModal() {
    const existing = $('team5v5-modal');
    if (existing) existing.remove();

    const defs = (typeof window !== 'undefined' && window.CHARACTER_DEFINITIONS) || {};
    const candidates = Object.keys(defs).filter(id => defs[id].rarity !== 'boss' && id !== State.selectedCharacter);
    State.team5v5AITeam = (State.team5v5AITeam || []).filter(id => candidates.includes(id)).slice(0, 4);
    // 站位数组初始化为5槽
    if (!Array.isArray(State.deployTeamPos) || State.deployTeamPos.length < 5) {
      State.deployTeamPos = [null, null, null, null, null];
    }

    const modal = document.createElement('div');
    modal.id = 'team5v5-modal';
    modal.className = 'modal-overlay-v2';
    modal.innerHTML = `
      <div class="modal-box-v2" style="max-height:88vh;overflow-y:auto;" onclick="event.stopPropagation()">
        <div class="modal-title-v2">⚔️ 5v5 团战</div>
        <div class="modal-desc-v2">组建你的 5 人小队——挑选 <b style="color:#5fd0ff;">4</b> 名AI队友与你并肩作战<br>
          <span id="team5v5-count" style="color:#5fd0ff;">已选 0/4</span> · 可自选全队开局站位</div>
        <div id="team5v5-grid" class="boss-team-grid"></div>
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button class="secondary-btn" style="flex:1;" id="team5v5-random">🎲 随机队友</button>
          <button class="secondary-btn" style="flex:1;" id="team5v5-deploy">⚙️ 设置站位</button>
        </div>
        <button class="primary-btn" style="width:100%;margin-top:8px;" id="team5v5-start">⚔️ 开始团战</button>
        <button class="secondary-btn" style="width:100%;margin-top:8px;" onclick="document.getElementById('team5v5-modal').remove();">取消</button>
      </div>
    `;
    modal.addEventListener('click', () => modal.remove());
    document.body.appendChild(modal);

    function renderTeamGrid() {
      const grid = $('team5v5-grid');
      if (!grid) return;
      grid.innerHTML = '';
      candidates.forEach(id => {
        const d = defs[id];
        const picked = State.team5v5AITeam.includes(id);
        const card = document.createElement('div');
        card.className = 'boss-team-card' + (picked ? ' picked' : '');
        card.innerHTML = `
          ${d.image ? `<div class="boss-team-avatar piece-img" style="background-image:url('${d.image}')"></div>`
                    : `<div class="boss-team-avatar">${d.icon || '❓'}</div>`}
          <div class="boss-team-name">${d.name}</div>
          ${picked ? '<div class="boss-team-check">✓</div>' : ''}
        `;
        card.onclick = (e) => {
          e.stopPropagation();
          const idx = State.team5v5AITeam.indexOf(id);
          if (idx >= 0) State.team5v5AITeam.splice(idx, 1);
          else if (State.team5v5AITeam.length >= 4) { showToast('最多只能选择4名队友', 'error'); return; }
          else State.team5v5AITeam.push(id);
          try { AudioSystem.play('click'); } catch (err) {}
          renderTeamGrid();
        };
        grid.appendChild(card);
      });
      const cnt = $('team5v5-count');
      if (cnt) cnt.textContent = `已选 ${State.team5v5AITeam.length}/4`;
    }
    renderTeamGrid();

    const randBtn = $('team5v5-random');
    if (randBtn) randBtn.onclick = (e) => {
      e.stopPropagation();
      const pool = candidates.slice();
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
      State.team5v5AITeam = pool.slice(0, 4);
      try { AudioSystem.play('click'); } catch (err) {}
      renderTeamGrid();
    };
    const deployBtn = $('team5v5-deploy');
    if (deployBtn) deployBtn.onclick = (e) => {
      e.stopPropagation();
      // 标记 5v5 站位来源，打开全队部署面板（5人）
      State._deployFor5v5 = true;
      modal.style.display = 'none';
      try { window.openDeployPanel && window.openDeployPanel(); } catch (err) {}
    };
    const startBtn = $('team5v5-start');
    if (startBtn) startBtn.onclick = (e) => {
      e.stopPropagation();
      if ((State.team5v5AITeam || []).length !== 4) {
        showToast('请选择4名队友（当前 ' + State.team5v5AITeam.length + '/4）', 'error');
        return;
      }
      modal.remove();
      startGame(true);
    };
  }

  // ============ v32.7：保卫村庄——AI对战自选2名AI队友 ============
  window.startVillageAITeam = function() {
    AudioSystem.play('click');
    showVillageTeamModal();
  };

  function showVillageTeamModal() {
    const existing = $('village-team-modal');
    if (existing) existing.remove();

    const defs = (typeof window !== 'undefined' && window.CHARACTER_DEFINITIONS) || {};
    const candidates = Object.keys(defs).filter(id => defs[id].rarity !== 'boss' && id !== State.selectedCharacter);
    State.villageAITeam = (State.villageAITeam || []).filter(id => candidates.includes(id)).slice(0, 2);

    const sideName = State.villageSide === 'defend' ? '防守方（守护村庄）' : '进攻方（攻破哨塔）';
    const modal = document.createElement('div');
    modal.id = 'village-team-modal';
    modal.className = 'modal-overlay-v2';
    modal.innerHTML = `
      <div class="modal-box-v2" style="max-height:88vh;overflow-y:auto;" onclick="event.stopPropagation()">
        <div class="modal-title-v2">🏘️ 组建队伍</div>
        <div class="modal-desc-v2">你是${sideName}——挑选 <b style="color:#7dc87d;">2</b> 名AI队友与你并肩作战<br>
          <span id="village-team-count" style="color:#7dc87d;">已选 0/2</span></div>
        <div id="village-team-grid" class="boss-team-grid"></div>
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button class="secondary-btn" style="flex:1;" id="village-team-random">🎲 随机</button>
          <button class="primary-btn" style="flex:1.4;" id="village-team-start">开始战斗</button>
        </div>
        <button class="secondary-btn" style="width:100%;margin-top:8px;" onclick="document.getElementById('village-team-modal').remove();">取消</button>
      </div>
    `;
    modal.addEventListener('click', () => modal.remove());
    document.body.appendChild(modal);

    function renderTeamGrid() {
      const grid = $('village-team-grid');
      if (!grid) return;
      grid.innerHTML = '';
      candidates.forEach(id => {
        const d = defs[id];
        const picked = State.villageAITeam.includes(id);
        const card = document.createElement('div');
        card.className = 'boss-team-card' + (picked ? ' picked' : '');
        card.innerHTML = `
          ${d.image ? `<div class="boss-team-avatar piece-img" style="background-image:url('${d.image}')"></div>`
                    : `<div class="boss-team-avatar">${d.icon || '❓'}</div>`}
          <div class="boss-team-name">${d.name}</div>
          ${picked ? '<div class="boss-team-check">✓</div>' : ''}
        `;
        card.onclick = (e) => {
          e.stopPropagation();
          const idx = State.villageAITeam.indexOf(id);
          if (idx >= 0) {
            State.villageAITeam.splice(idx, 1);
          } else if (State.villageAITeam.length >= 2) {
            showToast('最多只能选择2名队友', 'error');
            return;
          } else {
            State.villageAITeam.push(id);
          }
          try { AudioSystem.play('click'); } catch (err) {}
          renderTeamGrid();
        };
        grid.appendChild(card);
      });
      const cnt = $('village-team-count');
      if (cnt) cnt.textContent = `已选 ${State.villageAITeam.length}/2`;
    }
    renderTeamGrid();

    const randBtn = $('village-team-random');
    if (randBtn) {
      randBtn.onclick = (e) => {
        e.stopPropagation();
        const pool = candidates.slice();
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
        }
        State.villageAITeam = pool.slice(0, 2);
        try { AudioSystem.play('click'); } catch (err) {}
        renderTeamGrid();
      };
    }

    const startBtn = $('village-team-start');
    if (startBtn) {
      startBtn.onclick = (e) => {
        e.stopPropagation();
        if ((State.villageAITeam || []).length !== 2) {
          showToast('请选择2名队友（当前 ' + State.villageAITeam.length + '/2）', 'error');
          return;
        }
        modal.remove();
        startGame(true);
      };
    }
  }

  // v2: 对手选择弹窗
  function showOpponentModal() {
    // 移除已存在的弹窗
    const existing = $('opponent-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'opponent-modal';
    modal.className = 'modal-overlay-v2';
    // v32.2：村庄模式已支持真人联机匹配（主机按攻/守分配阵营）
    const isVillage = State.selectedMode === 'village';
    const aiBtnOnclick = isVillage ? 'startVillageAITeam();document.getElementById(\'opponent-modal\').remove();' : 'startGame(true);document.getElementById(\'opponent-modal\').remove();';
    modal.innerHTML = `
      <div class="modal-box-v2" onclick="event.stopPropagation()">
        <div class="modal-title-v2">选择对手</div>
        <div class="modal-desc-v2">选择对战模式开始游戏</div>
        <button class="primary-btn" style="width:100%;margin-bottom:8px;" onclick="startGame(false);document.getElementById('opponent-modal').remove();">
          🤝 真人对战
        </button>
        <button class="primary-btn" style="width:100%;background:linear-gradient(180deg,#4a7ad0 0%,#2a4a90 100%);border-top-color:#6a9ae8;border-left-color:#6a9ae8;border-bottom-color:#1a2a4a;border-right-color:#1a2a4a;" onclick="${aiBtnOnclick}">
          🤖 ${isVillage ? 'AI 对战（可自选队友）' : 'AI 对战'}
        </button>
        <button class="secondary-btn" style="width:100%;margin-top:8px;" onclick="document.getElementById('opponent-modal').remove();">取消</button>
      </div>
    `;
    modal.addEventListener('click', () => modal.remove());
    document.body.appendChild(modal);
  }

  // v30.5: 联机对战——连接电脑端本地服务器
  window.showJoinHostModal = function() {
    const existing = $('join-host-modal');
    if (existing) existing.remove();
    const savedIp = localStorage.getItem('mc_host_ip') || '';
    const modal = document.createElement('div');
    modal.id = 'join-host-modal';
    modal.className = 'modal-overlay-v2';
    var savedCloud = '';
    try { savedCloud = localStorage.getItem('mc_cloud_server') || ''; } catch (e) {}
    modal.innerHTML = `
      <div class="modal-box-v2" onclick="event.stopPropagation()">
        <div class="modal-title-v2">🌐 联机对战</div>
        <div class="modal-desc-v2">云端联机：anywhere 联网即战 · 局域网：同一Wi-Fi连电脑主机</div>
        <div style="background:linear-gradient(180deg,#1d3a5c 0%,#16283f 100%);border:2px solid #4a90d9;border-radius:10px;padding:10px;margin-bottom:12px;">
          <div style="color:#cfeeff;font-weight:900;font-size:15px;margin-bottom:6px;">☁️ 云端联机（推荐）</div>
          <div style="color:#9ab;font-size:12px;margin-bottom:8px;">连上公网服务器，和任何联网玩家对战，无需同一Wi-Fi</div>
          <input id="cloud-server-input" type="text" placeholder="云端地址，如 poxzs-s7-executor.onrender.com"
            value="${savedCloud.replace(/"/g, '&quot;')}"
            style="width:100%;box-sizing:border-box;padding:9px;margin-bottom:8px;font-size:14px;background:#0e1c2e;color:#fff;border:2px solid #4a90d9;border-radius:6px;" />
          <button class="primary-btn" style="width:100%;margin-bottom:6px;" onclick="connectToCloud()">🚀 连接云端服务器</button>
        </div>
        <div style="color:#789;font-size:12px;font-weight:700;margin:4px 0 6px;">— 或连接局域网主机 —</div>
        <input id="host-ip-input" type="text" placeholder="例如 192.168.30.201:3456"
          value="${savedIp}"
          style="width:100%;box-sizing:border-box;padding:10px;margin:6px 0 6px;font-size:15px;background:#1a1a2e;color:#fff;border:2px solid #4a7ad0;border-radius:6px;" />
        <input id="host-pwd-input" type="password" placeholder="服务器口令（主机未设置可留空）"
          value="${(localStorage.getItem('pkzs_client_password') || '').replace(/"/g, '&quot;')}"
          style="width:100%;box-sizing:border-box;padding:10px;margin:0 0 6px;font-size:15px;background:#1a1a2e;color:#fff;border:2px solid #4a7ad0;border-radius:6px;" />
        <button class="secondary-btn" style="width:100%;margin-bottom:6px;background:linear-gradient(180deg,#3a6a4a 0%,#2a4a34 100%);border-top-color:#5a9a7a;border-left-color:#5a9a7a;border-bottom-color:#1a2a1a;border-right-color:#1a2a1a;" onclick="scanLanHosts()">🔍 自动搜索主机</button>
        <div id="host-scan-result"></div>
        <button class="primary-btn" style="width:100%;margin:6px 0 8px;" onclick="connectToHost()">🔗 连接主机</button>
        ${State._remoteServer ? `<button class="secondary-btn" style="width:100%;margin-bottom:8px;" onclick="var m=document.getElementById('join-host-modal'); if(m)m.remove(); disconnectHost(); showToast('已切回离线模式', 'success');">📱 返回离线模式</button>` : ''}
        <button class="secondary-btn" style="width:100%;" onclick="document.getElementById('join-host-modal').remove();">取消</button>
      </div>
    `;
    modal.addEventListener('click', () => modal.remove());
    document.body.appendChild(modal);
    // v30.7: 打开弹窗自动开始搜索局域网主机
    scanLanHosts();
  };

  // v30.7: 自动搜索局域网内的游戏主机
  // 原理：WebRTC 探测本机局域网IP → 扫描同网段 1~254 的 3456 端口 /api/host-info
  //       取不到本机IP时兜底扫描常见网段（192.168.0/1/2/31、10.0.0）
  window.scanLanHosts = async function() {
    const box = $('host-scan-result');
    if (!box || window._scanningHosts) return;
    window._scanningHosts = true;
    box.innerHTML = '<div style="color:#9ab;font-size:13px;padding:4px 0 2px;">🔍 正在搜索局域网内的主机...</div>';

    // 1) WebRTC 探测本机局域网IP（只用于确定扫描网段，不外发任何数据）
    let localIp = null;
    try {
      localIp = await new Promise((resolve) => {
        let done = false;
        let pc = null;
        const finish = (v) => {
          if (done) return;
          done = true;
          try { if (pc) pc.close(); } catch (e) { /* ignore */ }
          resolve(v);
        };
        try {
          pc = new RTCPeerConnection({ iceServers: [] });
          pc.createDataChannel('s');
          pc.onicecandidate = (e) => {
            if (!e.candidate) return;
            const m = /((?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3})/.exec(e.candidate.candidate);
            if (m && m[1] !== localIp) finish(m[1]);
          };
          pc.createOffer().then(o => pc.setLocalDescription(o)).catch(() => finish(null));
        } catch (e) { finish(null); }
        setTimeout(() => finish(null), 1500);
      });
    } catch (e) { /* ignore */ }

    // 2) 组装探测目标（ip → port；已知来源用真实端口，网段扫描用默认3456）
    const targets = new Map();
    try {
      const savedIp = localStorage.getItem('mc_host_ip');
      if (savedIp) {
        const parts = savedIp.split(':');
        if (/^\d{1,3}(\.\d{1,3}){3}$/.test(parts[0])) targets.set(parts[0], parseInt(parts[1], 10) || 3456);
      }
      if (location.hostname && /^\d{1,3}(\.\d{1,3}){3}$/.test(location.hostname)) {
        targets.set(location.hostname, parseInt(location.port, 10) || 3456);
      }
    } catch (e) { /* ignore */ }
    const subnets = new Set();
    if (localIp) {
      const p = localIp.split('.');
      subnets.add(p[0] + '.' + p[1] + '.' + p[2]);
    } else {
      ['192.168.0', '192.168.1', '192.168.31', '192.168.2', '10.0.0'].forEach(s => subnets.add(s));
    }
    subnets.forEach(s => { for (let i = 1; i <= 254; i++) { const ip = s + '.' + i; if (!targets.has(ip)) targets.set(ip, 3456); } });
    const list = Array.from(targets.entries());
    const total = list.length;
    let doneCount = 0;
    const found = [];

    // 3) 分批并发探测（每批64个，600ms超时）
    const probe = (ip, port) => {
      const ctrl = new AbortController();
      setTimeout(() => { try { ctrl.abort(); } catch (e) { /* ignore */ } }, 600);
      return fetch('http://' + ip + ':' + port + '/api/host-info', { signal: ctrl.signal })
        .then(r => r.json())
        .then(j => { if (j && j.ok && j.game === 'poxiaozhans5') found.push({ ip: j.ip, port: j.port, players: j.players }); })
        .catch(() => { /* 不是主机或不可达 */ })
        .then(() => { doneCount++; });
    };
    const BATCH = 64;
    for (let i = 0; i < list.length; i += BATCH) {
      if (!$('host-scan-result')) { window._scanningHosts = false; return; } // 弹窗已关闭
      await Promise.all(list.slice(i, i + BATCH).map(t => probe(t[0], t[1])));
      const b = $('host-scan-result');
      if (b && !found.length) {
        b.innerHTML = '<div style="color:#9ab;font-size:13px;padding:4px 0 2px;">🔍 正在搜索... ' + doneCount + '/' + total + '</div>';
      }
    }
    // 同IP去重
    const seen = new Set();
    const uniq = [];
    found.forEach(h => { const k = h.ip + ':' + h.port; if (!seen.has(k)) { seen.add(k); uniq.push(h); } });
    uniq.sort((a, b) => b.players - a.players); // 在线多的排前面

    // 4) 展示结果
    const b = $('host-scan-result');
    if (b) {
      if (!found.length) {
        b.innerHTML = '<div style="color:#d88;font-size:13px;padding:4px 0 2px;">❌ 未找到主机——请确认电脑端游戏已启动，且手机与电脑连同一Wi-Fi</div>';
      } else {
        b.innerHTML = uniq.map((h) =>
          `<div style="display:flex;align-items:center;justify-content:space-between;background:#16213a;border:1px solid #3a5a8a;border-radius:6px;padding:8px 10px;margin:4px 0;">
            <div>
              <div style="color:#fff;font-size:14px;font-weight:bold;">🖥️ ${h.ip}:${h.port}</div>
              <div style="color:#8aa;font-size:12px;">在线 ${h.players} 人</div>
            </div>
            <button class="primary-btn" style="margin:0;padding:8px 14px;" onclick="connectHostAddr('${h.ip}', ${h.port})">连接</button>
          </div>`
        ).join('');
      }
    }
    window._scanningHosts = false;
  };

  // v33.47 云端联机：填一次云端地址自动保存，之后一键直连公网服务器
  window.connectToCloud = function() {
    var input = $('cloud-server-input');
    var raw = input ? String(input.value || '').trim() : '';
    if (!raw) { showToast('请先填写云端服务器地址', 'error'); return; }
    // 规范化：去掉协议头/斜杠/路径，统一存成 域名:端口 或 wss://域名
    var host = raw;
    try {
      var cleaned = raw.replace(/^wss?:\/\//i, '').replace(/\/.*$/, '');
      host = cleaned;
    } catch (e) {}
    try { localStorage.setItem('mc_cloud_server', host); } catch (e) {}
    var m = $('join-host-modal'); if (m) m.remove();
    AudioSystem.play('click');
    // wss 加密地址：HTTPS 页面用 wss，其余保留原协议写法
    var wsUrl = /^wss?:\/\//i.test(raw) ? raw : ((location.protocol === 'https:' ? 'wss://' : 'ws://') + host);
    State._remoteServer = wsUrl;
    showToast('正在连接云端服务器...', 'info');
    connectWS();
  };

  // v30.7: 按地址直接连接（搜索结果/主机面板用）
  window.connectHostAddr = function(ip, port) {
    const addr = ip + ':' + (port || 3456);
    localStorage.setItem('mc_host_ip', addr);
    const m1 = $('join-host-modal'); if (m1) m1.remove();
    const m2 = $('host-panel-modal'); if (m2) m2.remove();
    AudioSystem.play('click');
    State._remoteServer = 'ws://' + addr;
    showToast('正在连接 ' + addr + ' ...', 'info');
    connectWS();
  };

  // v30.7: 电脑端主机面板（hostpc=1 时主菜单注入入口）——二维码+地址+在线人数
  window.showHostPanelModal = function() {
    const existing = $('host-panel-modal');
    if (existing) existing.remove();
    const modal = document.createElement('div');
    modal.id = 'host-panel-modal';
    modal.className = 'modal-overlay-v2';
    modal.innerHTML = `
      <div class="modal-box-v2" onclick="event.stopPropagation()">
        <div class="modal-title-v2">📡 联机主机</div>
        <div class="modal-desc-v2">手机与电脑连同一Wi-Fi，扫码即玩</div>
        <div id="host-panel-body" style="text-align:center;min-height:120px;color:#aab;font-size:14px;padding:6px 0;">获取主机信息中...</div>
        <button class="secondary-btn" style="width:100%;margin-top:10px;" onclick="document.getElementById('host-panel-modal').remove();">关闭</button>
      </div>
    `;
    modal.addEventListener('click', () => modal.remove());
    document.body.appendChild(modal);

    fetch('/api/host-info').then(r => r.json()).then(info => {
      if (!info || !info.ok) throw new Error('bad');
      const url = 'http://' + info.ip + ':' + info.port + '/index.html?ws=' + info.ip + ':' + info.port;
      let qrHtml = '';
      try {
        const qr = qrcode(0, 'M');
        qr.addData(url);
        qr.make();
        qrHtml = '<div style="background:#fff;padding:10px;border-radius:8px;display:inline-block;margin:6px 0;">' + qr.createImgTag(4, 8) + '</div>';
      } catch (e) { qrHtml = ''; }
      const body = $('host-panel-body');
      if (!body) return;
      body.innerHTML = qrHtml +
        '<div style="font-size:18px;font-weight:bold;color:#fff;letter-spacing:1px;margin:4px 0;">' + info.ip + ':' + info.port + '</div>' +
        '<div style="color:#8ab;font-size:13px;margin-bottom:6px;">当前在线玩家：' + info.players + ' 人</div>' +
        '<div style="color:#89a;font-size:12px;line-height:1.7;">① 手机相机扫码 → 浏览器打开即可联机<br>② 或在手机游戏「联机对战」里自动搜索/输入地址</div>';
    }).catch(() => {
      const body = $('host-panel-body');
      if (body) body.innerHTML = '<div style="color:#f88;">主机信息获取失败</div>';
    });
  };

  // v30.7: hostpc=1（电脑端Electron）时在主菜单顶部注入主机面板入口
  (function initHostPcEntry() {
    try {
      if (new URLSearchParams(location.search).get('hostpc') !== '1') return;
      const mc = document.querySelector('.main-content');
      if (!mc) return;
      const btn = document.createElement('button');
      btn.className = 'action-card action-card-gold';
      btn.onclick = function() { showHostPanelModal(); };
      btn.innerHTML = '<div class="action-card-icon">📡</div><div class="action-card-text"><div class="action-card-title">联机主机运行中</div><div class="action-card-desc">查看二维码，手机扫码直接联机</div></div><div class="action-card-arrow">▶</div>';
      mc.insertBefore(btn, mc.firstChild);
    } catch (e) { /* ignore */ }
  })();

  window.connectToHost = function() {
    const input = $('host-ip-input');
    let addr = (input && input.value || '').trim().replace(/^https?:\/\//, '').replace(/^wss?:\/\//, '');
    if (!addr) {
      showToast('请输入电脑端显示的服务器地址', 'error');
      return;
    }
    localStorage.setItem('mc_host_ip', addr);
    // v32.36: 保存服务器口令（连接成功后自动发送）
    const pwdInput = $('host-pwd-input');
    if (pwdInput) localStorage.setItem('pkzs_client_password', pwdInput.value.trim());
    const modal = $('join-host-modal');
    if (modal) modal.remove();
    AudioSystem.play('click');
    State._remoteServer = 'ws://' + addr;
    showToast('正在连接 ' + addr + ' ...', 'info');
    connectWS();
  };

  // v32.36: 向服务器发送口令验证
  window.sendServerPassword = function(pwd) {
    if (State.ws && State.ws.readyState === WebSocket.OPEN) {
      State.ws.send(JSON.stringify({ type: 'verify_password', data: { password: pwd || '' } }));
    }
  };

  // 断开联机，回到离线模式
  window.disconnectHost = function() {
    State._remoteServer = null;
    connectWS();
  };

  window.cancelMatch = function() {
    AudioSystem.play('click');
    send('cancel_matchmaking', {});
  };

  // v30.4: 匹配等待时房主可立即开始，人数不足由AI补齐
  // v32.7：boss/end/village 多人协作模式需二次确认——误触会按当前队列人数开局，其余真人将留在等待界面
  window.forceStartMatch = function() {
    AudioSystem.play('click');
    var m = State.selectedMode;
    if (m === 'boss' || m === 'end' || m === 'village') {
      showForceStartConfirm(m);
      return;
    }
    send('force_start', { mode: m, evolutionMode: m === 'evolution' ? (State.evolutionMode || '1v1') : undefined });
  };

  function showForceStartConfirm(mode) {
    var existing = $('force-start-modal');
    if (existing) existing.remove();
    var n = State.matchCurrent || 1;
    var req = State.matchRequired || (mode === 'village' ? 6 : 4);
    var modeName = mode === 'boss' ? '风暴猎人' : mode === 'end' ? '终末之诗' : '保卫村庄';
    var modal = document.createElement('div');
    modal.id = 'force-start-modal';
    modal.className = 'modal-overlay-v2';
    modal.innerHTML = `
      <div class="modal-box-v2" onclick="event.stopPropagation()">
        <div class="modal-title-v2">⚡ 立即开始？</div>
        <div class="modal-desc-v2">${modeName}：当前已匹配 <b>${n}</b> 名真人（满员需 ${req} 人）。<br>现在开局将用 <b>AI 补齐</b>空位；之后加入的玩家将等待新一局。确定现在开始吗？</div>
        <button class="primary-btn" id="fs-confirm" style="width:100%;margin-top:10px;">⚡ 确认开局（${n}真人+AI补齐）</button>
        <button class="secondary-btn" id="fs-cancel" style="width:100%;margin-top:8px;">继续等待真人</button>
      </div>
    `;
    modal.addEventListener('click', () => modal.remove());
    document.body.appendChild(modal);
    var okBtn = $('fs-confirm');
    if (okBtn) okBtn.onclick = (e) => { e.stopPropagation(); modal.remove(); send('force_start', { mode: mode }); };
    var noBtn = $('fs-cancel');
    if (noBtn) noBtn.onclick = (e) => { e.stopPropagation(); modal.remove(); };
  }

  // ============ 游戏开始 ============
  // v33.53 危机合约局内 HUD：波次进度 + 已选标签/限制（普通 PVE/PVP 不创建任何节点）
  function renderContractHud() {
    var g = State.game;
    var ct = g && g.pveContract;
    var screen = $('game-screen');
    if (!screen) return;
    var hud = $('contract-hud');
    if (!ct) { if (hud && hud.parentNode) hud.parentNode.removeChild(hud); return; }
    if (!hud) {
      hud = document.createElement('div');
      hud.id = 'contract-hud';
      screen.appendChild(hud);
    }
    var nameMap = {};
    try {
      ((window.PVE && window.PVE.CONTRACT_TAGS) || []).concat((window.PVE && window.PVE.CONTRACT_LIMITS) || [])
        .forEach(function (d) { nameMap[d.id] = d.icon + d.name; });
    } catch (e) {}
    function chips(map) {
      return Object.keys(map || {}).filter(function (k) { return map[k] > 0; }).map(function (k) {
        var lv = map[k] > 1 ? 'Ⅱ' : '';
        return '<span class="ct-chip">' + (nameMap[k] || k) + lv + '</span>';
      }).join('');
    }
    hud.innerHTML = '<div class="ct-hud-wave">⚠️ 危机合约 · ' + (ct.waveLabel || '第' + ct.wave + '波') +
      '（' + (ct.wave || 1) + '/' + (ct.totalWaves || 3) + '）　已选 ' + (ct.count || 0) + ' 条</div>' +
      '<div class="ct-hud-tags">' + chips(ct.tags) + chips(ct.limits) + '</div>';
  }

  function onGameStart(data) {
    // 隐藏加载界面（v33.10：经验条先冲到 100% 再收起，避免瞬间跳变）
    try { if (window.BattleLoading) window.BattleLoading.complete(); else hideGameLoading(); } catch (e) { hideGameLoading(); }

    // v33.79 PVE 每关任务说明：开局弹出本关「怎么赢 / 特殊机制 / 失败条件」
    if (State._pveTaskBrief && State.selectedMode === 'pve') {
      var _tb = State._pveTaskBrief;
      showToast('🎯 ' + (_tb.how || '') + '\n🔧 ' + (_tb.mech || '') + '\n⚠️ ' + (_tb.fail || ''), 'info', 6000);
    }
    
    // 重置前端状态（清空上一局残留）
    // v33.39：统一清场——棋子位置快照、特效层、死亡皮肤、相机、MISS 窗口等全部复位，
    // 避免下一把残留上一把的角色位置/特效。放在最前，后续 renderBoard 重建基线。
    try { resetBattlePresentation(); } catch (e) {}
    State._gameActive = true;
    State.actionMode = null;
    State.selectedCard = null;
    State.selectedCardUid = null;
    State.skillTargetId = null;
    State.pendingSkillTarget = null;
    State.cardTargetMode = false;
    // v32.38 重置：合成模式/镜头跟随状态
    State.mergeMode = false;
    State.mergeSel = [];
    State._camInit = false;
    State._camInteractUntil = 0;
    State._prevPiecePos = {};
    hideSkillConfirmBar();
    stopTurnTimer();
    // v32.98：新局清空击杀 UI 总击杀数与暴击字幕，避免上一局残留
    try { resetKillFeed(); } catch (e) {}
    try { hideCritSubtitle(); } catch (e) {}
    // v32.14：跨局清理分身操控态——否则新一局技能栏会残留"分身技能"且被隐藏，导致无法点技能
    cloneControlId = null;
    State.cloneSkillMode = null;
    setCloneModeChrome(false);
    const _staleCloneBar = $('clone-control-bar');
    if (_staleCloneBar) _staleCloneBar.remove();
    State.visionRevealed = {}; // v34.21 新局清空火/电磁点亮的视野
    
    State.game = {
      board: data.board,
      players: data.players,
      myId: data.myId,
      myHand: data.myHand,
      turn: data.turn,
      currentPlayerId: data.currentPlayerId,
      roomId: data.roomId,
      mode: data.mode, // v29：模式存入（村庄守卫战显示复活次数依赖此字段）
      evolutionMode: data.evolutionMode || null, // v32.19 终极进化子模式 1v1/2v2/ffa
      brawlMode: data.brawlMode || null, // v33.79 无极限乱斗子模式
      brawlMapId: data.brawlMapId || null, // v34.32 5v5 团战固定地图 id（界面/回放据此识别 10x10 固定图）
      // S5：村庄建筑/守方出生列/小地刺——startGame快照携带，此前丢失导致塔不显示
      villageBuildings: data.villageBuildings || [],
      defenderSpawnX: data.defenderSpawnX,
      groundTraps: data.groundTraps || {},
      undeadBlades: data.undeadBlades || {}, // v1.0 死灵骑士·亡灵之刃地块地图显示
      // BOSS挑战-风暴猎人 / 终末之诗
      bossType: data.bossType || 'storm',
      absorbedTiles: data.absorbedTiles || [],
      bossPhase: data.bossPhase || null,
      domain: data.domain || null,
      breathZones: data.breathZones || [],
      enderBreathZones: data.enderBreathZones || [],
      frostZones: data.frostZones || [],
      // v34.18 时间行者：传送门 / 可倒流回合快照摘要
      portals: data.portals || [],
      timeSnapshots: data.timeSnapshots || [],
      // v34.19 恐惧魔王·地狱空间决斗状态（新局清空，避免跨局残留视角）
      hellDuel: null,
      // v34.25 已放置未引爆的 TNT（新局清空）
      plantedTnts: [],
      // v32.26 天候 + 祭坛
      weather: data.weather || null,
      altar: data.altar || null,
      // v33.79 无极限乱斗：古城多祭坛
      altars: data.altars || null,
      aiDifficulty: data.aiDifficulty || 'normal',
      // v32.88 PVE 队友托管（null = 非 PVE 对局，不显示开关）
      pveAllyAuto: (data.pveAllyAuto === undefined ? null : data.pveAllyAuto),
      // v33.53 危机合约：局内波次/标签展示
      pveContract: (data.pveContract === undefined ? null : data.pveContract),
      actionUsed: { move: false, attack: false, card: false, charge: false },
      log: []
    };
    
    showScreen('game-screen');
    // v33.53 危机合约：开局即渲染波次 HUD（普通对局为 null，函数内直接跳过）
    renderContractHud();
    // 重置棋盘缓存，新游戏需要重建
    _boardCellsReady = false;
    _cellElCache = []; // v33.77 大地图格子缓存随新局清空
    // v32.89：新对局浮层内容会变，布局缓存必须失效并允许重新校准一次
    invalidateBoardLayout();
    _boardCalibrated = false;
    _lastVzKey = null;
    _lastTimerText = null;
    _lastTimerCls = null;
    // v32.96 新对局彻底清场：特效池 + 全部特效定时器 + 雷雨定时器 + 击杀字幕
    try { hideKillSubtitle(); } catch (e) {}
    try { clearAllFxTimers(); } catch (e) { fxClearPools(); }
    try { hideDodgePrompt(); } catch (e) {} // v33.31：新局清理上一局可能残留的闪避倒计时定时器
    try { setFxCharId(null); } catch (e) {} // v33.02 清除上一局角色染色残留
    try { resetUltCooldownWatch(); } catch (e) {} // v33.03 重置大招CD监听基线，避免新局误响「叮」
    try { syncWeatherAmbient(null); } catch (e) {}
    try { if (window.FX) { window.FX.init(); window.FX.clear(); } } catch (e) {} // v33.00 清空粒子画布
    if (_boardSettleTimer) { clearTimeout(_boardSettleTimer); _boardSettleTimer = null; }
    _renderedPieceIds = new Set();
    _renderedSummonIds = new Set();
    _renderedPanelIds = new Set();
    _handHash = '';
    _handSelSig = '';
    // v34.31 发牌特效：新一局重置手牌 uid 快照，确保开局整手牌播发牌动画
    _prevHandUids = [];
    _handDealInit = false;
    $('game-board').innerHTML = '';
    $('pieces-layer').innerHTML = '';
    $('players-bar').innerHTML = '';
    // S5：每局重置缩放/平移视图
    State.zoomLevel = 1;
    State.panX = 0;
    State.panY = 0;
    State._camInit = false;      // v32.45：新对局强制镜头初始化到新角色
    State._camInteractUntil = 0;
    State._prevPiecePos = {};
    renderBoard();
    // S5：村庄超大棋盘自动适配初始缩放让全图可见（clamp 0.5~1），玩家可再放大/拖拽观察
    const zc = $('zoom-controls');
    if (boardCols() > 8) {
      const container = $('board-container');
      const bw = (State.cellSize + 1) * boardCols();
      const bh = (State.cellSize + 1) * boardRows();
      const fit = Math.min(1, (container.clientWidth || window.innerWidth) / bw, (container.clientHeight || window.innerHeight * 0.5) / bh);
      State.zoomLevel = Math.max(0.5, Math.min(1, fit));
      State.panX = 0;
      State.panY = 0;
      applyZoom();
      // 村庄地图大：开局自动展示缩放控件，提示可缩放观察全图
      if (zc) zc.style.display = 'flex';
    } else if (zc) {
      zc.style.display = 'none';
    }
    renderPlayers();
    renderHand();
    renderSkillBar();
    updateTurnInfo();
    updateActionButtons();
    updateSkillBar();
    // v32：BOSS挑战开局即渲染凋灵风暴顶部中央血条（不依赖首个game_update）
    updateBossHpBar();
    // v32.59 PVE 关卡：开局即渲染首领血条（首个 game_update 前也能看到）
    if (State.game.mode === 'pve' && window.PVE && typeof window.PVE.syncBossBar === 'function') {
      try { window.PVE.syncBossBar(State.game.players); } catch (e) {}
      // v34.29 BOSS 血条出现/消失后重算顶部占用高度，棋盘与左右栏自动避让
      invalidateBoardLayout(); scheduleUIRender();
    }
    // v32.26：天候横幅 + 祭坛/地形特殊标记
    renderWeatherBanner();
    renderAltarCells();
    // v32.88 PVE 队友托管开关按钮
    updateAllyAutoBtn();
    // v32.89 右栏底部对齐底栏高度（开局即生效）
    syncUltSlotSafeArea();
    
    AudioSystem.play('turnChange');
    showTurnTransition();
    startTurnTimer();
  }

  // ============ v32.90 击杀字幕：仅玩家本人击杀显示 ============
  // 判定口径：killerId === 当前真人操控单位 myId。
  // PVE 下 myId 由服务端按 room.pve.controllerId 下发（阵亡接管 / 关闭托管后手动操作队友时
  // 指向该单位），因此「AI 托管的队友自行击杀」和「敌方击杀」都不会命中；
  // 玩家亲自操作队友时该单位就是玩家在操控，仍算玩家击杀。
  function isPlayerKill(d) {
    try {
      var g = State.game;
      if (!g || !d || d.killerId == null) return false;
      // v33.39 PVE：队友（同队）击败敌人也算玩家击杀——字幕/kill-feed/击杀音效一并生效。
      // 仅限 PVE，PVP 的 2v2/5v5 同队击杀不误算；召唤物等查不到 player 时回退原判断。
      if (g.mode === 'pve') {
        var ps = g.players || [];
        var me = ps.find(function (p) { return String(p.id) === String(g.myId); });
        var killer = ps.find(function (p) { return String(p.id) === String(d.killerId); });
        if (me && killer && me.team !== undefined && me.team === killer.team) return true;
      }
      return !!(g && d && d.killerId != null && String(d.killerId) === String(g.myId));
    } catch (e) { return false; }
  }

  var _killSubTimer = null;
  function hideKillSubtitle() {
    var el = $('kill-subtitle');
    if (!el) return;
    if (_killSubTimer) { clearTimeout(_killSubTimer); _killSubTimer = null; }
    el.classList.remove('show');
  }
  function showKillSubtitle(d) {
    if (!isPlayerKill(d)) return false;      // 队友 / 敌人 / 无击杀者：直接不显示
    var el = $('kill-subtitle');
    if (!el) return false;
    var nameEl = $('kill-subtitle-name');
    if (nameEl) nameEl.textContent = '你击败了 ' + (d.victimName || '目标');
    // 双 rAF 重启动画，避免强制同步布局读尺寸（沿用 v32.89 热路径原则）
    el.classList.remove('show');
    if (_killSubTimer) { clearTimeout(_killSubTimer); _killSubTimer = null; }
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (!State.game) return;
        el.classList.add('show');
        _killSubTimer = setTimeout(function () {
          el.classList.remove('show');
          _killSubTimer = null;
        }, 1700);
      });
    });
    return true;
  }
  // 调试 / 测试钩子
  window.__killSubtitle = {
    isPlayerKill: isPlayerKill, show: showKillSubtitle, hide: hideKillSubtitle
  };

  // ============ v33.05 Minecraft 风格击杀 UI（N KILLS + 头像列表 + 名称胶囊 + 斜斩）============
  // v33.05 改为「本局累计总击杀数」：不再有 4.2 秒连杀链超时归零，本人每击杀一名敌人 count 持续 +1；
  // 仅在开新局 / 清场时 resetKillFeed 归零（即"本局"边界）。头像仍只显示最近 4 个重叠头像。
  var _killFeed = { count: 0, heads: [], hideTimer: null };
  function killFeedVictimImage(d) {
    if (d.victimImage) return String(d.victimImage).replace(/^\/?public\/images\//, 'images/');
    if (d.summonType === 'vex') return 'images/vex.jpg';
    if (d.summonType === 'zombie') return 'images/zombie.jpg';
    if (d.summonType === 'spirit_archer') return 'images/spirit_archer.png';
    if (d.summonType === 'symbiote') return 'images/symbiote.jpg';
    return null;
  }
  function renderKillFeed() {
    var headsEl = $('kill-feed-heads');
    var countEl = $('kill-feed-count');
    var nameEl = $('kill-feed-name');
    if (!headsEl || !countEl || !nameEl) return;
    countEl.textContent = String(_killFeed.count);
    var last = _killFeed.heads[_killFeed.heads.length - 1] || {};
    nameEl.textContent = last.name || '目标';
    var html = '';
    for (var i = 0; i < _killFeed.heads.length; i++) {
      var h = _killFeed.heads[i];
      var isLatest = (i === _killFeed.heads.length - 1);
      var img = h.image;
      html += '<div class="kill-feed-head' + (isLatest ? ' latest' : '') + '"' +
        (img ? ' style="background-image:url(\'' + img + '\')"' : '') + '>' +
        (img ? '' : '<span class="kfh-icon">' + (h.icon || '💀') + '</span>') + '</div>';
    }
    // v32.99 斩击光效是静态子元素，innerHTML 覆盖前先摘出再放回，保证只覆盖头像行
    var slashEl = headsEl.querySelector('.kill-feed-slash');
    headsEl.innerHTML = html;
    if (slashEl) headsEl.appendChild(slashEl);
    else {
      slashEl = document.createElement('div');
      slashEl.className = 'kill-feed-slash';
      headsEl.appendChild(slashEl);
    }
  }
  function showKillFeed(d) {
    if (!isPlayerKill(d)) return false;
    var el = $('kill-feed');
    if (!el) return false;
    // v33.05 总击杀数：本局内持续累加，不再因超时归零（只在开新局/清场时重置）
    _killFeed.count += 1;
    _killFeed.heads.push({
      name: d.victimName || '目标',
      image: killFeedVictimImage(d),
      icon: d.victimIcon || (d.summonType ? '👻' : '💀')
    });
    if (_killFeed.heads.length > 4) _killFeed.heads.shift(); // v33.00 最多4个重叠头像，收敛显示范围
    renderKillFeed();
    if (_killFeed.hideTimer) { clearTimeout(_killFeed.hideTimer); _killFeed.hideTimer = null; }
    el.classList.remove('show');
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (!State.game) return;
        el.classList.add('show');
        _killFeed.hideTimer = setTimeout(function () {
          el.classList.remove('show');
          _killFeed.hideTimer = null;
        }, 2100);
      });
    });
    return true;
  }
  function resetKillFeed() {
    if (_killFeed.hideTimer) { clearTimeout(_killFeed.hideTimer); _killFeed.hideTimer = null; }
    _killFeed.count = 0;
    _killFeed.heads = [];
    var el = $('kill-feed');
    if (el) el.classList.remove('show');
  }
  window.__killFeed = {
    show: showKillFeed, reset: resetKillFeed,
    state: function () { return { count: _killFeed.count, heads: _killFeed.heads.slice() }; }
  };

  // ============ v33.06 击杀/暴击浮层提升到最高层（不被卡牌栏遮挡）============
  // 根因：kill-subtitle / kill-feed / crit-subtitle 原本挂在 .board-container 内，
  // 而 .board-container(z-index:1) 与 .battle-main(z-index:1) 层层建立层叠上下文，
  // 底部手牌/技能栏 footer.battle-bottom 是其兄弟且 z-index:40——浮层内部再高的
  // z-index(74-76) 也被压平在第 1 层，必然被卡牌栏遮住。
  // 解决：浮层提升到 #game-screen 直接子级（footer 之后），其 z-index(74-76)
  // 直接参与 game-screen 层叠，高于 footer(40)，低于弹窗面板(80)/大招运镜(9000)。
  // 定位不变：board-container 与 game-screen 同为全屏定位，top/bottom% 与 left:50% 结果一致。
  (function promoteKillOverlaysToTop() {
    var gs = document.getElementById('game-screen');
    if (!gs) return;
    ['kill-subtitle', 'kill-feed', 'crit-subtitle'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el && el.parentElement !== gs) gs.appendChild(el);
    });
  })();

  // ============ v32.98 暴击字幕：本人暴击时在棋盘中央弹出「暴击 +伤害」============
  var _critSubTimer = null;
  var _critLastAt = 0;
  function showCritSubtitle(d) {
    try {
      var g = State.game;
      if (!g || !d || d.attackerId == null || String(d.attackerId) !== String(g.myId)) return false;
      var now = Date.now();
      if (now - _critLastAt < 550) return false; // 节流，避免连续暴击刷屏
      _critLastAt = now;
      var el = $('crit-subtitle');
      if (!el) return false;
      var valEl = $('crit-subtitle-val');
      if (valEl) valEl.textContent = d.damage > 0 ? ('-' + d.damage) : '';
      if (_critSubTimer) { clearTimeout(_critSubTimer); _critSubTimer = null; }
      el.classList.remove('show');
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          if (!State.game) return;
          el.classList.add('show');
          _critSubTimer = setTimeout(function () {
            el.classList.remove('show');
            _critSubTimer = null;
          }, 1150);
        });
      });
      return true;
    } catch (e) { return false; }
  }
  function hideCritSubtitle() {
    var el = $('crit-subtitle');
    if (el) el.classList.remove('show');
    if (_critSubTimer) { clearTimeout(_critSubTimer); _critSubTimer = null; }
  }
  window.__critSubtitle = { show: showCritSubtitle, hide: hideCritSubtitle };

  // ============ v32.26 天候横幅 ============
  var _lastWeatherId = null;
  function renderWeatherBanner(animate) {
    var w = State.game && State.game.weather;
    var banner = $('weather-banner');
    if (!banner) return;
    if (!w) { banner.style.display = 'none'; syncWeatherAmbient(null); return; }
    banner.style.display = 'flex';
    var iconEl = $('weather-icon');
    var nameEl = $('weather-name');
    var turnsEl = $('weather-turns');
    if (iconEl) iconEl.textContent = w.icon || '☀️';
    if (nameEl) nameEl.textContent = w.name || '';
    if (turnsEl) turnsEl.textContent = (w.turnsLeft || 0) + '回合';
    banner.setAttribute('data-weather', w.id || 'clear');
    syncWeatherAmbient(w);
    banner.title = (w.name || '') + '：' + (w.desc || '') + '\n💡 ' + (w.tip || '');
    if (animate && _lastWeatherId !== null && _lastWeatherId !== w.id) {
      banner.classList.remove('weather-flash');
      void banner.offsetWidth;
      banner.classList.add('weather-flash');
      if (typeof showToast === 'function') {
        showToast((w.icon || '') + ' 天候变化：【' + (w.name || '') + '】' + (w.desc || ''), 'info');
      }
    }
    _lastWeatherId = w.id || 'clear';
  }

  // ============ v34.17 圆形日相/月相时钟：12个边框点表示小时，无文字 ============
  // 8 时段按 12 点表盘顺时针推进：黎明(左9)→早晨(10)→上午(11)→中午(顶0)→下午(1)→黄昏(右3)→子夜(5)→午夜(底6)
  var TIME_CLOCK_PHASES = {
    dawn:      { img: 'images/time/sun_dawn.svg',      dot: 9 },
    morning:   { img: 'images/time/sun_morning.svg',   dot: 10 },
    forenoon:  { img: 'images/time/sun_forenoon.svg',  dot: 11 },
    noon:      { img: 'images/time/sun_noon.svg',      dot: 0 },
    afternoon: { img: 'images/time/sun_afternoon.svg', dot: 1 },
    dusk:      { img: 'images/time/sun_dusk.svg',      dot: 3 },
    ziye:      { img: 'images/time/moon_ziye.svg',     dot: 5 },
    midnight:  { img: 'images/time/moon_midnight.svg', dot: 6 }
  };
  var _lastDayNightId = null;
  function renderDayNightIndicator(animate) {
    var dn = State.game && State.game.dayNight;
    var el = $('daynight-indicator');
    // 棋盘氛围：子夜/午夜给 game-screen 挂类，CSS 做冷色调覆盖
    var screen = $('game-screen');
    var isNight = !!(dn && (dn.isNight || dn.id === 'ziye' || dn.id === 'midnight'));
    if (screen) {
      if (isNight) screen.classList.add('is-night');
      else screen.classList.remove('is-night');
    }
    if (!el) return;
    if (!dn) { el.style.display = 'none'; return; }
    el.style.display = 'inline-flex';
    var phase = TIME_CLOCK_PHASES[dn.id] || TIME_CLOCK_PHASES.morning;
    var dotsEl = el.querySelector('.dn-clock-dots');
    if (dotsEl && dotsEl.children.length !== 12) {
      var dh = '';
      for (var i = 0; i < 12; i++) dh += '<i class="dn-dot" style="--i:' + i + '"></i>';
      dotsEl.innerHTML = dh;
    }
    var img = el.querySelector('.dn-phase-img');
    if (img && img.getAttribute('src') !== phase.img) img.setAttribute('src', phase.img);
    if (dotsEl) {
      for (var k = 0; k < dotsEl.children.length; k++) {
        dotsEl.children[k].classList.toggle('active', k === phase.dot);
      }
    }
    el.setAttribute('data-phase', dn.id || 'morning');
    if (dn.color) el.style.borderColor = dn.color;
    if (animate && _lastDayNightId !== null && _lastDayNightId !== dn.id) {
      el.classList.remove('daynight-flash');
      void el.offsetWidth;
      el.classList.add('daynight-flash');
      if (typeof showToast === 'function') {
        showToast((dn.icon || '') + ' 时间流转：【' + (dn.name || '') + '】降临', 'info');
      }
    }
    _lastDayNightId = dn.id || 'morning';
  }
  window.__renderDayNightIndicator = renderDayNightIndicator;
  window.TIME_CLOCK_PHASES = TIME_CLOCK_PHASES;

  // v32.26 祭坛格子高亮（占领者描边）
  function renderAltarCells() {
    var board = $('game-board');
    if (!board) return;
    board.querySelectorAll('.board-cell.altar').forEach(function(c) {
      c.classList.remove('altar-owned', 'altar-mine');
      c.removeAttribute('data-holder');
    });
    // v33.79 无极限乱斗：古城九座祭坛分别渲染占领态
    var altars = (State.game && State.game.altars && State.game.altars.length)
      ? State.game.altars
      : ((State.game && State.game.altar) ? [State.game.altar] : []);
    altars.forEach(function(altar) {
      if (!altar) return;
      var cellEl = board.querySelector('.board-cell[data-x="' + altar.x + '"][data-y="' + altar.y + '"]');
      if (!cellEl) return;
      cellEl.classList.add('altar');
      if (altar.holderId) {
        cellEl.classList.add('altar-owned');
        if (altar.holderId === State.game.myId) cellEl.classList.add('altar-mine');
        cellEl.setAttribute('data-holder', altar.holderName || '');
      }
    });
  }

  // v32.26 地形改造落地：把指定格换成新地形（水域→岩浆 / 岩浆→平原）
  function applyTerrainChange(d) {
    var board = $('game-board');
    if (!board) return;
    var cellEl = board.querySelector('.board-cell[data-x="' + d.x + '"][data-y="' + d.y + '"]');
    if (!cellEl) return;
    var cls = ['plain', 'lava', 'mountain', 'water', 'forest', 'sand', 'fog', 'ice', 'poison', 'altar', 'void', 'obsidian_pillar'];
    cls.forEach(function(c) { cellEl.classList.remove(c); });
    cellEl.classList.add(d.terrain || 'plain');
    if (State.game && State.game.board && State.game.board[d.y]) {
      var _tcUpd = { id: d.terrain || 'plain' };
      if (d.passable !== undefined) _tcUpd.passable = d.passable; // v32.33：冰术师冰山可通行
      // v33.54 火傀儡火焰突击：点燃路径地块也要立即反映到前端
      if (d.burning !== undefined) _tcUpd.burning = d.burning;
      State.game.board[d.y][d.x] = Object.assign({}, State.game.board[d.y][d.x], _tcUpd);
      if (d.burning > 0) {
        cellEl.classList.add('burning-cell');
        cellEl.setAttribute('data-burn', d.burning);
      } else {
        cellEl.classList.remove('burning-cell');
        cellEl.removeAttribute('data-burn');
      }
    }
    cellEl.classList.remove('terrain-flash');
    void cellEl.offsetWidth;
    cellEl.classList.add('terrain-flash');
    var terrainMsgs = {
      lava: '🔥 烈焰翻涌，地形剧变！',
      plain: '⛰️ 地形在轰击下崩塌，变为平原',
      water: '💧 水面涌动，地形变为水域',
      forest: '🌱 草木生长，地形变为森林',
      ice: '🧊 水面冻结成冰山！',
      poison: '☠️ 迷雾化为毒雾！',
      obsidian_pillar: '⬛ 黑曜石柱拔地而起！'
    };
    AudioSystem.play(d.terrain === 'lava' ? 'cannonImpact' : 'block');
    showToast(terrainMsgs[d.terrain] || '地形发生变化', 'info');
    spawnTerrainParticles(d.x, d.y, d.terrain === 'lava' ? 'spark' : 'steam');
  }

  // v32.30 地形状态渲染：燃烧地块/迷雾驱散/地形 id 全量同步
  function renderTerrainStates() {
    var board = $('game-board');
    if (!board || !State.game || !State.game.board) return;
    var terrainCls = ['plain', 'lava', 'mountain', 'water', 'forest', 'sand', 'fog', 'ice', 'poison', 'altar', 'void', 'obsidian_pillar'];
    // v33.77 炮台实体索引：按坐标直取，渲染耐久条/占领态
    var ib = State.game.islandBattle;
    var turretMap = null;
    if (ib && ib.turrets && ib.turrets.length) {
      turretMap = {};
      ib.turrets.forEach(function (t) { turretMap[t.x + ',' + t.y] = t; });
    }
    State.game.board.forEach(function(row, y) {
      row.forEach(function(cell, x) {
        // v33.77：命中缓存走 O(1) 索引；缓存缺失（兼容旧路径）才回退 querySelector
        var el = (_cellElCache[y] && _cellElCache[y][x])
          || board.querySelector('.board-cell[data-x="' + x + '"][data-y="' + y + '"]');
        if (!el) return;
        // v1.0.4 性能：逐格缓存上次写入的状态，未变化则零 DOM 写。
        // 此前每帧对全盘每格反复 classList.remove/add + removeAttribute('data-burn')，
        // 一帧 64~140 格的全量样式失效是炮击/AI 连招时掉帧的主因。
        var tc = el._tc || (el._tc = { id: '', burn: null, fog: null, mech: '', turret: null });
        if (tc.id !== cell.id || !el.classList.contains(cell.id)) {
          terrainCls.forEach(function(c) { el.classList.remove(c); });
          el.classList.add(cell.id);
          tc.id = cell.id;
        }
        var burnVal = cell.burning > 0 ? String(cell.burning) : '';
        if (tc.burn !== burnVal) {
          tc.burn = burnVal;
          if (burnVal) {
            el.classList.add('burning-cell');
            el.setAttribute('data-burn', burnVal);
          } else {
            el.classList.remove('burning-cell');
            el.removeAttribute('data-burn');
          }
        }
        var fogD = cell.fogDispel > 0;
        if (tc.fog !== fogD) {
          tc.fog = fogD;
          el.classList.toggle('fog-dispelled', fogD);
        }
        // v33.70 第十三章反攻：格子专属机制 mech → im-* class（即时呈现地形改写）
        var im = cell.mech ? ('im-' + cell.mech) : '';
        if (tc.mech !== im) {
          if (tc.mech) el.classList.remove(tc.mech);
          if (im) el.classList.add(im);
          el.setAttribute('data-im', im);
          tc.mech = im;
        }
        // v33.77 炮台耐久条 / 占领态：只在 fort 关且有实体时写入
        var t = turretMap ? turretMap[x + ',' + y] : null;
        if (t) {
          if (!t.alive) {
            if (tc.turret !== 'dead') {
              tc.turret = 'dead';
              el.classList.add('turret-destroyed');
              el.classList.remove('turret-owned');
              el.removeAttribute('data-turret-hp');
            }
          } else {
            var pct = Math.max(0, Math.min(100, Math.round((t.hp || 0) / Math.max(1, t.maxHp || 1) * 100)));
            var tsig = 'a' + (t.owner === 0 ? 1 : 0) + '|' + pct;
            if (tc.turret !== tsig) {
              tc.turret = tsig;
              el.classList.remove('turret-destroyed');
              el.classList.toggle('turret-owned', t.owner === 0);
              var hpAttr = pct + '%';
              el.setAttribute('data-turret-hp', hpAttr);
              el.style.setProperty('--turret-hp', hpAttr);
            }
          }
        } else if (tc.turret !== '') {
          tc.turret = '';
          el.classList.remove('turret-destroyed', 'turret-owned');
          if (el.hasAttribute('data-turret-hp')) el.removeAttribute('data-turret-hp');
        }
        // v34.11 视野机制：视野外的地块变暗（仅视觉，不阻断范围类技能的选点/命中）
        el.classList.toggle('vision-dark', !isCellInMyVision(x, y));
      });
    });
  }

  // ============ v32.27 视觉体验：天候氛围层 + 事件粒子 ============
  var _stormLightningTimer = null;

  // 天候全屏氛围层（雨幕/热浪/雪花/迷雾），随天气切换 data-weather
  function ensureWeatherAmbient() {
    var container = $('board-container');
    if (!container) return null;
    var layer = $('weather-ambient');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'weather-ambient';
      container.appendChild(layer);
    }
    return layer;
  }

  function syncWeatherAmbient(weather) {
    var layer = ensureWeatherAmbient();
    if (!layer) return;
    var id = (weather && weather.id) || 'clear';
    if (layer.getAttribute('data-weather') === id) return;
    layer.setAttribute('data-weather', id);
    if (_stormLightningTimer) { clearInterval(_stormLightningTimer); _stormLightningTimer = null; }
    if (id === 'storm') {
      // 雷雨：随机闪电白闪 + 远处闷雷（低音量）
      _stormLightningTimer = setInterval(function() {
        if (document.hidden) return;
        layer.classList.remove('lightning-flash');
        void layer.offsetWidth;
        layer.classList.add('lightning-flash');
        try { AudioSystem.play('explosionBig', 0.3); } catch (e) {}
      }, 7000 + Math.floor(Math.random() * 6000));
    }
  }

  // 通用粒子迸发：在棋盘容器坐标系 (x,y) 喷 count 个粒子
  function spawnBurstAt(x, y, particleCls, count) {
    var layer = $('effects-layer') || $('float-text-layer');
    if (!layer) return;
    // v33.02 角色专属粒子色：技能期间用施法者主色覆盖粒子 CSS
    var _ct = _fxCharId ? charTheme(_fxCharId) : null;
    for (var i = 0; i < count; i++) {
      var el = document.createElement('span');
      el.className = 'vfx-particle ' + particleCls;
      if (_ct) {
        el.style.background = _ct.main;
        el.style.boxShadow = '0 0 9px 3px ' + _ct.glow;
      }
      var ang = Math.random() * Math.PI * 2;
      var dist = 18 + Math.random() * 34;
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      el.style.setProperty('--dy', ((Math.sin(ang) * dist * 0.6) - 14).toFixed(1) + 'px');
      el.style.setProperty('--delay', (Math.random() * 0.18).toFixed(2) + 's');
      layer.appendChild(el);
      (function(e2) { setTimeout(function() { e2.remove(); }, 1100); })(el);
    }
  }

  // ============ v32.78 技能表现增强：按技能 / 元素分发视觉层（纯表现，不改数值） ============
  var SKILL_VFX_MAP = {
    // 剑气 / 斩击
    alloy_blade: 'slash', alloy_dagger: 'slash', slash_strike: 'slash', blade_dance: 'slash',
    reel_blade: 'slash', flash_blade: 'slash', form_strike: 'slash', blood_scythe: 'slash',
    form_shift: 'slash', blood_strike: 'slash', blood_assault: 'slash',
    // 雷电 / 电磁
    lightning_rod: 'lightning', shockwave: 'lightning', thunder_strike: 'lightning',
    charged_slash: 'lightning', emp_shield: 'lightning',
    // 火焰 / 爆炸
    fire_arrow: 'fire', firework_rocket: 'fire', magma_erupt: 'fire', dragon_breath: 'fire',
    lava_surge: 'fire', creeper_blast: 'fire', explode: 'fire', burn: 'fire',
    // 冰霜
    ice_wall: 'ice', ice_shield: 'ice', ice_chunk_impact: 'ice', freeze: 'ice',
    // 治疗 / 护盾 / 增益
    door_shield: 'shield', shield_staff: 'shield', shield_bash: 'shield', empower: 'shield',
    nature_blessing: 'heal', halo: 'heal', growth: 'heal', heart_flow: 'heal', totem: 'heal',
    // 暗影 / 虚空
    ender_pearl: 'void', blink_step: 'void', nameless_domain: 'void', dark_pulse: 'void',
    wither_field: 'void', sonic_boom: 'void', roar: 'void', devour: 'void', fangs: 'void',
    // 圣光 / 王国
    kingdom: 'holy', royal_scepter: 'holy', heritage: 'holy', glorious_days: 'holy',
    light_arrow: 'holy', holy_light: 'holy',
    // GOS 首领技能：每种首领招式独立配色
    iron_fist: 'slash', magma_erupt: 'fire', lava_surge: 'fire', fireball: 'fire',
    wail: 'slash', screech: 'void', echo_mark: 'void', sonic_boom: 'void',
    dark_pulse: 'void', skull_volley: 'void', wither_field: 'void',
    guided_shell: 'holy', shell_nova: 'holy', swoop: 'void',
    // v32.94 阎魔刀装备技能 + 连招特殊技
    yamato_slash: 'slash', yamato_thrust: 'slash', yamato_lift: 'slash',
    void_blade: 'void', samidare: 'slash', phantom_blade: 'void',
    dimensional_slash: 'void', dimensional_slash_max: 'void',
    // v33.61 蛇刃Him
    sh_dash: 'void', sh_sweep: 'slash', sh_heavy: 'slash', sh_charge: 'lightning',
    sh_bind: 'shield', sh_extend: 'void', sh_coil: 'void', sh_hook: 'void', sh_storm: 'void',
    // v33.73 SSR
    snot_bullet: 'water', snot_make: 'nature', thigh_slap: 'void', sneeze_cannon: 'wind',
    // v34.10 NULL 黑暗君主：全部技能走虚空/黑雾表现
    null_annihilate: 'void', null_smoke: 'void', null_spread: 'void', null_reign: 'void',
    null_nihil_burst: 'void'
  };
  function skillVfxKind(skillId, element) {
    if (SKILL_VFX_MAP[skillId]) return SKILL_VFX_MAP[skillId];
    var e = String(element || '');
    if (e === 'fire') return 'fire';
    if (e === 'ice' || e === 'frost') return 'ice';
    if (e === 'lightning' || e === 'electro' || e === 'thunder' || e === 'electric') return 'lightning';
    if (e === 'holy' || e === 'light') return 'holy';
    if (e === 'shadow' || e === 'void' || e === 'dark') return 'void';
    if (e === 'heal') return 'heal';
    return 'arcane';
  }
  function spawnVfxRing(targetId, kind, delay) {
    var c = pieceCenterInLayer(targetId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    var el = document.createElement('div');
    el.className = 'vfx-skill-ring vfx-' + kind;
    el.style.left = c.x + 'px';
    el.style.top = c.y + 'px';
    // v33.02 角色专属：技能光环按施法者角色主色渲染
    if (_fxCharId) { var _t = charTheme(_fxCharId); el.style.setProperty('--vc', _t.main); el.style.setProperty('--vg', _t.glow); }
    if (delay) el.style.animationDelay = delay + 's';
    layer.appendChild(el);
    setTimeout(function () { el.remove(); }, 1500 + (delay || 0) * 1000);
  }
  function spawnVfxStreak(targetId, kind) {
    var c = pieceCenterInLayer(targetId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    var el = document.createElement('div');
    el.className = 'vfx-skill-streak vfx-' + kind;
    el.style.left = c.x + 'px';
    el.style.top = c.y + 'px';
    el.style.setProperty('--rot', (Math.random() * 70 - 35).toFixed(1) + 'deg');
    // v33.02 角色专属：命中光束按施法者角色主色渲染
    if (_fxCharId) { var _t = charTheme(_fxCharId); el.style.setProperty('--vc', _t.main); el.style.setProperty('--vg', _t.glow); }
    layer.appendChild(el);
    setTimeout(function () { el.remove(); }, 900);
  }
  // v33.57 角色专属符号：每个 sigil 用一枚 unicode 符号表现角色身份，随技能演出浮现
  var SIGIL_GLYPH = {
    pick:'⛏', diamond:'◆', bow:'➶', fang:'🦷', sun:'☀', eye:'◉', blade:'⚔', skull:'☠',
    code:'⌘', flame:'🔥', twin:'◈', crown:'♛', mask:'🎭', rage:'✹', dagger:'🗡', trident:'🔱',
    snow:'❄', leaf:'🍃', cloak:'✦', creeper:'☣', moon:'☾', dragon:'🐉', bolt:'⚡',
    emerald:'💚', storm:'🌪', sword:'🗡', screen:'📺', puffer:'🐡', puppet:'🗿', star:'✧', snake:'🐍'
  };

  // v33.57 通用精致化：施法者脚底符文阵 + 上升光柱 + 角色专属符号。
  // 全部坐标取 pieceCenterInLayer（屏幕空间，已含 zoom），CSS 只 scale(--fxm)，禁乘 --fxz。
  // 节点走 fxTake/parkLater 对象池，保证 resetBattlePresentation/fxClearPools 能跨局清场。
  function spawnCasterSigil(casterId, theme, isUltimate) {
    var c = pieceCenterInLayer(casterId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    var glyph = SIGIL_GLYPH[theme.sigil] || '✧';

    // v33.65 新增 0) 施法瞬间闪光：角色主色径向爆闪，普通技能也有，强化出手反馈
    var flash = fxTake(layer);
    if (flash) {
      flash.className = 'vfx-cast-flash' + (isUltimate ? ' is-ult' : '');
      flash.style.left = c.x + 'px'; flash.style.top = c.y + 'px';
      flash.style.setProperty('--vc', theme.main);
      flash.style.setProperty('--vg', theme.glow);
      parkLater(flash, isUltimate ? 700 : 520);
    }
    // v33.65 新增 大招冲击波：施法者脚下双层外扩环，延迟于闪光出现
    if (isUltimate) {
      var shock = fxTake(layer);
      if (shock) {
        shock.className = 'vfx-ult-shock';
        shock.style.left = c.x + 'px'; shock.style.top = c.y + 'px';
        shock.style.setProperty('--vc', theme.main);
        shock.style.setProperty('--vg', theme.glow);
        shock.style.animationDelay = '0.08s';
        parkLater(shock, 1300);
      }
    }

    // 1) 旋转符文阵（双层圆环 + 内嵌符号）
    var rune = fxTake(layer);
    if (rune) {
      rune.className = 'vfx-rune' + (isUltimate ? ' is-ult' : '');
      rune.style.left = c.x + 'px'; rune.style.top = c.y + 'px';
      rune.style.setProperty('--vc', theme.main);
      rune.style.setProperty('--vg', theme.glow);
      rune.textContent = glyph;
      parkLater(rune, isUltimate ? 1500 : 1100);
    }
    // 2) 上升能量光柱（从脚下冲天）
    var pillar = fxTake(layer);
    if (pillar) {
      pillar.className = 'vfx-pillar' + (isUltimate ? ' is-ult' : '');
      pillar.style.left = c.x + 'px'; pillar.style.top = c.y + 'px';
      pillar.style.setProperty('--vc', theme.main);
      pillar.style.setProperty('--vg', theme.glow);
      parkLater(pillar, isUltimate ? 1200 : 900);
    }
    // 3) 符号向上飘散（大招 3 枚，普通 1 枚）
    var n = isUltimate ? 3 : 1;
    for (var i = 0; i < n; i++) {
      (function (idx) {
        var g = fxTake(layer);
        if (!g) return;
        g.className = 'vfx-sigil-rise' + (isUltimate ? ' is-ult' : '');
        g.style.left = c.x + 'px'; g.style.top = c.y + 'px';
        g.style.setProperty('--vc', theme.main);
        g.style.setProperty('--vg', theme.glow);
        g.style.setProperty('--sx', ((idx - (n - 1) / 2) * 26) + 'px');
        g.style.animationDelay = (idx * 0.12) + 's';
        g.textContent = glyph;
        parkLater(g, 1500 + idx * 120);
      })(i);
    }
  }

  // 命中目标：十字冲击 + 角色符号爆点，替代原来单薄的命中环
  function spawnHitCross(targetId, theme, kind, isUltimate, idx) {
    var c = pieceCenterInLayer(targetId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    var cross = fxTake(layer);
    if (cross) {
      cross.className = 'vfx-hit-cross' + (isUltimate ? ' is-ult' : '');
      cross.style.left = c.x + 'px'; cross.style.top = c.y + 'px';
      cross.style.setProperty('--vc', theme.main);
      cross.style.setProperty('--vg', theme.glow);
      cross.style.animationDelay = (idx * 0.05) + 's';
      parkLater(cross, 900 + idx * 50);
    }
    // v33.65 命中处追加外扩冲击环：让命中反馈更有层次，不再只有十字
    var halo = fxTake(layer);
    if (halo) {
      halo.className = 'vfx-hit-halo' + (isUltimate ? ' is-ult' : '');
      halo.style.left = c.x + 'px'; halo.style.top = c.y + 'px';
      halo.style.setProperty('--vc', theme.main);
      halo.style.setProperty('--vg', theme.glow);
      halo.style.animationDelay = (0.04 + idx * 0.05) + 's';
      parkLater(halo, 1000 + idx * 50);
    }
  }

  // ============ v33.90 漫画风技能特效：按角色风格族差异化 + 渐变 + 张力打击感 ============
  // 把每个角色主题 family 归入 6 大漫画视觉族；每族有独立的集中线/星形/描边语言，
  // 再叠加角色主色 --vc，做到「角色技能也有不同风格」。
  var MANGA_FAMILY_MAP = {
    // 锐利斩击：速度线 + V 字刀锋
    adventure:'slash', steel:'slash', sword:'slash', rage:'slash', chara:'slash', puppet:'slash',
    // 烈焰爆燃：放射集中线 + 爆星
    fire:'flame', boom:'flame', gold:'flame', volt:'flame', storm:'flame', dragon:'flame',
    // 冰霜结晶：棱面 + 冷光
    frost:'frost',
    // 虚空暗影：墨色晕染 + 裂纹
    void:'void', shadow:'void', wither:'void', glitch:'void', illusion:'void',
    // 圣光自然：星芒 + 光芒
    holy:'holy', nature:'holy', emerald:'holy', moon:'holy', toxic:'holy',
    // 其余（undertale / arcane）走奥术能量族
    undertale:'arcane', arcane:'arcane'
  };
  function mangaFamily(theme) {
    return MANGA_FAMILY_MAP[theme && theme.family] || 'arcane';
  }

  // ============ v33.91 角色专属普攻演出 + 重击强化 ============
  // 每个角色按 CHARACTER_THEMES 的 family / main / sigil 得到独有的普攻刀光色调与命中印记，
  // 叠加在原 createSwordSlash（中性刀光）之上；重击（暴击/≥15伤害）额外触发漫画冲击层。
  // 坐标统一走 pieceCenterInLayer（屏幕空间已含 zoom），长度类 CSS 只用 --fxm，节点走对象池。
  var SIGIL_GLYPH = {
    pick:'⛏', diamond:'◆', bow:'➶', fang:'✦', sun:'☀', eye:'◉', blade:'⚔', skull:'☠',
    code:'#', flame:'♨', twin:'❖', void:'✧', crown:'♛', mask:'◈', rage:'✹', dagger:'⚔',
    trident:'⚱', snow:'❄', leaf:'❧', cloak:'✥', creeper:'✣', moon:'☾', dragon:'✧', bolt:'⚡',
    emerald:'💠', screen:'▣', puffer:'✺', puppet:'✜', sword:'⚔', water:'≈', star:'✦', storm:'✺'
  };
  function atkProfile(attackerId) {
    var p = State.game && State.game.players && State.game.players.find(function (x) {
      return x && x.id === attackerId;
    });
    var theme = charTheme(p && (p.characterId || (p.character && p.character.id)));
    return {
      theme: theme,
      fam: mangaFamily(theme),
      glyph: SIGIL_GLYPH[theme.sigil] || '✦',
      main: theme.main,
      glow: theme.glow,
      rgb: theme.rgb
    };
  }
  // 角色专属普攻：在目标处绘制带角色主色的弧形刀光 + sigil 命中钉 + 双色迸射粒子
  function spawnSignatureAttack(attackerId, targetId, isHeavy) {
    // v34.06 水墨破阵：蝶一水墨皮肤普攻已在 handleAttackEvent 用墨点特效替代，避免叠彩色刀光
    if (casterHasInkSkin(attackerId) && State.game && State.game.players &&
      State.game.players.some(function (p) { return p.id === attackerId && p.characterId === 'lidie1'; })) return;
    var c = pieceCenterInLayer(targetId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    var prof = atkProfile(attackerId);
    var ang = angleBetween(attackerId, targetId, c);
    // 1) 角色专属弧形刀光（沿攻击方向，主色渐变）
    var arc = fxTake(layer);
    if (arc) {
      arc.className = 'vfx-atk-arc af-' + prof.fam + (isHeavy ? ' is-heavy' : '');
      arc.style.left = c.x + 'px'; arc.style.top = c.y + 'px';
      arc.style.setProperty('--vc', prof.main);
      arc.style.setProperty('--vg', prof.glow);
      arc.style.setProperty('--vr', prof.rgb);
      arc.style.setProperty('--aang', ang + 'deg');
      arc.style.animationDelay = '0.02s';
      parkLater(arc, 520);
    }
    // 2) sigil 命中钉：角色专属符号，短暂浮现后消散
    var mark = fxTake(layer);
    if (mark) {
      mark.className = 'vfx-atk-sigil af-' + prof.fam + (isHeavy ? ' is-heavy' : '');
      mark.style.left = c.x + 'px'; mark.style.top = c.y + 'px';
      mark.style.setProperty('--vc', prof.main);
      mark.style.setProperty('--vg', prof.glow);
      mark.textContent = prof.glyph;
      mark.style.animationDelay = '0.05s';
      parkLater(mark, 560);
    }
    // 3) 柔和迸射粒子：少量低透明，贴合棋盘不喧宾夺主（FX.burst 无 color 参数，用 alpha 收敛）
    if (window.FX) {
      try {
        window.FX.burst(c.x, c.y, 'spark', isHeavy ? 9 : 5,
          { speed: isHeavy ? 130 : 90, spread: Math.PI * 2, alpha: 0.55, sizeMul: 0.8 });
      } catch (e) {}
    }
  }
  // 重击强化：漫画冲击层——超大墨色描边星爆 + 双层集中线 + 刚性冲击环，仅暴击/高伤触发
  function spawnHeavyImpact(targetId, isCritical) {
    var c = pieceCenterInLayer(targetId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    // 重击取目标最近受击时的攻击者主题；无则从目标自身主题兜底，保证颜色合理
    var prof = atkProfile((window._lastAttackerId != null) ? window._lastAttackerId : targetId);
    // 1) 巨型星爆（clip-path 多角星 + 墨色描边 + 高光芯）
    var star = fxTake(layer);
    if (star) {
      star.className = 'vfx-heavy-star hf-' + prof.fam + (isCritical ? ' is-crit' : '');
      star.style.left = c.x + 'px'; star.style.top = c.y + 'px';
      star.style.setProperty('--vc', prof.main);
      star.style.setProperty('--vg', prof.glow);
      star.style.setProperty('--mrot', (Math.random() * 60 - 30).toFixed(1) + 'deg');
      parkLater(star, 760);
    }
    // 2) 双层集中线（外圈慢、内圈快，形成冲击纵深）
    [0, 0.07].forEach(function (delay, i) {
      var lines = fxTake(layer);
      if (lines) {
        lines.className = 'vfx-heavy-lines hf-' + prof.fam + (i ? ' is-inner' : '');
        lines.style.left = c.x + 'px'; lines.style.top = c.y + 'px';
        lines.style.setProperty('--vc', prof.main);
        lines.style.setProperty('--vg', prof.glow);
        lines.style.setProperty('--mrot', (Math.random() * 90 - 45).toFixed(1) + 'deg');
        lines.style.animationDelay = delay + 's';
        parkLater(lines, 800 + delay * 1000);
      }
    });
    // 3) 刚性冲击环
    var ring = fxTake(layer);
    if (ring) {
      ring.className = 'vfx-heavy-ring hf-' + prof.fam;
      ring.style.left = c.x + 'px'; ring.style.top = c.y + 'px';
      ring.style.setProperty('--vc', prof.main);
      ring.style.setProperty('--vg', prof.glow);
      parkLater(ring, 720);
    }
  }
  function angleBetween(attackerId, targetId, targetCenter) {
    var a = pieceCenterInLayer(attackerId);
    if (!a || !targetCenter) return 0;
    return Math.atan2(targetCenter.y - a.y, targetCenter.x - a.x) * 180 / Math.PI;
  }
  // v33.93 天机屠龙炮专属特效：炮口蓄能光球 → 贯穿光束 → 命中龙形星爆 + 冲击环 + 火星迸射。
  // 坐标取 pieceCenterInLayer（屏幕空间已含 zoom），长度类 CSS 只用 --fxm；节点走对象池跨局清场。
  function playDragonCannonFx(casterId, targetId) {
    var from = pieceCenterInLayer(casterId);
    var to = pieceCenterInLayer(targetId);
    var layer = $('effects-layer');
    if (!to || !layer) return;
    // 炮手缺失时以目标正上方作光束起点，保证命中演出仍在
    if (!from) from = { x: to.x, y: to.y - 120 };
    var dx = to.x - from.x, dy = to.y - from.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ang = Math.atan2(dy, dx) * 180 / Math.PI;
    // 1) 炮口蓄能光球
    var muzzle = fxTake(layer);
    if (muzzle) {
      muzzle.className = 'dc-muzzle';
      muzzle.style.left = from.x + 'px'; muzzle.style.top = from.y + 'px';
      parkLater(muzzle, 520);
    }
    // 2) 贯穿光束：炮口→目标，长度用 --fxm（屏幕空间缩放），旋转到目标方向
    var beam = fxTake(layer);
    if (beam) {
      beam.className = 'dc-beam';
      beam.style.left = from.x + 'px'; beam.style.top = from.y + 'px';
      beam.style.setProperty('--dclen', len.toFixed(1) + 'px');
      beam.style.setProperty('--dcrot', ang.toFixed(1) + 'deg');
      parkLater(beam, 620);
    }
    // 3) 命中龙形星爆（延后到光束抵达）
    setTimeout(function () {
      if (!to || !layer || !$('effects-layer')) return;
      var burst = fxTake(layer);
      if (burst) {
        burst.className = 'dc-burst';
        burst.style.left = to.x + 'px'; burst.style.top = to.y + 'px';
        parkLater(burst, 780);
      }
      var ring = fxTake(layer);
      if (ring) {
        ring.className = 'dc-ring';
        ring.style.left = to.x + 'px'; ring.style.top = to.y + 'px';
        parkLater(ring, 760);
      }
      // 火星迸射（低透明，贴合场景）
      if (window.FX) {
        try { window.FX.burst(to.x, to.y, 'fire', 22, { speed: 200, spread: Math.PI * 2, alpha: 0.7, sizeMul: 1.1 }); } catch (e) {}
      }
    }, 380);
  }
  // v33.91 测试钩子：暴露角色专属普攻映射 + 触发演示，供专项断言与视觉验证
  try {
    window.__mangaTest = {
      family: mangaFamily, map: MANGA_FAMILY_MAP, sigilGlyph: SIGIL_GLYPH,
      profile: atkProfile,
      burst: function (pieceId, famName, isUltimate) {
        var demoTheme = { main: '#c77dff', glow: 'rgba(180,100,255,.85)', family: famName || 'void' };
        var inv = {}; for (var k in MANGA_FAMILY_MAP) inv[MANGA_FAMILY_MAP[k]] = k;
        demoTheme.family = inv[famName] || famName || 'void';
        spawnMangaBurst(pieceId, demoTheme, 'slash', !!isUltimate, 'hit', 0);
      },
      attack: function (pieceId, isHeavy) { spawnSignatureAttack(pieceId, pieceId, !!isHeavy); },
      heavy: function (pieceId, isCrit) { spawnHeavyImpact(pieceId, !!isCrit); }
    };
  } catch (e) {}
  // 施法起手 / 命中爆点：漫画放射集中线 + 星形爆点 + 墨色描边冲击环。
  // 坐标取 pieceCenterInLayer（屏幕空间已含 zoom），长度类 CSS 只用 --fxm；节点走对象池。
  function spawnMangaBurst(pieceId, theme, kind, isUltimate, mode, idx) {
    var c = pieceCenterInLayer(pieceId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    var fam = mangaFamily(theme);
    var delay = (idx || 0) * 0.05 + (mode === 'hit' ? 0.06 : 0);
    // 1) 放射集中线（漫画张力核心）：命中必定出现，施法仅大招出现
    if (mode === 'hit' || isUltimate) {
      var lines = fxTake(layer);
      if (lines) {
        lines.className = 'vfx-manga-lines mf-' + fam + (isUltimate ? ' is-ult' : '');
        lines.style.left = c.x + 'px'; lines.style.top = c.y + 'px';
        lines.style.setProperty('--vc', theme.main);
        lines.style.setProperty('--vg', theme.glow);
        lines.style.setProperty('--mrot', (Math.random() * 90 - 45).toFixed(1) + 'deg');
        lines.style.animationDelay = delay + 's';
        parkLater(lines, 720 + delay * 1000);
      }
    }
    // 2) 星形爆点（命中瞬间的高光钉）：clip-path 多角星，白芯 + 角色色渐变
    if (mode === 'hit') {
      var star = fxTake(layer);
      if (star) {
        star.className = 'vfx-manga-star mf-' + fam + (isUltimate ? ' is-ult' : '');
        star.style.left = c.x + 'px'; star.style.top = c.y + 'px';
        star.style.setProperty('--vc', theme.main);
        star.style.setProperty('--vg', theme.glow);
        star.style.setProperty('--mrot', (Math.random() * 40 - 20).toFixed(1) + 'deg');
        star.style.animationDelay = delay + 's';
        parkLater(star, 620 + delay * 1000);
      }
    }
    // 3) 墨色描边冲击环：黑色粗描边 + 角色色内环，漫画「击」字感
    var ring = fxTake(layer);
    if (ring) {
      ring.className = 'vfx-manga-ring mf-' + fam + (isUltimate ? ' is-ult' : '');
      ring.style.left = c.x + 'px'; ring.style.top = c.y + 'px';
      ring.style.setProperty('--vc', theme.main);
      ring.style.setProperty('--vg', theme.glow);
      ring.style.animationDelay = delay + 's';
      parkLater(ring, 680 + delay * 1000);
    }
  }

  // 施法者蓄力环 + 元素粒子；每个命中目标追加命中环、光束与迸发粒子
  // v33.57：叠加角色专属符文阵 / 光柱 / 符号 / 命中十字，全角色通用精致化
  // v33.90：叠加漫画风集中线 / 星形爆点 / 描边冲击环（按角色风格族差异化）
  function playSkillVfx(d, skillId, isUltimate, targets) {
    if (!State.game || !State.game.players) return;
    var kind = skillVfxKind(skillId, d && d.element);
    // 直接从施法者 playerId 取角色主题，不依赖可能被并发事件污染的全局 _fxCharId
    var caster = (State.game.players || []).find(function (p) { return p && p.id === d.playerId; });
    var theme = charTheme(caster && (caster.characterId || (caster.character && caster.character.id)));
    spawnVfxRing(d.playerId, kind, 0);
    if (isUltimate) spawnVfxRing(d.playerId, kind, 0.18);
    spawnCasterSigil(d.playerId, theme, isUltimate);
    spawnMangaBurst(d.playerId, theme, kind, isUltimate, 'cast', 0);
    var c0 = pieceCenterInLayer(d.playerId);
    // v33.65 保持粒子数量不变：仅以细节层（闪光/冲击波/命中环）增强，不放大、不增密
    if (c0) spawnBurstAt(c0.x, c0.y, 'vfx-' + kind, isUltimate ? 18 : 9);
    (targets || []).slice(0, 6).forEach(function (t, idx) {
      if (!t || t.id == null) return;
      spawnVfxRing(t.id, kind, 0.08 + idx * 0.05);
      spawnVfxStreak(t.id, kind);
      spawnHitCross(t.id, theme, kind, isUltimate, idx);
      spawnMangaBurst(t.id, theme, kind, isUltimate, 'hit', idx);
      var ct = pieceCenterInLayer(t.id);
      if (ct) spawnBurstAt(ct.x, ct.y, 'vfx-' + kind, 7);
    });
  }

  // v33.66 大量伤害溅血：单次高伤害命中时喷出成片红色血滴 + 命中血雾。
  // 坐标来自 pieceCenterInLayer（屏幕空间已含 zoom），长度类 CSS 只用 --fxm；
  // 血滴走 fxTake/parkLater 对象池，跨局自动清场。threshold 由调用方按伤害判定。
  var BLOOD_SPLASH_THRESHOLD = 15; // 单次伤害≥15 视为"大量伤害"
  function spawnBloodSplash(targetId, damage) {
    if (!fxUnitInVision(targetId)) return; // v34.15 视野外不显示溅血
    var c = pieceCenterInLayer(targetId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    var heavy = (damage || 0) >= 30;
    // 命中中心血雾
    var burst = fxTake(layer);
    if (burst) {
      burst.className = 'vfx-blood-burst';
      burst.style.left = c.x + 'px'; burst.style.top = c.y + 'px';
      parkLater(burst, 700);
    }
    // 四散血滴：普通12颗 / 重击20颗，重击额外加4颗大血滴
    var n = heavy ? 20 : 12;
    for (var i = 0; i < n; i++) {
      var el = fxTake(layer);
      if (!el) break;
      var ang = Math.random() * Math.PI * 2;
      var dist = (heavy ? 34 : 24) + Math.random() * (heavy ? 46 : 30);
      el.className = 'vfx-particle vfx-blood-splash' + (heavy && i % 4 === 0 ? ' is-heavy' : '');
      el.style.left = c.x + 'px'; el.style.top = c.y + 'px';
      el.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      // 向上抛射为主，带重力回落（终点 y 略大于起点）
      el.style.setProperty('--dy', ((Math.sin(ang) * dist * 0.7) - 8).toFixed(1) + 'px');
      el.style.setProperty('--br', Math.round(120 + Math.random() * 180) + 'deg');
      el.style.setProperty('--bsd', (0.62 + Math.random() * 0.3).toFixed(2) + 's');
      el.style.animationDelay = (Math.random() * 0.07).toFixed(2) + 's';
      parkLater(el, 1100);
    }
  }

  // ============ v32.67 皮肤专属特效（仅装配对应皮肤时追加，不影响原特效） ============
  // 施放者当前装备的皮肤 id
  function casterSkinOf(playerId) {
    if (!State.game || !State.game.players) return '';
    var gp = State.game.players.find(function (p) { return p.id === playerId; });
    return (gp && gp.equippedSkin) || '';
  }

  // v33.45 通用死亡特效皮肤：破碎/击破/抹杀。玩家装配后，场上「任意角色」死亡都由它接管死亡溶解演出，
  // 不再局限于玩家自己死亡；未装配时才回退到死亡方自己的皮肤（v33.37 兼容）。
  // 坐标由 pieceCenterInLayer 取屏幕空间中心（已含棋盘 zoom），CSS 只 scale(--fxm)。
  // 节点挂到 #game-screen 顶层（z-index:79，高于手牌栏），不被 board-container(z-index:1) 压平。
  // 返回 true 表示该死亡者已由皮肤接管死亡演出（renderPieces 跳过 .piece-die-out 溶解）。
  function playKillSkinFx(victimId, skinId) {
    var cls = null, life = 3200;
    if (skinId === 'skin-kill-shatter') cls = 'kill-shatter';
    else if (skinId === 'skin-kill-breach') cls = 'kill-breach';
    else if (skinId === 'skin-kill-erase') cls = 'kill-erase';
    else if (skinId === 'skin-chara-killer-shadow') cls = 'kill-bloodexp'; // 杀戮之影击杀爆血（兼容）
    if (!cls) return false;
    var c = pieceCenterInLayer(victimId);
    // v33.37：顶层容器——game-screen 是 footer 的父级，z-index 直接参与战斗层叠，死亡特效置顶显示
    var layer = $('game-screen') || $('effects-layer');
    if (!c || !layer) return false;
    var el = document.createElement('div');
    el.className = 'kill-skin-fx ' + cls;
    el.style.left = c.x + 'px'; el.style.top = c.y + 'px';
    // 棋子屏幕边长（已含 zoom）：剑尺寸与棋子对齐，碎片尺度随之自适应
    var ps = Math.max(28, Math.min(80, c.size || 48));
    el.style.setProperty('--piece-size', Math.round(ps) + 'px');
    if (cls === 'kill-shatter') {
      // v33.55 破碎：大量蓝色不规则碎片，先爆裂再受重力散落一地，几秒后淡出
      var shards = '';
      var sCnt = 34;
      for (var i = 0; i < sCnt; i++) {
        var a = (Math.PI * 2 * i) / sCnt + Math.random() * 0.5;
        var spread = (0.5 + Math.random() * 0.9) * ps; // 水平散落距离
        var lift = -(0.5 + Math.random() * 0.8) * ps;  // 先向上抛
        var fall = (1.2 + Math.random() * 0.9) * ps;   // 再落地
        var rot = Math.round((Math.random() * 2 - 1) * 540);
        var sz = Math.round(4 + Math.random() * 7);
        shards += '<i style="--kx:' + Math.round(Math.cos(a) * spread) + 'px;--kup:' + Math.round(lift) +
          'px;--kfall:' + Math.round(fall) + 'px;--kr:' + rot + 'deg;--ksz:' + sz +
          'px;--kd:' + Math.round(Math.random() * 120) + 'ms"></i>';
      }
      el.innerHTML = shards + '<b class="ks-core"></b><b class="ks-ground"></b>';
    } else if (cls === 'kill-erase') {
      // v33.55 抹杀：金色粒子被斜向风吹散、斜飞向天空，带摆动流动感
      var motes = '';
      var eCnt = 30;
      for (var j = 0; j < eCnt; j++) {
        var ex = (Math.random() * 2 - 1) * ps * 0.6;
        var ey = (Math.random() * 2 - 1) * ps * 0.6;
        var wind = (0.8 + Math.random() * 1.2) * ps;   // 向右上风
        var rise = (1.6 + Math.random() * 1.4) * ps;   // 斜飞向天
        var sway = Math.round(8 + Math.random() * 18); // 横向摆动幅度
        var esz = Math.round(3 + Math.random() * 6);
        motes += '<i style="--ex:' + Math.round(ex) + 'px;--ey:' + Math.round(ey) +
          'px;--wind:' + Math.round(wind) + 'px;--rise:' + Math.round(rise) +
          'px;--sway:' + sway + 'px;--esz:' + esz + 'px;--kd:' + Math.round(Math.random() * 220) + 'ms"></i>';
      }
      el.innerHTML = motes + '<b class="ke-soul"></b>';
    } else if (cls === 'kill-breach') {
      // v33.55 击破：剑与棋子等大，落到棋子中心将其击碎
      el.innerHTML = '<b class="kb-sword"><i class="kb-blade"></i><i class="kb-guard"></i><i class="kb-hilt"></i></b>' +
        '<b class="kb-impact"></b><b class="kb-debris"></b>';
    }
    layer.appendChild(el);
    // v33.37：标记该死亡者由皮肤接管死亡溶解，避免 .piece-die-out 与 3 秒演出叠放
    State._deathSkinVictims = State._deathSkinVictims || {};
    State._deathSkinVictims[String(victimId)] = true;
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
      if (State._deathSkinVictims) delete State._deathSkinVictims[String(victimId)];
    }, life + 150);
    return true;
  }
  // 棋子/召唤物中心坐标（effects-layer 坐标系）
  function pieceCenterInLayer(targetId) {
    var anchor = $('piece-' + targetId) || $('summon-' + targetId);
    var container = $('board-container');
    if (!anchor || !container) return null;
    var r = anchor.getBoundingClientRect();
    var cr = container.getBoundingClientRect();
    // v34.16：视野隐藏(.vision-hidden → display:none)的棋子自身隐藏，返回 null 避免特效落到左上角；
    // 仅判棋子自身 display，兼容历史测试在隐藏父容器里注入人工棋子的夹具
    if (getComputedStyle(anchor).display === 'none') return null;
    // v33.55：附带棋子屏幕边长（已含 zoom），供击破剑尺寸与棋子对齐
    return { x: r.left - cr.left + r.width / 2, y: r.top - cr.top + r.height / 2, size: r.width || 48 };
  }
  // v34.31 普攻特效坐标加固：隐藏/零尺寸棋子不得产出 (0,0) 左上角特效
  function fxPieceRect(el) {
    if (!el || !el.getBoundingClientRect) return null;
    if (getComputedStyle(el).display === 'none') return null;
    var r = el.getBoundingClientRect();
    return (r.width > 0 && r.height > 0) ? r : null;
  }
  // 粒子环绕敌人（末影龙MC战纪·龙息）：彩色圆点绕目标旋转后消散
  function spawnSkinOrbitFx(targetId, cls, dots) {
    var c = pieceCenterInLayer(targetId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    var n = dots || 8;
    var ring = document.createElement('div');
    ring.className = 'skin-orbit ' + (cls || '');
    ring.style.left = c.x + 'px';
    ring.style.top = c.y + 'px';
    for (var i = 0; i < n; i++) {
      var d = document.createElement('span');
      d.className = 'skin-orbit-dot';
      d.style.setProperty('--a', (360 / n * i) + 'deg');
      d.style.animationDelay = (i * 0.04) + 's';
      ring.appendChild(d);
    }
    layer.appendChild(ring);
    setTimeout(function () { ring.remove(); }, 1500);
  }
  // 爆血粒子（末影龙MC战纪·吞噬）：目标位置两波红色血雾迸发
  function spawnSkinBloodFx(targetId) {
    var c = pieceCenterInLayer(targetId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    spawnBurstAt(c.x, c.y, 'vfx-blood', 16);
    setTimeout(function () { spawnBurstAt(c.x, c.y, 'vfx-blood', 10); }, 200);
    spawnBurstAt(c.x, c.y, 'vfx-blue', 6);
  }
  // 矿车拉拽（愤怒的史蒂夫·矿车）：蓝色粒子从四周向目标收拢
  function spawnSkinPullFx(targetId) {
    var c = pieceCenterInLayer(targetId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    for (var i = 0; i < 12; i++) {
      var el = document.createElement('span');
      el.className = 'vfx-blue skin-pull';
      var ang = Math.random() * Math.PI * 2;
      var dist = 28 + Math.random() * 26;
      el.style.left = (c.x + Math.cos(ang) * dist) + 'px';
      el.style.top = (c.y + Math.sin(ang) * dist) + 'px';
      el.style.setProperty('--dx', (-Math.cos(ang) * dist).toFixed(1) + 'px');
      el.style.setProperty('--dy', (-Math.sin(ang) * dist * 0.6).toFixed(1) + 'px');
      el.style.setProperty('--delay', '0s');
      layer.appendChild(el);
      (function (e2) { setTimeout(function () { e2.remove(); }, 1100); })(el);
    }
  }
  // 蓝色爆炸（凋灵MC战纪·凋灵之首）：蓝色核心闪光 + 冲击波 + 蓝色粒子
  function spawnSkinBlueExplosion(targetId) {
    var c = pieceCenterInLayer(targetId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    var core = document.createElement('div');
    core.className = 'sk-blue-core';
    core.style.left = c.x + 'px';
    core.style.top = c.y + 'px';
    layer.appendChild(core);
    setTimeout(function () { core.remove(); }, 700);
    var wave = document.createElement('div');
    wave.className = 'sk-blue-wave';
    wave.style.left = c.x + 'px';
    wave.style.top = c.y + 'px';
    layer.appendChild(wave);
    setTimeout(function () { wave.remove(); }, 950);
    spawnBurstAt(c.x, c.y, 'vfx-blue', 14);
  }

  // 雷击落点：目标位置竖向闪电柱 + 电光迸发
  function spawnStormStrikeFx(targetId) {
    var anchor = $('piece-' + targetId) || $('summon-' + targetId);
    var layer = $('effects-layer');
    if (!layer) return;
    var container = $('board-container');
    var x, y;
    if (anchor && container) {
      var r = anchor.getBoundingClientRect();
      var cr = container.getBoundingClientRect();
      x = r.left - cr.left + r.width / 2;
      y = r.top - cr.top + r.height / 2;
    } else { return; }
    var bolt = document.createElement('div');
    bolt.className = 'storm-bolt';
    bolt.style.left = x + 'px';
    bolt.style.top = y + 'px';
    layer.appendChild(bolt);
    setTimeout(function() { bolt.remove(); }, 700);
    spawnBurstAt(x, y, 'vfx-spark', 14);
  }

  // 祭坛增益：占领者脚下金色波纹
  function spawnAltarBuffFx(playerId) {
    var anchor = $('piece-' + playerId);
    if (!anchor) return;
    var ring = document.createElement('div');
    ring.className = 'altar-buff-ring';
    anchor.appendChild(ring);
    setTimeout(function() { ring.remove(); }, 900);
  }

  // 地形改造粒子：煮沸=火星上溅 / 浇灭=蒸汽上浮
  function spawnTerrainParticles(x, y, kind) {
    var board = $('game-board');
    if (!board) return;
    var cellEl = board.querySelector('.board-cell[data-x="' + x + '"][data-y="' + y + '"]');
    if (!cellEl) return;
    var r = cellEl.getBoundingClientRect();
    var container = $('board-container');
    if (!container) return;
    var cr = container.getBoundingClientRect();
    spawnBurstAt(r.left - cr.left + r.width / 2, r.top - cr.top + r.height / 2, kind === 'spark' ? 'vfx-ember' : 'vfx-steam', kind === 'spark' ? 16 : 12);
  }

  // ============ 渲染棋盘 ============
  var _boardCellsReady = false;
  // v33.77 大地图框架优化：按 [y][x] 缓存格子 DOM，renderTerrainStates 不再对每格做 querySelector
  var _cellElCache = [];
  var _lastCellSize = 0;
  var _lastBoardKey = ''; // v32.50 棋盘样式签名（列x行@格子尺寸），未变化时跳过 DOM 写入
  var _pLayerPos = null;  // v1.0.4 pieces-layer 相对棋盘的原点缓存（避免每帧 offsetLeft 强制同步布局）
  var _boardSettleTimer = null; // v32.53 布局稳定后校准定时器

  // ============ v32.89 战斗 UI 布局缓存 ============
  // 实测每条 game_update 触发 11 次 getBoundingClientRect / 约 23 次 Layout，
  // 其中 renderBoard 的 4 次浮层测量 + syncUltSlotSafeArea 的 1 次是纯重复读取。
  // 浮层尺寸只在窗口或内容变化时改变 → 交给 ResizeObserver 维护缓存，渲染热路径零 rect 读。
  var _chromeDims = null;
  var _chromeRO = null;
  var _chromeROPending = false;
  var _boardCalibrated = false;
  var _lastVzKey = null;

  function invalidateBoardLayout() {
    _chromeDims = null;
    _lastBoardKey = '';
    _pLayerPos = null; // v1.0.4 布局失效同步作废棋子层原点缓存
    // v34.31：布局失效时同步作废旧棋盘 rect 缓存，避免普攻特效按旧原点偏移到左上角
    if (typeof clearBoardRectCache === 'function') clearBoardRectCache();
  }

  function getChromeDims() {
    if (_chromeDims) return _chromeDims;
    var topEl = $('battle-top');
    var botEl = $('battle-bottom');
    var leftEl = document.querySelector('#game-screen .battle-left');
    var rightEl = document.querySelector('#game-screen .battle-right');
    var cEl = $('board-container');
    // v34.29：漫画风 BOSS 血条移到顶栏下缘，计入顶部占用高度让棋盘/左右栏自动避让，避免压住「结束回合」
    var topH = topEl ? topEl.getBoundingClientRect().height : 0;
    var bossBarEl = $('gos-boss-bar');
    var bossBarH = (bossBarEl && bossBarEl.getBoundingClientRect().height > 0)
      ? bossBarEl.getBoundingClientRect().height : 0;
    // v34.29：操作提示贴在手牌上沿（bottom:100% 不计入底栏高度），只计入超出底栏上沿的部分，避免压住棋盘又不过度挤占棋盘高度
    var hintEl = $('action-hint');
    var hintH = 0;
    if (hintEl && hintEl.offsetParent !== null) {
      var _hr = hintEl.getBoundingClientRect();
      var _br = botEl ? botEl.getBoundingClientRect() : null;
      hintH = _br ? Math.max(0, _br.top - _hr.top) : _hr.height;
    }
    _chromeDims = {
      topH: topH,
      th: topH + bossBarH,
      bh: (botEl ? botEl.getBoundingClientRect().height : 0) + hintH,
      lw: leftEl ? leftEl.getBoundingClientRect().width : 0,
      rw: rightEl ? rightEl.getBoundingClientRect().width : 0,
      cw: cEl ? cEl.clientWidth : window.innerWidth,
      ch: cEl ? cEl.clientHeight : window.innerHeight
    };
    installChromeObserver(topEl, botEl, leftEl, rightEl, cEl);
    return _chromeDims;
  }

  function installChromeObserver(topEl, botEl, leftEl, rightEl, cEl) {
    if (_chromeRO || typeof ResizeObserver === 'undefined') return;
    try {
      _chromeRO = new ResizeObserver(function () {
        var old = _chromeDims;
        invalidateBoardLayout();
        clearBoardRectCache();
        if (_chromeROPending) return;
        _chromeROPending = true;
        requestAnimationFrame(function () {
          _chromeROPending = false;
          if (!State.game) return;
          var now = getChromeDims();
          // 尺寸其实没变（例如只有子元素内容抖动）就不重渲染，避免 RO ↔ render 循环
          if (old && old.th === now.th && old.bh === now.bh && old.lw === now.lw &&
              old.rw === now.rw && old.cw === now.cw && old.ch === now.ch) return;
          // 底栏高度变化会顶到大招按钮：用新缓存值让位，不再额外 rect 读
          syncUltSlotSafeArea();
          scheduleUIRender();
        });
      });
      [topEl, botEl, leftEl, rightEl, cEl].forEach(function (el) { if (el) _chromeRO.observe(el); });
    } catch (e) { _chromeRO = null; }
  }
  // V25 保卫村庄：棋盘尺寸动态化（常规8x8，村庄20x7）
  function boardCols() { return (State.game && State.game.board && State.game.board[0]) ? State.game.board[0].length : 8; }
  function boardRows() { return (State.game && State.game.board) ? State.game.board.length : 8; }
  function renderBoard() {
    const board = $('game-board');
    
    // v32.53 布局重构：不再用 innerWidth<768 分叉（横屏手机宽 844 会误判成 PC 走死 50px），
    // 一律按 board-container 的真实可用空间等比缩放 —— 棋盘永远正方形、完整显示、绝不裁切。
    const container = $('board-container');
    let availW, availH, _boardDims = null;
    if (container && container.clientWidth > 0) {
      // v32.53 叠加式布局：棋盘铺满全屏，但顶/底栏 + 左右信息栏是浮在上面的，
      // 必须把浮层实际占用高度扣掉，否则地图会被 UI 遮住（"完整显示"的核心）
      // v32.89：浮层/容器尺寸走 ResizeObserver 缓存，热路径零强制同步布局读
      const dims = getChromeDims();
      _boardDims = dims;
      // v33.16 地图最大化：呼吸空间 14→8，把更多高度让给棋盘（浮层仍不透明，棋盘不会越界）
      const pad = 8;
      availW = dims.cw - dims.lw - dims.rw - pad;
      availH = dims.ch - dims.th - dims.bh - pad;
      // v33.16 遮挡修复：board-wrapper 原用 CSS 固定 top:56/bottom:88，但真实 HUD 高达
      // 99/128，导致棋盘底部被底栏盖住。按实测高度让棋盘容器严格落在两栏之间的空隙，
      // 棋盘在其中居中后自然留出呼吸空间；仅在值变化时写 DOM（board-wrapper 不在 RO 观察集内，无循环）。
      try {
        var _bwEl = $('board-wrapper');
        if (_bwEl && dims.th > 0 && dims.bh > 0) {
          var _bwTop = Math.ceil(dims.th) + 'px';
          var _bwBot = Math.ceil(dims.bh) + 'px';
          if (_bwEl.style.top !== _bwTop) _bwEl.style.top = _bwTop;
          if (_bwEl.style.bottom !== _bwBot) _bwEl.style.bottom = _bwBot;
        }
      } catch (e) {}
    } else {
      availW = window.innerWidth - 16;
      const fixedHeight = window.innerWidth < 480 ? 200 : 210;
      availH = window.innerHeight - fixedHeight;
    }
    const bCols = boardCols();
    const bRows = boardRows();
    // 格子边长 = cellSize + 1（1px gap），所以每边要多减 1px
    const maxByWidth = Math.floor(availW / bCols) - 1;
    const maxByHeight = Math.floor(availH / bRows) - 1;
    let cellSize = Math.min(maxByWidth, maxByHeight);
    // v33.16 地图最大化：上限 50→64，让大屏/横屏手机能显示更大的格子（下限仍 18 保证不裁切）
    cellSize = Math.max(18, Math.min(cellSize, 64));
    State.cellSize = cellSize;

    // v33.75 后期章节大地图：加视觉精致化 class（只改边框/阴影/圆角，不动格子尺寸与坐标）
    if (bCols >= 12 || bRows >= 10) board.classList.add('large-grid');
    else board.classList.remove('large-grid');

    // v32.50 性能：格子尺寸/列数没变就不碰 DOM（此前每帧都写 --cell-size + gridTemplateColumns，
    // 会强制整张棋盘重新布局，AI 连招/拖动时明显掉帧）
    var _boardKey = boardCols() + 'x' + boardRows() + '@' + cellSize;
    var _boardStyleDirty = (_boardKey !== _lastBoardKey);
    _lastBoardKey = _boardKey;
    if (_boardStyleDirty) {
      document.documentElement.style.setProperty('--cell-size', cellSize + 'px');
      // v34.29 局内 UI 边缘嵌合：暴露棋盘实际像素宽，让左右信息栏贴住棋盘左右边缘
      var _boardW = bCols * (cellSize + 1) - 1;
      document.documentElement.style.setProperty('--board-w', _boardW + 'px');
      // v34.30 卡牌信息/大招锚定屏幕最右：把棋盘水平居中到「左栏预留～右栏预留」安全带，避免窄屏压边
      var _d = _boardDims;
      var _shiftX = _d ? Math.round((_d.lw + 2) + Math.max(0, (_d.cw - _d.rw - 2 - _d.lw - 2 - _boardW) / 2) - (_d.cw - _boardW) / 2) : 0;
      document.documentElement.style.setProperty('--board-shift-x', _shiftX + 'px');
      board.style.gridTemplateColumns = `repeat(${boardCols()}, ${cellSize}px)`;
      if (typeof applyZoom === 'function') applyZoom();
    }
    
    // 仅首次创建棋盘格子，后续不重建
    if (!_boardCellsReady) {
      _cellElCache = []; // v33.77：重建时清空索引，写入 [y][x]
      State.game.board.forEach((row, y) => {
        _cellElCache[y] = [];
        row.forEach((cell, x) => {
          const cellEl = document.createElement('div');
          cellEl.className = `board-cell ${cell.id}`;
          cellEl.style.width = cellSize + 'px';
          cellEl.style.height = cellSize + 'px';
          cellEl.dataset.x = x;
          cellEl.dataset.y = y;
          cellEl.onclick = () => onCellClick(x, y);
          cellEl.oncontextmenu = (e) => { e.preventDefault(); };
          board.appendChild(cellEl);
          _cellElCache[y][x] = cellEl; // v33.77 直接索引，省去全盘 querySelector
        });
      });
      _boardCellsReady = true;
    } else if (cellSize !== _lastCellSize) {
      // 尺寸变化时仅更新格子大小
      const cells = board.querySelectorAll('.board-cell');
      cells.forEach(c => {
        c.style.width = cellSize + 'px';
        c.style.height = cellSize + 'px';
      });
    }
    var _cellsResized = (cellSize !== _lastCellSize);
    _lastCellSize = cellSize;

    // v32.53 → v32.89：浮层内容渲染完成会改变高度，首次计算可能拿到偏小旧值。
    // 改为整局只校准一次（后续尺寸变化交给 ResizeObserver），避免每 400ms 一次全量重渲染。
    if (!_boardCalibrated && !_boardSettleTimer) {
      _boardSettleTimer = setTimeout(function () {
        _boardSettleTimer = null;
        _boardCalibrated = true;
        invalidateBoardLayout();
        try { if (State.game && State.game.board) scheduleUIRender(); } catch (e) {}
      }, 400);
    }
    // v32.45b 角色位置偏移修复：board-wrapper 是 flex 居中容器，game-board 被居中，
    // 但 pieces-layer 是 inset:0 覆盖整个 wrapper 的绝对层，棋子坐标从 wrapper 左上角起算。
    // 棋盘小于容器时（横屏常见）棋子会系统性偏离格子 → 把 pieces-layer 原点对齐到格子内容原点。
    try {
      var _pLayer = $('pieces-layer');
      if (_pLayer) {
        // v1.0.4 性能：offsetLeft/offsetTop 读取会强制同步布局（前面刚写完棋子/格子样式）。
        // 布局未失效（棋盘尺寸/列数/格子大小没变）时复用缓存值，热路径零强制回流。
        if (!_pLayerPos || _boardStyleDirty || _cellsResized) {
          _pLayerPos = {
            left: (board.offsetLeft + (board.clientLeft || 0)) + 'px',
            top: (board.offsetTop + (board.clientTop || 0)) + 'px'
          };
        }
        var _pl = _pLayerPos.left;
        var _pt = _pLayerPos.top;
        // v32.89：只在值变化时写，避免每次刷新让整层布局失效（read-after-write 抖动）
        if (_pLayer.style.left !== _pl) _pLayer.style.left = _pl;
        if (_pLayer.style.top !== _pt) _pLayer.style.top = _pt;
      }
    } catch (e) {}

    // V25 保卫村庄：出生区域视觉标记（仅 village 模式；其他模式清除残留，
    // 避免非村庄模式的大棋盘左侧2列被误涂成灰黑无效地块）
    if (State.game.board && State.game.board[0]) {
      var _isVillageMode = !!(State.game.mode === 'village' || State.game.village);
      const dsx = State.game.defenderSpawnX;
      var _vzKey = _isVillageMode ? (bCols + '|' + dsx) : 'off';
      if (_vzKey !== _lastVzKey) {
        _lastVzKey = _vzKey;
        board.querySelectorAll('.board-cell').forEach(c => {
          const cx = parseInt(c.dataset.x);
          c.classList.toggle('village-zone-atk', _isVillageMode && cx <= 1);
          c.classList.toggle('village-zone-def', _isVillageMode && dsx !== undefined && cx === dsx);
        });
      }
    }
    
    // v1.0.4 性能：整条渲染链共用一次视野帧缓存（观察点/逐格可见性/射线遮挡只算一遍，
    // 原先 renderTerrainStates + renderPieces + renderPlayers + 侧栏 各自重复全量计算）
    var _vfPrev = visionFrameBegin();
    try {
      renderPieces();
      renderBuildings();
      renderGroundTraps();
      renderConductiveCells();
      renderTerrainStates(); // v32.30：燃烧地块/迷雾驱散/地形同步
      renderPlantedTnts(); // v34.25：已放置 TNT 标记
      renderCloneThreads();
    } finally {
      visionFrameEnd(_vfPrev);
    }
  }
  window.renderBoard = renderBoard; // v34.18 测试/调试入口
  window.renderPieces = renderPieces; // v34.28 测试/调试入口
  window.__setTestGame = function (g) { State.game = g; }; // v34.28 测试钩子
  window.__syncBossLayout = function () { invalidateBoardLayout(); syncUltSlotSafeArea(); scheduleUIRender(); }; // v34.29 测试钩子

  // ============ 渲染棋子（增量更新） ============
  var _renderedPieceIds = new Set();
  var _renderedSummonIds = new Set();
  // v32.89：原先每次刷新都 new Set() 且末尾把集合赋给 _rendered* 作为下一帧基线，
  // 直接复用同一个 Set 会破坏历史状态 → 用双缓冲交替，零分配也不会自污染。
  var _pieceSetA = new Set(), _pieceSetB = new Set();
  var _summonSetA = new Set(), _summonSetB = new Set();
  // 建筑 / 乱流 / 玩家面板同样是「每次 new Set + 存为基线」，统一复用双缓冲
  var _buildingSetA = new Set(), _buildingSetB = new Set();
  var _turbSetA = new Set(), _turbSetB = new Set();
  var _panelSetA = new Set(), _panelSetB = new Set();
  function pickFxBuf(cur, a, b) {
    var buf = (cur === a) ? b : a;
    buf.clear();
    return buf;
  }
  // v33.31：把玩家 effects 类型一次性收集到可复用 Set，供 renderPieces 内部 has() 查询，
  // 替代旧版每个玩家 9 次 effects.some()（每次都遍历 effects 数组）。
  var _effectTypeSetBuf = new Set();
  var _EMPTY_EFFECT_SET = new Set();
  function _effectTypeSet(p) {
    var eff = p && p.effects;
    if (!eff || !eff.length) return _EMPTY_EFFECT_SET;
    var s = _effectTypeSetBuf;
    s.clear();
    for (var i = 0; i < eff.length; i++) if (eff[i] && eff[i].type) s.add(eff[i].type);
    return s;
  }
  function renderPieces() {
    // v34.06 水墨破阵：同步棋盘水墨主题（我方装备皮肤时生效）
    try { syncInkBoardTheme(); } catch (e) {}
    const layer = $('pieces-layer');
    const cellSize = State.cellSize;
    const offset = cellSize + 1;
    const activeIds = pickFxBuf(_renderedPieceIds, _pieceSetA, _pieceSetB);
    const activeSummonIds = pickFxBuf(_renderedSummonIds, _summonSetA, _summonSetB);
    // v33.31 GC 优化：队友阵营/玩家索引提到循环外，避免每玩家一次 players.find()（O(n²)）
    const _feMode = feTeamMode();
    const _mePlayer = State.game.players.find(me => me.id === State.game.myId);
    const _myTeam = _mePlayer ? _mePlayer.team : null;
    // v34.09 视野机制：我的当前视野半径（正午6→午夜1，迷雾中-1）
    const _myVision = myVisionRadius();
    const _playerById = Object.create(null);
    State.game.players.forEach(pp => { _playerById[pp.id] = pp; });
    // v34.17 恐惧之眼·地狱空间：被拖入地狱的双方从主地图立即移除（不播死亡溶解）
    State.game.players.forEach(pp => {
      if (!pp.inHellDuel) return;
      const el = $('piece-' + pp.id);
      if (el) el.remove();
      activeIds.delete(pp.id);
    });

    State.game.players.forEach(p => {
      if (!p.alive || p.inHellDuel) return;
      activeIds.add(p.id);
      const pieceId = `piece-${p.id}`;
      let piece = $(pieceId);
      
      const isEnemy = p.id !== State.game.myId && !(_feMode && p.team === _myTeam);
      const fogHidden = isEnemy && p.fogHidden;
      // v34.09 视野机制：视野外的队友和敌人都不显示（自己始终可见）
      const visionHidden = !isPlayerInMyVision(p);
      const skinClass = p.equippedSkin ? `skin-${p.equippedSkin}` : '';
      const charClass = p.characterId ? `char-${p.characterId}` : '';
      const fogClass = fogHidden ? 'fog-hidden' : '';
      // v33.31：一次遍历收集 effects 类型集合，替代下方多次 some() 遍历
      const _et = _effectTypeSet(p);
      // 圣光标记（光灵箭）：白色高亮标记敌人
      const lightMarked = _et.has('light_mark') ? 'light-marked' : '';
      // 魔眼标记（BloodAbyss）：红色十字
      const demonMarked = _et.has('demon_mark') ? 'demon-marked' : '';
      // 弹反姿态（BloodAbyss）：红色光晕
      const parryActive = _et.has('parry') ? 'parry-active' : '';
      // 剑锋标记（A营）：距离标尺
      const bladeMarked = _et.has('blade_mark') ? 'blade-marked' : '';
      // 心流（A营大招）：蓝色水流光晕
      const flowActiveCls = (p.flowStateActive && p.flowStateActive > 0) ? 'flow-active' : '';
      // BOSS挑战：风暴射线牵引（紫色电弧缠绕）
      const pullMarked = _et.has('storm_pull') ? 'storm-pulled' : '';
      // v32.8 幻术空间（幻术师大招）：本体紫色环绕特效
      const spaceMaster = _et.has('illusion_space') ? 'space-master' : '';
      // v32.41 苦力怕隐匿：棋子半透明
      const vanishCls = _et.has('vanish') ? 'vanish-active' : '';
      // v32.42 罪烨：虚影半透明 / 崅炎铠甲火焰环绕
      const zuiyePhantomCls = _et.has('zuiye_phantom') ? 'zuiye-phantom' : '';
      const zuiyeUltCls = (p.zuiyeUltTurns && p.zuiyeUltTurns > 0) ? 'zuiye-ult-aura' : '';
      // v32.60 末影龙·吞噬：被吞目标隐藏（在龙体内）/ 吞噬中的末影龙紫色环绕
      const devouredCls = p.devouredBy ? 'devoured-hidden' : '';
      const devouringCls = (p.devourTurns && p.devourTurns > 0) ? 'devouring-aura' : '';
      // v32.66 Mr.colder：格挡姿态（淡蓝盾光环绕）
      const blockStanceCls = _et.has('block_stance') ? 'block-stance' : '';
      // v33.23 审判形态：Sans 周身淡蓝色能量包裹（持续整个审判形态）
      const judgementAuraCls = (p.judgementTurns || 0) > 0 ? 'judgement-aura' : '';
      // v33.78 李蝶三号分身：暗能法球环绕紫光
      const ld3OrbAuraCls = (p.ld3OrbTurns || 0) > 0 ? 'ld3-orb-aura' : '';
      // v34.28 湮灭之息：被附着目标周身少量黑色雾气（纯 class + CSS 伪元素，视野外随棋子自动隐藏）
      const nihilMistCls = _et.has('nihil_breath') ? 'nihil-mist-aura' : '';
      const visionClass = visionHidden ? 'vision-hidden' : '';
      const newClassName = `piece team-${p.team} ${p.id === State.game.currentPlayerId ? 'current' : ''} ${skinClass} ${charClass} ${fogClass} ${visionClass} ${lightMarked} ${demonMarked} ${parryActive} ${bladeMarked} ${flowActiveCls} ${pullMarked} ${spaceMaster} ${vanishCls} ${zuiyePhantomCls} ${zuiyeUltCls} ${devouredCls} ${devouringCls} ${blockStanceCls} ${judgementAuraCls} ${ld3OrbAuraCls} ${nihilMistCls}`.trim();
      
      if (!piece) {
        // 创建新棋子
        piece = document.createElement('div');
        piece.id = pieceId;
        piece.onclick = () => onPieceClick(p.id);
        piece.dataset.created = '1';
        layer.appendChild(piece);
      }
      
      // 更新位置和尺寸（v1.0.4 性能：坐标/尺寸未变不写 style，避免每帧让棋子样式失效）
      var _posSig = p.position.x + ',' + p.position.y + ',' + cellSize;
      if (piece._posSig !== _posSig) {
        piece._posSig = _posSig;
        piece.style.left = (p.position.x * offset) + 'px';
        piece.style.top = (p.position.y * offset) + 'px';
        piece.style.width = cellSize + 'px';
        piece.style.height = cellSize + 'px';
      }

      // v32.39 视角锁定：每次渲染都把镜头锁定在玩家控制角色上（用户操作镜头3秒内不打断；缩放中不还原）
      if (!State._prevPiecePos) State._prevPiecePos = {};
      var _prevPos = State._prevPiecePos[p.id];
      if (p.id === State.game.myId && piece) {
        if (!State._camInit) {
          State._camInit = true;
          try { centerCameraOnPiece(piece, 1, false); } catch (e) {}
        } else if (_prevPos && (_prevPos.x !== p.position.x || _prevPos.y !== p.position.y)) {
          try { recenterCameraIfIdle(); } catch (e) {}
        }
      }
      State._prevPiecePos[p.id] = { x: p.position.x, y: p.position.y };

      // 仅当class变化时才更新（避免不必要的DOM操作）
      // v32.58 修复「选定目标失效」：旧写法 className = newClassName 会整体覆盖，
      // 把选择态类（targetable/highlight/skill-target）一并抹掉——
      // 选目标期间只要收到一次 game_update 触发重绘（PVE 里队友 AI 每步都会广播），
      // 高亮就没了、点击判定也失效，表现为"点了敌人没反应"。
      // 这里保留选择态类，退出选择时由 clearHighlights() 统一清除。
      var _hlKeep = (piece.className.match(/(?:^|\s)(targetable|highlight|skill-target)(?=\s|$)/g) || []);
      var _finalCls = newClassName + (_hlKeep.length ? ' ' + _hlKeep.join(' ').trim() : '');
      if (piece.className !== _finalCls) {
        piece.className = _finalCls;
      }
      
      if (fogHidden) {
        if (!piece.dataset.fog) {
          piece.innerHTML = `<div class="piece-fog-cloud">🌫️</div>`;
          piece.dataset.fog = '1';
        }
        return;
      }
      
      // 如果之前是迷雾状态，清除标记以重建内容
      if (piece.dataset.fog) {
        delete piece.dataset.fog;
        piece.dataset.needRebuild = '1';
      }
      
      // 增量更新内容
      const hpPercent = Math.min(100, (p.hp / p.maxHp) * 100); // v32.20：觉醒可使 hp>maxHp，血条封顶100%
      const charImg = p.characterImage ? p.characterImage.replace(/^\/?public\/images\//, 'images/') : '';
      
      // 检查是否需要重建innerHTML（仅首次创建或从迷雾恢复时）
      if (!piece._hasBar || piece.dataset.needRebuild) {
        delete piece.dataset.needRebuild;
        piece._hasBar = true;
        piece._refs = null; // v1.0.4：重建后子节点引用失效，下次增量更新重新获取
        piece._mk = null;   // v1.0.4：标记节点引用同步失效
        // S5：贴图渲染重构——统一样式走 .piece-img 类（cover填满+抗锯齿），inline只留图片地址
        const pieceBodyHTML = charImg
          ? `<div class="piece-body piece-img" style="background-image:url('${charImg}')"></div>`
          : `<div class="piece-body">${getPieceIcon(p)}</div>`;
        piece.dataset.charImg = charImg;
        const shieldHTML = p.shield > 0
          ? `<div class="piece-shield-bar" title="护盾: ${p.shield}"><div class="piece-shield-fill" style="width:${Math.min(100, (p.shield / p.maxHp) * 100)}%"></div><span class="piece-shield-text">🛡️${p.shield}</span></div>`
          : '';
        piece.innerHTML = `
          ${p.equippedSkin ? skinAuraHtml(p.equippedSkin) : ''}
          <div class="piece-hp-bar"><div class="piece-hp-fill" style="width:${hpPercent}%"></div></div>
          ${shieldHTML}
          <div class="piece-charge ${(p.chargeLevel > 0 || (p.characterId === 'sha' && p.rage > 0)) ? 'active' : ''}">${(p.characterId === 'sha' && p.rage > 0) ? '💜' + p.rage : (p.chargeLevel > 0 ? '⚡' + p.chargeLevel : '⚡')}</div>
          ${pieceBodyHTML}
          <div class="piece-nickname name-${feRelation(p.id, p.team)}">${p.name}${(State.game && State.game.mode === 'brawl' && typeof p.lives === 'number') ? '<span class="brawl-lives">❤×' + p.lives + '</span>' : ''}</div>
          ${(() => { const cc = classColorOf(p.characterId); return p.characterName ? `<div class="piece-char-name" style="${cc ? 'color:' + cc + ';text-shadow:0 0 4px ' + cc + '55;' : ''}">${p.characterName}</div>` : ''; })()}
          ${p.boneMarks > 0 ? boneMarkHtml(p.boneMarks) : ''}
          ${p.judgementTurns > 0 ? '<div class="piece-judgement-eye" title="审判形态">👁️</div>' : ''}
          ${((p.charaRedMarks || 0) > 0 || (p.charaWhiteMarks || 0) > 0) ? charaBladeMarkHtml(p.charaRedMarks, p.charaWhiteMarks) : ''}
          ${(p.silentNightStacks || 0) > 0 ? silentNightMarkHtml(p.silentNightStacks) : ''}
        `;
      } else {
        // v1.0.4 性能：子节点引用缓存（此前每帧每棋子 5 次 querySelector），文本/宽度未变不写 DOM
        var _refs = piece._refs;
        if (!_refs) {
          _refs = piece._refs = {
            hpFill: piece.querySelector('.piece-hp-fill'),
            shield: piece.querySelector('.piece-shield-bar'),
            charge: piece.querySelector('.piece-charge')
          };
        }
        // 仅更新变化的属性
        if (_refs.hpFill) {
          var _hpW = hpPercent + '%';
          if (_refs.hpFill._w !== _hpW) { _refs.hpFill._w = _hpW; _refs.hpFill.style.width = _hpW; }
        }

        // 实体303形态切换：贴图变化时更新棋子背景（虚化⇄实体换贴图）
        if (charImg && piece.dataset.charImg !== charImg) {
          const body = piece.querySelector('.piece-img');
          if (body) body.style.backgroundImage = `url('${charImg}')`;
          piece.dataset.charImg = charImg;
        }
        
        // 护盾
        const oldShield = _refs.shield;
        if (p.shield > 0) {
          const shieldPct = Math.min(100, (p.shield / p.maxHp) * 100);
          if (oldShield) {
            if (!oldShield._fill) oldShield._fill = oldShield.querySelector('.piece-shield-fill');
            if (!oldShield._text) oldShield._text = oldShield.querySelector('.piece-shield-text');
            var _shW = shieldPct + '%';
            if (oldShield._fill && oldShield._fill._w !== _shW) { oldShield._fill._w = _shW; oldShield._fill.style.width = _shW; }
            var _shT = '🛡️' + p.shield;
            if (oldShield._text && oldShield._text.textContent !== _shT) oldShield._text.textContent = _shT;
          } else {
            const shieldEl = document.createElement('div');
            shieldEl.className = 'piece-shield-bar';
            shieldEl.title = '护盾: ' + p.shield;
            shieldEl.innerHTML = `<div class="piece-shield-fill" style="width:${shieldPct}%"></div><span class="piece-shield-text">🛡️${p.shield}</span>`;
            piece.insertBefore(shieldEl, _refs.charge);
            _refs.shield = shieldEl;
          }
        } else if (oldShield) {
          oldShield.remove();
          _refs.shield = null;
        }
        
        // 蓄力
        const chargeEl = _refs.charge;
        if (chargeEl) {
          var _chargeActive, _chargeTxt;
          if (p.characterId === 'sha' && p.rage > 0) {
            _chargeActive = true;
            _chargeTxt = '💜' + p.rage; // v32.17：刹的怒气层数
          } else if (p.chargeLevel > 0) {
            _chargeActive = true;
            _chargeTxt = '⚡' + p.chargeLevel; // v32.16：显示蓄力层数
          } else {
            _chargeActive = false;
            _chargeTxt = '⚡';
          }
          chargeEl.classList.toggle('active', _chargeActive);
          if (chargeEl.textContent !== _chargeTxt) chargeEl.textContent = _chargeTxt;
        }
      }
    });
    
    // v33.79 无极限乱斗：命数实时同步（棋子 innerHTML 有缓存，不能只靠创建时写入）
    if (State.game && State.game.mode === 'brawl') {
      (State.game.players || []).forEach(function(p) {
        var el = $('piece-' + p.id);
        if (!el) return;
        if (typeof p.lives === 'number') {
          var tag = el.querySelector('.brawl-lives');
          if (!tag) {
            var nick = el.querySelector('.piece-nickname');
            if (nick) nick.insertAdjacentHTML('beforeend', '<span class="brawl-lives">❤×' + p.lives + '</span>');
          } else if (tag.textContent !== '❤×' + p.lives) {
            tag.textContent = '❤×' + p.lives;
          }
        }
        // v34.14 无极限：等级标签 + 野怪专属样式
        el.classList.toggle('wild-monster', !!p.isWildMonster);
        el.classList.toggle('wild-dragon', p.wildKind === 'dragon');
        el.classList.toggle('wild-elite', p.wildKind === 'elite');
        var lvTag = el.querySelector('.brawl-level');
        var lvTxt = p.isWildMonster
          ? (p.wildKind === 'dragon' ? '🐉巨龙' : (p.wildKind === 'elite' ? '精英' : '野怪'))
          : ('Lv.' + (p.brawlLevel || 1));
        if (!lvTag) {
          var nickEl = el.querySelector('.piece-nickname');
          if (nickEl) nickEl.insertAdjacentHTML('afterbegin', '<span class="brawl-level">' + lvTxt + '</span>');
        } else if (lvTag.textContent !== lvTxt) {
          lvTag.textContent = lvTxt;
        }
      });
    }

    // v33.54 河豚乔巨大化：切换形态贴图后同步放大棋子外观
    (State.game.players || []).forEach(p => {
      const el = $('piece-' + p.id);
      if (!el) return;
      if (p.characterId === 'puffer_joe' && p.pufferGiantForm) el.classList.add('puffer-giant-form');
      else el.classList.remove('puffer-giant-form');
    });

    // v33.17：骨刺标记 / 审判形态特效增量同步（层数变化即时刷新，无需整块重建）
    // v1.0.4 性能：标记节点引用缓存到 el._mk（重建 innerHTML 后 parentNode 失效自动重取），稳态零 querySelector
    activeIds.forEach(id => {
      const el = $('piece-' + id);
      if (!el) return;
      const st = _playerById[id];
      if (!st) return;
      var _mk = el._mk || (el._mk = { bm: null, je: null, cm: null, sn: null, bar: null });
      if (_mk.bm && _mk.bm.parentNode !== el) _mk.bm = null;
      if (_mk.je && _mk.je.parentNode !== el) _mk.je = null;
      if (_mk.cm && _mk.cm.parentNode !== el) _mk.cm = null;
      if (_mk.sn && _mk.sn.parentNode !== el) _mk.sn = null;
      var bm = _mk.bm;
      var wantBm = st.boneMarks || 0;
      if (wantBm > 0) {
        if (!bm || Number(bm.dataset.stacks) !== wantBm) {
          if (bm) { bm.remove(); _mk.bm = null; }
          el.insertAdjacentHTML('beforeend', boneMarkHtml(wantBm));
          _mk.bm = el.querySelector('.piece-bone-mark');
        }
      } else if (bm) {
        bm.remove();
        _mk.bm = null;
      }
      var je = _mk.je;
      if ((st.judgementTurns || 0) > 0 && !je) {
        el.insertAdjacentHTML('beforeend', '<div class="piece-judgement-eye" title="审判形态">👁️</div>');
        _mk.je = el.querySelector('.piece-judgement-eye');
      } else if ((st.judgementTurns || 0) <= 0 && je) {
        je.remove();
        _mk.je = null;
      }
      // v33.30 Chara 红白刀标记增量同步：层数变化即时刷新，0层时移除
      var cm = _mk.cm;
      var wr = st.charaRedMarks || 0, ww = st.charaWhiteMarks || 0;
      if (wr > 0 || ww > 0) {
        if (!cm || Number(cm.dataset.red) !== wr || Number(cm.dataset.white) !== ww) {
          if (cm) { cm.remove(); _mk.cm = null; }
          el.insertAdjacentHTML('beforeend', charaBladeMarkHtml(wr, ww));
          var cm = el.querySelector('.piece-chara-marks');
          _mk.cm = cm;
        }
      } else if (cm) {
        cm.remove();
        _mk.cm = null;
      }
      // v33.50 寂夜层数增量同步
      var sn = _mk.sn;
      var wantSn = st.silentNightStacks || 0;
      if (wantSn > 0) {
        if (!sn || Number(sn.dataset.stacks) !== wantSn) {
          if (sn) { sn.remove(); _mk.sn = null; }
          el.insertAdjacentHTML('beforeend', silentNightMarkHtml(wantSn));
          _mk.sn = el.querySelector('.piece-silent-night');
        }
      } else if (sn) {
        sn.remove();
        _mk.sn = null;
      }
    });

    // v32.27：低血量红脉冲（所有在场棋子统一刷新）
    // v1.0.4 性能：血条节点缓存 + 复用 _playerById（此前每帧每棋子一次 querySelector + players.find 的 O(n²)）
    activeIds.forEach(id => {
      const el = $('piece-' + id);
      if (!el) return;
      const st = _playerById[id] || null;
      var _mk2 = el._mk || (el._mk = { bm: null, je: null, cm: null, sn: null, bar: null });
      if (!_mk2.bar || _mk2.bar.parentNode !== el) _mk2.bar = el.querySelector('.piece-hp-bar');
      var hpBar = _mk2.bar;
      if (hpBar && st && st.maxHp > 0) {
        hpBar.classList.toggle('hp-low', st.alive && (st.hp / st.maxHp) < 0.3);
      }
    });

    // 移除已死亡/不在状态中的棋子（v32.27：先播溶解演出再移除）
    // v33.37：装配死亡特效皮肤（破碎/击破/抹杀）时跳过原版溶解，由 3 秒置顶死亡演出接管
    _renderedPieceIds.forEach(id => {
      if (!activeIds.has(id)) {
        const el = $('piece-' + id);
        if (el) {
          if (State._deathSkinVictims && State._deathSkinVictims[String(id)]) {
            el.remove();
          } else {
            el.classList.add('piece-die-out');
            setTimeout(() => el.remove(), 650);
          }
        }
      }
    });
    _renderedPieceIds = activeIds;
    
    // 召唤物增量更新
    if (State.game.summons) {
      State.game.summons.forEach(s => {
        activeSummonIds.add(s.id);
        const summonId = `summon-${s.id}`;
        let summon = $(summonId);

        // v32.80：尖牙不再绘制本体（原先那颗大牙齿 emoji 会盖住整格棋盘）。
        // 尖牙的视觉表现只保留「路径上留下的小地刺」（renderGroundTraps 的 spike-fx），
        // 尖牙自身改为隐形锚点：不创建 DOM，也不响应点击。
        if (s.type === 'fang') {
          if (summon) summon.remove();
          return;
        }
        // v33.23 骨刺：在地图上绘制可见锚点（骨头+光圈+朝向），让玩家知道骨刺位置；
        // 位置每小回合推进，配合 sans_bone_spike_move 的滑行动画播放。
        if (s.type === 'bone_spike') {
          if (!summon) {
            summon = document.createElement('div');
            summon.id = summonId;
            summon.onclick = () => onSummonClick(s.id);
            layer.appendChild(summon);
          }
          summon.style.left = (s.position.x * offset) + 'px';
          summon.style.top = (s.position.y * offset) + 'px';
          summon.style.width = cellSize + 'px';
          summon.style.height = cellSize + 'px';
          var bsAng = (s.direction && (s.direction.x || s.direction.y))
            ? Math.atan2(s.direction.y, s.direction.x) * 180 / Math.PI : 90;
          if (summon.className !== 'piece summon bone-spike-unit' || summon.dataset.bsAng !== String(Math.round(bsAng))) {
            summon.className = 'piece summon bone-spike-unit';
            summon.style.zIndex = '6';
            summon.dataset.bsAng = String(Math.round(bsAng));
            summon.innerHTML = '<div class="bone-spike-aura"></div>' +
              '<div class="bone-spike-body" style="--bsang:' + Math.round(bsAng) + 'deg">🦴</div>' +
              '<div class="bone-spike-hint">骨刺</div>';
          }
          return;
        }
        
        if (!summon) {
          summon = document.createElement('div');
          summon.id = summonId;
          summon.onclick = () => onSummonClick(s.id);
          layer.appendChild(summon);
        }
        
        summon.style.left = (s.position.x * offset) + 'px';
        summon.style.top = (s.position.y * offset) + 'px';
        summon.style.width = cellSize + 'px';
        summon.style.height = cellSize + 'px';
        
        const hpPercent = s.maxHp > 0 ? (s.hp / s.maxHp) * 100 : 100;
        
        if (s.type === 'vex') {
          // v30.2：恼鬼贴图化——普通=vex.jpg / 强化=vex_empowered.jpg（强化状态切换贴图）
          const wantEmp = !!s.empowered;
          if (summon.className !== 'piece summon vex-unit' || summon.dataset.empowered !== String(wantEmp)) {
            summon.className = 'piece summon vex-unit';
            summon.style.zIndex = '5';
            summon.dataset.empowered = String(wantEmp);
            const vexImg = wantEmp ? 'images/vex_empowered.jpg' : 'images/vex.jpg';
            const empGlow = wantEmp ? 'filter:drop-shadow(0 0 5px #f44);' : '';
            summon.innerHTML = `<div class="vex-hp-bar"><div class="vex-hp-fill" style="width:${hpPercent}%"></div><div class="vex-hp-text">${s.hp}/${s.maxHp}</div></div><div class="piece-body piece-img" style="background-image:url('${vexImg}');${empGlow}"></div><div class="piece-nickname">${s.name}</div>`;
          } else {
            const hpFill = summon.querySelector('.vex-hp-fill');
            const hpText = summon.querySelector('.vex-hp-text');
            if (hpFill) hpFill.style.width = hpPercent + '%';
            if (hpText) hpText.textContent = s.hp + '/' + s.maxHp;
          }
        } else if (s.type === 'blood_clone') {
          // v32.81 潜能满级·BloodAbyss：血影分身（红色虚影，跟随本体数值）
          if (summon.className !== 'piece summon blood-clone-unit') {
            summon.className = 'piece summon blood-clone-unit';
            summon.style.zIndex = '5';
            summon.innerHTML = `<div class="vex-hp-bar"><div class="vex-hp-fill" style="width:${hpPercent}%;background:#ff2d55;"></div><div class="vex-hp-text">${s.hp}/${s.maxHp}</div></div><div class="blood-clone-body">🩸</div><div class="piece-nickname">${s.name}</div>`;
          } else {
            const hpFill = summon.querySelector('.vex-hp-fill');
            const hpText = summon.querySelector('.vex-hp-text');
            if (hpFill) hpFill.style.width = hpPercent + '%';
            if (hpText) hpText.textContent = s.hp + '/' + s.maxHp;
          }
        } else if (s.type === 'symbiote') {
          // v31 BOSS挑战：凋零共生体贴图化（红眼人形，紫光环绕）
          if (summon.className !== 'piece summon symbiote-unit') {
            summon.className = 'piece summon symbiote-unit';
            summon.style.zIndex = '5';
            summon.innerHTML = `<div class="vex-hp-bar"><div class="vex-hp-fill" style="width:${hpPercent}%;background:#a020f0;"></div><div class="vex-hp-text">${s.hp}/${s.maxHp}</div></div><div class="piece-body piece-img" style="background-image:url('images/symbiote.jpg');filter:drop-shadow(0 0 6px #b44df0);"></div><div class="piece-nickname">${s.name}</div>`;
          } else {
            const hpFill = summon.querySelector('.vex-hp-fill');
            const hpText = summon.querySelector('.vex-hp-text');
          if (hpFill) hpFill.style.width = hpPercent + '%';
          if (hpText) hpText.textContent = s.hp + '/' + s.maxHp;
          }
        } else if (s.type === 'zombie') {
          // v32.4 暮色巫妖王：僵尸召唤物（贴图 + 绿色凶光）
          if (summon.className !== 'piece summon zombie-unit') {
            summon.className = 'piece summon zombie-unit';
            summon.style.zIndex = '5';
            summon.innerHTML = `<div class="vex-hp-bar"><div class="vex-hp-fill" style="width:${hpPercent}%;background:#4caf50;"></div><div class="vex-hp-text">${s.hp}/${s.maxHp}</div></div><div class="piece-body piece-img" style="background-image:url('images/zombie.jpg');filter:drop-shadow(0 0 4px rgba(76,175,80,.7));"></div><div class="piece-nickname">${s.name}</div>`;
          } else {
            const hpFill = summon.querySelector('.vex-hp-fill');
            const hpText = summon.querySelector('.vex-hp-text');
            if (hpFill) hpFill.style.width = hpPercent + '%';
            if (hpText) hpText.textContent = s.hp + '/' + s.maxHp;
          }
        } else if (s.type === 'law_energy') {
          // v32.3 终末之诗：法则能量（金色脉冲，击败后爆炸伤人并反噬执行之龙50血）
          if (summon.className !== 'piece summon law-energy-unit') {
            summon.className = 'piece summon law-energy-unit';
            summon.style.zIndex = '5';
            summon.innerHTML = `<div class="vex-hp-bar"><div class="vex-hp-fill" style="width:${hpPercent}%;background:#ffd700;"></div><div class="vex-hp-text">${s.hp}/${s.maxHp}</div></div><div class="piece-body" style="display:flex;align-items:center;justify-content:center;font-size:22px;background:radial-gradient(circle,#fff3b0,#ffd700 55%,#b8860b);border-radius:50%;box-shadow:0 0 10px 3px rgba(255,215,0,.75);animation:lawEnergyPulse 1.6s ease-in-out infinite;">✨</div><div class="piece-nickname">${s.name}</div>`;
          } else {
            const hpFill = summon.querySelector('.vex-hp-fill');
            const hpText = summon.querySelector('.vex-hp-text');
            if (hpFill) hpFill.style.width = hpPercent + '%';
            if (hpText) hpText.textContent = s.hp + '/' + s.maxHp;
          }
        } else if (s.type === 'spirit_archer') {
          // v32.35 德鲁伊：精灵射手（贴图 spirit_archer.png，万物有灵期间金色光晕）
          const wantBless = !!s.blessed;
          if (summon.className !== 'piece summon spirit-archer-unit' || summon.dataset.blessed !== String(wantBless)) {
            summon.className = 'piece summon spirit-archer-unit';
            summon.style.zIndex = '5';
            summon.dataset.blessed = String(wantBless);
            const blessGlow = wantBless ? 'filter:drop-shadow(0 0 6px #ffd700);' : 'filter:drop-shadow(0 0 4px rgba(90,220,160,.8));';
            summon.innerHTML = `<div class="vex-hp-bar"><div class="vex-hp-fill" style="width:${hpPercent}%;background:#5adc9c;"></div><div class="vex-hp-text">${s.hp}/${s.maxHp}</div></div><div class="piece-body piece-img" style="background-image:url('images/spirit_archer.png');${blessGlow}"></div><div class="piece-nickname">${s.name}</div>`;
          } else {
            const hpFill = summon.querySelector('.vex-hp-fill');
            const hpText = summon.querySelector('.vex-hp-text');
            if (hpFill) hpFill.style.width = hpPercent + '%';
            if (hpText) hpText.textContent = s.hp + '/' + s.maxHp;
          }
        } else if (s.type === 'mustard_puppet') {
          // v33.54 芥末傀儡：按 puppetKind 使用对应贴图，钢铁之心联系时金色光环
          var mpImg = s.image || ('images/puppet_' + (s.puppetKind || 'fire') + '.jpg');
          var mpLinked = !!s.heartLinked;
          if (summon.className !== 'piece summon mustard-puppet-unit' || summon.dataset.mpImg !== mpImg || summon.dataset.mpLinked !== String(mpLinked)) {
            summon.className = 'piece summon mustard-puppet-unit';
            summon.style.zIndex = '5';
            summon.dataset.mpImg = mpImg;
            summon.dataset.mpLinked = String(mpLinked);
            var mpGlow = mpLinked ? 'filter:drop-shadow(0 0 7px #ffd700);' : 'filter:drop-shadow(0 0 4px rgba(120,190,255,.7));';
            summon.innerHTML = `<div class="vex-hp-bar"><div class="vex-hp-fill" style="width:${hpPercent}%;background:#d8a253;"></div><div class="vex-hp-text">${s.hp}/${s.maxHp}</div></div><div class="piece-body piece-img" style="background-image:url('${mpImg}');${mpGlow}"></div><div class="piece-nickname">${s.name}${s.growth > 1 ? '×' + s.growth.toFixed(1) : ''}</div>`;
          } else {
            const hpFill = summon.querySelector('.vex-hp-fill');
            const hpText = summon.querySelector('.vex-hp-text');
            if (hpFill) hpFill.style.width = hpPercent + '%';
            if (hpText) hpText.textContent = s.hp + '/' + s.maxHp;
          }
        } else if (s.type === 'creeper_clone') {
          // v32.65 苦力怕复制体：独立分身（本体同款贴图 + 淡蓝光晕标记），每个小回合自主追击/自爆
          if (summon.className !== 'piece summon creeper-clone-unit' || summon.dataset.ccImg !== (s.image || 'images/creeper.jpg')) {
            const ccImg = s.image || 'images/creeper.jpg';
            summon.className = 'piece summon creeper-clone-unit';
            summon.style.zIndex = '5';
            summon.dataset.ccImg = ccImg;
            summon.innerHTML = `<div class="vex-hp-bar"><div class="vex-hp-fill" style="width:${hpPercent}%;background:#5adc9c;"></div><div class="vex-hp-text">${s.hp}/${s.maxHp}</div></div><div class="piece-body piece-img" style="background-image:url('${ccImg}');box-shadow:0 0 8px 3px rgba(120,200,255,.85);border-radius:50%;"></div><div class="piece-nickname">${s.name}·复制体</div>`;
          } else {
            const hpFill = summon.querySelector('.vex-hp-fill');
            const hpText = summon.querySelector('.vex-hp-text');
            if (hpFill) hpFill.style.width = hpPercent + '%';
            if (hpText) hpText.textContent = s.hp + '/' + s.maxHp;
          }
        } else if (s.type === 'illusion_clone') {
          // v32.8 幻术分身：普通分身=illusion_clone.jpg；复制分身=源角色贴图+淡蓝光晕；
          // 本体开启幻术空间时周围蓝色跳动粒子
          const cloneOwner = (State.game.players || []).find(p => p.id === s.ownerId);
          const spaceOn = !!(cloneOwner && cloneOwner.effects && cloneOwner.effects.some(e => e.type === 'illusion_space'));
          // v32.12：自己的分身、在自己回合且未操控时，显示"👆可操控"提示（替代自动弹出控制栏）
          const _cMeId = State.game.myId;
          const _cMyTurn = State.game.currentPlayerId === _cMeId;
          const enterable = s.ownerId === _cMeId && _cMyTurn && cloneControlId !== s.id;
          const wantClass = 'piece summon illusion-clone-unit' + (s.copyOf ? ' clone-copy' : '') + (spaceOn ? ' clone-space-on' : '') + (enterable ? ' clone-enterable' : '');
          const wantImg = s.image || 'images/illusion_clone.jpg';
          if (summon.className !== wantClass || summon.dataset.cloneImg !== wantImg || summon.dataset.enterable !== String(enterable)) {
            summon.className = wantClass;
            summon.style.zIndex = '5';
            summon.dataset.cloneImg = wantImg;
            summon.dataset.enterable = String(enterable);
            const copyGlow = s.copyOf ? 'box-shadow:0 0 8px 3px rgba(120,200,255,.85);border-radius:50%;' : '';
            const enterHint = enterable ? '<div class="clone-enter-hint">👆 可操控</div>' : '';
            summon.innerHTML = `<div class="vex-hp-bar"><div class="vex-hp-fill" style="width:${hpPercent}%;background:#4fc3f7;"></div><div class="vex-hp-text">${s.hp}/${s.maxHp}</div></div><div class="piece-body piece-img" style="background-image:url('${wantImg}');${copyGlow}"></div><div class="piece-nickname">${s.name}</div>${enterHint}`;
          } else {
            const hpFill = summon.querySelector('.vex-hp-fill');
            const hpText = summon.querySelector('.vex-hp-text');
            if (hpFill) hpFill.style.width = hpPercent + '%';
            if (hpText) hpText.textContent = s.hp + '/' + s.maxHp;
          }
        } else if (s.type === 'vv_tree') {
          // v1.0.3 薇薇安·方向树：贴图图腾 + 绿色血条（可被攻击摧毁）
          if (summon.className !== 'piece summon vv-tree-unit') {
            summon.className = 'piece summon vv-tree-unit';
            summon.style.zIndex = '5';
            summon.innerHTML = `<div class="vex-hp-bar"><div class="vex-hp-fill" style="width:${hpPercent}%;background:#5adc9c;"></div><div class="vex-hp-text">${s.hp}/${s.maxHp}</div></div><div class="piece-body piece-img" style="background-image:url('${s.image || 'images/vv_tree.jpg'}');filter:drop-shadow(0 0 6px rgba(110,240,180,.75));"></div><div class="piece-nickname">${s.name}</div>`;
          } else {
            const hpFill = summon.querySelector('.vex-hp-fill');
            const hpText = summon.querySelector('.vex-hp-text');
            if (hpFill) hpFill.style.width = hpPercent + '%';
            if (hpText) hpText.textContent = s.hp + '/' + s.maxHp;
          }
        } else if (s.type === 'vv_clone') {
          // v1.0.3 薇薇安大招分身：与本体一模一样（同贴图同名，不显示血条以保持迷惑性）
          const wantCloneImg = s.image || 'images/vivian.jpg';
          if (summon.className !== 'piece summon vv-clone-unit' || summon.dataset.vvImg !== wantCloneImg || summon.dataset.vvName !== s.name) {
            summon.className = 'piece summon vv-clone-unit';
            summon.style.zIndex = '5';
            summon.dataset.vvImg = wantCloneImg;
            summon.dataset.vvName = s.name;
            summon.innerHTML = `<div class="piece-body piece-img" style="background-image:url('${wantCloneImg}');"></div><div class="piece-nickname">${s.name}</div>`;
          }
        }
      });
    }

    // 移除消失的召唤物
    _renderedSummonIds.forEach(id => {
      if (!activeSummonIds.has(id)) {
        const el = $('summon-' + id);
        if (el) el.remove();
      }
    });
    _renderedSummonIds = activeSummonIds;

    // v32.58：重绘会覆盖棋子/召唤物的 className，把选择态高亮抹掉。
    // 选目标期间每次状态同步后自动补回高亮，保证「看到能打的就是能打」。
    scheduleTargetHighlightRefresh();

    // v1.0.3 左侧状态栏：随棋子重绘同步刷新（血量/护盾/回合/死亡态）
    try { renderHpSidePanel(); } catch (e) {}
  }

  // v32.58 目标高亮恢复（30ms 合帧，避免连续广播时反复重算）
  var _hlRefreshTimer = null;
  function scheduleTargetHighlightRefresh() {
    if (_hlRefreshTimer) return;
    var mode = State.actionMode;
    if (mode !== 'attack' && mode !== 'skill_target' && mode !== 'skill_target_piece') return;
    _hlRefreshTimer = setTimeout(function () {
      _hlRefreshTimer = null;
      if (!State.game || !State.game.players) return;
      try {
        if (State.actionMode === 'attack') {
          highlightAttackRange();
        } else if (State.skillTargetId) {
          highlightSkillTargets(State.skillTargetId);
        }
      } catch (e) {}
    }, 30);
  }

  // ============ v32.8 幻术分身：本体↔分身紫色丝线（增量渲染，位于棋子层之下） ============
  function renderCloneThreads() {
    const layer = $('pieces-layer');
    if (!layer) return;
    let threadLayer = $('clone-thread-layer');
    const clones = (State.game && State.game.summons) ? State.game.summons.filter(s => s.type === 'illusion_clone') : [];
    const want = new Map();
    clones.forEach(s => {
      const owner = (State.game.players || []).find(p => p.id === s.ownerId && p.alive);
      if (!owner) return;
      const spaceOn = !!(owner.effects && owner.effects.some(e => e.type === 'illusion_space'));
      want.set(String(s.id), { owner, clone: s, spaceOn });
    });
    if (!want.size) {
      if (threadLayer && threadLayer.childElementCount) threadLayer.innerHTML = '';
      return;
    }
    if (!threadLayer) {
      threadLayer = document.createElement('div');
      threadLayer.id = 'clone-thread-layer';
      layer.appendChild(threadLayer);
    }
    // 删除已消失的丝线（分身死亡/消散）
    Array.from(threadLayer.children).forEach(el => {
      if (!want.has(el.dataset.cid)) el.remove();
    });
    want.forEach(({ owner, clone, spaceOn }) => {
      let el = threadLayer.querySelector('[data-cid="' + clone.id + '"]');
      if (!el) {
        el = document.createElement('div');
        el.dataset.cid = clone.id;
        threadLayer.appendChild(el);
      }
      const a = pieceCenterPx(owner.position.x, owner.position.y);
      const b = pieceCenterPx(clone.position.x, clone.position.y);
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      const ang = Math.atan2(dy, dx) * 180 / Math.PI;
      const wantCls = 'clone-thread' + (spaceOn ? ' clone-thread-space' : '');
      if (el.className !== wantCls) el.className = wantCls;
      el.style.cssText = `left:${a.x}px;top:${a.y}px;width:${len}px;transform-origin:0 50%;transform:rotate(${ang}deg);`;
    });
  }

  // ============ V25 保卫村庄：建筑渲染（增量更新，作为不可移动单位显示HP条/图标/可选中） ============
  var _renderedBuildingIds = new Set();
  function renderBuildings() {
    const layer = $('pieces-layer');
    const cellSize = State.cellSize;
    const offset = cellSize + 1;
    const activeIds = pickFxBuf(_renderedBuildingIds, _buildingSetA, _buildingSetB);
    const buildings = State.game.villageBuildings || [];
    
    buildings.forEach(b => {
      if (!b.alive) return;
      activeIds.add(b.id);
      const elId = `building-${b.id}`;
      let el = $(elId);
      if (!el) {
        el = document.createElement('div');
        el.id = elId;
        el.onclick = () => onBuildingClick(b.id);
        layer.appendChild(el);
      }
      el.style.left = (b.x * offset) + 'px';
      el.style.top = (b.y * offset) + 'px';
      el.style.width = cellSize + 'px';
      el.style.height = cellSize + 'px';
      el.style.zIndex = '4';
      
      const hpPercent = Math.max(0, (b.hp / b.maxHp) * 100);
      const hpCls = hpPercent > 50 ? 'hp-high' : (hpPercent > 25 ? 'hp-mid' : 'hp-low');
      const newClassName = `piece building team-${b.team} ${hpCls}`;
      if (el.className !== newClassName) el.className = newClassName;

      // S5：建筑贴图渲染（塔=信标方块 / 核心=村庄小屋），不再用 emoji
      const bType = b.type || (b.id === 'b_core' ? 'core' : 'tower');
      const newHtml = `
        <div class="piece-hp-bar"><div class="piece-hp-fill" style="width:${hpPercent}%"></div></div>
        <div class="piece-body building-icon building-img-${bType}"></div>
        <div class="piece-nickname">${b.name}</div>
      `;
      const hash = hpPercent.toFixed(0);
      if (el.dataset.hpHash !== hash) {
        el.innerHTML = newHtml;
        el.dataset.hpHash = hash;
      }
    });
    
    // 移除被摧毁的建筑
    _renderedBuildingIds.forEach(id => {
      if (!activeIds.has(id)) {
        const el = $('building-' + id);
        if (el) el.remove();
      }
    });
    _renderedBuildingIds = activeIds;
  }

  // ============ V26 小地刺渲染（唤魔者尖牙路径地面陷阱） ============
  var _renderedTrapKeys = new Set();
  function renderGroundTraps() {
    const layer = $('pieces-layer');
    const cellSize = State.cellSize;
    const offset = cellSize + 1;
    const traps = Object.assign({}, State.game.groundTraps || {});
    // v34.35 死灵骑士·亡灵之刃地块（与地面陷阱共用渲染层）
    Object.keys(State.game.undeadBlades || {}).forEach(bk => {
      if (!traps[bk]) {
        const bp = bk.split(',').map(Number);
        traps[bk] = { kind: 'undead_blade', x: bp[0], y: bp[1], ownerId: State.game.undeadBlades[bk].ownerId };
      }
    });
    const activeKeys = new Set();

    Object.keys(traps).forEach(key => {
      const trap = traps[key];
      if (!trap) return;
      activeKeys.add(key);
      const elId = `trap-${key.replace(',', '_')}`;
      let el = $(elId);
      if (!el) {
        el = document.createElement('div');
        el.id = elId;
        layer.appendChild(el);
      }
      const parts = key.split(',');
      el.style.left = (parseInt(parts[0]) * offset) + 'px';
      el.style.top = (parseInt(parts[1]) * offset) + 'px';
      el.style.width = cellSize + 'px';
      el.style.height = cellSize + 'px';
      // v32.28 营火 / v32.31 溺尸王三叉戟 / v32.32 唤魔者地刺重做 / v34.34 雷击地块 / v34.35 亡灵之刃：独立图标与样式
      const isCampfire = trap.kind === 'campfire';
      const isTrident = trap.kind === 'trident';
      const isThunder = trap.kind === 'thunder_strike';
      const isUndeadBlade = trap.kind === 'undead_blade';
      el.classList.toggle('ground-trap-campfire', !!isCampfire);
      el.classList.toggle('ground-trap-trident', !!isTrident);
      el.classList.toggle('ground-trap-thunder', !!isThunder);
      el.classList.toggle('ground-trap-undead-blade', !!isUndeadBlade);
      el.classList.toggle('ground-trap-spike', !isCampfire && !isTrident && !isThunder && !isUndeadBlade);
      let newHtml;
      if (isCampfire) newHtml = `<div class="ground-trap-icon">🔥</div><span class="ground-trap-turns">${trap.duration || 0}</span>`;
      else if (isTrident) newHtml = `<div class="ground-trap-icon">🔱</div>`;
      else if (isThunder) newHtml = `<div class="ground-trap-icon">🌩️</div><span class="ground-trap-turns">${trap.duration || 0}</span>`;
      else if (isUndeadBlade) newHtml = `<div class="ground-trap-icon">🗡️</div>`;
      // v32.32 地刺重做：金属尖刺从地面升起的视觉 + 剩余回合角标
      else newHtml = `<div class="spike-fx"><span class="spike-left"></span><span class="spike-mid"></span><span class="spike-right"></span></div><span class="ground-trap-turns">${trap.duration || 0}</span>`;
      if (el.innerHTML !== newHtml) el.innerHTML = newHtml;
    });

    // 移除已消失的小地刺
    _renderedTrapKeys.forEach(key => {
      if (!activeKeys.has(key)) {
        const el = $('trap-' + key.replace(',', '_'));
        if (el) el.remove();
      }
    });
    _renderedTrapKeys = activeKeys;
  }

  // ============ v32.38 导电地块渲染（⚡角标 + 剩余回合） ============
  var _renderedConductiveKeys = new Set();
  function renderConductiveCells() {
    const layer = $('pieces-layer');
    if (!layer || !State.game || !State.game.board) return;
    const cellSize = State.cellSize;
    const offset = cellSize + 1;
    const activeKeys = new Set();
    for (let y = 0; y < State.game.board.length; y++) {
      for (let x = 0; x < State.game.board[y].length; x++) {
        const cell = State.game.board[y][x];
        if (!cell || !(cell.conductiveTurns > 0)) continue;
        const key = x + ',' + y;
        activeKeys.add(key);
        const elId = `conductive-${x}_${y}`;
        let el = $(elId);
        if (!el) {
          el = document.createElement('div');
          el.id = elId;
          el.className = 'cell-conductive-mark-wrap';
          layer.appendChild(el);
        }
        el.style.left = (x * offset) + 'px';
        el.style.top = (y * offset) + 'px';
        el.style.width = cellSize + 'px';
        el.style.height = cellSize + 'px';
        const newHtml = `<span class="cell-conductive-mark">⚡${cell.conductiveTurns}</span>`;
        if (el.innerHTML !== newHtml) el.innerHTML = newHtml;
      }
    }
    _renderedConductiveKeys.forEach(key => {
      if (!activeKeys.has(key)) {
        const el = $('conductive-' + key.replace(',', '_'));
        if (el) el.remove();
      }
    });
    _renderedConductiveKeys = activeKeys;
  }

  // ============ 实体303：乱流特效 / 代码空间区域渲染（增量幂等） ============
  var _renderedTurbIds = new Set();
  function renderTurbulences() {
    const layer = $('pieces-layer');
    if (!layer) return;
    const cellSize = State.cellSize;
    const offset = cellSize + 1;
    const turbs = State.game.turbulences || [];
    const activeIds = pickFxBuf(_renderedTurbIds, _turbSetA, _turbSetB);

    turbs.forEach(turb => {
      activeIds.add(turb.id);
      const elId = 'turbulence-' + turb.id;
      let el = $(elId);
      if (!el) {
        el = document.createElement('div');
        el.id = elId;
        layer.appendChild(el);
      }
      el.style.left = (turb.position.x * offset) + 'px';
      el.style.top = (turb.position.y * offset) + 'px';
      el.style.width = cellSize + 'px';
      el.style.height = cellSize + 'px';
      const newHtml = `<div class="turbulence-fx" style="--turb-fw:${cellSize}px"></div>`;
      if (el.innerHTML !== newHtml) el.innerHTML = newHtml;
    });

    _renderedTurbIds.forEach(id => {
      if (!activeIds.has(id)) {
        const el = $('turbulence-' + id);
        if (el) el.remove();
      }
    });
    _renderedTurbIds = activeIds;
  }

  var _renderedCodeSpaceKey = null;
  function renderCodeSpace() {
    const layer = $('pieces-layer');
    if (!layer) return;
    const cs = State.game.codeSpace;
    const key = cs ? `${cs.cx},${cs.cy},${cs.radius},${cs.roundsLeft}` : null;
    if (key === _renderedCodeSpaceKey) return; // 幂等：无变化不重绘

    // 清除旧区域
    const old = $('code-space-zone');
    if (old) old.remove();
    _renderedCodeSpaceKey = key;
    if (!cs) return;

    const cellSize = State.cellSize;
    const offset = cellSize + 1;
    const zone = document.createElement('div');
    zone.id = 'code-space-zone';
    zone.style.left = ((cs.cx - cs.radius) * offset) + 'px';
    zone.style.top = ((cs.cy - cs.radius) * offset) + 'px';
    zone.style.width = (cs.radius * 2 + 1) * cellSize + cs.radius * 2 + 'px';
    zone.style.height = (cs.radius * 2 + 1) * cellSize + cs.radius * 2 + 'px';
    zone.innerHTML = `<div class="code-space-label">🖥️ 代码空间 ${cs.roundsLeft}</div>`;
    layer.appendChild(zone);
  }

  function onBuildingClick(buildingId) {
    // 如果刚刚拖拽了棋盘，不触发点击
    if (hasMovedSinceDown) return;
    
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    if (!isMyTurn) return;
    
    // v30.3：cell类技能选目标时点击建筑 = 点击其所在格（服务端会校验并提示不可选）
    if (State.actionMode === 'skill_target') {
      const bTarget = (State.game.villageBuildings || []).find(bb => bb.id === buildingId);
      if (bTarget) onCellClick(bTarget.x, bTarget.y);
      return;
    }

    if (State.actionMode === 'attack') {
      const el = $('building-' + buildingId);
      if (!el || !el.classList.contains('targetable')) {
        showToast('请点击高亮标记的敌方建筑进行攻击', 'error');
        return;
      }
      send('game_action', { action: 'attack', targetId: buildingId });
      State.actionMode = null;
      clearHighlights();
      updateActionButtons();
      setHint('选择你的行动');
    }
  }

  // v33.20 骨刺印记：改为「目标上方图层」——白色交叉骨头 + 层数徽记（视频同款），
  // 不再包裹角色边框；层数越高发光越强，轻量化纯 DOM。
  function boneMarkHtml(stacks) {
    stacks = Math.max(1, Math.min(5, stacks || 1));
    return '<div class="piece-bone-mark" data-stacks="' + stacks + '" title="骨刺标记 ×' + stacks + '">' +
      '<i class="bm-cross bm-cross-a">🦴</i>' +
      '<i class="bm-cross bm-cross-b">🦴</i>' +
      '<span class="bm-count">' + stacks + '</span>' +
      '</div>';
  }

  // v33.30 Chara 红刀/白刀标记：挂在被标记者头顶的持续特效（层数可见，随棋子移动）。
  // 红刀=菱形血刃，白刀=菱形白刃，均为 polygon 硬边，层数变化时增量重建。
  function charaBladeMarkHtml(red, white) {
    red = Math.max(0, Math.min(5, red || 0));
    white = Math.max(0, Math.min(5, white || 0));
    var h = '<div class="piece-chara-marks" data-red="' + red + '" data-white="' + white + '">';
    if (red > 0) h += '<span class="chara-blade-chip red" title="红刀标记 ×' + red + '"><i class="blade-shard"></i><b>' + red + '</b></span>';
    if (white > 0) h += '<span class="chara-blade-chip white" title="白刀标记 ×' + white + '"><i class="blade-shard"></i><b>' + white + '</b></span>';
    return h + '</div>';
  }

  // v33.50 寂夜层数：悬在目标头顶的紫色月刃徽记，层数变化时增量重建。
  function silentNightMarkHtml(stacks) {
    stacks = Math.max(0, Math.min(5, stacks || 0));
    if (!stacks) return '';
    return '<div class="piece-silent-night" data-stacks="' + stacks + '" title="寂夜 ×' + stacks + '（被暴击率 +' + (stacks * 5) + '% / 护甲 -' + (stacks * 5) + '%）">' +
      '<i class="sn-wedge"></i><b>' + stacks + '</b></div>';
  }

  function getPieceIcon(p) {
    // 优先使用角色的characterIcon
    if (p.characterIcon) return p.characterIcon;
    // 其次使用皮肤图标
    if (p.skinIcon) return p.skinIcon;
    // AI使用随机图标
    if (p.isAI) {
      const aiIcons = ['🤖', '👾', '🎮', '⚔️', '🛡️', '🗡️'];
      return aiIcons[p.id % aiIcons.length];
    }
    return State.equippedSkinIcon || '🧙';
  }

  function getSkinIcon(skinId) {
    // v32.68 皮肤精简：只保留三款角色贴图皮肤（棋子直接用皮肤贴图，图标仅作大厅兜底）
    const skinIcons = {
      'skin-enderdragon-mcwar': '🦇', 'skin-steve-angry': '😤', 'skin-wither-mcwar': '⚔️',
      // v33.34 新皮肤图标
      'skin-zuiye-netherlord': '👹', 'skin-kill-shatter': '💧', 'skin-kill-breach': '⚔️',
      'skin-kill-erase': '✨', 'skin-chara-killer-shadow': '🗡️',
      // v34.06 李蝶一号神话皮肤「水墨破阵」
      'skin-lidie1-inkbreak': '🖌️'
    };
    return skinIcons[skinId] || '🧙';
  }

  // ============ 渲染玩家信息栏（增量更新） ============
  // v32.44 横屏布局：面板归属容器（自己=顶部左 self-slot，Boss=顶部中 boss-slot，其余=左栏 players-bar）
  // ============ v1.0.3 左侧状态栏：所有角色血条状态汇总贴屏幕左缘竖排 ============
  // BOSS 顶部血条独立展示（isBoss 跳过）；地狱单挑角色由地狱 UI 单独展示（inHellDuel 跳过）；
  // 视野外敌人显示 ??? 隐藏态；死亡置灰；当前回合高亮。棋子上的血条保留（水平居中对齐角色）。
  // v1.0.4 性能：行节点 Map + 排序签名 + 数值签名缓存。
  // 此前每帧每个角色都要面板 querySelector + 无条件 appendChild（移动既有节点也算 DOM 变更）+ 变更即重建 innerHTML。
  var _hspRows = Object.create(null);
  var _hspOrderSig = '';
  function renderHpSidePanel() {
    var g = State.game;
    if (!g || !g.players || !g.players.length) return;
    var panel = $('hp-side-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'hp-side-panel';
      document.body.appendChild(panel);
      _hspRows = Object.create(null);
      _hspOrderSig = '';
    }
    var me = g.players.find(function (x) { return String(x.id) === String(g.myId); }) || null;
    var rows = g.players.filter(function (p) { return p && !p.isBoss && !p.inHellDuel; });
    // 友军在前敌军在后（保持 players 原有顺序稳定）
    rows.sort(function (a, b) {
      var ra = me && feSameTeam(a, me) ? 0 : 1;
      var rb = me && feSameTeam(b, me) ? 0 : 1;
      return ra - rb;
    });
    var activeIds = Object.create(null);
    var order = [];
    var _needOrder = false;
    rows.forEach(function (p) {
      var psid = String(p.id);
      activeIds[psid] = true;
      var row = _hspRows[psid];
      if (!row || row.parentNode !== panel) {
        row = panel.querySelector('.hsp-row[data-pid="' + psid.replace(/"/g, '') + '"]');
        if (!row) {
          row = document.createElement('div');
          row.className = 'hsp-row';
          row.dataset.pid = psid;
        }
        _hspRows[psid] = row;
        _needOrder = true;
      }
      order.push(row);
      var isSelf = !!(me && String(p.id) === String(me.id));
      var isAlly = !isSelf && !!(me && feSameTeam(p, me));
      row.classList.toggle('hsp-self', isSelf);
      row.classList.toggle('hsp-ally', isAlly);
      row.classList.toggle('hsp-enemy', !isSelf && !isAlly);
      row.classList.toggle('hsp-turn', p.id === g.currentPlayerId);
      row.classList.toggle('hsp-dead', p.alive === false);
      // 视野门禁：视野外敌人显示 ??? 隐藏态（与信息面板口径一致）
      var hiddenEnemy = !isSelf && !isAlly && (p.fogHidden || !isPlayerInMyVision(p));
      var nameTxt = p.name || '???';
      var img = p.characterImage ? String(p.characterImage).replace(/^\/?public\/images\//, 'images/') : '';
      var aliveKey = p.alive === false ? 0 : 1;
      var structSig = (hiddenEnemy ? 1 : 0) + '|' + aliveKey + '|' + nameTxt + '|' + img;
      var valSig = Math.round(p.hp) + '|' + p.maxHp + '|' + (p.shield || 0);
      if (row._hspStruct !== structSig) {
        row._hspStruct = structSig;
        row._hspVal = valSig;
        if (hiddenEnemy) {
          row._hspP = null;
          row.innerHTML = '<div class="hsp-ava">🌫️</div><div class="hsp-info"><div class="hsp-name">???</div><div class="hsp-hpline"><div class="hsp-hp-fill" style="width:100%"></div></div><div class="hsp-text">隐藏中</div></div>';
          return;
        }
        var hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
        var shPct = (p.shield > 0 && p.maxHp > 0) ? Math.min(100, (p.shield / p.maxHp) * 100) : 0;
        var ava = img
          ? '<div class="hsp-ava"><div class="hsp-ava-img" style="background-image:url(\'' + img + '\')"></div></div>'
          : '<div class="hsp-ava">' + getPieceIcon(p) + '</div>';
        var low = p.alive !== false && p.maxHp > 0 && (p.hp / p.maxHp) < 0.3 ? ' hsp-low' : '';
        row.innerHTML = ava
          + '<div class="hsp-info">'
          + '<div class="hsp-name">' + esc(nameTxt) + '</div>'
          + '<div class="hsp-hpline' + low + '">'
          + '<div class="hsp-hp-fill" style="width:' + hpPct + '%"></div>'
          + '<div class="hsp-shield-fill" style="width:' + shPct + '%"></div>'
          + '</div>'
          + '<div class="hsp-text">' + Math.round(p.hp) + '/' + p.maxHp + ((p.shield || 0) > 0 ? ' 🛡️' + p.shield : '') + '</div>'
          + '</div>';
        row._hspP = {
          fill: row.querySelector('.hsp-hp-fill'),
          shFill: row.querySelector('.hsp-shield-fill'),
          text: row.querySelector('.hsp-text'),
          line: row.querySelector('.hsp-hpline')
        };
      } else if (!hiddenEnemy && row._hspVal !== valSig && row._hspP) {
        // 仅血量/护盾数值变化：原地改宽度与文本，不重建 innerHTML（保留头像节点与过渡动画）
        row._hspVal = valSig;
        var rp = row._hspP;
        var hpPct2 = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
        var shPct2 = (p.shield > 0 && p.maxHp > 0) ? Math.min(100, (p.shield / p.maxHp) * 100) : 0;
        if (rp.fill) rp.fill.style.width = hpPct2 + '%';
        if (rp.shFill) rp.shFill.style.width = shPct2 + '%';
        var txt = Math.round(p.hp) + '/' + p.maxHp + ((p.shield || 0) > 0 ? ' 🛡️' + p.shield : '');
        if (rp.text && rp.text.textContent !== txt) rp.text.textContent = txt;
        if (rp.line) rp.line.classList.toggle('hsp-low', p.alive !== false && p.maxHp > 0 && (p.hp / p.maxHp) < 0.3);
      }
    });
    // 顺序未变则不碰 DOM（此前每帧 10+ 次 appendChild 移动既有节点）
    var orderSig = '';
    for (var oi = 0; oi < order.length; oi++) orderSig += (oi ? ',' : '') + order[oi].dataset.pid;
    if (_needOrder || orderSig !== _hspOrderSig) {
      _hspOrderSig = orderSig;
      for (var oj = 0; oj < order.length; oj++) panel.appendChild(order[oj]);
    }
    // 移除已离场角色的行
    for (var pidKey in _hspRows) {
      if (!activeIds[pidKey]) {
        var stale = _hspRows[pidKey];
        if (stale && stale.parentNode) stale.remove();
        delete _hspRows[pidKey];
      }
    }
  }
  window.renderHpSidePanel = renderHpSidePanel;

  function playerPanelContainer(p, fallback) {
    const selfSlot = $('self-slot');
    const bossSlot = $('boss-slot');
    if (selfSlot && p.id === State.game.myId) return selfSlot;
    if (bossSlot && p.isBoss) return bossSlot;
    return fallback;
  }
  var _renderedPanelIds = new Set();
  function renderPlayers() {
    const bar = $('players-bar');
    const activeIds = pickFxBuf(_renderedPanelIds, _panelSetA, _panelSetB);
    // v33.31：同样把「我的队伍」提到循环外，避免每玩家一次 players.find()（O(n²)）
    const _meP = State.game.players.find(me => me.id === State.game.myId);
    const _myTeamP = _meP ? _meP.team : null;
    const _feP = feTeamMode();

    State.game.players.forEach(p => {
      // v34.17 地狱空间中的双方在主地图面板也移除（地狱 UI 单独展示双方状态）
      if (p.inHellDuel) {
        const hp = $('panel-' + p.id);
        if (hp) hp.remove();
        return;
      }
      activeIds.add(p.id);
      const panelId = `panel-${p.id}`;
      let panel = $(panelId);
      
      const isEnemy = p.id !== State.game.myId && !(_feP && p.team === _myTeamP);
      const fogHidden = isEnemy && p.fogHidden;
      // v34.09 视野机制：视野外的队友和敌人信息面板不显示（自己始终可见）
      const visionHidden = !isPlayerInMyVision(p);
      
      if (!panel) {
        panel = document.createElement('div');
        panel.className = 'player-panel';
        panel.id = panelId;
        panel.onclick = () => onPlayerPanelClick(p.id);
        playerPanelContainer(p, bar).appendChild(panel);
      }
      // v32.44：面板归属容器校正（重连/模式切换时把自己/Boss面板搬到对应栏位）
      {
        const cont = playerPanelContainer(p, bar);
        if (panel.parentElement !== cont) cont.appendChild(panel);
      }
      
      // 更新class
      panel.classList.toggle('current-turn', p.id === State.game.currentPlayerId);
      panel.classList.toggle('dead', !p.alive);
      panel.classList.toggle('vision-hidden', visionHidden); // v34.09 视野外隐藏
      
      if (fogHidden) {
        if (!panel.classList.contains('fog-hidden-panel')) {
          panel.classList.add('fog-hidden-panel');
          panel.innerHTML = `
            <div class="player-avatar-small">🌫️</div>
            <div class="player-info-mini">
              <span class="player-name-mini">???</span>
              <div class="player-hp-bar"><span class="player-hp-text">隐藏中</span></div>
            </div>
          `;
          panel._refs = null;
          panel._statusBar = null;
        }
      } else {
        const hpPercent = Math.min(100, (p.hp / p.maxHp) * 100); // v32.20：觉醒可使 hp>maxHp，血条封顶100%
        
        // 检查是否从迷雾恢复
        if (panel.classList.contains('fog-hidden-panel')) {
          panel.classList.remove('fog-hidden-panel');
          panel.innerHTML = '';
          panel._refs = null;
          panel._statusBar = null;
        }
        
        // v1.0.4 性能：面板子节点引用缓存（此前每帧每玩家 7~9 次 querySelector）
        let _pr = panel._refs;
        if (!_pr) {
          _pr = panel._refs = {
            hpFill: panel.querySelector('.player-hp-fill'),
            hpText: null, charge: null, infoMini: null, shield: null
          };
        }
        // 检查是否需要初始化内容
        if (!_pr.hpFill) {
          panel.innerHTML = `
            <div class="player-avatar-small">${getPieceIcon(p)}</div>
            <div class="player-info-mini">
              <span class="player-name-mini name-${feRelation(p.id, p.team)}">${p.name}</span>
              <div class="player-hp-bar">
                <div class="player-hp-fill" style="width:${hpPercent}%"></div>
                <span class="player-hp-text">${p.hp}/${p.maxHp}</span>
              </div>
            </div>
            <div class="charge-indicator ${(p.chargeLevel > 0 || (p.characterId === 'sha' && p.rage > 0)) ? 'active' : ''}">${(p.characterId === 'sha' && p.rage > 0) ? '💜' + p.rage : (p.chargeLevel > 0 ? '⚡' + p.chargeLevel : '⚡')}</div>
          `;
          _pr.hpFill = panel.querySelector('.player-hp-fill');
          _pr.hpText = panel.querySelector('.player-hp-text');
          _pr.charge = panel.querySelector('.charge-indicator');
          _pr.infoMini = panel.querySelector('.player-info-mini');
          _pr.shield = panel.querySelector('.player-shield-bar');
          _pr.hpW = hpPercent + '%';
          _pr.hpTxt = p.hp + '/' + p.maxHp;
          _pr.chargeTxt = _pr.charge ? _pr.charge.textContent : '';
          panel._statusBar = null;
        } else {
          // 增量更新（值没变不写 DOM，避免无谓样式失效）
          var _hpW = hpPercent + '%';
          if (_pr.hpW !== _hpW) { _pr.hpW = _hpW; _pr.hpFill.style.width = _hpW; }
          var _hpTxt = p.hp + '/' + p.maxHp;
          if (_pr.hpText && _pr.hpTxt !== _hpTxt) { _pr.hpTxt = _hpTxt; _pr.hpText.textContent = _hpTxt; }
          
          // 蓄力 / 刹的怒气
          if (!_pr.charge) _pr.charge = panel.querySelector('.charge-indicator');
          const chargeEl = _pr.charge;
          if (chargeEl) {
            const isShaPanel = p.characterId === 'sha';
            const rage = p.rage || 0;
            var _chargeActive = isShaPanel ? rage > 0 : p.chargeLevel > 0;
            var _chargeTxt = isShaPanel ? (rage > 0 ? '💜' + rage : '💜') : (p.chargeLevel > 0 ? '⚡' + p.chargeLevel : '⚡');
            chargeEl.classList.toggle('active', _chargeActive);
            if (_pr.chargeTxt !== _chargeTxt) { _pr.chargeTxt = _chargeTxt; chargeEl.textContent = _chargeTxt; }
          }
        }
        
        // 护盾增量更新
        let oldShield = _pr.shield;
        if (oldShield && oldShield.parentNode !== panel) oldShield = _pr.shield = null;
        if (p.shield > 0) {
          const shieldPct = Math.min(100, (p.shield / p.maxHp) * 100);
          if (oldShield) {
            if (!oldShield._fill) oldShield._fill = oldShield.querySelector('.player-shield-fill');
            if (!oldShield._text) oldShield._text = oldShield.querySelector('.player-shield-text');
            var _psW = shieldPct + '%';
            if (oldShield._fill && oldShield._fill._w !== _psW) { oldShield._fill._w = _psW; oldShield._fill.style.width = _psW; }
            var _psT = '🛡️' + p.shield;
            if (oldShield._text && oldShield._text.textContent !== _psT) oldShield._text.textContent = _psT;
          } else {
            const shieldEl = document.createElement('div');
            shieldEl.className = 'player-shield-bar';
            shieldEl.innerHTML = `<div class="player-shield-fill" style="width:${shieldPct}%"></div><span class="player-shield-text">🛡️${p.shield}</span>`;
            if (!_pr.infoMini || _pr.infoMini.parentNode !== panel) _pr.infoMini = panel.querySelector('.player-info-mini');
            _pr.infoMini.appendChild(shieldEl);
            _pr.shield = shieldEl;
          }
        } else if (oldShield) {
          oldShield.remove();
          _pr.shield = null;
        }

        // V26 状态栏：角色栏下方显示状态效果
        updatePanelStatusBar(panel, p);
      }
    });
    // v34.14 无极限：侧栏等级/野怪标记同步
    if (State.game && State.game.mode === 'brawl') {
      (State.game.players || []).forEach(function(p) {
        var panel = $('panel-' + p.id);
        if (!panel) return;
        var nm = panel.querySelector('.player-name-mini');
        if (!nm) return;
        var tag = nm.querySelector('.brawl-level-panel');
        var txt = p.isWildMonster ? (p.wildKind === 'dragon' ? '🐉' : '👾') : ('Lv.' + (p.brawlLevel || 1));
        if (!tag) nm.insertAdjacentHTML('beforeend', '<span class="brawl-level-panel">' + txt + '</span>');
        else if (tag.textContent !== txt) tag.textContent = txt;
      });
    }
    
    // 移除死亡玩家面板
    _renderedPanelIds.forEach(id => {
      if (!activeIds.has(id)) {
        const el = $('panel-' + id);
        if (el) el.remove();
      }
    });
    _renderedPanelIds = activeIds;
  }

  // ============ V26 状态栏：角色栏下方状态效果显示 ============
  // 效果类型 → [图标, 中文名]（负面红色/正面绿色由 CSS status-chip-bad/good 区分）
  var STATUS_META = {
    'wither':           ['☠️', '凋零'],
    'vulnerable':       ['💥', '易伤'],
    'stun':             ['💫', '眩晕'],
    'poison':           ['🟢', '中毒'],
    'burn':             ['🔥', '燃烧'],
    'frozen':           ['❄️', '冰冻'],
    'bleed':            ['🩸', '流血'],
    'corrosion':        ['🧪', '侵蚀'],
    'scythe_mark':      ['🌑', '血镰'],
    'armor_shred':      ['🌊', '削甲'],
    'move_restricted':  ['⛓️', '受困'],
    'move_ban':         ['🦔', '定身'],
    'blade_mark':       ['📏', '剑锋'],
    'demon_mark':       ['👁️', '魔眼'],
    'light_mark':       ['✨', '圣光'],
    'parry':            ['⚔️', '弹反'],
    'control_immune':   ['🔒', '免疫'],
    // v33.42 TV-壹：霸体（持续免控）/ 一次性控制免疫
    'tvPoise':          ['🛡️', '霸体'],
    'pveHellFury':      ['💀', '地狱狂热'],
    'tvControlWard':    ['🔒', '免控1次'],
    'obsidian_lock':    ['🔒', '黑曜锁'],
    'move_lock':        ['🔒', '锁足'],
    'disable_attack':   ['🚫', '禁攻'],
    'disable_skill':    ['🚫', '禁技'],
    'disable_draw':     ['🚫', '禁抽'],
    // v33.09 BOSS 专属机制状态
    'pve_root':         ['⛓️', '牵制'],
    'pve_curse':        ['🕯️', '诅咒'],
    'pve_bomb_mark':    ['🎯', '印记'],
    // v32.28 丰富卡牌种类
    'guardian_mark':    ['🧿', '守卫之眼'],
    'thunder_cloud':    ['⛈️', '雷云'],
    'nether_star':      ['⭐', '下界之星'],
    'mending':          ['🛠️', '经验修补'],
    'protection':       ['📜', '保护'],
    'sharpness':        ['⚔️', '锋利'],
    'cloak_immune':     ['🧥', '斗篷'],
    'vanish':           ['👻', '隐匿'],
    // v34.10 NULL 黑暗君主：湮灭之息（永久层，受击引爆）
    'nihil_breath':     ['🌑', '湮灭'],
    // v34.11 恐惧魔王：禁锢1大回合
    'dread_root':       ['✋', '禁锢'],
    // v33.54 河豚乔
    'puffer_spike':     ['☠️', '毒刺'],
    'puffer_giant':     ['💥', '巨大化']
  };
  var NEGATIVE_STATUS = ['wither','vulnerable','stun','poison','burn','frozen','bleed','corrosion','scythe_mark','armor_shred','move_restricted','move_ban','blade_mark','demon_mark','light_mark','obsidian_lock','move_lock','disable_attack','disable_skill','disable_draw','guardian_mark','thunder_cloud','nihil_breath','dread_root'];

  function buildStatusChips(p) {
    var chips = [];
    // v32.79 村民国王·传承：常显层数与增伤（服务端 broadcast 下发 heritageActive / heritageStacks）
    if (p.heritageActive || (p.heritageStacks || 0) > 0) {
      chips.push({
        icon: '📜', text: '传承' + (p.heritageStacks || 0),
        label: '传承 ' + (p.heritageStacks || 0) + ' 层：每受到5点伤害+1%增伤（当前总增伤 +' + Math.round((p.damageAmp || 0) * 100) + '%），最多100层',
        good: true
      });
    }
    // v32.24：剑气层数常显（白昼的技能会给场上单位叠剑气，任意单位有剑气就显示）
    if ((p.swordQi || 0) > 0) {
      chips.push({ icon: '⚡', text: '剑气' + p.swordQi, label: '剑气 ' + p.swordQi + ' 层（时停会消耗全部剑气，每层10%易伤+3伤害）', good: false });
    }
    // v32.94 装备词条常显：技力 / 必暴击 / 守夜复生 / 血影形态
    if ((p.tpMax || 0) > 0) {
      chips.push({ icon: '🔷', text: '技力' + (p.techniquePower || 0) + '/' + p.tpMax, label: '技力 ' + (p.techniquePower || 0) + '/' + p.tpMax + '（斩/刺/挑回复，满技力可触发次元斩·极）', good: true });
    }
    if ((p.ultCritAttacksLeft || 0) > 0) {
      chips.push({ icon: '🌌', text: '必暴' + p.ultCritAttacksLeft, label: '寰宇·破甲：下' + p.ultCritAttacksLeft + '次普攻必定暴击', good: true });
    }
    if ((p.reviveLeft || 0) > 0) {
      chips.push({ icon: '🌃', text: '复生' + p.reviveLeft, label: '守夜复生：剩余' + p.reviveLeft + '次满血复活', good: true });
    }
    if (p.bloodShadowForm) {
      chips.push({ icon: '🩸', text: p.bloodShadowForm === 'tachi' ? '太刀' : '镰刀', label: '血影刀形态：' + (p.bloodShadowForm === 'tachi' ? '太刀（技能伤害+20%，用技能使下次普攻全CD-1）' : '镰刀（普攻2格范围伤害并流血）'), good: true });
    }
    // v33.73 SSR 鼻涕纸 / 喷嚏炮蓄力常显
    if (p.characterId === 'ssr' || p.snotPapers != null) {
      chips.push({ icon: '🧻', text: '鼻涕纸' + (p.snotPapers || 0) + '/6',
        label: '鼻涕纸：' + (p.snotPapers || 0) + '/6 张（鼻涕弹每次消耗1张，制造随机产2~5张）', good: true });
      if (p.ssrCannon && p.ssrCannon.charging) {
        chips.push({ icon: '💨', text: '喷嚏炮蓄力中',
          label: '喷嚏炮蓄力中：吸收远程攻击' + (p.ssrCannon.absorbed || 0) + ' 发（每发最终伤害+10点），下个大回合轰出', good: true });
      }
    }
    // v33.54 芥末钢铁之心 / 河豚乔巨大化常显
    if (p.mustardHeartKind) {
      var mhInfo = { fire: '火傀儡：傀儡之臂25伤+击晕', armored: '武装傀儡：护甲+8、35%免伤', dark: '黑暗石傀儡：伤害+8、傀儡之臂CD-1' }[p.mustardHeartKind];
      chips.push({ icon: '❤️', text: '钢铁之心', label: '钢铁之心·' + (mhInfo || p.mustardHeartKind), good: true });
    }
    if (p.pufferGiantForm && !(p.effects || []).some(e => e.type === 'puffer_giant')) {
      chips.push({ icon: '💥', text: '巨大化', label: '巨大化：85%减伤，受击反弹20%伤害并使周围2格敌人中毒', good: true });
    }
    // v1.0.2 血眼Herobrine·血瞳强化 / 掠夺者之王·强化形态 常显
    if (p.characterId === 'herobrine_blood' && p.hbEmpowered) {
      chips.push({ icon: '🧿', text: '血瞳强化', label: '血瞳强化：下一个技能伤害+10%暗属性伤害', good: true });
    }
    if (p.characterId === 'pillager_king' && (p.pillagerEmpoweredTurns || 0) > 0) {
      chips.push({ icon: '🐗', text: '强化' + p.pillagerEmpoweredTurns, label: '掠夺强化·强化形态（剩余' + p.pillagerEmpoweredTurns + '回合）：攻击距离+2、伤害+3、护甲+4', good: true });
    }
    // v33.61 蛇刃Him：形态与蓄力层数常显
    if (p.snakeForm) {
      var shFormNames = { black: '黑刃', liberated: '蛇刃-解放', devoured: '噬魂·蛇刃-解放', yohun: '曜魂' };
      chips.push({ icon: '🗡️', text: shFormNames[p.snakeForm] || p.snakeForm,
        label: '蛇刃Him形态：' + (shFormNames[p.snakeForm] || p.snakeForm) + '（仅能使用该形态技能）', good: true });
      if (p.snakeForm === 'liberated') {
        chips.push({ icon: '⚡', text: '能量' + (p.snakeEnergy || 0) + '/5',
          label: '蓄力能量 ' + (p.snakeEnergy || 0) + '/5，满5层进化为噬魂·蛇刃-解放', good: true });
      }
      if (p.snakeImmuneNext) {
        chips.push({ icon: '🌀', text: '免疫', label: '盘旋：免疫下一次伤害', good: true });
      }
    }
    // v32.31 溺尸王：导电层数常显（任意单位被附加导电都显示）
    if ((p.conductive || 0) > 0) {
      chips.push({ icon: '🔱', text: '导电' + p.conductive, label: '导电 ' + p.conductive + ' 层（溺尸王远程普攻每层+15伤害；三叉戟狂欢每层+20%伤害；雷雨天气近链/近戟每大回合受4电磁伤害）', good: false });
    }
    // v34.34 溺尸王（战神之刃）：赋电 / 超载 / 权限解锁状态常显
    if (p.wargodEmpower) {
      chips.push({ icon: '⚡', text: '赋电', label: '赋电：下一次普攻命中后电流电击目标周围2格敌人（目标生命上限12%）', good: true });
    }
    // v34.35 死灵骑士 / Him 状态
    if ((p.nkLiberationTurns || 0) > 0) {
      chips.push({ icon: '💀', text: '灵魂解放 ' + p.nkLiberationTurns, label: '灵魂解放：基础攻击+3、移动+1、普攻4格冲刺', good: true });
    }
    if (p.himPossessed) {
      chips.push({ icon: '✨', text: '神之意志', label: 'Him（动画人生）附身：基础数值+20%', good: true });
    }
    if (p.effects && p.effects.some(e => e.type === 'vulnerable' && e.source === 'him_lightning')) {
      chips.push({ icon: '⚡', text: '法术脆弱50%', label: '法术脆弱：受到的法术/技能伤害+50%', good: false });
    }
    if ((p.wargodOverloadTurns || 0) > 0) {
      chips.push({ icon: '🔋', text: '超载', label: '超载：所有伤害转为可暴击电磁伤害，暴击率+20%，持续1大回合', good: true });
    }
    if ((p.wargodNextAtkRange || 0) > 0) {
      chips.push({ icon: '🗡️', text: '距+1', label: '权限解锁：下一次攻击距离+1', good: true });
    }
    // v32.32 冰术师：冰盾激活常显（激活期间受到的伤害视为冰属性）
    if (p.hasIceShield && (p.shield || 0) > 0) {
      chips.push({ icon: '❄️', text: '冰盾', label: '冰盾激活：护盾吸收期间受到的伤害转变为冰属性（冰术师冰伤-33%）', good: true });
    }
    // v32.41 苦力怕：隐匿 / 闪电苦力怕
    if ((p.effects || []).some(e => e.type === 'vanish')) {
      chips.push({ icon: '👻', text: '隐匿', label: '隐匿中：不可被指定为攻击/单体技能目标（受到范围伤害会显形）', good: true });
    }
    if (p.chargedCreeper) {
      chips.push({ icon: '⚡', text: '闪电', label: '闪电苦力怕：爆炸伤害+10（受到电磁伤害后激活）', good: true });
    }
    // v32.42 罪烨：虚影 / 火盾 / 崅炎
    if ((p.effects || []).some(e => e.type === 'zuiye_phantom')) {
      chips.push({ icon: '👻', text: '虚影', label: '余火虚影：受伤-75%，受击向远离方向位移1格（每回合一次），每次受伤+5火盾', good: true });
    }
    if ((p.zuiyeFireShield || 0) > 0) {
      chips.push({ icon: '🔥', text: '火盾' + p.zuiyeFireShield, label: '火属性护盾：自然/寒冷伤害无视67%，电磁伤害+20%', good: true });
    }
    if ((p.zuiyeUltTurns || 0) > 0) {
      chips.push({ icon: '🗡️', text: '崅炎' + p.zuiyeUltTurns, label: '崅炎铠甲：攻+5 甲+5，普攻灼热，炎斩范围+1，焚烬追加X形斩击', good: true });
    }
    // v32.32 冰冻状态常显（冰块冲击附加，不能行动和移动）
    if ((p.effects || []).some(e => e.type === 'frozen')) {
      chips.push({ icon: '🧊', text: '冰冻', label: '被冰冻：1回合内不能行动和移动', good: false });
    }
    // 护甲常显（护甲>0时）
    if (p.armor && p.armor > 0) {
      var bonusArmor = ((p.flowStateActive && p.flowStateActive > 0) || (p.gloriousDaysActive && p.gloriousDaysActive > 0)) ? 2 : 0;
      chips.push({ icon: '🛡️', text: String(p.armor + bonusArmor), label: '护甲' + p.armor + (bonusArmor > 0 ? '(+大招' + bonusArmor + ')' : ''), good: true });
    }
    // effects 数组（v29：同类型效果聚合显示层数，如 流血×3）
    if (p.effects && p.effects.length > 0) {
      var groups = {};
      var typeOrder = [];
      p.effects.forEach(e => {
        if (!STATUS_META[e.type]) return;
        if (!groups[e.type]) { groups[e.type] = { count: 0, maxDuration: 0, hasStacks: false }; typeOrder.push(e.type); }
        groups[e.type].count += (e.stacks && e.stacks > 0) ? e.stacks : 1;
        if (e.stacks && e.stacks > 1) groups[e.type].hasStacks = true;
        if (e.duration && e.duration > groups[e.type].maxDuration) groups[e.type].maxDuration = e.duration;
      });
      typeOrder.forEach(type => {
        var meta = STATUS_META[type];
        var g = groups[type];
        var text = meta[0] + meta[1];
        if (g.count > 1) text += '×' + g.count;
        else if (g.maxDuration > 1) text += g.maxDuration;
        var label = meta[1] + ' ' + g.count + '层';
        if (g.maxDuration) label += ' · 最长' + g.maxDuration + '回合';
        chips.push({ icon: meta[0], text: text, label: label, good: NEGATIVE_STATUS.indexOf(type) === -1 });
      });
    }
    // 持续型大招
    if (p.flowStateActive && p.flowStateActive > 0) {
      chips.push({ icon: '🌊', text: '心流' + p.flowStateActive, label: '心流 剩余' + p.flowStateActive + '回合', good: true });
    }
    if (p.gloriousDaysActive && p.gloriousDaysActive > 0) {
      chips.push({ icon: '🌞', text: '光辉' + p.gloriousDaysActive, label: '光辉岁月 剩余' + p.gloriousDaysActive + '回合', good: true });
    }
    // 不死图腾冷却（唤魔者）
    if (p.characterId === 'evoker' && p.totemCooldown && p.totemCooldown > 0) {
      chips.push({ icon: '🏴', text: '图腾' + p.totemCooldown, label: '不死图腾冷却 ' + p.totemCooldown + '回合', good: false });
    }
    // 门板护盾状态
    if (p.doorShieldActive) {
      chips.push({ icon: '🚪', text: '门板', label: '门板格挡', good: true });
    }
    // 村庄守卫战：显示剩余复活次数（v29）
    if (State.game && State.game.mode === 'village' && p.respawnsLeft !== undefined && p.respawnsLeft !== null) {
      if (p.respawnsLeft >= 900) {
        chips.push({ icon: '♾️', text: '无限复活', label: '守方无限复活', good: true });
      } else {
        chips.push({ icon: '🔁', text: '复活' + p.respawnsLeft, label: '剩余复活次数 ' + p.respawnsLeft, good: p.respawnsLeft > 0 });
      }
    }
    return chips;
  }

  function updatePanelStatusBar(panel, p) {
    var chips = buildStatusChips(p);
    // v1.0.4 性能：状态条节点缓存（此前每帧每玩家一次 querySelector）
    var bar = panel._statusBar;
    if (bar && bar.parentNode !== panel) { bar = null; panel._statusBar = null; }
    if (!bar) {
      bar = panel.querySelector('.panel-status-bar');
      if (bar) panel._statusBar = bar;
    }
    if (chips.length === 0) {
      if (bar) { bar.remove(); panel._statusBar = null; }
      return;
    }
    // 内容hash：仅在变化时重建DOM（性能）
    var hash = chips.map(c => c.icon + c.text).join('|');
    if (bar && bar.dataset.hash === hash) return;
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'panel-status-bar';
      panel.appendChild(bar);
      panel._statusBar = bar;
    }
    bar.dataset.hash = hash;
    bar.innerHTML = chips.map(c =>
      `<span class="status-chip ${c.good ? 'status-chip-good' : 'status-chip-bad'}" title="${c.label}">${c.icon}${c.text}</span>`
    ).join('');
  }

  // ============ 渲染手牌（仅在内容变化时重建） ============
  var _handHash = '';
  var _handSelSig = ''; // v1.0.4 手牌选中/禁用态签名（未变则跳过每帧遍历）
  var _prevHandUids = [];
  var _handDealInit = false;
  function renderHand() {
    const handArea = $('hand-area');
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    
    // 计算手牌内容hash，只在内容变化时重建DOM
    var hash = State.game.myHand.map(c => c.uid).join(',') + '|' + (isMyTurn ? '1' : '0')
      + '|' + (State.mergeMode ? 'M' : '') + (State.mergeSel || []).map(c => c.uid).join('.');
    // v32.38 创造进化：合成按钮只在创造进化+自己回合显示
    var mergeBtn = $('merge-mode-btn');
    if (mergeBtn) {
      mergeBtn.style.display = (State.game.mode === 'genesis' && isMyTurn) ? '' : 'none';
      mergeBtn.classList.toggle('active', !!State.mergeMode);
    }
    // v31.2：多配方合成——按手牌自动匹配可用配方（只能合成获得的卡）
    var craftables = isMyTurn ? CRAFT_RECIPES_CLIENT.filter(function(r) {
      var need = r.materials.slice();
      State.game.myHand.forEach(function(c) {
        var i = need.indexOf(c.id);
        if (i !== -1) need.splice(i, 1);
      });
      return need.length === 0;
    }) : [];
    if (craftables.length) hash += '|craft' + craftables.map(c => c.resultId).join(',');
    
    if (hash === _handHash) {
      // 内容没变，仅更新选中状态（v1.0.4：选中/禁用态签名未变时彻底跳过遍历）
      var _selSig = (State.selectedCardUid || '') + '|' + (isMyTurn ? '1' : '0');
      if (_selSig === _handSelSig) return;
      _handSelSig = _selSig;
      handArea.querySelectorAll('.card').forEach(el => {
        el.classList.toggle('selected', el.dataset.uid === State.selectedCardUid);
        el.classList.toggle('disabled', !isMyTurn);
      });
      return;
    }
    _handHash = hash;

    // v34.31 发牌特效：开局整手牌依次飞入；之后每次抽卡只让新增卡牌飞入
    var _newUids = State.game.myHand.map(function (c) { return c.uid; });
    var _prevSet = Object.create(null);
    _prevHandUids.forEach(function (u) { _prevSet[u] = true; });
    var _dealQueue = _newUids.filter(function (u) { return !_prevSet[u]; });
    var _isOpeningDeal = _newUids.length > 0 && (_prevHandUids.length === 0 || _dealQueue.length === _newUids.length);
    _prevHandUids = _newUids.slice();
    _handDealInit = true;

    handArea.innerHTML = '';

    State.game.myHand.forEach(card => {
      const cardEl = document.createElement('div');
      cardEl.className = `card card-${card.type}` + (State.mergeMode ? ' merge-mode' : '') + ((State.mergeSel || []).some(c => c.uid === card.uid) ? ' merge-selected' : '');
      cardEl.dataset.uid = card.uid;
      var _dealIdx = _dealQueue.indexOf(card.uid);
      if (_dealIdx >= 0) {
        cardEl.classList.add('card-dealing');
        cardEl.style.setProperty('--deal-i', String(_dealIdx));
      }
      if (State.selectedCardUid === card.uid) cardEl.classList.add('selected');
      if (!isMyTurn) cardEl.classList.add('disabled');

      // 末影珍珠卡牌显示当前模式指示
      var modeBadge = '';
      if (card.id === 'ender_pearl' && State.selectedCardUid === card.uid && State.enderPearlMode) {
        var modeText = State.enderPearlMode === 'teleport' ? '✨位移' : (State.enderPearlMode === 'cleanse' ? '💚清负面' : '⚔️追击');
        modeBadge = '<div class="ender-pearl-mode-badge">' + modeText + '</div>';
      }

      cardEl.innerHTML = `
        <div class="card-rarity-badge rarity-${card.rarity || 'common'}">${rarityLabel(card.rarity)}</div>
        <div class="card-name">${card.name}</div>
        <div class="card-type-icon">${getCardIcon(card)}</div>
        <div class="card-desc">${card.description || ''}</div>
        <div class="card-range">距离:${card.range || 3} ${card.value ? '| 数值:'+card.value : ''}</div>
        ${modeBadge}
      `;
      
      // 左键点击 - 选中/取消（跳过刚被长按处理过的触摸）
      cardEl.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!isMyTurn) return;
        // 若刚刚触发了长按菜单，跳过本次单击
        if (cardEl._longPressFired) {
          cardEl._longPressFired = false;
          return;
        }
        onCardClick(card);
      });

      // 右键点击 - 末影珍珠显示使用方式菜单，其他卡牌显示详情（锚定卡牌上方）
      cardEl.oncontextmenu = (e) => {
        e.preventDefault();
        if (card.id === 'ender_pearl') {
          showEnderPearlMenu(card);
        } else {
          showCardDetail(card, cardEl);
        }
      };

      // 手机端长按 - 末影珍珠显示使用方式菜单，其他卡牌显示详情
      let touchTimer = null;
      cardEl.addEventListener('touchstart', (e) => {
        touchTimer = setTimeout(() => {
          e.preventDefault();
          // 标记本次触摸已处理长按，避免触发后续 click
          cardEl._longPressFired = true;
          if (card.id === 'ender_pearl') {
            showEnderPearlMenu(card);
          } else {
            showCardDetail(card, cardEl);
          }
          touchTimer = null;
        }, 500);
      });
      cardEl.addEventListener('touchend', () => {
        if (touchTimer) clearTimeout(touchTimer);
        // 延迟重置 flag，确保本次 click 也被过滤
        setTimeout(() => { cardEl._longPressFired = false; }, 400);
      });
      cardEl.addEventListener('touchmove', () => {
        if (touchTimer) { clearTimeout(touchTimer); touchTimer = null; }
        cardEl._longPressFired = false;
      });
      
      handArea.appendChild(cardEl);
    });

    if (_dealQueue.length) {
      handArea.classList.toggle('dealing-opening', _isOpeningDeal);
      handArea.classList.remove('dealing-flash');
      void handArea.offsetWidth;
      handArea.classList.add('dealing-flash');
      var _dealTag = String(Date.now()) + ':' + _dealQueue.join(',');
      handArea.dataset.dealTag = _dealTag;
      window.__lastDealAnimation = { opening: _isOpeningDeal, count: _dealQueue.length, uids: _dealQueue.slice(), tag: _dealTag };
      window.__lastDealVisual = {
        opening: _isOpeningDeal, count: _dealQueue.length, tag: _dealTag,
        dealingCards: handArea.querySelectorAll('.card-dealing').length,
        handCards: handArea.querySelectorAll('.card').length,
        flash: handArea.classList.contains('dealing-flash'),
        openingCls: handArea.classList.contains('dealing-opening')
      };
      handArea.querySelectorAll('.card-dealing').forEach(function (el) {
        var done = function () {
          el.classList.remove('card-dealing');
          el.style.removeProperty('--deal-i');
        };
        el.addEventListener('animationend', done, { once: true });
        setTimeout(done, 1200);
      });
      setTimeout(function () {
        if (handArea.dataset.dealTag === _dealTag) {
          handArea.classList.remove('dealing-flash');
          handArea.classList.remove('dealing-opening');
        }
      }, _isOpeningDeal ? 1100 : 650);
    }

    if (State.game.myHand.length === 0) {
      handArea.innerHTML = '<div style="color:#888; padding:30px; font-size:14px;">手牌为空</div>';
    }
    
    craftables.forEach(function(r) {
      const craftBtn = document.createElement('button');
      craftBtn.className = 'mc-btn mc-btn-small craft-btn';
      craftBtn.innerHTML = r.label;
      craftBtn.onclick = (e) => {
        e.stopPropagation();
        craftCard(r.resultId);
      };
      handArea.appendChild(craftBtn);
    });
    _handSelSig = (State.selectedCardUid || '') + '|' + (isMyTurn ? '1' : '0');
  }

  function getCardIcon(card) {
    // 按卡牌ID返回特定图标
    const idIcons = {
      'obsidian': '🪨', 'boat': '⛵', 'cobweb': '🕸️', 'minecart': '🚋',
      'lava_bucket': '🪣', 'pointed_dripstone': '🔺', 'anvil': '🔨', 'wind_charge': '💨',
      'sand_gravel': '⏳', 'flint_and_steel': '🔥', 'shulker_bullet': '💜', 'tnt': '💣',
      'tnt_minecart': '💥', 'arrow': '🏹', 'fire_charge': '💥', 'volley': '🏹',
      'firework_crossbow': '🎆', 'water_bucket': '🪣', 'ender_pearl': '🟢', 'block': '🧱',
      'dodge': '💨', 'fishing_rod': '🎣', 'lightning_rod': '⚡', 'charged_rail': '🔋',
      'tianji_dragon_cannon': '🐉', 'kill': '⚔️', 'strength_potion': '💪',
      'golden_apple': '🍎', 'heal_potion_1': '🧪', 'heal_potion_2': '🧪', 'milk': '🥛',
      'food': '🍗', 'beacon': '🔮', 'redstone': '🔴', 'ender_thunder': '⚡',
      'chest': '📦', 'telescope': '🔭', 'chest_minecart': '📦', 'jump_crit': '⬆️',
      // v31.2 新卡
      'debris_wrap': '🛡️', 'divine_strike': '🌠', 'enchanted_golden_apple': '🍏',
      'blood_blade': '🗡️', 'absorption': '💠',
      // v32.16 终极进化
      'gold_ingot': '🪙',
      // v32.28 丰富卡牌种类
      'mending': '🛠️', 'protection_book': '📜', 'sharpness_book': '🗡️', 'shulker_shell': '🐚',
      'guardian_eye': '🧿', 'nether_star': '⭐', 'snowball': '⛄', 'thunder_cloud': '⛈️',
      'campfire': '🔥', 'bottle_of_enchanting': '🍶', 'stonecutter': '⛏️', 'brewing_stand': '🧪'
    };
    if (idIcons[card.id]) return idIcons[card.id];
    
    // 按类型返回
    const typeIcons = {
      damage: '💥', heal: '💚', shield: '🛡️', stun: '🪨',
      burn: '🔥', dot: '☠️', true_damage: '🗡️', fall_damage: '💥',
      buff: '💪', debuff: '😵', teleport: '🌀', draw: '📚',
      ender_pearl: '🟢', block: '🧱', dodge: '💨', pull: '🎣'
    };
    return typeIcons[card.type] || '🎴';
  }

  function rarityLabel(rarity) {
    const labels = { common: '普通', rare: '稀有', epic: '史诗', legendary: '传说' };
    return labels[rarity] || '普通';
  }

  // ============ 卡牌交互 ============
  function onCardClick(card) {
    AudioSystem.play('click');

    // v32.38 创造进化：合成模式——点选两张同名同阶卡自动合成
    if (State.mergeMode && State.game && State.game.mode === 'genesis') {
      if (!State.mergeSel) State.mergeSel = [];
      var idx = State.mergeSel.findIndex(c => c.uid === card.uid);
      if (idx !== -1) State.mergeSel.splice(idx, 1);
      else {
        State.mergeSel.push(card);
        if (State.mergeSel.length > 2) State.mergeSel.shift();
      }
      renderHand();
      if (State.mergeSel.length === 2) {
        var A = State.mergeSel[0], B = State.mergeSel[1];
        if (A.id !== B.id) { showToast('只能合成两张同名卡', 'error'); State.mergeSel = []; renderHand(); return; }
        if ((A.tier || 1) !== (B.tier || 1)) { showToast('两张卡必须同阶', 'error'); State.mergeSel = []; renderHand(); return; }
        send('game_action', { action: 'merge_cards', uidA: A.uid, uidB: B.uid });
        State.mergeSel = [];
        State.mergeMode = false;
        var _mb = $('merge-mode-btn'); if (_mb) _mb.classList.remove('active');
        renderHand();
      } else {
        setHint('合成模式：已选 ' + State.mergeSel.length + '/2 张（同阶同名）');
      }
      return;
    }

    // v32.10：出牌（本体行动）前先退出分身操控，避免分身面板残留劫持后续点击
    if (cloneControlId) exitCloneControl();

    // v29：闪/完美闪避不能主动使用——点击仅提示（受击时系统会自动询问）
    if (card.id === 'dodge' || card.id === 'perfect_dodge') {
      showToast(card.id === 'dodge'
        ? '【闪】不能主动使用：受到普攻或单体伤害卡牌时会自动询问是否打出'
        : '【完美闪避】不能主动使用：受击时自动询问，闪避后下次普攻伤害+10%');
      return;
    }

    // v32.16 金锭：直接使用，无需选目标（终极进化模式货币）
    if (card.id === 'gold_ingot') {
      send('game_action', { action: 'use_card', cardUid: card.uid, targetId: State.game.myId });
      showToast('🪙 收集了1枚金锭——点击商店按钮购物', 'info');
      return;
    }

    // v32.28 自助卡：附魔之瓶/酿造台 直接对自己使用
    if (card.id === 'bottle_of_enchanting' || card.id === 'brewing_stand') {
      send('game_action', { action: 'use_card', cardUid: card.uid, targetId: State.game.myId });
      showToast(card.id === 'bottle_of_enchanting' ? '🍶 抽1张牌，手牌上限+1' : '🧪 酿造台正在工作……', 'info');
      return;
    }

    // 末影珍珠卡牌：单击直接进入默认位移模式（不再循环切换，避免误操作）
    if (card.id === 'ender_pearl') {
      // 如果已选中，再次点击取消
      if (State.selectedCardUid === card.uid) {
        State.selectedCardUid = null;
        State.selectedCard = null;
        State.cardTargetMode = false;
        State.actionMode = null;
        State.enderPearlMode = null;
        clearHighlights();
        setHint('选择你的行动');
        renderHand();
        return;
      }
      // 选中并进入默认位移模式
      State.selectedCardUid = card.uid;
      State.selectedCard = card;
      State.cardTargetMode = true;
      State.actionMode = 'card';
      State.enderPearlMode = 'teleport';
      highlightCardRange(4);
      setHint('【末影珍珠·位移】点击4格内高亮地块进行位移（长按卡牌可切换其他使用方式）');
      renderHand();
      return;
    }

    // v34.11 水桶：点击自身攻击距离内任意地块直接替换为水域；点棋子仍可赋予火焰免疫
    if (card.id === 'water_bucket') {
      if (State.selectedCardUid === card.uid) {
        State.selectedCardUid = null;
        State.selectedCard = null;
        State.cardTargetMode = false;
        State.actionMode = null;
        State.waterBucketMode = null;
        clearHighlights();
        setHint('选择你的行动');
        renderHand();
        return;
      }
      State.selectedCardUid = card.uid;
      State.selectedCard = card;
      State.cardTargetMode = true;
      State.actionMode = 'card';
      State.waterBucketMode = 'cell';
      highlightCardRange(card.range || 3);
      setHint('【水桶】点击自身攻击距离内高亮地块将其替换为水域（走入水中去除燃烧），或点击棋子赋予5回合火焰免疫');
      renderHand();
      return;
    }

    // v34.25 TNT：点击2格内空地块放置，1回合后引爆
    if (card.id === 'tnt') {
      if (State.selectedCardUid === card.uid) {
        State.selectedCardUid = null;
        State.selectedCard = null;
        State.cardTargetMode = false;
        State.actionMode = null;
        State.tntPlaceMode = null;
        clearHighlights();
        setHint('选择你的行动');
        renderHand();
        return;
      }
      State.selectedCardUid = card.uid;
      State.selectedCard = card;
      State.cardTargetMode = true;
      State.actionMode = 'card';
      State.tntPlaceMode = 'cell';
      highlightCardRange(card.range || 2);
      setHint('【TNT】点击2格内高亮空地块放置，1回合后引爆（周围3格40伤害+2格击退，随距离衰减）');
      renderHand();
      return;
    }

    if (State.selectedCardUid === card.uid) {
      // 取消选中
      State.selectedCardUid = null;
      State.selectedCard = null;
      State.cardTargetMode = false;
      State.actionMode = null;
      State.enderPearlMode = null;
      clearHighlights();
      setHint('选择你的行动');
    } else {
      // 选中卡牌
      State.selectedCardUid = card.uid;
      State.selectedCard = card;
      State.cardTargetMode = true;
      State.actionMode = 'card';

      State.waterBucketMode = null;
      // 高亮卡牌范围
      highlightCardRange(card.range || 3);
      setHint(`已选中【${card.name}】：点击金色高亮的目标棋子或角色面板使用 (再次点击卡牌取消)`);
    }

    // 增量更新选中状态，不重建手牌
    renderHand();
  }

  // v32.65 右键卡牌详情 → v32.68 统一显示在界面右侧「卡牌信息」面板（不再浮动遮挡棋盘）
  function showCardDetail(card, anchorEl) {
    showCardInfoDock(
      '<div class="cib-header">' +
      '<span class="cib-icon">' + getCardIcon(card) + '</span>' +
      '<span class="cib-name">' + esc(card.name || '') + '</span>' +
      '<span class="cib-type">' + esc(card.type || '卡牌') + '</span>' +
      '</div>' +
      '<div class="cib-cd">🎯 使用距离：' + (card.range || 3) + ' 格</div>' +
      '<div class="cib-desc">' + esc(card.description || '') + '</div>' +
      (card.value ? '<div class="cib-extra dmg">数值：' + esc(String(card.value)) + '</div>' : '') +
      (card.duration ? '<div class="cib-extra dur">持续：' + esc(String(card.duration)) + ' 回合</div>' : ''),
      9000
    );
  }

  // ============ 末影珍珠使用方式菜单 ============
  function showEnderPearlMenu(card) {
    AudioSystem.play('click');
    const menu = $('ender-pearl-menu');
    if (!menu) return;
    menu.style.display = 'flex';
    // 高亮当前激活的模式
    document.querySelectorAll('.ender-pearl-mode-btn').forEach(b => b.classList.remove('active'));
    var curMode = State.enderPearlMode || 'teleport';
    var currentBtn = document.querySelector('.ender-pearl-mode-btn[data-mode="' + curMode + '"]');
    if (currentBtn) currentBtn.classList.add('active');
  }

  function closeEnderPearlMenu() {
    const menu = $('ender-pearl-menu');
    if (menu) menu.style.display = 'none';
  }

  // 切换末影珍珠模式：mode = 'teleport' | 'cleanse' | 'chase'
  window.setEnderPearlMode = function(mode, card) {
    AudioSystem.play('click');
    card = card || (State.selectedCard && State.selectedCard.id === 'ender_pearl' ? State.selectedCard : null);
    // 若卡牌还没选中，先选中
    if (!card || card.id !== 'ender_pearl') return;
    if (State.selectedCardUid !== card.uid) {
      State.selectedCardUid = card.uid;
      State.selectedCard = card;
      State.cardTargetMode = true;
      State.actionMode = 'card';
    }
    State.enderPearlMode = mode;
    const range = mode === 'teleport' ? 4 : (card.range || 3);
    highlightCardRange(range);
    var modeText = mode === 'teleport' ? '位移' : (mode === 'cleanse' ? '清除负面' : '追击');
    setHint('【末影珍珠·' + modeText + '】' + (mode === 'teleport' ? '点击4格内高亮地块进行位移' : '点击金色高亮的目标'));
    renderHand();
    // 自动关闭弹窗
    closeEnderPearlMenu();
  };

  // 取消选中（菜单上的"取消"按钮）
  window.cancelEnderPearl = function() {
    AudioSystem.play('click');
    cancelCardSelection();
    closeEnderPearlMenu();
  };
  
  // v31.2：通用合成（配方与服务端 CRAFT_RECIPES 对齐）
  var CRAFT_RECIPES_CLIENT = [
    { resultId: 'tianji_dragon_cannon', materials: ['tnt', 'arrow'], label: '💣+🏹 = 🐉 合成天基屠龙炮' },
    { resultId: 'chest_minecart', materials: ['chest', 'minecart'], label: '📦+🚋 = 🚚 合成箱子矿车' },
    { resultId: 'tnt_minecart', materials: ['tnt', 'minecart'], label: '💣+🚋 = 💥 合成TNT矿车' }
  ];
  var CRAFT_NAMES = { tianji_dragon_cannon: '天基屠龙炮', chest_minecart: '箱子矿车', tnt_minecart: 'TNT矿车' };

  function craftCard(resultId) {
    AudioSystem.play('click');
    if (!State.ws || State.ws.readyState !== WebSocket.OPEN) {
      showToast('未连接到服务器', 'error');
      return;
    }
    State.ws.send(JSON.stringify({ type: 'craft_card', data: { resultId: resultId } }));
    showToast('正在合成' + (CRAFT_NAMES[resultId] || '卡牌') + '...', 'info');
  }

  // 兼容旧调用
  function craftDragonCannon() { craftCard('tianji_dragon_cannon'); }

  // ============ 棋盘交互 ============
  // v30.3：前端通用队友判断（2v2/村庄/风暴猎人按team，其余模式无队友），与服务端isSameTeam对齐
  // v32.19：是否为"按队伍"判定的模式（含终极进化-2v2子模式）
  function feTeamMode() {
    const m = State.game && State.game.mode;
    return m === '2v2' || m === 'pve' || (m === 'evolution' && State.game.evolutionMode === '2v2');
  }

  function feSameTeam(a, b) {
    if (!a || !b) return false;
    if (a.id === b.id) return true;
    const m = State.game && State.game.mode;
    if (m === '2v2' || m === '5v5' || m === 'pve' || m === 'village' || m === 'boss' || (m === 'evolution' && State.game.evolutionMode === '2v2')) return a.team !== undefined && a.team === b.team;
    return false;
  }

  // v33.08：名字着色关系：自己=self(蓝) / 队友=ally(绿) / 敌人=enemy(红)。
  // 复用 feSameTeam 的全模式口径（1v1/乱斗/终极进化-1v1 中除自己外全是敌人）。
  // 注意 PVE 接管时 myId 会动态变化（game.js:9101），必须在渲染时实时读取，不能缓存。
  function feRelation(playerId, team) {
    const g = State.game;
    if (!g || playerId == null) return 'enemy';
    if (String(playerId) === String(g.myId)) return 'self';
    const me = (g.players || []).find(p => String(p.id) === String(g.myId));
    if (me && feSameTeam({ id: playerId, team: team }, me)) return 'ally';
    return 'enemy';
  }
  window.feRelation = feRelation;

  // v30.3：前端建筑格判断（村庄守卫战三塔/核心占据的格子不可作为技能落点）
  function isBuildingAtFE(x, y) {
    return (State.game.villageBuildings || []).some(b => b.alive && b.x === x && b.y === y);
  }

  // ============ v32.58 目标选择：纯数据判定（不依赖 DOM class） ============
  // 背景：旧实现用 piece.classList.contains('targetable') 判定能否攻击，
  // 而 renderPieces() 重绘时会整体覆盖 className，选目标期间只要收到一次
  // game_update（PVE 里队友 AI 每步都广播），高亮和判定就一起失效。
  // 现在渲染的 class 只负责"看起来能打"，能不能打一律走这里的数据判定。
  function meAndTarget(targetId) {
    const me = State.game && State.game.players && State.game.players.find(p => p.id === State.game.myId);
    const t = State.game && State.game.players && State.game.players.find(p => p.id === targetId);
    return { me: me, target: t };
  }

  // 普攻合法目标判定 → { ok, reason }
  function checkAttackTarget(targetId) {
    const pair = meAndTarget(targetId);
    const me = pair.me, t = pair.target;
    if (!me) return { ok: false, reason: '尚未进入战斗' };
    if (!t) return { ok: false, reason: '目标不存在' };
    if (!t.alive) return { ok: false, reason: '该目标已阵亡' };
    if (t.id === me.id) return { ok: false, reason: '不能攻击自己' };
    // 队友默认不可攻击（猪灵祭司·光辉岁月期间例外，服务端会把伤害转为治疗）
    if (feSameTeam(t, me) && !(me.gloriousDaysActive > 0)) {
      return { ok: false, reason: '⚔️ 队友之间不会造成伤害' };
    }
    if (t.fogHidden && me.characterId !== 'alex') {
      return { ok: false, reason: '目标身处迷雾，无法锁定（艾利克斯的鹰眼可无视）' };
    }
    const dist = manhattanDist(me.position, t.position);
    const range = me.attackRange || 1;
    if (dist > range) {
      return { ok: false, reason: '距离 ' + dist + ' 格，超出普攻射程 ' + range + ' 格——先移动靠近' };
    }
    return { ok: true };
  }

  // v32.79 友方指定类技能：目标必须是我方（含自己），不是敌人。
  // 村民国王「权杖 / 传承」此前被 useSkill 落到「其他技能直接使用」分支，
  // 不带 targetId 发出去 → 服务端回「请选择一个友方单位」，玩家侧表现为技能点了没反应。
  function isFriendlyTargetSkill(skillId) {
    return skillId === 'royal_scepter' || skillId === 'heritage';
  }
  window.isFriendlyTargetSkill = isFriendlyTargetSkill;

  // 单体技能选目标（piece 类）的数据判定 → { ok, reason }
  // 说明：各技能射程在服务端校验并回错误文案，这里只拦「打得着也打不了」的硬性问题，
  // 避免前端射程表和 91 个技能不同步又造出新的"点了没反应"。
  function checkSkillPieceTarget(targetId) {
    const pair = meAndTarget(targetId);
    const me = pair.me, t = pair.target;
    if (!me) return { ok: false, reason: '尚未进入战斗' };
    if (!t) return { ok: false, reason: '目标不存在' };
    if (!t.alive) return { ok: false, reason: '该目标已阵亡' };
    // v32.79：友方指定类技能（权杖 / 传承）允许点自己与队友，反过来禁止点敌人。
    // 旧实现无条件拒绝 t.id === me.id / feSameTeam，导致这两个技能永远选不中合法目标。
    if (isFriendlyTargetSkill(State.skillTargetId)) {
      if (t.id !== me.id && !feSameTeam(t, me)) return { ok: false, reason: '⚔️ 请选择友方单位（可点自己）' };
      return { ok: true };
    }
    if (t.id === me.id) return { ok: false, reason: '该技能需要选择敌人' };
    if (feSameTeam(t, me)) return { ok: false, reason: '⚔️ 该技能不能对队友使用' };
    // v32.64 吞噬：客户端前置射程校验（3格内），越界立即给出精确提示
    if (State.skillTargetId === 'devour') {
      const dist = Math.abs(t.position.x - me.position.x) + Math.abs(t.position.y - me.position.y);
      if (dist > 3) return { ok: false, reason: '目标距离 ' + dist + ' 格，吞噬范围为 3 格内——先移动靠近' };
      if (t.isBoss) return { ok: false, reason: '无法吞噬首领' };
      if (t.devouredBy) return { ok: false, reason: '目标已被吞噬' };
    }
    return { ok: true };
  }

  // 能否指定某个召唤物（普攻 / 单体技能共用），opts.ignoreRange 供技能路径跳过射程判定
  function checkSummonTarget(summon, opts) {
    opts = opts || {};
    if (!summon) return { ok: false, reason: '目标不存在' };
    if (!(summon.hp > 0)) return { ok: false, reason: '该召唤物已消失' };
    const me = State.game.players.find(p => p.id === State.game.myId);
    if (!me) return { ok: false, reason: '尚未进入战斗' };
    if (summon.ownerId === me.id) return { ok: false, reason: '不能攻击自己的召唤物' };
    const owner = State.game.players.find(p => p.id === summon.ownerId);
    if (owner && feSameTeam(owner, me)) return { ok: false, reason: '⚔️ 队友之间不会造成伤害' };
    if (!opts.ignoreRange) {
      const dist = manhattanDist(me.position, summon.position);
      const range = me.attackRange || 1;
      if (dist > range) return { ok: false, reason: '距离 ' + dist + ' 格，超出普攻射程 ' + range + ' 格——先移动靠近' };
    }
    return { ok: true };
  }

  function onCellClick(x, y) {
    // 如果刚刚拖拽了棋盘，不触发点击
    if (hasMovedSinceDown) return;
    
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    if (!isMyTurn) return;

    // v32.13 幻术分身控制模式：位移落点 / 分身移动（需先按底部「移动分身」）
    if (cloneControlId) {
      const myClone = (State.game.summons || []).find(s => s.id === cloneControlId && s.hp > 0);
      if (myClone) {
        if (State.cloneSkillMode === 'blink') {
          const bDist = Math.abs(x - myClone.position.x) + Math.abs(y - myClone.position.y);
          if (bDist >= 1 && bDist <= 3) {
            send('game_action', { action: 'clone_skill', summonId: cloneControlId, cloneAction: 'clone_blink', target: { x, y } });
            State.cloneSkillMode = null;
            State.actionMode = null;
            refreshCloneControlUI();
            return;
          }
          showToast('位移范围为3格内', 'error');
          return;
        }
        if (State.actionMode === 'move') {
          if (myClone.moveUsed) { showToast('分身本回合已移动过', 'error'); return; }
          const cDist = Math.abs(x - myClone.position.x) + Math.abs(y - myClone.position.y);
          if (cDist >= 1 && cDist <= (myClone.moveRange || 2)) {
            send('game_action', { action: 'clone_skill', summonId: cloneControlId, cloneAction: 'move', target: { x, y } });
            State.actionMode = null;
            refreshCloneControlUI();
            return;
          }
          showToast(`分身移动范围${myClone.moveRange || 2}格`, 'error');
          return;
        }
        if (State.actionMode === 'attack') { showToast('请点击高亮标记的敌人进行攻击', 'error'); return; }
        showToast('请先用下方「移动分身 / 分身攻击」选择行动', 'info');
        return;
      }
    }

    if (State.actionMode === 'island_rush') {
      // v33.70 冲锋：点击方向格子确定突进方向
      send('game_action', { action: 'island_command', cmd: 'rush', targetX: x, targetY: y });
      State.actionMode = null;
      clearHighlights();
      AudioSystem.play('whooshFast');
    } else if (State.actionMode === 'move') {
      // 移动
      send('game_action', {
        action: 'move',
        target: { x, y }
      });
      State.actionMode = null;
      clearHighlights();
      AudioSystem.play('move');
    } else if (State.actionMode === 'attack') {
      // S5：点击建筑所在格兜底攻击敌方防御塔/核心（正常应点建筑实体）
      const targetBuilding = (State.game.villageBuildings || []).find(b => b.alive && b.x === x && b.y === y);
      const myPlayer = State.game.players.find(p => p.id === State.game.myId);
      // v33.75 蝶二剑气普攻：点棋盘任意方向格即释放可推进剑气波（与三技能刀锋一致）
      if (myPlayer && myPlayer.characterId === 'lidie2' && myPlayer.lidie2BladeAura) {
        send('game_action', { action: 'attack', targetX: x, targetY: y });
        State.actionMode = null;
        clearHighlights();
        updateActionButtons();
        setHint('选择你的行动');
        return;
      }
      if (targetBuilding && myPlayer && targetBuilding.team !== myPlayer.team) {
        send('game_action', {
          action: 'attack',
          targetId: targetBuilding.id
        });
        State.actionMode = null;
        clearHighlights();
        updateActionButtons();
        setHint('选择你的行动');
      } else if (!targetBuilding) {
        // v32.58：选目标时点空地不再静默无反应，明确告诉玩家该点哪里
        showToast('⚔️ 选择目标中：点击高亮框里的敌人，或点「取消」退出', 'info');
      }
    } else if (State.actionMode === 'skill_target' && State.skillTargetId) {
      // v1.0 方向修复：方向型技能点自身格推不出方向（旧版会把 (0,0) 发给服务端后报错），
      // 前端直接提示并保持选目标态，避免"点技能没反应/方向乱飞"。
      if (DIRECTION_SKILL_IDS[State.skillTargetId]) {
        var _dirSelf = State.game.players.find(p => p.id === State.game.myId);
        if (_dirSelf && _dirSelf.position && x === _dirSelf.position.x && y === _dirSelf.position.y) {
          showToast('请点击自身以外的格子选择技能方向', 'error');
          safeSfx('error');
          return;
        }
      }
      // v32.43 修复：细雪/焚烬/毒箭这类「必须指向敌人」的技能，服务端要求目标格上确实有敌方角色，
      // 这里先做前端拦截，避免选中空地/自己后才在释放时收到服务端报错
      const mustPickEnemy = ['fine_snow', 'ash_burn', 'poison_arrow', 'blink_strike', 'midnight_slash', 'puffer_bounce', 'mustard_arm', 'sh_heavy'];
      if (mustPickEnemy.indexOf(State.skillTargetId) >= 0) {
        const myP = State.game.players.find(p => p.id === State.game.myId);
        const foeHere = (State.game.players || []).some(p => p.alive && p.id !== State.game.myId &&
          !feSameTeam(p, myP) && p.position && p.position.x === x && p.position.y === y);
        if (!foeHere) { showToast('请点击敌方棋子选择目标', 'error'); return; }
      }
      // v33.19 Sans 龙骨炮两段式选点（参考传说之下 Gaster Blaster）：
      // 第一段——点击地块=召唤龙骨炮，高亮该地块并放出像素骷髅炮台实体；
      // 第二段——点击方向格后"直接释放"，不再走确认条，并携带正确的发射点坐标。
      if (State.skillTargetId === 'bone_blaster') {
        if (!State.sansBlasterOrigin) {
          // 第一步：高亮发射点 + 在该格召唤龙骨炮（Undertale 风像素骷髅）
          State.sansBlasterOrigin = { x: x, y: y };
          State.pendingSkillTarget = null;
          clearHighlights();
          highlightCell(x, y, 'sans-origin');
          spawnSansBlasterGhost(x, y);
          safeSfx('magic3');
          setHint('💀【龙骨炮·第二步】再点击一个地图块作为发射方向（以发射点为端点做电磁射线）');
          showToast('💀 龙骨炮已就位（' + (x + 1) + ',' + (y + 1) + '），再点一个方向发射', 'info');
          return;
        }
        // 第二步：本次点击为方向参考点，直接释放（携带发射点，跳过确认条）
        var bbOrigin = State.sansBlasterOrigin;
        State.sansBlasterOrigin = null;
        removeSansBlasterGhost();
        State.pendingSkillTarget = { type: 'cell', x: x, y: y, originX: bbOrigin.x, originY: bbOrigin.y };
        State.pendingSkillFromBoard = true;
        if (canCastSkillNow && typeof canCastSkillNow === 'function') {
          var _bbDeny = canCastSkillNow(State.skillTargetId);
          if (_bbDeny) { showToast(_bbDeny, 'error'); safeSfx('error'); return; }
        }
        safeSfx('magic3');
        releaseSkillNow({ fromBoard: true });
        return;
      }
      // v32.32 修复：技能选择目标时地图目标无法选中的bug——
      // 旧实现依赖手动维护的技能ID白名单，漏配的技能点哪都没反应；
      // 现在改为通用处理：凡是进入 skill_target 模式的技能（useSkill 入口已过滤）都接受地块选择，
      // 范围校验交由服务端统一判定，前端不再重复限制
      // v32.50 点目标即释放：勾选「释放确认」开关时仍走二次确认；默认直接释放
      State.pendingSkillTarget = { type: 'cell', x: x, y: y };
      State.pendingSkillFromBoard = true;
      if (SKILL_NEEDS_CONFIRM[State.skillTargetId] || isSkillConfirmEnabled()) {
        showSkillConfirmBar(true);
        setHint('已选择目标，点击「释放技能」确认释放');
        safeSfx('click');
        return;
      }
      safeSfx('click');
      releaseSkillNow({ fromBoard: true });
    } else if (State.actionMode === 'skill_target_piece') {
      // v32.70 手机端修复：棋子层是 pointer-events:none（只有 .targetable 才可命中），
      // 触屏触点会落到底下的 .board-cell 上，导致「吞噬」这类"选敌方棋子"的技能点了毫无反应。
      // 这里按坐标反查该格上的棋子/召唤物，转交给对应的点击处理器，不再依赖 DOM 命中。
      const cellPiece = (State.game.players || []).find(p => p.alive && p.position &&
        p.position.x === x && p.position.y === y);
      if (cellPiece) { onPieceClick(cellPiece.id); return; }
      const cellSummon = (State.game.summons || []).find(s => s.hp > 0 && s.position &&
        !s.ghost && s.position.x === x && s.position.y === y);
      if (cellSummon) { onSummonClick(cellSummon.id); return; }
      // v32.79：友方指定类技能的提示文案不能再写「敌方棋子」
      var missHint = isFriendlyTargetSkill(State.skillTargetId)
        ? '请点击绿色高亮的友方棋子（可点自己）选择目标，或点「取消」退出'
        : '请点击高亮标记的敌方棋子选择目标，或点「取消」退出';
      showToast(missHint, 'info');
      safeSfx('error');
    } else if (State.actionMode === 'card' && State.selectedCard) {
      // 末影珍珠卡牌传送模式 - 点击地块
      if (State.selectedCard.id === 'ender_pearl' && (!State.enderPearlMode || State.enderPearlMode === 'teleport')) {
        send('game_action', {
          action: 'use_card',
          cardUid: State.selectedCardUid,
          subAction: 'teleport',
          targetPos: { x, y }
        });
        cancelCardSelection();
        AudioSystem.play('enderPearl');
      }
      // 传送卡牌 - 选择空地块
      else if (State.selectedCard.type === 'teleport') {
        send('game_action', {
          action: 'use_card',
          cardUid: State.selectedCardUid,
          targetPos: { x, y }
        });
        cancelCardSelection();
      }
      // v34.11 水桶 - 自身攻击距离内地块直接变为水域
      else if (State.selectedCard.id === 'water_bucket') {
        send('game_action', {
          action: 'use_card',
          cardUid: State.selectedCardUid,
          subAction: 'flood',
          targetPos: { x, y }
        });
        cancelCardSelection();
      }
      // v34.25 TNT - 2格内空地块放置
      else if (State.selectedCard.id === 'tnt') {
        send('game_action', {
          action: 'use_card',
          cardUid: State.selectedCardUid,
          subAction: 'place',
          targetPos: { x, y }
        });
        cancelCardSelection();
      }
    }
  }

  function onPieceClick(playerId) {
    // 如果刚刚拖拽了棋盘，不触发点击
    if (hasMovedSinceDown) return;
    
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    if (!isMyTurn) return;

    // v32.13 幻术分身控制模式：点本体=退出操控；「分身攻击」模式下点敌人=分身攻击；斩杀模式点敌人=斩杀
    if (cloneControlId) {
      if (playerId === State.game.myId) {
        exitCloneControl();
        showToast('已退出分身操控', 'info');
        return;
      }
      if (State.cloneSkillMode === 'stun2') {
        send('game_action', { action: 'clone_skill', summonId: cloneControlId, cloneAction: 'clone_stun', targetId: playerId });
        State.cloneSkillMode = null;
        refreshCloneControlUI();
        return;
      }
      if (State.actionMode === 'attack') {
        send('game_action', { action: 'clone_skill', summonId: cloneControlId, cloneAction: 'attack', targetId: playerId });
        State.actionMode = null;
        refreshCloneControlUI();
        return;
      }
      showToast('请先用下方「分身攻击」选择攻击', 'info');
      return;
    }

    const targetPiece = $(`piece-${playerId}`);
    const targetPanel = $(`panel-${playerId}`);
    const isTargetable = (targetPiece && targetPiece.classList.contains('targetable')) ||
                         (targetPanel && targetPanel.classList.contains('targetable'));
    
    if (State.actionMode === 'attack') {
      // v33.75 蝶二剑气普攻：点敌方棋子时也按棋子坐标选方向释放剑气波
      const l2AuraClickMe = State.game.players.find(p => p.id === State.game.myId);
      if (l2AuraClickMe && l2AuraClickMe.characterId === 'lidie2' && l2AuraClickMe.lidie2BladeAura) {
        const l2Tgt = State.game.players.find(p => p.id === playerId);
        if (l2Tgt && l2Tgt.position) {
          send('game_action', { action: 'attack', targetX: l2Tgt.position.x, targetY: l2Tgt.position.y });
          State.actionMode = null;
          clearHighlights();
          updateActionButtons();
          setHint('选择你的行动');
          return;
        }
      }
      // v32.58：DOM 高亮只负责视觉提示，能否攻击一律走数据判定
      // （旧实现只认 targetable 类，重绘后类被覆盖就变成"点了没反应"）
      const atkChk = checkAttackTarget(playerId);
      if (!atkChk.ok) {
        showToast(atkChk.reason, 'error');
        safeSfx('error');
        return;
      }
      // 普攻
      send('game_action', {
        action: 'attack',
        targetId: playerId
      });
      State.actionMode = null;
      clearHighlights();
      updateActionButtons();
      setHint('选择你的行动');
    } else if (State.actionMode === 'card' && State.selectedCard) {
      // v34.25 TNT 必须选择空地块放置，点棋子给出明确提示
      if (State.selectedCard.id === 'tnt') {
        showToast('请点击2格内高亮空地块放置TNT', 'info');
        return;
      }
      // 必须点击高亮的目标才能使用卡牌
      if (!isTargetable) {
        showToast('请点击高亮标记的目标使用卡牌', 'error');
        return;
      }
      // 末影珍珠追击模式
      if (State.selectedCard.id === 'ender_pearl' && State.enderPearlMode === 'chase') {
        send('game_action', {
          action: 'use_card',
          cardUid: State.selectedCardUid,
          subAction: 'chase',
          targetId: playerId
        });
        cancelCardSelection();
      }
      // 末影珍珠清除负面模式（默认行为也可走这里）
      else if (State.selectedCard.id === 'ender_pearl') {
        send('game_action', {
          action: 'use_card',
          cardUid: State.selectedCardUid,
          subAction: 'cleanse',
          targetId: playerId
        });
        cancelCardSelection();
      }
      // 使用普通卡牌
      else {
        send('game_action', {
          action: 'use_card',
          cardUid: State.selectedCardUid,
          targetId: playerId
        });
        cancelCardSelection();
      }
    } else if (State.actionMode === 'skill_target') {
      // v30.3：cell类技能选目标时，点击棋子视作点击其所在格——棋子图层独立于棋盘格，
      // 此前点击敌人棋子无任何反应；v32.32 修复：不再限制只能点敌方棋子，
      // 己方棋子所在格也可能是合法目标（如冰山地块/落点），统一转地块点击，范围由服务端校验
      const cp = State.game.players.find(p => p.id === playerId);
      if (cp && cp.alive && cp.position) {
        onCellClick(cp.position.x, cp.position.y);
      }
    } else if (State.actionMode === 'skill_target_piece') {
      // 飞刀/三叉戟/烟花火箭/303回刀等需要选择目标棋子的技能，存入pendingSkillTarget等待确认
      const singleTargetSkills = ['flying_knife', 'trident', 'firework_rocket', 'blood_strike', 'demon_eye', 'blade_mark', 'reel_blade', 'impact_shot', 'dragon_charge', 'illusion_arrow', 'soul_recoil', 'alloy_blade', 'round_kick', 'alloy_dagger', 'devour', 'fine_snow', 'ash_burn', 'royal_scepter', 'heritage', 'blink_strike', 'yamato_thrust', 'yamato_lift', 'void_blade', 'samidare', 'dimensional_slash', 'midnight_slash', 'puffer_bounce', 'mustard_arm', 'sh_heavy', 'null_annihilate'];
      const isFlashArrow = State.skillTargetId === 'arrow_ult' && State.pendingUltMode === 'flash';
      if (singleTargetSkills.includes(State.skillTargetId) || isFlashArrow) {
        // v32.58：改用数据判定，重绘后再也不会"点不动"；失败时给具体原因
        const skChk = checkSkillPieceTarget(playerId);
        if (!skChk.ok) {
          showToast(skChk.reason, 'error');
          safeSfx('error');
          return;
        }
      }
      State.pendingSkillTarget = { type: 'piece', targetId: playerId };
      State.pendingSkillFromBoard = true;
      if (SKILL_NEEDS_CONFIRM[State.skillTargetId] || isSkillConfirmEnabled()) {
        showSkillConfirmBar(true);
        setHint('已选择目标，点击「释放技能」确认释放');
        safeSfx('click');
        return;
      }
      safeSfx('click');
      releaseSkillNow({ fromBoard: true });
    }
  }

  function onSummonClick(summonId) {
    const summon = State.game.summons && State.game.summons.find(s => s.id === summonId);
    if (!summon) return;

    // v32.13 幻术分身控制模式：点自己分身 = 退出控制；「分身攻击」模式下点敌方召唤物 = 指挥分身攻击
    if (cloneControlId) {
      const myClone = State.game.summons.find(s => s.id === cloneControlId);
      if (summonId === cloneControlId) { exitCloneControl(); return; }
      if (myClone && summon.ownerId !== myClone.ownerId && summon.type !== 'fang') {
        if (State.actionMode === 'attack') {
          send('game_action', { action: 'clone_skill', summonId: cloneControlId, cloneAction: 'attack', targetId: summonId });
          State.actionMode = null;
          refreshCloneControlUI();
        } else {
          showToast('请先用下方「分身攻击」选择攻击', 'info');
        }
        return;
      }
    }

    // v32.8 点击自己的幻术分身 → 进入分身控制模式
    if (summon.type === 'illusion_clone' && !State.actionMode) {
      const me = State.game.players.find(p => p.id === State.game.myId);
      if (me && summon.ownerId === me.id) {
        enterCloneControl(summonId);
        return;
      }
    }

    // v32.32 修复：技能选目标（cell类）模式下点击召唤物，视作点击其所在格——
    // 召唤物图层会拦截点击，此前技能选目标时点召唤物完全无反应
    if (State.actionMode === 'skill_target' && summon.position) {
      onCellClick(summon.position.x, summon.position.y);
      return;
    }

    // 普攻模式：敌方召唤物（恼鬼/凋零共生体/僵尸/法则能量/苦力怕复制体）可以被指定攻击
    if (State.actionMode === 'attack' && (summon.type === 'vex' || summon.type === 'symbiote' || summon.type === 'zombie' || summon.type === 'law_energy' || summon.type === 'spirit_archer' || summon.type === 'creeper_clone' || summon.type === 'mustard_puppet')) {
      // v32.58：数据判定兜底（重绘丢失 targetable 类时依然能打）
      const smChk = checkSummonTarget(summon);
      if (!smChk.ok) {
        showToast(smChk.reason, 'error');
        safeSfx('error');
        return;
      }
      send('game_action', {
        action: 'attack',
        targetId: summonId
      });
      State.actionMode = null;
      clearHighlights();
      updateActionButtons();
      setHint('选择你的行动');
      return;
    }

    // v30.3：cell类技能选目标时点击敌方召唤物 = 点击其所在格（召唤物图层同样挡住格子）
    if (State.actionMode === 'skill_target' && (summon.type === 'vex' || summon.type === 'symbiote' || summon.type === 'zombie' || summon.type === 'law_energy' || summon.type === 'spirit_archer' || summon.type === 'creeper_clone' || summon.type === 'mustard_puppet')) {
      if (summon.position) onCellClick(summon.position.x, summon.position.y);
      return;
    }

    // v32.16 召唤物可被技能攻击：单目标技能选目标时，点击被高亮的敌方召唤物=指定其为目标
    if (State.actionMode === 'skill_target_piece') {
      // v32.79：权杖 / 传承只接受角色目标，点召唤物会把 summonId 当 targetId 发给服务端，
      // 而服务端只在 state.players 里查 → 报「请选择一个友方单位」。这里直接拦并提示。
      if (isFriendlyTargetSkill(State.skillTargetId)) {
        showToast('📜 该技能只能指定友方角色（可点自己）', 'info');
        safeSfx('error');
        return;
      }
      // v32.58：数据判定兜底（射程交由服务端校验并回文案）
      const skSumChk = checkSummonTarget(summon, { ignoreRange: true });
      if (skSumChk.ok) {
        // v32.65 吞噬：召唤物目标同样要过 3 格射程校验（上面走的是 ignoreRange 路径）
        if (State.skillTargetId === 'devour' && summon.position) {
          const dvMe = State.game.players.find(p => p.id === State.game.myId);
          if (dvMe && dvMe.position) {
            const dvDist = Math.abs(summon.position.x - dvMe.position.x) + Math.abs(summon.position.y - dvMe.position.y);
            if (dvDist > 3) {
              showToast('目标距离 ' + dvDist + ' 格，吞噬范围为 3 格内——先移动靠近', 'error');
              safeSfx('error');
              return;
            }
          }
        }
        State.pendingSkillTarget = { type: 'piece', targetId: summonId };
        State.pendingSkillFromBoard = true;
        if (SKILL_NEEDS_CONFIRM[State.skillTargetId] || isSkillConfirmEnabled()) {
          showSkillConfirmBar(true);
          setHint('已选择目标，点击「释放技能」确认释放');
          safeSfx('click');
          return;
        }
        safeSfx('click');
        releaseSkillNow({ fromBoard: true });
        return;
      }
      showToast(skSumChk.reason, 'error');
      safeSfx('error');
      return;
    }

    if (summon.type === 'vex') {
      showToast(`${summon.name}：攻击${summon.attack} 生命${summon.hp}/${summon.maxHp}（1格内自动攻击敌人，可被普攻消灭）`, 'info');
    } else if (summon.type === 'spirit_archer') {
      showToast(`${summon.name}：攻击${summon.attack} 生命${summon.hp}/${summon.maxHp}（距离4自动攻击，命中+1层中毒${summon.blessed ? '，自然之灵加持中' : ''}）`, 'info');
    } else if (summon.type === 'symbiote') {
      showToast(`${summon.name}：攻击${summon.attack} 生命${summon.hp}/${summon.maxHp}（攻击附加凋零，可被普攻消灭，消灭后凋灵风暴扣除50血）`, 'info');
    } else if (summon.type === 'zombie') {
      showToast(`${summon.name}：攻击${summon.attack} 生命${summon.hp}/${summon.maxHp}（每个小回合自动追击攻击敌人）`, 'info');
    } else if (summon.type === 'creeper_clone') {
      showToast(`${summon.name}的复制体：攻击${summon.attack} 生命${summon.hp}/${summon.maxHp}（独立分身，每个小回合自主追击战斗；被包围或残血时自爆造成20点爆炸伤害，可被普攻消灭）`, 'info');
    } else if (summon.type === 'illusion_clone') {
      showToast(`${summon.name}：攻击${summon.attack} 生命${summon.hp}/${summon.maxHp}${summon.copyOf ? '（复制分身，3个大回合后消散）' : ''}——点击进入操控`, 'info');
    } else if (summon.type === 'law_energy') {
      showToast(`法则能量：生命${summon.hp}/${summon.maxHp}（击败后爆炸对周围2格玩家造成20伤害，同时执行之龙被法则反噬扣除50血）`, 'info');
    } else if (summon.type === 'mustard_puppet') {
      const pk = { fire: '火傀儡·火焰突击', armored: '武装傀儡·钻石工具', dark: '黑暗石傀儡·红宝石剑' }[summon.puppetKind] || '傀儡';
      showToast(`${summon.name}：攻击${summon.attack} 生命${summon.hp}/${summon.maxHp} 护甲${summon.armor || 0}（${pk}${summon.growth > 1 ? '·成长×' + summon.growth.toFixed(1) : ''}，每存活1回合基础数值+20%）`, 'info');
    } else if (summon.type === 'fang') {
      showToast(`尖牙：穿透移动（不占格子），对路径角色造成7伤害`, 'info');
    }
  }

  // ============ v32.8 幻术分身操控系统（点击自己的分身进入控制） ============
  var cloneControlId = null;

  function sendCloneAction(cloneAction, extra) {
    if (!cloneControlId) return;
    // v32.10：发指令前校验分身仍可操控（存在/存活/自己的回合），否则自动退出，避免面板残留被其他角色误用
    const clone = State.game.summons && State.game.summons.find(s => s.id === cloneControlId && s.hp > 0 && s.type === 'illusion_clone');
    const myTurn = State.game.currentPlayerId === State.game.myId;
    if (!clone || !myTurn) {
      exitCloneControl();
      showToast(!clone ? '分身已不可操控，已退出控制' : '已不是你的回合，已退出分身控制', 'error');
      return;
    }
    send('game_action', Object.assign({ action: 'clone_skill', summonId: cloneControlId, cloneAction: cloneAction }, extra || {}));
  }

  function enterCloneControl(summonId) {
    const summon = State.game.summons && State.game.summons.find(s => s.id === summonId);
    if (!summon || summon.type !== 'illusion_clone') return;
    const me = State.game.players.find(p => p.id === State.game.myId);
    if (!me || summon.ownerId !== me.id) {
      showToast('只能操控自己的分身', 'error');
      return;
    }
    if (State.game.currentPlayerId !== State.game.myId) {
      showToast('不是你的回合', 'error');
      return;
    }
    // 退出其他行动模式，避免冲突
    State.actionMode = null;
    State.selectedCard = null;
    State.selectedCardUid = null;
    State.cardTargetMode = false;
    State.cloneSkillMode = null;
    cloneControlId = summonId;
    AudioSystem.play('click');
    renderCloneControlUI();
    renderPieces(); // v32.12：进入操控后隐藏分身"可操控"提示
  }

  function exitCloneControl() {
    cloneControlId = null;
    State.cloneSkillMode = null;
    State.actionMode = null; // v32.13：退出操控时清掉行动模式，避免本体误继承"移动/攻击"
    clearHighlights();
    const bar = $('clone-control-bar');
    if (bar) bar.remove(); // 旧版独立控制栏残留兜底清理
    setCloneModeChrome(false);
    renderSkillBar();      // v32.13：技能栏恢复"本体技能"
    updateActionButtons(); // v32.13：移动/攻击按钮恢复本体文案与状态
    setHint('选择你的行动');
    renderPieces(); // v32.12：退出操控后恢复分身"可操控"提示
    requestResumeTurnTimer();
  }

  // v32.15 幻术师：分身存在时，每个我方回合开始都自动进入分身操控
  // （用户需求：分身存在时每回合都控制分身；本体在操控期间由AI自动战斗）
  function autoEnterCloneControlIfAny(ev) {
    if (ev && ev.stunned) return false; // 被眩晕的回合不接管（服务端 1.5s 后自动结束该回合）
    if (State.game.currentPlayerId !== State.game.myId) return false;
    const myClone = (State.game.summons || []).find(s =>
      s.type === 'illusion_clone' && s.ownerId === State.game.myId && s.hp > 0);
    if (!myClone) return false;
    if (cloneControlId === myClone.id) { refreshCloneControlUI(); return true; }
    enterCloneControl(myClone.id);
    // enterCloneControl 内部若校验失败（分身不合法/非我方回合）会自行退出，这里只在实际进入后提示
    if (cloneControlId === myClone.id) {
      showToast('🎭 分身存在——已自动进入分身操控（本体由AI自动战斗）', 'info');
      return true;
    }
    return false;
  }

  function renderCloneControlUI() {
    clearHighlights();
    // v32.13：独立控制栏已废弃（改为复用本体底部按键），清理任何残留节点
    const old = $('clone-control-bar');
    if (old) old.remove();
    if (!cloneControlId) { setCloneModeChrome(false); renderSkillBar(); updateActionButtons(); return; }
    const clone = State.game.summons && State.game.summons.find(s => s.id === cloneControlId && s.hp > 0);
    if (!clone) {
      cloneControlId = null; State.cloneSkillMode = null; State.actionMode = null;
      setCloneModeChrome(false); renderSkillBar(); updateActionButtons();
      setHint('分身已消失'); renderPieces();
      return;
    }
    const me = State.game.players.find(p => p.id === State.game.myId);
    if (!me) {
      cloneControlId = null; State.cloneSkillMode = null; State.actionMode = null;
      setCloneModeChrome(false); renderSkillBar(); updateActionButtons();
      return;
    }
    const cx = clone.position.x, cy = clone.position.y;
    if (!clone.skillCds) clone.skillCds = { merge_back: 0, swap_pos: 0, clone_stun: 0, clone_blink: 0 };
    const cds = clone.skillCds;
    const isMyTurn = State.game.currentPlayerId === State.game.myId;

    // 高亮：位移落点（3格内空地）
    if (State.cloneSkillMode === 'blink') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - cx) + Math.abs(y - cy);
          if (dist < 1 || dist > 3) continue;
          if (!(State.game.board[y] && State.game.board[y][x]) || isBuildingAtFE(x, y)) continue;
          const occupied = State.game.players.some(p => p.alive && p.position.x === x && p.position.y === y) ||
            (State.game.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === x && s.position.y === y);
          if (!occupied) highlightCell(x, y, 'move');
        }
      }
    } else if (State.cloneSkillMode === 'stun2') {
      // 高亮：斩杀目标（周围1格敌人）
      State.game.players.forEach(t => {
        if (!t.alive || feSameTeam(t, me)) return;
        if (Math.abs(t.position.x - cx) + Math.abs(t.position.y - cy) <= 1) {
          const piece = $('piece-' + t.id);
          const panel = $('panel-' + t.id);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    } else if (State.actionMode === 'move') {
      // v32.13：按下底部「移动分身」后，高亮分身可移动格
      if (!clone.moveUsed) {
        for (let x = 0; x < boardCols(); x++) {
          for (let y = 0; y < boardRows(); y++) {
            const dist = Math.abs(x - cx) + Math.abs(y - cy);
            if (dist < 1 || dist > (clone.moveRange || 2)) continue;
            if (!(State.game.board[y] && State.game.board[y][x]) || isBuildingAtFE(x, y)) continue;
            const occupied = State.game.players.some(p => p.alive && p.position.x === x && p.position.y === y) ||
              (State.game.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === x && s.position.y === y);
            if (!occupied) highlightCell(x, y, 'move');
          }
        }
      }
    } else if (State.actionMode === 'attack') {
      // v32.13：按下底部「分身攻击」后，高亮分身可攻击目标
      if (!clone.attackUsed) {
        State.game.players.forEach(t => {
          if (!t.alive || feSameTeam(t, me)) return;
          if (Math.abs(t.position.x - cx) + Math.abs(t.position.y - cy) <= (clone.range || 2)) {
            const piece = $('piece-' + t.id);
            const panel = $('panel-' + t.id);
            if (piece) piece.classList.add('targetable');
            if (panel) panel.classList.add('targetable');
          }
        });
        (State.game.summons || []).forEach(s => {
          if (s.hp <= 0 || s.type === 'fang') return;
          const owner = State.game.players.find(p => p.id === s.ownerId);
          if (!owner || feSameTeam(owner, me)) return;
          if (Math.abs(s.position.x - cx) + Math.abs(s.position.y - cy) <= (clone.range || 2)) {
            const el = $('summon-' + s.id);
            if (el) el.classList.add('targetable');
          }
        });
      }
    }

    // v32.13：不再创建独立控制栏——直接复用本体底部按键（移动/攻击按钮 + 技能栏换成"分身技能"）
    setCloneModeChrome(true);
    renderSkillBar();
    updateActionButtons();

    if (State.cloneSkillMode === 'blink') {
      setHint('🌀 位移落点选择中：点击3格内高亮地块（点技能栏「✕退出」取消）');
    } else if (State.cloneSkillMode === 'stun2') {
      setHint('💀 斩杀目标选择中：点击周围1格内的敌人');
    } else if (!isMyTurn) {
      setHint('等待对方回合结束…');
    } else if (State.actionMode === 'move') {
      setHint(`🎭 分身移动：点击蓝色高亮地块（${clone.moveRange || 2}格内）`);
    } else if (State.actionMode === 'attack') {
      setHint(`🎭 分身攻击：点击红色高亮目标（${clone.range || 2}格内）`);
    } else {
      setHint(`🎭 操控分身 ${clone.hp}/${clone.maxHp} · 用下方按键移动/攻击或释放分身技能 · 点本体或「✕退出」结束`);
    }
  }

  function refreshCloneControlUI() {
    if (cloneControlId) renderCloneControlUI();
  }

  /* ==================== v33.00 技能 UI 自绘特效图标 ====================
   * 不再依赖 emoji 字体：根据技能 emoji / id 的语义，程序化绘制发光 SVG 图形。
   * 保留原 emoji 作为 data-glyph 便于识别与无障碍，但可见图形完全自绘。
   * 分类：剑刃 / 弓箭 / 护盾 / 火焰 / 冰霜 / 雷电 / 治疗 / 暗影 / 位移 /
   *       爆炸 / 毒 / 召唤 / 时间 / 自然 / 龙 / 星辉 / 通用能量。
   */
  var GLYPH_SHAPES = {
    blade: '<path d="M12 2 L14.6 9.4 L22 12 L14.6 14.6 L12 22 L9.4 14.6 L2 12 L9.4 9.4 Z"/>',
    sword: '<path d="M17 3 L21 3 L21 7 L11 17 L7 13 Z"/><path d="M6 14 L10 18 L7 21 L3 21 L3 17 Z"/><path d="M13 8 L16 11"/>',
    bow: '<path d="M6 3 Q2 12 6 21"/><path d="M6 3 L18 12 L6 21"/><path d="M3 12 L20 12"/><path d="M17 9 L21 12 L17 15"/>',
    shield: '<path d="M12 2 L21 6 V12 Q21 18 12 22 Q3 18 3 12 V6 Z"/><path d="M12 6 V18 M7 10 H17"/>',
    fire: '<path d="M12 2 Q15 8 13 11 Q18 9 17 15 Q17 21 12 21 Q7 21 7 15 Q7 11 10 8 Q10 12 12 12 Q11 7 12 2 Z"/>',
    ice: '<path d="M12 2 V22 M2 12 H22 M5 5 L19 19 M19 5 L5 19"/><path d="M12 6 L9 9 M12 6 L15 9 M12 18 L9 15 M12 18 L15 15"/>',
    bolt: '<path d="M13 2 L5 13 H11 L9 22 L19 9 H13 L15 2 Z"/>',
    heal: '<path d="M9 3 H15 V9 H21 V15 H15 V21 H9 V15 H3 V9 H9 Z"/>',
    shadow: '<path d="M12 3 A9 9 0 1 0 21 12 A7 7 0 1 1 12 3 Z"/><circle cx="12" cy="12" r="2.2"/>',
    blink: '<path d="M12 2 L12 8 M12 2 L9 5 M12 2 L15 5"/><circle cx="12" cy="13" r="6"/><path d="M9 13 H15 M12 10 V16"/>',
    boom: '<circle cx="12" cy="12" r="4"/><path d="M12 2 V5 M12 19 V22 M2 12 H5 M19 12 H22 M5 5 L7 7 M17 17 L19 19 M19 5 L17 7 M7 17 L5 19"/>',
    poison: '<path d="M12 2 Q17 10 17 15 A5 5 0 0 1 7 15 Q7 10 12 2 Z"/><circle cx="10.5" cy="15" r="1"/><circle cx="13.5" cy="15" r="1"/>',
    summon: '<path d="M12 3 L14 9 L20 9 L15 13 L17 20 L12 16 L7 20 L9 13 L4 9 L10 9 Z"/>',
    time: '<circle cx="12" cy="12" r="9"/><path d="M12 6 V12 L16 15"/>',
    nature: '<path d="M12 21 V11"/><path d="M12 12 Q5 12 5 5 Q12 5 12 12 M12 14 Q19 14 19 7 Q12 7 12 14"/>',
    dragon: '<path d="M3 6 L9 9 L12 4 L15 9 L21 6 L18 13 L21 20 L14 17 L12 22 L10 17 L3 20 L6 13 Z"/>',
    star: '<path d="M12 2 L15 9 L22 9 L16.5 13.5 L18.5 21 L12 16.5 L5.5 21 L7.5 13.5 L2 9 L9 9 Z"/>',
    energy: '<path d="M12 3 L19 7 V17 L12 21 L5 17 V7 Z"/><circle cx="12" cy="12" r="3.2"/>'
  };
  var GLYPH_COLORS = {
    blade: '#ffe9a8', sword: '#e8f0ff', bow: '#ffe08a', shield: '#8fe0ff',
    fire: '#ff9a4a', ice: '#a8e8ff', bolt: '#fff08a', heal: '#9dffb0',
    shadow: '#c89aff', blink: '#9fe8ff', boom: '#ffb060', poison: '#b6ff6a',
    summon: '#ffcf7a', time: '#bcd4ff', nature: '#a8ff9a', dragon: '#ff9a9a',
    star: '#fff3b0', energy: '#c8b0ff'
  };
  // emoji / 关键词 → 图形类别
  function glyphKind(icon, id) {
    var s = String(icon || '') + ' ' + String(id || '');
    if (/盾|shield|guard|parry|block|🛡/.test(s)) return 'shield';
    if (/火|炎|焰|burn|flame|fire|slash|烬|🔥|☄/.test(s)) return 'fire';
    if (/冰|霜|雪|ice|frost|snow|❄|🧊|🌨/.test(s)) return 'ice';
    if (/雷|电|lightning|bolt|thunder|empower|⚡/.test(s)) return 'bolt';
    if (/治|heal|regen|回复|治疗|❤|💚|✨/.test(s)) return 'heal';
    if (/影|暗|shadow|phantom|void|dark|虚|🌑|👻|🌀/.test(s)) return 'shadow';
    if (/瞬|闪|blink|dash|teleport|位移|潜|vanish|💨|🟣/.test(s)) return 'blink';
    if (/爆|炸|blast|boom|burst|blast|自爆|explosion|💥|🎆|☄/.test(s)) return 'boom';
    if (/毒|poison|venom|poison|☠/.test(s)) return 'poison';
    if (/召唤|summon|分身|clone|复制|copy|兵|vex|zombie|👥|🧟|👻|🧚/.test(s)) return 'summon';
    if (/时间|时停|clock|time|stop|⏰|⏱/.test(s)) return 'time';
    if (/自然|生长|nature|growth|树|草|花|🌱|🌳|🌿/.test(s)) return 'nature';
    if (/龙|dragon|roar|breath|咆哮|🐲/.test(s)) return 'dragon';
    if (/星|star|辉|圣|光|holy|light|🌟|☀/.test(s)) return 'star';
    if (/弓|箭|射|bow|arrow|shot|archer|🏹|🎯/.test(s)) return 'bow';
    if (/剑|刀|刃|斩|刺|slash|blade|sword|dagger|strike|cut|⚔|🗡|🔪/.test(s)) return 'blade';
    if (/矿|镐|车|镐|pick|mine|cart|⛏|🛒|🔨/.test(s)) return 'energy';
    return 'energy';
  }
  function skillGlyph(icon, id) {
    var kind = glyphKind(icon, id);
    var shape = GLYPH_SHAPES[kind] || GLYPH_SHAPES.energy;
    var color = GLYPH_COLORS[kind] || GLYPH_COLORS.energy;
    return '<svg class="glyph-glyph glyph-' + kind + '" viewBox="0 0 24 24" aria-hidden="true" ' +
      'style="--glyph:' + color + '" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round">' + shape + '</svg>';
  }

  /* ================= v33.02 角色专属风格系统 =================
   * 每个角色拥有独立的主色 / 光晕 / 粒子 RGB / 风格族 / 专属徽记。
   * - 技能栏 UI：按钮边框、光晕、图标发光色按角色主色渲染，角落叠加角色徽记
   * - 技能特效：蓄力环 / 命中环 / 光束 / 粒子按施法者角色的主色渲染
   * 单一数据源，未登记角色回落到通用风格，保证向后兼容。
   */
  var CHARACTER_THEMES = {
    steve:          { main:'#7ec9ff', glow:'rgba(90,170,255,.78)', rgb:'110,190,255', family:'adventure', sigil:'pick' },
    golem_golden:   { main:'#ffd257', glow:'rgba(255,196,60,.8)',  rgb:'255,205,80',  family:'gold',    sigil:'diamond' },
    alex:           { main:'#8fe07a', glow:'rgba(110,220,120,.8)', rgb:'140,225,120', family:'nature',  sigil:'bow' },
    evoker:         { main:'#6ee7a8', glow:'rgba(70,220,150,.82)', rgb:'90,225,160',  family:'emerald', sigil:'fang' },
    piglin_priest:  { main:'#ffe6a0', glow:'rgba(255,220,120,.85)',rgb:'255,225,140', family:'holy',    sigil:'sun' },
    blood_abyss:    { main:'#ff4d6d', glow:'rgba(255,50,90,.85)',  rgb:'255,70,100',  family:'blood',   sigil:'eye' },
    a_camp:         { main:'#ffb347', glow:'rgba(255,170,60,.85)', rgb:'255,180,80',  family:'gold',    sigil:'blade' },
    wither:         { main:'#c56bff', glow:'rgba(170,80,230,.85)', rgb:'180,90,235',  family:'wither',  sigil:'skull' },
    entity303:      { main:'#ff3b5c', glow:'rgba(255,40,80,.85)',  rgb:'255,50,90',   family:'glitch',  sigil:'code' },
    lidie4:         { main:'#ff9a4a', glow:'rgba(255,140,60,.85)', rgb:'255,150,70',  family:'fire',    sigil:'flame' },
    lidie2:         { main:'#b06bff', glow:'rgba(150,90,255,.85)', rgb:'170,110,255', family:'shadow',  sigil:'twin' },
    lidie3:         { main:'#8b5cf6', glow:'rgba(120,80,255,.88)', rgb:'140,95,255',  family:'void',    sigil:'void' },
    null_lord:      { main:'#1a1a24', glow:'rgba(150,160,200,.9)',  rgb:'60,64,90',   family:'void',    sigil:'void' },
    dread_lord:     { main:'#c02a8a', glow:'rgba(225,45,130,.9)',  rgb:'215,45,140', family:'dread',   sigil:'eye' },
    lidie1:         { main:'#ffcf4a', glow:'rgba(255,190,60,.88)', rgb:'255,205,75',  family:'holy',    sigil:'flame' },
    twilight_lich:  { main:'#8fd0ff', glow:'rgba(110,190,255,.85)',rgb:'140,205,255', family:'frost',   sigil:'crown' },
    illusionist:    { main:'#c77dff', glow:'rgba(180,110,255,.85)',rgb:'195,130,255', family:'illusion',sigil:'mask' },
    sha:            { main:'#c86bff', glow:'rgba(180,90,255,.85)', rgb:'195,110,255', family:'rage',    sigil:'rage' },
    baizhou:        { main:'#e8f0ff', glow:'rgba(220,235,255,.85)',rgb:'235,242,255', family:'steel',   sigil:'dagger' },
    drowned_king:   { main:'#4fd8ff', glow:'rgba(60,200,255,.85)', rgb:'80,215,255',  family:'storm',   sigil:'trident' },
    drowned_king_wargod: { main:'#7ce8ff', glow:'rgba(120,230,255,.9)', rgb:'110,225,255', family:'storm', sigil:'blade' },
    necro_knight: { main:'#ff2b45', glow:'rgba(180,12,32,.92)', rgb:'235,25,48', family:'blood', sigil:'blade' },
    him_anim: { main:'#7cd8ff', glow:'rgba(235,250,255,.95)', rgb:'120,215,255', family:'storm', sigil:'bolt' },
    herobrine_blood: { main:'#a45cff', glow:'rgba(120,40,220,.92)', rgb:'164,92,255', family:'illusion', sigil:'eye' },
    pillager_king: { main:'#7ce0d0', glow:'rgba(110,235,215,.9)', rgb:'124,224,208', family:'frost', sigil:'axe' },
    vivian: { main:'#ffb3d1', glow:'rgba(255,150,200,.9)', rgb:'255,179,209', family:'holy', sigil:'heart' },
    ice_mage:       { main:'#a8ecff', glow:'rgba(130,225,255,.85)',rgb:'170,235,255', family:'frost',   sigil:'snow' },
    druid:          { main:'#9be870', glow:'rgba(120,225,90,.85)', rgb:'155,230,115', family:'nature',  sigil:'leaf' },
    wanderer:       { main:'#d9c9a3', glow:'rgba(220,200,150,.8)', rgb:'220,205,165', family:'adventure', sigil:'cloak' },
    creeper:        { main:'#8bff5a', glow:'rgba(120,255,70,.85)', rgb:'140,255,90',  family:'boom',    sigil:'creeper' },
    zui_ye:         { main:'#ff7ad9', glow:'rgba(255,110,210,.85)',rgb:'255,130,215', family:'illusion',sigil:'moon' },
    ender_dragon:   { main:'#c464ff', glow:'rgba(180,80,255,.85)', rgb:'195,100,255', family:'dragon',  sigil:'dragon' },
    mr_colder:      { main:'#ffd84a', glow:'rgba(255,215,60,.85)', rgb:'255,220,80',  family:'volt',    sigil:'bolt' },
    villager_king:  { main:'#9be08a', glow:'rgba(130,220,120,.82)',rgb:'155,225,140', family:'gold',    sigil:'emerald' },
    sans:           { main:'#bfe9ff', glow:'rgba(150,225,255,.9)', rgb:'180,235,255', family:'undertale', sigil:'eye' },
    chara:          { main:'#ff3b46', glow:'rgba(255,40,55,.9)', rgb:'255,60,70', family:'chara', sigil:'blade' },
    wither_storm_boss:{ main:'#d46bff', glow:'rgba(190,80,255,.85)',rgb:'205,100,255',family:'wither',  sigil:'storm' },
    execution_dragon:{ main:'#ff6b4a', glow:'rgba(255,90,60,.85)', rgb:'255,105,75',  family:'dragon',  sigil:'sword' },
    // v33.57 补齐最后4名角色主题：32角色全部拥有专属配色/符号
    tv_yi:          { main:'#5fe0ff', glow:'rgba(70,220,255,.85)', rgb:'95,225,255', family:'glitch',  sigil:'screen' },
    banana_cat:     { main:'#ffd84a', glow:'rgba(255,215,60,.85)', rgb:'255,222,100',family:'moon',    sigil:'moon' },
    puffer_joe:     { main:'#5fffc8', glow:'rgba(70,255,190,.85)', rgb:'95,255,200', family:'toxic',   sigil:'puffer' },
    mustard:        { main:'#d9e84a', glow:'rgba(210,230,60,.85)', rgb:'215,235,80', family:'puppet',  sigil:'puppet' },
    // v33.63 蛇刃Him：剑刃主题（图标/符号统一为剑，不再使用蛇形符号）
    snake_him:      { main:'#d58bff', glow:'rgba(190,70,255,.9)', rgb:'205,120,255', family:'sword',   sigil:'sword' },
    // v33.73 SSR：绿色水流主题
    ssr:            { main:'#5cff9d', glow:'rgba(80,255,150,.9)', rgb:'95,255,160', family:'nature',  sigil:'water' }
  };
  var DEFAULT_CHAR_THEME = { main:'#c9a8ff', glow:'rgba(180,140,255,.78)', rgb:'180,150,255', family:'arcane', sigil:'star' };

  // 取角色主题（含 BOSS / 未登记角色回落）
  function charTheme(charId) { return CHARACTER_THEMES[charId] || DEFAULT_CHAR_THEME; }

  /* v33.03 皮肤常驻光环：装备皮肤的棋子在棋盘上显示专属旋转光环 + 环绕光点，
   * 与原有「命中触发式特效」叠加，让每款皮肤都有鲜明的常驻视觉。 */
  var SKIN_AURA_THEMES = {
    'skin-enderdragon-mcwar': { main:'#d08bff', glow:'rgba(180,80,255,.9)',  rgb:'200,110,255', spark:4 },
    'skin-steve-angry':       { main:'#ff9a4a', glow:'rgba(255,120,50,.9)',  rgb:'255,150,70',  spark:5 },
    'skin-wither-mcwar':      { main:'#6fb8ff', glow:'rgba(70,150,255,.9)',  rgb:'110,180,255', spark:6 },
    'skin-zuiye-netherlord':  { main:'#ff5a9e', glow:'rgba(255,70,150,.9)',  rgb:'255,90,160',  spark:5 },
    // v34.06 水墨破阵：素白墨晕光环（低饱和，不破坏水墨棋盘质感）
    'skin-lidie1-inkbreak':   { main:'#e8e6e0', glow:'rgba(40,40,44,.55)',    rgb:'36,36,40',    spark:4 }
  };
  var DEFAULT_SKIN_AURA = { main:'#ffd257', glow:'rgba(255,205,80,.9)', rgb:'255,205,80', spark:4 };
  function skinAuraTheme(skinId) { return SKIN_AURA_THEMES[skinId] || (skinId ? DEFAULT_SKIN_AURA : null); }
  // 生成皮肤常驻光环 HTML（仅在装备皮肤时调用）
  function skinAuraHtml(skinId) {
    var t = skinAuraTheme(skinId);
    if (!t) return '';
    var dots = '';
    for (var i = 0; i < t.spark; i++) {
      var deg = (360 / t.spark) * i;
      dots += '<i class="sa-spark" style="--sa-a:' + deg + 'deg"></i>';
    }
    return '<div class="skin-aura" aria-hidden="true" ' +
      'style="--sa-main:' + t.main + ';--sa-glow:' + t.glow + ';--sa-rgb:' + t.rgb + '">' +
      '<i class="sa-ring sa-ring-a"></i><i class="sa-ring sa-ring-b"></i>' + dots + '</div>';
  }
  // v33.03 测试钩子：暴露皮肤光环生成器，供自动化视觉回归验证（不影响游戏逻辑）
  try { window.__v3303 = window.__v3303 || {}; window.__v3303.skinAuraHtml = skinAuraHtml; } catch (e) {}
  // 角色专属徽记 SVG（叠在技能按钮角落，体现角色身份）
  var SIGIL_PATHS = {
    pick:'<path d="M4 20 L14 6 M12 4 L20 12 L17 15 L9 7 Z"/>', diamond:'<path d="M12 2 L21 12 L12 22 L3 12 Z"/>',
    bow:'<path d="M6 3 Q2 12 6 21 M6 3 L18 12 L6 21"/>', fang:'<path d="M6 3 L9 15 L12 8 L15 15 L18 3 Q12 8 6 3 Z"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2"/>',
    eye:'<path d="M2 12 Q12 3 22 12 Q12 21 2 12 Z"/><circle cx="12" cy="12" r="3"/>', blade:'<path d="M17 3 L21 3 L21 7 L10 18 L6 14 Z"/>',
    skull:'<circle cx="12" cy="10" r="7"/><path d="M8 15v5 M12 15v5 M16 15v5 M9 10h.01 M15 10h.01"/>', code:'<path d="M8 6 L2 12 L8 18 M16 6 L22 12 L16 18"/>',
    flame:'<path d="M12 2 Q16 8 13 12 Q18 10 17 16 Q17 22 12 22 Q7 22 7 16 Q7 12 10 9 Q10 13 12 13 Q11 7 12 2 Z"/>',
    twin:'<path d="M8 4 a4 4 0 1 0 0 8 a4 4 0 1 0 0-8 M16 12 a4 4 0 1 0 0 8 a4 4 0 1 0 0-8"/>',
    crown:'<path d="M3 18 L5 7 L9 12 L12 5 L15 12 L19 7 L21 18 Z"/>', mask:'<path d="M4 5 Q12 2 20 5 Q20 15 12 20 Q4 15 4 5 Z"/><path d="M8 10h.01 M16 10h.01"/>',
    rage:'<path d="M13 2 L5 13 H11 L9 22 L19 9 H12 L15 2 Z"/>', dagger:'<path d="M14 2 L18 2 L16 14 L12 14 Z M9 14 H19 L14 22 Z"/>',
    trident:'<path d="M12 22 V8 M4 3 V8 a8 8 0 0 0 16 0 V3 M4 3h3 M17 3h3"/>', snow:'<path d="M12 2v20 M2 12h20 M5 5l14 14 M19 5L5 19"/>',
    leaf:'<path d="M12 22 V11 M12 12 Q5 12 5 5 Q12 5 12 12 M12 14 Q19 14 19 7 Q12 7 12 14"/>', cloak:'<path d="M12 3 Q5 8 4 21 H20 Q19 8 12 3 Z"/>',
    creeper:'<path d="M6 3h12v7H6z M6 12h5v6H6z M13 12h5v6h-5z M3 4h3v6H3z M18 4h3v6h-3z"/>', moon:'<path d="M16 3 A9 9 0 1 0 21 15 A7 7 0 1 1 16 3 Z"/>',
    dragon:'<path d="M3 6 L9 9 L12 4 L15 9 L21 6 L18 13 L21 20 L14 17 L12 22 L10 17 L3 20 L6 13 Z"/>', bolt:'<path d="M13 2 L5 13 H11 L9 22 L19 9 H13 L15 2 Z"/>',
    emerald:'<path d="M7 3 H17 L21 9 L12 22 L3 9 Z"/>', storm:'<path d="M12 2 V6 M12 18 V22 M2 12 H6 M18 12 H22"/><circle cx="12" cy="12" r="6"/>',
    sword:'<path d="M18 2 L22 2 L22 6 L11 17 L7 13 Z M3 21 L8 16"/>', star:'<path d="M12 2 L15 9 L22 9 L16.5 13.5 L18.5 21 L12 16.5 L5.5 21 L7.5 13.5 L2 9 L9 9 Z"/>'
  };
  function characterSigil(charId) {
    var t = charTheme(charId);
    var p = SIGIL_PATHS[t.sigil] || SIGIL_PATHS.star;
    return '<svg class="char-sigil" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" ' +
      'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  }
  // 当前技能施法者角色（特效层上下文，播放技能时设置；UI 渲染时不依赖）
  var _fxCharId = null;
  var _fxCharTimer = null;
  // v33.03「叮」音效：记录本人大招上一次 CD，用于检测「冷却完成」(>0 → 0) 那一刻播放
  var _ultCdPrev = null; // { id, cd }
  function resetUltCooldownWatch() { _ultCdPrev = null; }
  function setFxCharId(id, durationMs) {
    _fxCharId = id || null;
    // 同步注入 Canvas 粒子引擎：技能期间所有 'char' 类型粒子按该角色主色渲染
    try { if (window.FX && window.FX.setTint) window.FX.setTint(_fxCharId ? charTheme(_fxCharId).rgb : null); } catch (e) {}
    // 自动过期：技能演出窗口结束后清除角色染色，避免污染普攻/受击粒子
    if (_fxCharTimer) { clearTimeout(_fxCharTimer); _fxCharTimer = null; }
    if (_fxCharId) {
      _fxCharTimer = setTimeout(function () {
        _fxCharId = null;
        try { if (window.FX && window.FX.setTint) window.FX.setTint(null); } catch (e) {}
      }, durationMs || 1600);
    }
  }

  // v32.13：分身模式视觉标识（不是独立控制栏，只是给本体底部按键加紫色描边配色）
  function setCloneModeChrome(on) {
    const ab = $('action-buttons');
    const ah = $('action-hint');
    if (ab) ab.classList.toggle('clone-mode', !!on);
    if (ah) ah.classList.toggle('clone-mode', !!on);
    if (!on) {
      const sb = $('skills-bar');
      if (sb) sb.classList.remove('clone-mode');
    }
  }

  // v32.13：操控分身时，底部技能栏显示"分身技能"（合体/换位/控制|斩杀/位移/换回/退出）
  function renderCloneSkillBar(bar) {
    const clone = State.game.summons && State.game.summons.find(s => s.id === cloneControlId && s.hp > 0);
    if (!clone) { bar.style.display = 'none'; bar.classList.remove('clone-mode'); bar.innerHTML = ''; bar.dataset.skillSig = ''; return; }
    if (!clone.skillCds) clone.skillCds = { merge_back: 0, swap_pos: 0, clone_stun: 0, clone_blink: 0 };
    const cds = clone.skillCds;
    const isMyTurn = State.game.currentPlayerId === State.game.myId;

    bar.style.display = 'flex';
    bar.classList.add('clone-mode');
    bar.dataset.skillSig = 'CLONE|' + [cds.merge_back || 0, cds.swap_pos || 0, cds.clone_stun || 0, cds.clone_blink || 0, clone.stunPhase || 1, clone.copyOf ? 1 : 0].join(',');
    bar.innerHTML = '';

    const mkBtn = (icon, name, cd, disabled, handler, extraCls, title) => {
      const btn = document.createElement('button');
      btn.className = 'skill-btn' + (cd > 0 ? ' on-cooldown' : '') + (extraCls ? ' ' + extraCls : '');
      btn.innerHTML = `
        <span class="skill-icon skill-glyph" data-glyph-icon="${icon}" data-glyph-id="">${skillGlyph(icon, '')}</span>
        <span class="skill-name">${name}</span>
        ${cd > 0 ? `<span class="skill-cd">CD${cd}</span>` : '<span class="skill-cd ready">✓</span>'}
      `;
      if (title) btn.title = title;
      btn.disabled = !!disabled;
      if (!disabled) btn.onclick = function(e) { if (e && e.stopPropagation) e.stopPropagation(); handler(); };
      return btn;
    };

    // ✨合体 cd1：分身返回本体，本体+10护盾，沿途5伤害 → 结束操控，技能栏恢复本体技能
    bar.appendChild(mkBtn('✨', '合体', cds.merge_back || 0, (cds.merge_back || 0) > 0 || !isMyTurn, function() {
      sendCloneAction('merge_back');
      exitCloneControl();
    }, '', '合体：分身返回本体，沿途造成5伤害，本体获得10护盾（操控结束）'));

    // 🔄换位 cd3：与本体交换位置，沿途10伤害（换位后仍可继续操控）
    bar.appendChild(mkBtn('🔄', '换位', cds.swap_pos || 0, (cds.swap_pos || 0) > 0 || !isMyTurn, function() {
      sendCloneAction('swap_pos');
      State.actionMode = null;
      State.cloneSkillMode = null;
      refreshCloneControlUI();
    }, '', '换位：分身与本体交换位置，沿途造成10伤害'));

    // 😵控制 cd2（一段眩晕+3伤害）→ 二段 💀斩杀（目标血量低于上限7%）
    const stunPhase2 = clone.stunPhase === 2;
    bar.appendChild(mkBtn(stunPhase2 ? '💀' : '😵', stunPhase2 ? '斩杀' : '控制', cds.clone_stun || 0, !isMyTurn, function() {
      if (clone.stunPhase === 2) {
        State.actionMode = null;
        State.cloneSkillMode = 'stun2';
        renderCloneControlUI();
        setHint('💀 斩杀：点击周围1格内血量低于上限7%的敌人（超过阈值将无法斩杀）');
        return;
      }
      if ((cds.clone_stun || 0) > 0) { showToast(`控制冷却中（剩余${cds.clone_stun}回合）`, 'error'); return; }
      sendCloneAction('clone_stun');
      State.actionMode = null;
      refreshCloneControlUI();
      showToast('😵 已发动【控制】并切换为二段——再次点击「斩杀」可处决残血目标', 'info');
    }, stunPhase2 ? 'clone-exec' : '', stunPhase2
      ? '斩杀：处决周围1格内血量低于上限7%的敌人'
      : '控制：使周围1格内敌人眩晕1回合并造成3伤害（随后可接二段斩杀）'));

    // 🌀位移 cd3：3格内落点，沿途5伤害，本体移到分身身边
    bar.appendChild(mkBtn('🌀', '位移', cds.clone_blink || 0, (cds.clone_blink || 0) > 0 || !isMyTurn, function() {
      State.actionMode = null;
      State.cloneSkillMode = 'blink';
      renderCloneControlUI();
      setHint('🌀 位移：点击3格内的高亮地块落点（对沿途目标造成5伤害，本体移到分身身边）');
    }, '', '位移：分身移动到3格内落点，沿途造成5伤害，本体跟随'));

    // 👤换回普通分身（复制分身专属）
    if (clone.copyOf) {
      bar.appendChild(mkBtn('👤', '换回', 0, !isMyTurn, function() {
        sendCloneAction('clone_revert');
        refreshCloneControlUI();
      }, '', '换回普通分身（放弃复制的属性与技能）'));
    }

    // ✕退出操控（回到本体操作，分身交还 AI 自动战斗）
    bar.appendChild(mkBtn('✕', '退出', 0, false, function() {
      exitCloneControl();
      showToast('已退出分身操控（分身将自动战斗）', 'info');
    }, 'clone-exit', '退出分身操控'));

    // v32.47 键位设置：分身技能栏重建后恢复自定义布局
    if (window.Keybinds) { try { Keybinds.applyAll(); } catch (e) {} }
  }

  function onPlayerPanelClick(playerId) {    onPieceClick(playerId);
  }

  function cancelCardSelection() {
    State.selectedCard = null;
    State.selectedCardUid = null;
    State.cardTargetMode = false;
    State.actionMode = null;
    State.enderPearlMode = null;
    State.waterBucketMode = null;
    State.tntPlaceMode = null;
    clearHighlights();
    renderHand();
    updateActionButtons();
    setHint('选择你的行动');
  }

  function cancelSkillTargeting() {
    if (State.actionMode === 'skill_target' || State.actionMode === 'skill_target_piece') {
      requestResumeTurnTimer(); // 取消选目标，恢复回合计时
    }
    State.actionMode = null;
    State.skillTargetId = null;
    State.pendingSkillTarget = null;
    State.pendingUltMode = null;
    State.cardTargetMode = false;
    State.spitTargeting = false;
    State.sansBlasterOrigin = null; // v33.19 取消时清空龙骨炮发射点
    removeSansBlasterGhost();        // v33.19 移除未发射的龙骨炮炮台
    clearHighlights();
    setHint('选择你的行动');
    hideSkillConfirmBar();
  }

  // v32.60 末影龙·吞噬结束：自动进入「吐出」选点模式（2格内地块）
  // v32.70：返回是否真的进入了目标态；非我方回合不进入（否则点击会被回合校验全吞）
  function enterSpitTargeting() {
    if (!State.game || !State.game.myId) return false;
    var me = (State.game.players || []).find(p => p.id === State.game.myId);
    if (!me || !me.spitPending || !me.alive) return false;
    if (State.spitTargeting) return false;
    // tickDevour 在每个玩家回合开始时结算，吐出机会可能正好落在敌方回合就绪：
    // 此时若贸然进入目标态，onCellClick 的「不是我的回合」会拦掉所有点击（表现为点了毫无反应），
    // 而且还会顺手暂停敌方回合计时。这里只在真正轮到我方时进入，
    // 我方回合开始时的 turn_change 事件会自动再次调用本函数。
    if (State.game.currentPlayerId !== State.game.myId) return false;
    State.spitTargeting = true;
    requestPauseTurnTimer();
    State.actionMode = 'skill_target';
    State.skillTargetId = 'spit_out';
    State.pendingSkillTarget = null;
    State.cardTargetMode = false;
    State.selectedCard = null;
    setHint('👅【吐出】点击2格内的任意地块，将吞噬的目标吐出');
    highlightSkillTargets('spit_out');
    showSkillCancelOnly();
    return true;
  }

  // ============ 技能释放/取消按钮 ============
  function showSkillConfirmBar(enableConfirm) {
    var bar = $('skill-confirm-bar');
    if (!bar) return;
    bar.style.display = 'flex';
    var confirmBtn = $('btn-skill-confirm');
    if (confirmBtn) {
      // v32.50 点目标即释放：只有真正需要确认时才显示「使用」，否则只留「取消」
      confirmBtn.disabled = !enableConfirm;
      confirmBtn.style.display = enableConfirm ? '' : 'none';
    }
  }

  // v32.50 「取消」按钮的常驻入口：选目标阶段即便还没选目标也要能取消
  function showSkillCancelOnly() {
    var bar = $('skill-confirm-bar');
    if (!bar) return;
    bar.style.display = 'flex';
    var confirmBtn = $('btn-skill-confirm');
    if (confirmBtn) { confirmBtn.disabled = true; confirmBtn.style.display = 'none'; }
  }
  window.showSkillCancelOnly = showSkillCancelOnly;

  function hideSkillConfirmBar() {
    var bar = $('skill-confirm-bar');
    if (!bar) return;
    bar.style.display = 'none';
  }

  // v32.50 点目标即释放：这些技能还有"二次选择"（长按复制/箭术模式弹窗），
  // 选完地块后必须让玩家确认一次，否则会在没选复制对象/模式的情况下直接施放
  var SKILL_NEEDS_CONFIRM = { illusion_clone: true, arrow_ult: true };

  // v32.50 释放确认开关（定义在文件顶部，这里只暴露 setter）
  window.setSkillConfirmEnabled = function (on) {
    try { localStorage.setItem(SKILL_CONFIRM_KEY, on ? '1' : '0'); } catch (e) {}
    var btn = $('skill-confirm-toggle');
    if (btn) {
      btn.classList.toggle('active', !!on);
      btn.title = on ? '技能释放确认：已开启（点目标后需点「使用」）' : '技能释放确认：点目标直接释放（点击切换为需确认）';
      btn.querySelector('.btn-text').textContent = on ? '🛡️' : '⚡';
    }
    if (typeof syncBattleSettingsIcons === 'function') syncBattleSettingsIcons();
    showToast(on ? '已开启：选目标后需点「使用」确认' : '已关闭：点击目标直接释放', 'info');
  };
  window.isSkillConfirmEnabled = isSkillConfirmEnabled;
  // v32.50 顶部 ⚡ 按钮：一键切换「点目标即释放 / 需点使用确认」
  window.toggleSkillConfirm = function () {
    var next = !isSkillConfirmEnabled();
    safeSfx('click');
    window.setSkillConfirmEnabled(next);
  };

  // v32.50 点目标即释放：选中目标后立即发送 use_skill；「取消」按钮在整个选目标阶段都保留，
  // 因为选目标→施放是同步完成，取消改为在「已选中但尚未发出」的极小窗口与 Esc 键提供兜底。
  function releaseSkillNow(opts) {
    opts = opts || {};
    if (!State.pendingSkillTarget || !State.skillTargetId) return false;
    // 点棋盘直接释放时：若服务端会拒绝（例如点数不足/冷却中），先本地拦截并保留选目标态，
    // 让玩家仍能用「取消」退出，而不是发出去失败后状态被清空
    if (opts.fromBoard && typeof canCastSkillNow === 'function') {
      var deny = canCastSkillNow(State.skillTargetId);
      if (deny) { showToast(deny, 'error'); safeSfx('error'); return false; }
    }
    var skillId = State.skillTargetId;
    var target = State.pendingSkillTarget;
    var ultMode = State.pendingUltMode || null;

    if (target.type === 'cell') {
      var _skillPayload = {
        action: 'use_skill',
        skillId: skillId,
        targetX: target.x,
        targetY: target.y,
        copyOf: (skillId === 'illusion_clone' && State.pendingCloneCopyOf) ? State.pendingCloneCopyOf : undefined,
        // v33.54 芥末：钢铁之心选择傀儡类型（重砸/召唤时一并透传）
        puppetKind: State.pendingPuppetKind || undefined,
        mode: ultMode || undefined
      };
      // v33.28 Chara 双段：把本次输入方式决定的段数随包下发（点按1/长按2）
      if ((skillId === 'chara_true_blade' || skillId === 'chara_spin_blade') && State.charaCastStage) {
        _skillPayload.stage = State.charaCastStage;
      }
      // v33.17 龙骨炮两段式：带上发射点坐标
      if (skillId === 'bone_blaster' && target.originX !== undefined) {
        _skillPayload.originX = target.originX;
        _skillPayload.originY = target.originY;
      }
      // v1.0 方向修复：喷嚏炮把点击地块换算为横竖方向，统一走四向归一化；
      // 点到自身格 (0,0) 时本地拦截并保留选目标态，不再发出会被服务端拒绝的无效请求。
      if (skillId === 'sneeze_cannon') {
        var _scSelf = (State.game.players || []).find(function (p) { return p.id === State.game.myId; });
        if (_scSelf && _scSelf.position) {
          var _scDir = normalizeFourDir(target.x - _scSelf.position.x, target.y - _scSelf.position.y);
          if (!_scDir.dirX && !_scDir.dirY) {
            showToast('💨 请点击上/下/左/右方向的地块选择喷射方向', 'error');
            safeSfx('error');
            return false;
          }
          _skillPayload.dirX = _scDir.dirX;
          _skillPayload.dirY = _scDir.dirY;
        }
      }
      // v1.0.2 血眼Herobrine·黑曜石刺 / 掠夺者之王·幽灵马冲锋：同为横竖方向技能，统一四向归一化
      if (skillId === 'hb_spike' || skillId === 'pk_horse_charge') {
        var _hbSelf = (State.game.players || []).find(function (p) { return p.id === State.game.myId; });
        if (_hbSelf && _hbSelf.position) {
          var _hbDir = normalizeFourDir(target.x - _hbSelf.position.x, target.y - _hbSelf.position.y);
          if (!_hbDir.dirX && !_hbDir.dirY) {
            showToast(skillId === 'hb_spike' ? '⬛ 请点击横竖方向的地块选择黑曜石刺方向' : '🐴 请点击横竖方向的地块选择冲锋方向', 'error');
            safeSfx('error');
            return false;
          }
          _skillPayload.dirX = _hbDir.dirX;
          _skillPayload.dirY = _hbDir.dirY;
        }
      }
      send('game_action', _skillPayload);
    } else if (target.type === 'piece') {
      send('game_action', {
        action: 'use_skill',
        skillId: skillId,
        targetId: target.targetId,
        puppetKind: State.pendingPuppetKind || undefined,
        mode: ultMode || undefined
      });
    } else {
      return false;
    }
    State.pendingUltMode = null;
    State.pendingCloneCopyOf = null;
    State.pendingPuppetKind = null;
    State.pendingSkillFromBoard = false;

    safeSfx('magicCast');
    if (skillId === 'fangs') safeSfx('magic3');
    if (skillId === 'flying_knife' || skillId === 'trident' || skillId === 'firework_rocket') safeSfx('arrowShot');
    cancelSkillTargeting();
    return true;
  }
  window.releaseSkillNow = releaseSkillNow;

  // ===== v34.07 自动索敌核心 =====
  // 锁定类技能射程（曼哈顿距离），与服务端技能定义一致；未列出的 piece 技能默认3格
  var AUTO_TARGET_RANGE = {
    flying_knife: 3, trident: 4, firework_rocket: 4, blood_strike: 4, demon_eye: 3,
    blade_mark: 3, reel_blade: 3, impact_shot: 5, dragon_charge: 5, illusion_arrow: 3,
    soul_recoil: 3, alloy_blade: 3, round_kick: 3, alloy_dagger: 4, devour: 3, judgement: 4,
    yamato_thrust: 3, yamato_lift: 3, void_blade: 3, samidare: 3, dimensional_slash: 3,
    puffer_bounce: 3, mustard_arm: 3, sh_heavy: 2, wg_heavy_chop: 3,
    midnight_slash: 3, ash_burn: 3, fine_snow: 4, moonfall: 3,
    fire_arrow: 5, frost_fall: 4, ld1_five_thunder: 3, ld1_edge: 3, ld1_flower_spear: 4,
    null_annihilate: 2, dread_eye: 6, dread_orb: 5, dread_hand: 3
  };
  // 友方指定技能不做自动索敌（需玩家明确选队友/自己）
  function autoTargetCandidates(skillId, kind) {
    var me = State.game.players.find(function (p) { return p.id === State.game.myId; });
    if (!me || !me.position) return [];
    var range = AUTO_TARGET_RANGE[skillId] || 3;
    var out = [];
    (State.game.players || []).forEach(function (t) {
      if (!t.alive || t.id === me.id || !t.position) return;
      if (feSameTeam(t, me)) return;
      if (isFriendlyTargetSkill(skillId)) return;
      var d = Math.abs(t.position.x - me.position.x) + Math.abs(t.position.y - me.position.y);
      if (d > range) return;
      out.push({ id: t.id, x: t.position.x, y: t.position.y, dist: d, hp: t.hp || 0, maxHp: t.maxHp || 1, shield: t.shield || 0, isPlayer: true });
    });
    // 敌方召唤物也算候选（piece 技能可指定召唤物）
    (State.game.summons || []).forEach(function (s) {
      if (!s || s.hp <= 0 || !s.position || s.ghost) return;
      var so = (State.game.players || []).find(function (p) { return p.id === s.ownerId; });
      if (!so || feSameTeam(so, me)) return;
      var d = Math.abs(s.position.x - me.position.x) + Math.abs(s.position.y - me.position.y);
      if (d > range) return;
      out.push({ id: s.id, x: s.position.x, y: s.position.y, dist: d, hp: s.hp || 0, maxHp: s.maxHp || s.hp || 1, shield: 0, isPlayer: false });
    });
    return out;
  }
  // 选一个最优目标（按设置优先级）
  function pickAutoTarget(cands) {
    if (!cands.length) return null;
    var mode = autoTargetMode();
    var sorted = cands.slice().sort(function (a, b) { return autoTargetScore(a, null, mode) - autoTargetScore(b, null, mode) || a.dist - b.dist; });
    return sorted[0];
  }
  // 尝试自动释放一个锁定类技能；返回 true 表示已自动释放
  function tryAutoCastSkill(skillId, asCell) {
    if (!isAutoTargetEnabled()) return false;
    var deny = (typeof canCastSkillNow === 'function') ? canCastSkillNow(skillId) : null;
    if (deny) return false; // 冷却/资源不足交给原流程提示
    var me = State.game.players.find(function (p) { return p.id === State.game.myId; });
    if (!me || !me.position) return false;
    var cands = autoTargetCandidates(skillId, asCell);
    var best = pickAutoTarget(cands);
    if (!best) return false;
    State.skillTargetId = skillId;
    State.actionMode = asCell ? 'skill_target' : 'skill_target_piece';
    if (asCell) State.pendingSkillTarget = { type: 'cell', x: best.x, y: best.y };
    else State.pendingSkillTarget = { type: 'piece', targetId: best.id };
    State.cardTargetMode = false;
    State.selectedCard = null;
    var ok = releaseSkillNow();
    if (ok) showToast('🎯 自动索敌：' + (best.isPlayer ? '锁定目标' : '锁定召唤物') + ' · ' + AUTO_TARGET_MODES.find(function (m) { return m.id === autoTargetMode(); }).name, 'info');
    return !!ok;
  }
  // 自动普攻：点击普攻按钮时自动锁定最近敌人
  function tryAutoAttack() {
    if (!isAutoTargetEnabled()) return false;
    var me = State.game.players.find(function (p) { return p.id === State.game.myId; });
    if (!me || !me.position) return false;
    var range = me.attackRange || 3;
    var cands = [];
    (State.game.players || []).forEach(function (t) {
      if (!t.alive || t.id === me.id || !t.position || feSameTeam(t, me)) return;
      var d = Math.abs(t.position.x - me.position.x) + Math.abs(t.position.y - me.position.y);
      if (d <= range) cands.push({ id: t.id, x: t.position.x, y: t.position.y, dist: d, hp: t.hp || 0, maxHp: t.maxHp || 1, shield: t.shield || 0, isPlayer: true });
    });
    (State.game.summons || []).forEach(function (s) {
      if (!s || s.hp <= 0 || !s.position || s.ghost) return;
      var so = (State.game.players || []).find(function (p) { return p.id === s.ownerId; });
      if (!so || feSameTeam(so, me)) return;
      var d = Math.abs(s.position.x - me.position.x) + Math.abs(s.position.y - me.position.y);
      if (d <= range) cands.push({ id: s.id, x: s.position.x, y: s.position.y, dist: d, hp: s.hp || 0, maxHp: s.maxHp || 1, shield: 0, isPlayer: false });
    });
    var best = pickAutoTarget(cands);
    if (!best) return false;
    send('game_action', { action: 'attack', targetId: best.id });
    State.actionMode = null;
    clearHighlights();
    updateActionButtons();
    setHint('选择你的行动');
    showToast('🎯 自动索敌：普攻 → ' + (best.isPlayer ? '锁定目标' : '锁定召唤物'), 'info');
    return true;
  }
  window.tryAutoAttack = tryAutoAttack;
  window.tryAutoCastSkill = tryAutoCastSkill;

  window.confirmSkill = function() {
    safeSfx('click');
    if (!State.pendingSkillTarget || !State.skillTargetId) {
      showToast('请先选择技能目标', 'error');
      return;
    }
    releaseSkillNow();
  };

  window.cancelSkill = function() {
    safeSfx('click');
    State.pendingSkillFromBoard = false;
    cancelSkillTargeting();
  };

  // ============ 行动模式 ============
  window.setActionMode = function(mode) {
    AudioSystem.play('click');
    
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    if (!isMyTurn) {
      showToast('不是你的回合', 'error');
      return;
    }

    // v32.13：操控分身时，底部按键直接控制分身（不再退出操控）
    if (cloneControlId) {
      const clone = State.game.summons && State.game.summons.find(s => s.id === cloneControlId && s.hp > 0);
      if (clone) {
        if (State.actionMode === mode) {
          State.actionMode = null;
          State.cloneSkillMode = null;
          renderCloneControlUI();
          return;
        }
        if (mode === 'move' && clone.moveUsed) { showToast('分身本回合已移动过', 'error'); return; }
        if (mode === 'attack' && clone.attackUsed) { showToast('分身本回合已攻击过', 'error'); return; }
        cancelCardSelection();
        cancelSkillTargeting();
        State.cloneSkillMode = null;
        State.actionMode = mode;
        renderCloneControlUI();
        return;
      }
      exitCloneControl(); // 分身已失效 → 回到本体操作
    }
    
    // 取消之前的模式
    if (State.actionMode === mode) {
      State.actionMode = null;
      clearHighlights();
      setHint('选择你的行动');
      updateActionButtons();
      return;
    }
    
    // 取消卡牌选择
    cancelCardSelection();
    cancelSkillTargeting();

    // v34.07 自动索敌：普攻按钮点击即自动锁定目标释放（无需再点敌人）
    if (mode === 'attack' && tryAutoAttack()) return;

    State.actionMode = mode;
    
    switch (mode) {
      case 'move':
        highlightMoveRange();
        setHint('移动模式：点击蓝色高亮地块进行移动');
        break;
      case 'attack': {
        // v33.75 蝶二剑气普攻：强化期间普攻改为选方向释放，和三技能刀锋同款高亮/提示
        const l2AuraMe = State.game.players.find(p => p.id === State.game.myId);
        if (l2AuraMe && l2AuraMe.characterId === 'lidie2' && l2AuraMe.lidie2BladeAura && l2AuraMe.position) {
          const l2px = l2AuraMe.position.x, l2py = l2AuraMe.position.y;
          for (let x = 0; x < boardCols(); x++) {
            for (let y = 0; y < boardRows(); y++) {
              const l2Cheb = Math.max(Math.abs(x - l2px), Math.abs(y - l2py));
              if (l2Cheb < 1 || l2Cheb > 3) continue;
              highlightCell(x, y, 'move');
            }
          }
          setHint('🌪️【剑气普攻】点击棋盘选择剑气方向（周围1~3格，每小回合前进3格，宽3格伤害=9+攻击力；释放后当前回合刷新1个技能CD）');
        } else {
          highlightAttackRange();
          setHint('攻击模式：点击红色高亮的敌人棋子或角色面板进行攻击');
        }
        break;
      }
    }
    
    updateActionButtons();
  };

  window.doCharge = function() {
    AudioSystem.play('click');
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    if (!isMyTurn) {
      showToast('不是你的回合', 'error');
      return;
    }
    // v32.13：操控分身时不能蓄力（分身没有蓄力能力）
    if (cloneControlId) {
      showToast('幻术分身无法蓄力', 'error');
      return;
    }
    send('game_action', { action: 'charge' });
    AudioSystem.play('charge');
  };

  window.endTurn = function() {
    AudioSystem.play('click');
    send('game_action', { action: 'end_turn' });
    cancelCardSelection();
  };

  // ============ 高亮系统 ============
  function clearHighlights() {
    $$('.board-cell').forEach(c => {
      c.classList.remove('move-range', 'attack-range', 'card-range', 'selected-cell', 'skill-range', 'skill-range-danger', 'skill-range-ally', 'sans-origin', 'skill-dir-cell');
    });
    $$('.piece').forEach(p => {
      p.classList.remove('targetable', 'highlight', 'skill-target', 'ally-target');
    });
    $$('.player-panel').forEach(p => {
      p.classList.remove('targetable', 'skill-target', 'ally-target');
    });
  }

  // 高亮一个棋盘格
  function highlightCell(x, y, type) {
    const cellEl = document.querySelector(`.board-cell[data-x="${x}"][data-y="${y}"]`);
    if (cellEl) {
      if (type === 'move') cellEl.classList.add('move-range');
      else if (type === 'danger') cellEl.classList.add('skill-range-danger');
      else if (type === 'skill') cellEl.classList.add('skill-range');
      else if (type === 'attack') cellEl.classList.add('attack-range');
      else if (type === 'card') cellEl.classList.add('card-range');
      else if (type === 'sans-origin') cellEl.classList.add('sans-origin');
    }
  }

  // v33.21 用户贴图版 Gaster Blaster 炮头：透明底像素骷髅（images/sans_blaster_skull.png）。
  // 贴图原生发射方向朝下（嘴在下方），CSS 内 rotate(-90deg) 把「下」转成「右」，
  // 再叠加容器的 --fxang（指向目标的角度），使骷髅嘴始终对准激光射出方向。
  // 统一生成函数，供选点炮台 / 发射瞬间 / 大招环绕一圈共用。
  function gbSkullHtml() {
    return '<img class="gb-skull-img" src="images/sans_blaster_skull.png" alt="" draggable="false">';
  }
  // 大招齐射时清掉同一中心点的一圈召唤炮台（发射瞬间让位给激光）
  function clearSansBlasterRing(pos) {
    if (!pos) return;
    var key = Math.round(pos.x) + ',' + Math.round(pos.y);
    document.querySelectorAll('.sans-blaster-ring').forEach(function (r) {
      if (r.dataset.center === key) {
        r.classList.add('ring-firing');
        setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r); }, 460);
      }
    });
  }

  // v33.19 龙骨炮选点 1st：在选中地块召唤 Undertale 风像素骷髅炮台（Gaster Blaster）
  // 纯 DOM/CSS 轻量实现，不进游戏状态；第二步发射或取消时移除。
  var _sansBlasterGhost = null;
  function spawnSansBlasterGhost(x, y) {
    removeSansBlasterGhost();
    var c = (typeof l2CellCenter === 'function') ? l2CellCenter(x, y) : null;
    var layer = $('effects-layer');
    if (!c || !layer) return;
    var el = document.createElement('div');
    el.className = 'sans-gb-ghost';
    el.innerHTML = gbSkullHtml();
    el.style.left = c.x + 'px';
    el.style.top = c.y + 'px';
    layer.appendChild(el);
    _sansBlasterGhost = el;
  }
  function removeSansBlasterGhost() {
    if (_sansBlasterGhost) {
      if (_sansBlasterGhost.parentNode) _sansBlasterGhost.parentNode.removeChild(_sansBlasterGhost);
      _sansBlasterGhost = null;
    }
  }

  // v33.21 大招六发几乎同 tick 到达，中心汇聚爆发只放一次（去重）
  var _sansJudgeNovaPending = false;
  function scheduleSansJudgeNova(x, y) {
    if (_sansJudgeNovaPending) return;
    _sansJudgeNovaPending = true;
    setTimeout(function () {
      _sansJudgeNovaPending = false;
      var fx = sansUltLayer(); // v33.91 星芒爆发挂专用演出层
      if (!fx) return;
      var n = document.createElement('div');
      n.className = 'sans-judge-nova';
      n.style.left = x + 'px'; n.style.top = y + 'px';
      fx.appendChild(n);
      setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 560);
    }, 220);
  }

  // v32.95 阎魔刀固定 8 技能组（替换原技能组，每回合各限 1 次）
  const YAMATO_SKILL_IDS_LOCAL = [
    'yamato_slash', 'yamato_lift', 'yamato_thrust',
    'void_blade', 'samidare', 'phantom_blade', 'dimensional_slash', 'dimensional_slash_max'
  ];

  // 技能信息映射：类型和范围
  const SKILL_INFO = {
    // Steve 技能
    'door_shield':     { type: 'self', range: 0, desc: '获得10点护盾、清除自身负面效果，并对2格内敌人造成8点范围伤害' },
    'ender_pearl':     { type: 'position', range: 4, desc: '位移到4格内空地块，下次普攻变范围伤害且+50%' },
    'minecart':        { type: 'position', range: 4, desc: '朝指定方向冲刺最多4格，牵引沿途目标每格6伤害' },
    'netherite_sword': { type: 'aoe', range: 2, desc: '对2格内所有敌人造成伤害' },
    // v32.93 末影龙大招：咆哮（无需选目标，直接震慑4格内敌人）
    'roar':            { type: 'self', range: 4, desc: '震慑4格内所有目标（造成伤害-50%），每回合15伤持续3回合，每次伤害40%几率触发龙息' },
    // v32.95 阎魔刀固定 8 技能组（替换原技能组，每回合各限 1 次）
    'yamato_slash':    { type: 'self', range: 2, desc: '【1】对2格内最多3个目标各造成1次普攻伤害，回复1技力（每回合1次）' },
    'yamato_lift':     { type: 'single', range: 3, desc: '【2】对1个目标造成1次普攻伤害并击飞（下回合无法普攻），回复1技力（每回合1次）' },
    'yamato_thrust':   { type: 'single', range: 3, desc: '【3】对1个目标造成1次普攻伤害并流血，回复1技力（每回合1次）' },
    'void_blade':      { type: 'single', range: 3, desc: '【R·连招】严格连贯：移动→挑→刺。造成伤害并眩晕1回合（每回合1次）' },
    'samidare':        { type: 'single', range: 3, desc: '【T·连招】严格连贯：挑→移动→刺。目标周围1格降下剑雨（每回合1次）' },
    'phantom_blade':   { type: 'self', range: 0, desc: '【Y·连招】严格连贯：刺→移动。下次顺向普攻额外10伤害（每回合1次）' },
    'dimensional_slash':     { type: 'single', range: 3, desc: '【U·连招】严格连贯：连续斩+挑+刺。13伤害并回复4技力（每回合1次）' },
    'dimensional_slash_max': { type: 'self', range: 2, desc: '【I·连招】严格连贯：满技力刺→挑→普攻→斩。范围25伤害+20%已损血（每回合1次）' },
    // 金契傀儡技能
    'flying_knife':    { type: 'single', range: 3, desc: '对3格内一个目标造成4伤害' },
    'stomp':           { type: 'aoe', range: 1, desc: '对1格内所有敌人造成3伤害+眩晕' },
    'grant_shield':    { type: 'position', range: 2, desc: '位移2格+3格内友军护盾' },
    'clock_of_time':   { type: 'aoe', range: 2, desc: '2格内所有敌人眩晕1回合' },
    // 艾利克斯技能
    'trident':         { type: 'single', range: 4, desc: '对4格内目标造成6+10%血量真实伤害' },
    'scatter_shot':    { type: 'direct', range: 0, desc: '对4格范围内所有角色造成5伤害' },
    'shield_bash':     { type: 'self', range: 0, desc: '获得15护盾并免疫控制1回合' },
    'firework_rocket': { type: 'single', range: 4, desc: '单体10伤害+目标周围3格爆炸5伤害' }
  };

  function highlightMoveRange() {
    clearHighlights();
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    if (!myPlayer) return;
    
    // v32.29：减速（雪球/飞刀 move_restricted）期间只能走 1 格——与服务端判定保持一致，
    // 否则界面高亮 2 格、点下去却被服务端拒绝
    const hasSlow = (myPlayer.effects || []).some(e => e && e.type === 'move_restricted');
    // v34.32 A营【心流】：移动距离 +1（与服务端 getEffectiveMoveRange 一致）
    const flowMoveBonus = (myPlayer.characterId === 'a_camp' && (myPlayer.flowStateActive || 0) > 0) ? 1 : 0;
    const range = (hasSlow ? 1 : (myPlayer.moveRange || 2)) + flowMoveBonus;
    if (hasSlow) setHint(`❄️ 被减速：本回合只能移动 ${range} 格`);
    
    for (let dy = -range; dy <= range; dy++) {
      for (let dx = -range; dx <= range; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (Math.abs(dx) + Math.abs(dy) > range) continue;
        
        const x = myPlayer.position.x + dx;
        const y = myPlayer.position.y + dy;
        
        if (x < 0 || x >= boardCols() || y < 0 || y >= boardRows()) continue;
        
        const cell = State.game.board[y][x];
        if (!cell.passable) continue;
        
        // 检查是否有其他玩家占据
        const occupied = State.game.players.some(p => p.alive && p.id !== State.game.myId && p.position.x === x && p.position.y === y);
        if (occupied) continue;
        
        const cellEl = document.querySelector(`.board-cell[data-x="${x}"][data-y="${y}"]`);
        if (cellEl) cellEl.classList.add('move-range');
      }
    }
  }

  function highlightAttackRange() {
    clearHighlights();
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    if (!myPlayer) return;
    
    // v34.32 A营【心流】：攻击距离 +1（与服务端 effectiveAttackRange 一致）
    const range = (myPlayer.attackRange || 1) + ((myPlayer.characterId === 'a_camp' && (myPlayer.flowStateActive || 0) > 0) ? 1 : 0);
    
    State.game.players.forEach(p => {
      if (!p.alive || p.id === State.game.myId) return;
      // v31.2：全模式无友伤——队友不可被普攻指定（猪灵祭司·光辉岁月期间打向队友会转化为治疗）
      if (feSameTeam(p, myPlayer) && !(myPlayer.gloriousDaysActive > 0)) return;
      // 迷雾中的敌人不能被普攻指定（艾利克斯被动：鹰眼无视迷雾）
      if (p.fogHidden && myPlayer.characterId !== 'alex') return;

      const dist = manhattanDist(myPlayer.position, p.position);
      if (dist <= range) {
        const piece = $(`piece-${p.id}`);
        if (piece) piece.classList.add('targetable');
        const panel = $(`panel-${p.id}`);
        if (panel) panel.classList.add('targetable');
      }
    });

    // 敌方召唤物（恼鬼/凋零共生体/僵尸/法则能量）也可以被普攻指定
    if (State.game.summons) {
      State.game.summons.forEach(s => {
        // v33.79 修复：精灵射手/芥末傀儡同样要加 targetable，否则棋子层 pointer-events:none 导致完全点不中
        if (s.type !== 'vex' && s.type !== 'symbiote' && s.type !== 'zombie' && s.type !== 'law_energy' &&
            s.type !== 'creeper_clone' && s.type !== 'spirit_archer' && s.type !== 'mustard_puppet') return;
        if (s.ownerId === State.game.myId) return;
        const owner = State.game.players.find(p => p.id === s.ownerId);
        if (owner && feSameTeam(owner, myPlayer)) return; // v31.2 全模式无友伤：不指定队友召唤物
        const dist = manhattanDist(myPlayer.position, s.position);
        if (dist <= range) {
          const summonEl = $(`summon-${s.id}`);
          if (summonEl) summonEl.classList.add('targetable');
        }
      });
    }

    // V25 保卫村庄：敌方建筑（塔/核心）也可以被普攻指定
    if (State.game.villageBuildings) {
      State.game.villageBuildings.forEach(b => {
        if (!b.alive || b.team === myPlayer.team) return;
        const dist = manhattanDist(myPlayer.position, { x: b.x, y: b.y });
        if (dist <= range) {
          const bEl = $(`building-${b.id}`);
          if (bEl) bEl.classList.add('targetable');
          const cellEl = document.querySelector(`.board-cell[data-x="${b.x}"][data-y="${b.y}"]`);
          if (cellEl) cellEl.classList.add('attack-range');
        }
      });
    }
  }

  function highlightCardRange(range) {
    clearHighlights();
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    if (!myPlayer) return;

    // 末影珍珠传送模式：高亮4格内可移动空地块 + 不高亮敌人
    if (State.selectedCard && State.selectedCard.id === 'ender_pearl' && State.enderPearlMode !== 'cleanse' && State.enderPearlMode !== 'chase') {
      for (let y = 0; y < boardRows(); y++) {
        for (let x = 0; x < boardCols(); x++) {
          const cell = State.game.board[y][x];
          if (!cell || !cell.passable) continue;
          const occupied = State.game.players.some(p => p.alive && p.position.x === x && p.position.y === y);
          if (occupied) continue;
          const dist = manhattanDist(myPlayer.position, { x, y });
          if (dist >= 1 && dist <= range) {
            const cellEl = document.querySelector(`.board-cell[data-x="${x}"][data-y="${y}"]`);
            if (cellEl) {
              cellEl.classList.add('card-range');
              cellEl.classList.add('ender-target');
            }
          }
        }
      }
      return;
    }

    // v34.11 水桶：高亮自身攻击距离内所有地块（点击直接替换为水域）
    if (State.selectedCard && State.selectedCard.id === 'water_bucket' && State.waterBucketMode === 'cell') {
      const flowRangeBonus = (myPlayer.characterId === 'a_camp' && (myPlayer.flowStateActive || 0) > 0) ? 1 : 0;
      const atkRange = Math.max(1, (myPlayer.attackRange || (myPlayer.character && myPlayer.character.attackRange) || 1) + flowRangeBonus);
      for (let y = 0; y < boardRows(); y++) {
        for (let x = 0; x < boardCols(); x++) {
          const cell = State.game.board[y][x];
          if (!cell || cell.passable === false) continue;
          const dist = manhattanDist(myPlayer.position, { x, y });
          if (dist >= 1 && dist <= atkRange) {
            const cellEl = document.querySelector(`.board-cell[data-x="${x}"][data-y="${y}"]`);
            if (cellEl) {
              cellEl.classList.add('card-range');
              cellEl.classList.add('ender-target');
            }
          }
        }
      }
    }

    // 高亮范围内的所有棋子
    State.game.players.forEach(p => {
      if (!p.alive) return;
      // 自己也可以是目标(治疗、buff等)
      // 敌人在迷雾中时不能被单体卡牌指定（范围卡牌仍可）
      if (p.id !== State.game.myId && p.fogHidden) return;
      const dist = manhattanDist(myPlayer.position, p.position);
      if (dist <= range) {
        const piece = $(`piece-${p.id}`);
        if (piece) {
          piece.classList.add('targetable');
          piece.classList.add('highlight');
        }
        const panel = $(`panel-${p.id}`);
        if (panel) panel.classList.add('targetable');
      }
    });

    // 传送卡牌高亮空地块
    if (State.selectedCard && State.selectedCard.type === 'teleport') {
      for (let y = 0; y < boardRows(); y++) {
        for (let x = 0; x < boardCols(); x++) {
          const cell = State.game.board[y][x];
          if (!cell.passable) continue;
          const occupied = State.game.players.some(p => p.alive && p.position.x === x && p.position.y === y);
          if (occupied) continue;
          const dist = manhattanDist(myPlayer.position, { x, y });
          if (dist <= range) {
            const cellEl = document.querySelector(`.board-cell[data-x="${x}"][data-y="${y}"]`);
            if (cellEl) cellEl.classList.add('card-range');
          }
        }
      }
    }
  }

  // ============ 更新UI ============
  // v1.0.4 性能：文本未变化不写 DOM（textContent 赋同值也会重建文本节点，触发样式/布局失效）
  function setNodeText(el, txt) {
    if (el && el.textContent !== txt) el.textContent = txt;
  }
  function updateTurnInfo() {
    setNodeText($('turn-number'), `第 ${State.game.turn} 回合`);
    const current = State.game.players.find(p => p.id === State.game.currentPlayerId);
    if (current) {
      var ctEl = $('current-turn-name');
      setNodeText(ctEl, current.name + ' 的回合');
      var _ctCls = 'current-turn-name name-' + feRelation(current.id, current.team);
      if (ctEl && ctEl.className !== _ctCls) ctEl.className = _ctCls;
    }
    
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    var _endBtn = $('end-turn-btn');
    if (_endBtn && _endBtn.disabled !== !isMyTurn) _endBtn.disabled = !isMyTurn;
    
    // 更新回合计时器显示
    updateTurnTimer();
  }
  
  // ============ 回合计时器 ============
  // v29：动态时长——AI回合10秒，真人回合30秒
  function getTurnLimitSec() {
    const currentPlayer = State.game && State.game.players ? State.game.players.find(p => p.id === State.game.currentPlayerId) : null;
    return (currentPlayer && currentPlayer.isAI) ? 10 : 30;
  }

  function startTurnTimer() {
    stopTurnTimer();
    State._timerPaused = false;
    State._timerPauseSent = false;
    const limit = getTurnLimitSec();
    State.turnTimeLeft = limit;
    State._turnTimerStart = Date.now();
    updateTurnTimer();
    
    State._turnTimerInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - State._turnTimerStart) / 1000);
      State.turnTimeLeft = Math.max(0, limit - elapsed);
      updateTurnTimer();
      
      if (State.turnTimeLeft <= 0) {
        stopTurnTimer();
      }
    }, 500); // v32.89：1 秒精度用 200ms 轮询是浪费，降到 500ms
  }
  
  function stopTurnTimer() {
    if (State._turnTimerInterval) {
      clearInterval(State._turnTimerInterval);
      State._turnTimerInterval = null;
    }
  }
  
  // v32.89：计时器每 200ms 无条件写 textContent + className 会反复让样式树失效。
  // 值没变就不写 DOM（倒计时精度是 1 秒，绝大多数 tick 都是重复的）。
  var _lastTimerText = null;
  var _lastTimerCls = null;
  function updateTurnTimer() {
    const timerEl = $('turn-timer');
    if (!timerEl) return;

    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    const currentPlayer = State.game.players.find(p => p.id === State.game.currentPlayerId);
    const isAITurn = currentPlayer && currentPlayer.isAI;

    const t = State.turnTimeLeft;
    var txt = (State._timerPaused ? '⏸' : '') + t + 's';
    if (txt !== _lastTimerText) { timerEl.textContent = txt; _lastTimerText = txt; }

    // AI回合标色
    var cls;
    if (isAITurn) cls = 'turn-timer ai-turn';
    else if (!isMyTurn) cls = 'turn-timer enemy-turn';
    else if (State._timerPaused) cls = 'turn-timer';
    else if (t <= 5) cls = 'turn-timer urgent';
    else if (t <= 10) cls = 'turn-timer warning';
    else cls = 'turn-timer';
    if (cls !== _lastTimerCls) { timerEl.className = cls; _lastTimerCls = cls; }
  }

  // ============ 回合计时暂停/恢复（释放技能时） ============
  // 服务端广播暂停：停止本地显示计时
  function setTurnTimerPaused(remainingMs) {
    stopTurnTimer();
    State._timerPaused = true;
    if (typeof remainingMs === 'number') State.turnTimeLeft = Math.max(0, Math.ceil(remainingMs / 1000));
    updateTurnTimer();
  }

  // 服务端广播恢复：从剩余秒数重启本地显示计时
  function setTurnTimerResumed(remainingMs) {
    stopTurnTimer();
    State._timerPaused = false;
    if (typeof remainingMs === 'number') State.turnTimeLeft = Math.max(0, Math.ceil(remainingMs / 1000));
    const baseElapsed = getTurnLimitSec() - State.turnTimeLeft;
    State._turnTimerStart = Date.now();
    updateTurnTimer();
    State._turnTimerInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - State._turnTimerStart) / 1000);
      State.turnTimeLeft = Math.max(0, getTurnLimitSec() - baseElapsed - elapsed);
      updateTurnTimer();
      if (State.turnTimeLeft <= 0) stopTurnTimer();
    }, 500); // v32.89
  }

  // 请求服务端暂停计时（仅自己回合内；进入技能选目标/播大招视频时调用）
  function requestPauseTurnTimer() {
    if (!State.game || State.game.currentPlayerId !== State.game.myId) return;
    if (State._timerPauseSent) return;
    State._timerPauseSent = true;
    send('game_action', { action: 'pause_turn_timer' });
  }

  // 请求服务端恢复计时（技能动画/视频结束后调用）
  function requestResumeTurnTimer() {
    if (!State._timerPauseSent) return;
    State._timerPauseSent = false;
    send('game_action', { action: 'resume_turn_timer' });
  }

  function updateActionButtons() {
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    
    const moveBtn = $('btn-move');
    const attackBtn = $('btn-attack');
    const chargeBtn = $('btn-charge');
    updateShopButton(); // v32.16：终极进化商店按钮同步（提前同步，避免下方early-return跳过）
    // v1.0.4 性能：按钮文字节点缓存
    const moveLabel = moveBtn._labelEl || (moveBtn._labelEl = moveBtn.querySelector('.action-label'));
    const attackLabel = attackBtn._labelEl || (attackBtn._labelEl = attackBtn.querySelector('.action-label'));
    
    [moveBtn, attackBtn, chargeBtn].forEach(btn => btn.classList.remove('active'));

    // v32.13：操控分身时，底部「移动/普攻」按钮改为控制分身
    if (cloneControlId) {
      const clone = State.game.summons && State.game.summons.find(s => s.id === cloneControlId && s.hp > 0);
      if (!clone) {
        cloneControlId = null; State.cloneSkillMode = null; State.actionMode = null;
        setCloneModeChrome(false);
      } else {
        if (moveLabel) setNodeText(moveLabel, '移动分身');
        if (attackLabel) setNodeText(attackLabel, '分身攻击');
        moveBtn.disabled = !isMyTurn || !!clone.moveUsed;
        attackBtn.disabled = !isMyTurn || !!clone.attackUsed;
        chargeBtn.disabled = true; // 分身无法蓄力
        if (State.actionMode === 'move') moveBtn.classList.add('active');
        if (State.actionMode === 'attack') attackBtn.classList.add('active');
        return;
      }
    }
    if (moveLabel) setNodeText(moveLabel, '移动');
    // v32.17 刹·三连击：普攻按钮显示剩余次数
    const isShaMe = myPlayer && myPlayer.characterId === 'sha';
    // v32.83 李蝶二号分身·嗜血：每回合2次普攻，按钮显示剩余次数
    const isLidie2Me = myPlayer && myPlayer.characterId === 'lidie2';
    if (attackLabel && isShaMe) {
      const shaLeft = typeof myPlayer.shaAttacksLeft === 'number' ? myPlayer.shaAttacksLeft : 3;
      setNodeText(attackLabel, shaLeft >= 3 ? '普攻×3' : ('普攻×' + Math.max(0, shaLeft)));
    } else if (attackLabel && isLidie2Me) {
      const l2Left = typeof myPlayer.lidie2AttacksLeft === 'number' ? myPlayer.lidie2AttacksLeft : 2;
      // v32.84 李蝶二号分身：剑气附魔激活时，普攻按钮显示 🌪️ 提示
      const aura = myPlayer.lidie2BladeAura ? ' 🌪️剑气' : '';
      setNodeText(attackLabel, '普攻×' + Math.max(0, l2Left) + aura);
    } else if (attackLabel) {
      setNodeText(attackLabel, '普攻');
    }
    // v32.84 李蝶二号分身：剑气附魔激活时，普攻按钮加紫色描边（技能按钮在 updateSkillBar 中加 .l2-aura）
    if (attackBtn) {
      if (isLidie2Me && myPlayer.lidie2BladeAura) attackBtn.classList.add('l2-aura');
      else attackBtn.classList.remove('l2-aura');
    }

    // v32.20：蓄力按钮显示当前叠层（x/4）
    const chargeLabel = chargeBtn._labelEl || (chargeBtn._labelEl = chargeBtn.querySelector('.action-label'));
    if (chargeLabel) {
      const chLvl = myPlayer ? (myPlayer.chargeLevel || 0) : 0;
      setNodeText(chargeLabel, chLvl > 0 ? ('蓄力 ' + chLvl + '/' + CHARGE_MAX_LEVEL_CLIENT) : '蓄力');
    }

    if (!isMyTurn || !myPlayer) {
      [moveBtn, attackBtn, chargeBtn].forEach(btn => btn.disabled = true);
      return;
    }

    moveBtn.disabled = State.game.actionUsed.move;
    attackBtn.disabled = State.game.actionUsed.attack ||
      (isShaMe && typeof myPlayer.shaAttacksLeft === 'number' && myPlayer.shaAttacksLeft <= 0) ||
      (isLidie2Me && typeof myPlayer.lidie2AttacksLeft === 'number' && myPlayer.lidie2AttacksLeft <= 0);
    // v32.16：蓄力叠层制——v32.20 上限统一为 CHARGE_MAX_LEVEL_CLIENT(4) 层
    chargeBtn.disabled = State.game.actionUsed.charge || (myPlayer.chargeLevel || 0) >= CHARGE_MAX_LEVEL_CLIENT;
    
    if (State.actionMode === 'move') moveBtn.classList.add('active');
    if (State.actionMode === 'attack') attackBtn.classList.add('active');
    updateShopButton(); // v32.16：终极进化商店按钮同步
    updateIslandCommandButton(); // v33.70：第十三章反攻专属指令按钮
  }

  // ===== v33.70 第十三章 · 格灵岛反攻专属指令按钮 =====
  var ISLAND_CMD_META = {
    scout:  { icon: '🔭', label: '侦察', tip: '照亮周围地形，逼出潜伏的伏兵' },
    purify: { icon: '🌿', label: '净化', tip: '清除自身及相邻队友的中毒效果' },
    rush:   { icon: '💨', label: '冲锋', tip: '沿直线突进3格，撞击路径上的敌人' },
    puzzle: { icon: '📜', label: '解谜', tip: '调查符文顺序 / 踩亮符文石板' },
    combo:  { icon: '🤝', label: '合击', tip: '与相邻队友联动，对BOSS造成组合伤害' }
  };
  function updateIslandCommandButton() {
    var btn = $('btn-island-cmd');
    if (!btn) return;
    var ib = State.game && State.game.islandBattle;
    if (!ib || !ib.cmd || !ISLAND_CMD_META[ib.cmd]) { btn.style.display = 'none'; return; }
    var meta = ISLAND_CMD_META[ib.cmd];
    btn.style.display = '';
    var iconEl = $('island-cmd-icon'), labelEl = $('island-cmd-label');
    if (iconEl) iconEl.textContent = meta.icon;
    if (labelEl) labelEl.textContent = meta.label;
    btn.title = meta.tip;
    var isMyTurn = State.game.currentPlayerId === State.game.myId;
    var used = State.game.actionUsed && State.game.actionUsed['island_' + ib.cmd];
    btn.disabled = !isMyTurn || !!used;
    btn.classList.toggle('active', false);
  }
  window.doIslandCommand = function () {
    var ib = State.game && State.game.islandBattle;
    if (!ib || !ib.cmd) return;
    if (ib.cmd === 'rush') {
      setHint('💨 冲锋：请点击目标方向上的格子（或任意敌人）确定冲锋方向');
      State.actionMode = 'island_rush';
      updateActionButtons();
      return;
    }
    // 其余指令即时生效
    var data = { cmd: ib.cmd };
    if (ib.cmd === 'combo') {
      var boss = (State.game.players || []).find(function (p) { return p && p.alive && p.team === 1 && p.isBoss; });
      if (boss) data.targetId = boss.id;
    }
    send('game_action', Object.assign({ action: 'island_command' }, data));
  };

  // ============ v32.16 终极进化：局内商店 ============
  var EVOLUTION_SHOP_ITEMS_CLIENT = [
    { id: 'iron_sword',    icon: '🗡️', name: '铁剑',     cost: 1, desc: '攻击力+3', once: true },
    { id: 'diamond_sword', icon: '⚔️', name: '钻石剑',   cost: 3, desc: '攻击力+7', once: true },
    { id: 'iron_armor',    icon: '🥼', name: '铁套',     cost: 3, desc: '护甲+4', once: true },
    { id: 'diamond_armor', icon: '💎', name: '钻套',     cost: 5, desc: '护甲+6，每回合获得10护盾', once: true },
    { id: 'pearl_card',    icon: '🟢', name: '末影珍珠', cost: 3, desc: '获得一张末影珍珠卡牌' },
    { id: 'tnt_card',      icon: '💣', name: 'TNT',      cost: 2, desc: '获得一张TNT卡牌' }
  ];
  var EVOLUTION_UPGRADES_CLIENT = [
    { id: 'attack', icon: '⚔️', name: '攻击+50%' },
    { id: 'armor',  icon: '🛡️', name: '护甲+50%' },
    { id: 'hp',     icon: '❤️', name: '血量+50%' },
    { id: 'skill',  icon: '✨', name: '技能伤害+50%' }
  ];
  var EVOLUTION_UPGRADE_COST_CLIENT = 5;
  var EVOLUTION_MAX_LEVEL_CLIENT = 10;
  // v33.79 无极限乱斗：PVE 装备六格（与服务端 BRAWL_GEAR_SHOP 一致，仅被动属性）
  // v33.80：新增 star 星级、fuseTo 合成目标；3/4/5★ 花少量金锭可合成同栏 6★
  var BRAWL_FUSE_COST_CLIENT = { 3: 5, 4: 4, 5: 3 };
  var BRAWL_GEAR_SHOP_CLIENT = [
    { id: 'w3_iron',         icon: '⚔️', name: '铁剑',         slot: 'weapon', star: 3, cost: 2, desc: '武器 · 攻击+3', fuseTo: 'w6_universe' },
    { id: 'w6_universe',     icon: '🌌', name: '寰宇支配之剑', slot: 'weapon', star: 6, cost: 8, desc: '武器 · 攻击+20、暴击+10%；词条·破甲寰宇' },
    { id: 'g_iron',          icon: '🪖', name: '铁护甲',       slot: 'helmet', star: 3, cost: 2, desc: '头盔 · 护甲+2、生命+10', fuseTo: 'g_nether' },
    { id: 'g_nether',        icon: '🔥', name: '合金头盔',     slot: 'helmet', star: 6, cost: 6, desc: '头盔 · 护甲+5、生命+30' },
    { id: 'g_diamond',       icon: '🔷', name: '钻石护甲',     slot: 'armor',  star: 4, cost: 4, desc: '护甲 · 护甲+3、生命+18', fuseTo: 'g_ancient_armor' },
    { id: 'g_ancient_armor', icon: '🛡️', name: '远古重铠',     slot: 'armor',  star: 6, cost: 8, desc: '护甲 · 护甲+12、生命+50；词条·远古力量' },
    { id: 'g_wrist_guard',   icon: '🧤', name: '护腕',         slot: 'bracer', star: 4, cost: 5, desc: '护腕 · 护甲+2、生命+10；词条·血怒护腕', fuseTo: 'g_zhaoyang' },
    { id: 'g_zhaoyang',      icon: '☀️', name: '昭阳护腕',     slot: 'bracer', star: 6, cost: 7, desc: '护腕 · 护甲+4、生命+15；词条·昭阳护佑' },
    { id: 'g_swift_boots',   icon: '👟', name: '疾影鞋',       slot: 'boots',  star: 5, cost: 5, desc: '战靴 · 护甲+3、移动+1；词条·疾影', fuseTo: 'g_aurora' },
    { id: 'g_aurora',        icon: '🌈', name: '极光战靴',     slot: 'boots',  star: 6, cost: 7, desc: '战靴 · 护甲+7、生命+20；词条·极光庇护' },
    { id: 'g_sea_god',       icon: '🌊', name: '海神护符',     slot: 'charm',  star: 5, cost: 6, desc: '饰品 · 护甲+5、生命+25；词条·潮涌', fuseTo: 'g_beast_guard' },
    { id: 'g_beast_guard',   icon: '🐗', name: '巨兽护符',     slot: 'charm',  star: 6, cost: 7, desc: '饰品 · 护甲+6、生命+30；词条·巨兽之息' },
    { id: 'w3_wood', icon: '🗡️', name: '木剑', slot: 'weapon', star: 3, cost: 2, desc: '攻击+2', fuseTo: 'w6_universe' },
    { id: 'w3_bow', icon: '🏹', name: '短弓', slot: 'weapon', star: 3, cost: 2, desc: '攻击+2', fuseTo: 'w6_universe' },
    { id: 'w3_rod', icon: '🪄', name: '木法杖', slot: 'weapon', star: 3, cost: 2, desc: '攻击+2', fuseTo: 'w6_universe' },
    { id: 'w3_shield', icon: '🛡️', name: '木盾', slot: 'weapon', star: 3, cost: 2, desc: '攻击+1、生命+8', fuseTo: 'w6_universe' },
    { id: 'w4_diamond', icon: '💠', name: '钻石剑', slot: 'weapon', star: 4, cost: 4, desc: '攻击+6', fuseTo: 'w6_universe' },
    { id: 'w4_longbow', icon: '🎯', name: '精铁长弓', slot: 'weapon', star: 4, cost: 4, desc: '攻击+5', fuseTo: 'w6_universe' },
    { id: 'w4_dagger', icon: '🔪', name: '暗影匕首', slot: 'weapon', star: 4, cost: 4, desc: '攻击+7', fuseTo: 'w6_universe' },
    { id: 'w5_nether', icon: '🔥', name: '下界合金剑', slot: 'weapon', star: 5, cost: 6, desc: '攻击+11；词条·余烬灼烧', fuseTo: 'w6_universe' },
    { id: 'w5_ender', icon: '🌌', name: '末影长弓', slot: 'weapon', star: 5, cost: 6, desc: '攻击+10；词条·末影附着', fuseTo: 'w6_universe' },
    { id: 'w6_genesis', icon: '🌟', name: '创世之刃', slot: 'weapon', star: 6, cost: 8, desc: '攻击+18；词条·创世腐蚀' },
    { id: 'w6_final', icon: '🔮', name: '终焉法杖', slot: 'weapon', star: 6, cost: 8, desc: '攻击+16；词条·终焉增幅' },
    { id: 'w6_cangsha', icon: '💀', name: '苍杀', slot: 'weapon', star: 6, cost: 8, desc: '攻击+15；词条·苍杀·追命' },
    { id: 'w6_heavenfall', icon: '🌠', name: '天堂陨落长弓', slot: 'weapon', star: 6, cost: 8, desc: '攻击+12；词条·天堂陨落' },
    { id: 'w5_poison_halberd', icon: '🔱', name: '淬毒戟', slot: 'weapon', star: 5, cost: 6, desc: '攻击+6；词条·淬毒侵蚀', fuseTo: 'w6_universe' },
    { id: 'w4_iron_sharp', icon: '🗡️', name: '铁剑·锋利1', slot: 'weapon', star: 4, cost: 4, desc: '攻击+4；词条·锋利', fuseTo: 'w6_universe' },
    { id: 'w6_inferno', icon: '🔥', name: '炼狱弑神刀', slot: 'weapon', star: 6, cost: 8, desc: '攻击+7；词条·炼狱弑神' },
    { id: 'w6_blood_shadow', icon: '🩸', name: '血影刀', slot: 'weapon', star: 6, cost: 8, desc: '攻击+10；词条·血影双形态' },
    { id: 'w6_yamato', icon: '⚔️', name: '阎魔刀', slot: 'weapon', star: 6, cost: 8, desc: '；词条·阎魔刀·斩刺挑' },
    { id: 'w6_judgment', icon: '⚖️', name: '裁决', slot: 'weapon', star: 6, cost: 8, desc: '攻击+16；词条·裁决' },
    { id: 'w6_ancient_codex', icon: '📜', name: '远古法典', slot: 'weapon', star: 6, cost: 8, desc: '攻击+15；词条·远古法典' },
    { id: 'w6_fortress_bow', icon: '🏹', name: '守城重弓', slot: 'weapon', star: 6, cost: 8, desc: '攻击+15；词条·守城重弓' },
    { id: 'w6_emerald_orb', icon: '💚', name: '绿宝石法球', slot: 'weapon', star: 6, cost: 8, desc: '攻击+8；词条·绿宝石法球' },
    { id: 'w6_revival_staff', icon: '🌿', name: '复苏之杖', slot: 'weapon', star: 6, cost: 8, desc: '攻击+3；词条·复苏之杖' },
    { id: 'w7_nameless_quill', icon: '🪶', name: '无名之羽', slot: 'weapon', star: 6, cost: 8, desc: '攻击+14；词条·无名之羽' },
    { id: 'w8_crown_shard', icon: '👑', name: '碎冠之刃', slot: 'weapon', star: 6, cost: 8, desc: '攻击+17；词条·碎冠之刃' },
    { id: 'w9_lab_core', icon: '🧬', name: '无名核心', slot: 'weapon', star: 6, cost: 8, desc: '攻击+19；词条·无名核心' },
    { id: 'w12_silver_edge', icon: '⚔️', name: '白银之刃', slot: 'weapon', star: 6, cost: 8, desc: '攻击+20；词条·白银之刃' },
    { id: 'w13_grinn_edge', icon: '⚓', name: '破舰·格灵之刃', slot: 'weapon', star: 6, cost: 8, desc: '攻击+24；词条·破舰' },
    { id: 'w14_grinn_core', icon: '👑', name: '岛核·格灵之心', slot: 'weapon', star: 6, cost: 8, desc: '攻击+30；词条·岛核共鸣' },
    { id: 'w6_butcher', icon: '🔪', name: '屠刀', slot: 'weapon', star: 6, cost: 8, desc: '攻击+12；词条·血崩' },
    { id: 'w6_starlight', icon: '🌟', name: '星辉剑', slot: 'weapon', star: 6, cost: 8, desc: '攻击+7；词条·夜幕' },
    { id: 'w6_red_axe', icon: '🪓', name: '红斧', slot: 'weapon', star: 6, cost: 8, desc: '攻击+8、移动+1；词条·裂甲' },
    { id: 'w6_emerald_trident', icon: '🔱', name: '电磁三叉戟', slot: 'weapon', star: 6, cost: 8, desc: '攻击+12；词条·雷噬回锋' },
    { id: 'w6_obsidian_shield', icon: '🛡️', name: '曜黑盾', slot: 'weapon', star: 6, cost: 8, desc: '攻击+2、护甲+3；词条·汲血为盾' },
    { id: 'w6_snake_blade', icon: '🐍', name: '蛇刃', slot: 'weapon', star: 6, cost: 8, desc: '攻击+14；词条·撕咬' },
    { id: 'w15_blood_rage', icon: '🩸', name: '血怒', slot: 'weapon', star: 6, cost: 8, desc: '攻击+10；词条·血怒' },
    { id: 'g_leather', icon: '🥾', name: '皮革护甲', slot: 'helmet', star: 3, cost: 2, desc: '护甲+1、生命+5', fuseTo: 'g_nether' },
    { id: 'g_night_veil', icon: '🌑', name: '夜铠', slot: 'armor', star: 6, cost: 8, desc: '护甲+5、生命+10；词条·夜影闪袭' },
    { id: 'g_thunder_flame', icon: '⚡', name: '雷炎', slot: 'bracer', star: 6, cost: 8, desc: '护甲+4、生命+15；词条·雷炎附体' },
    { id: 'g_nightwatch', icon: '🌃', name: '守夜人斗篷', slot: 'boots', star: 6, cost: 8, desc: '护甲+2、生命+5；词条·守夜复生' },
    { id: 'g_lava', icon: '🌋', name: '崅炎重铠', slot: 'charm', star: 6, cost: 8, desc: '护甲+8、生命+20；词条·熔岩灼界' },
    { id: 'g_moth_guard', icon: '🦋', name: '墨蝶守护', slot: 'charm', star: 6, cost: 8, desc: '护甲+17、生命+20；词条·墨蝶守护' }

  ];
  var BRAWL_SLOT_NAMES_CLIENT = { weapon:'武器', helmet:'头盔', armor:'护甲', bracer:'护腕', boots:'战靴', charm:'饰品' };
  // v34.14 无极限：查询已装配的武器位/装备位（所有非武器槽共享唯一装备位）
  function brawlCurrentGearSlotClient(me, isWeapon) {
    if (!me || !me.brawlGear) return null;
    var keys = Object.keys(me.brawlGear);
    for (var i = 0; i < keys.length; i++) {
      if (!me.brawlGear[keys[i]]) continue;
      if ((keys[i] === 'weapon') === !!isWeapon) return keys[i];
    }
    return null;
  }
  // v32.20：蓄力叠层上限（与 local-server.js CHARGE_MAX_LEVEL 保持一致）
  var CHARGE_MAX_LEVEL_CLIENT = 4;

  function updateShopButton() {
    const btn = $('btn-shop');
    if (!btn || !State.game) return;
    const isEvolution = State.game.mode === 'evolution';
    const isBrawl = State.game.mode === 'brawl';
    const _disp = (isEvolution || isBrawl) ? '' : 'none';
    if (btn.style.display !== _disp) btn.style.display = _disp;
    if (!isEvolution && !isBrawl) return;
    const me = State.game.players.find(p => p.id === State.game.myId);
    const gold = me ? (me.gold || 0) : 0;
    setNodeText($('shop-gold-label'), '商店 🪙' + gold);
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    const _dis = !isMyTurn || !(me && me.alive);
    if (btn.disabled !== _dis) btn.disabled = _dis;
  }

  window.openEvolutionShop = function() {
    AudioSystem.play('click');
    if (!State.game || (State.game.mode !== 'evolution' && State.game.mode !== 'brawl')) return;
    const me = State.game.players.find(p => p.id === State.game.myId);
    if (!me || !me.alive) return;
    if (State.game.currentPlayerId !== State.game.myId) {
      showToast('不是你的回合，无法购物', 'error');
      return;
    }
    renderEvolutionShopModal();
  };

  function renderEvolutionShopModal() {
    const me = State.game.players.find(p => p.id === State.game.myId);
    if (!me) return;
    const gold = me.gold || 0;
    const level = me.evolLevel || 0;
    const maxed = level >= EVOLUTION_MAX_LEVEL_CLIENT;
    const bought = me.evolutionBought || []; // v32.19：已购装备（once 类限购一次）
    const isBrawl = State.game.mode === 'brawl';
    const shopItems = isBrawl ? BRAWL_GEAR_SHOP_CLIENT : EVOLUTION_SHOP_ITEMS_CLIENT;
    const gearOwned = me.brawlGear || {};

    let old = $('evolution-shop-modal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'evolution-shop-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.72);z-index:3000;display:flex;align-items:center;justify-content:center;padding:16px;';
    modal.addEventListener('click', function(e) { if (e.target === modal) modal.remove(); });

    // v34.14 无极限大改：等级/经验/武器等级/护盾状态
    const bLevel = me.brawlLevel || 1;
    const bExp = me.brawlExp || 0;
    const bExpNext = 15 + bLevel * 4;
    const bWeaponLv = me.brawlWeaponLevel || bLevel;
    const bMaxShield = me.brawlMaxShield || 0;
    var html = '<div style="background:linear-gradient(180deg,#2c2416 0%,#1a150c 100%);border:3px solid #8a6d2f;border-radius:12px;max-width:560px;width:100%;max-height:86vh;overflow-y:auto;padding:14px;color:#f0e6c8;">';
    html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">';
    html += '<div style="font-size:17px;font-weight:bold;">🛒 ' + (isBrawl ? '无极限乱斗·古城商店（1武器+1装备）' : '终极进化商店') + '</div>';
    html += '<button id="evo-shop-close" style="background:#5a4620;color:#f0e6c8;border:1px solid #8a6d2f;border-radius:6px;padding:4px 10px;font-size:14px;">✕</button>';
    html += '</div>';
    if (isBrawl) {
      html += '<div style="background:rgba(0,0,0,0.3);border-radius:8px;padding:8px 10px;margin-bottom:10px;font-size:13px;line-height:1.6;">🪙 金锭：<b style="color:#ffd700;">' + gold + '</b> ｜ ⭐ 等级：<b style="color:#7fe08a;">' + bLevel + '/90</b>（经验 ' + bExp + '/' + bExpNext + '）<br>⚔️ 武器等级：<b style="color:#ffd700;">Lv.' + bWeaponLv + '</b> ｜ 🛡️ 护盾上限：<b style="color:#8fd6ff;">' + (me.shield || 0) + '/' + bMaxShield + '</b></div>';
    } else {
      html += '<div style="background:rgba(0,0,0,0.3);border-radius:8px;padding:8px 10px;margin-bottom:10px;font-size:14px;">🪙 金锭：<b style="color:#ffd700;">' + gold + '</b> ｜ 📈 等级：<b style="color:#7fe08a;">' + level + '/' + EVOLUTION_MAX_LEVEL_CLIENT + '</b></div>';
    }

    html += '<div style="font-size:13px;color:#c8b880;margin-bottom:6px;">— ' + (isBrawl ? '武器（限1件）＋ 装备（限1件，卖出后可换）' : '装备与道具') + ' —</div>';
    // v33.81 紧凑网格：4列，一屏可放下8件以上；卡片字号缩小
    html += '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;">';
    var _brawlWeaponTaken = isBrawl && brawlCurrentGearSlotClient(me, true);
    var _brawlArmorTaken = isBrawl && brawlCurrentGearSlotClient(me, false);
    shopItems.forEach(function(item) {
      // v33.81 修复「合成后同槽位其他武器误显示已拥有」：只有真正装配的那一件才算 owned
      const equippedId = isBrawl ? gearOwned[item.slot] : null;
      const owned = isBrawl ? (equippedId === item.id) : (item.once && bought.indexOf(item.id) !== -1);
      // v34.14：武器槽共用唯一武器位；所有非武器槽共用唯一装备位
      const slotBusy = isBrawl && !owned && (item.slot === 'weapon' ? !!_brawlWeaponTaken : !!_brawlArmorTaken);
      const afford = !owned && !slotBusy && gold >= item.cost;
      const starTag = isBrawl && item.star ? '<span style="font-size:9px;color:#ffd700;">' + '★'.repeat(item.star) + '</span>' : '';
      const statusTag = owned ? '<span style="font-size:9px;color:#7fe08a;">已装配</span>' : (slotBusy ? '<span style="font-size:9px;color:#c8a060;">位占用</span>' : '');
      html += '<div class="evo-shop-item" data-item="' + item.id + '" style="cursor:' + (afford ? 'pointer' : 'not-allowed') + ';opacity:' + (afford ? 1 : (owned ? 0.7 : 0.45)) + ';background:rgba(255,255,255,0.06);border:1px solid ' + (afford ? '#8a6d2f' : (owned ? '#3a7a3f' : '#555')) + ';border-radius:6px;padding:6px 4px;">';
      html += '<div style="font-size:12px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="' + item.name + '">' + item.icon + ' ' + item.name + '</div>';
      html += '<div>' + starTag + statusTag + '</div>';
      html += '<div style="font-size:10px;color:#c8b880;margin:2px 0;height:26px;overflow:hidden;">' + item.desc + '</div>';
      html += '<div style="font-size:11px;color:#ffd700;">' + (owned ? '✅ 已拥有' : (slotBusy ? '🔒 ' + (item.slot === 'weapon' ? '武器位占用' : '装备位占用') : '🪙 ' + item.cost)) + '</div>';
      html += '</div>';
    });
    html += '</div>';

    // v34.14 无极限乱斗：已装配装备管理（仅武器+装备各1件，卖出腾栏 / 低星合成6★）
    if (isBrawl) {
      var equippedSlots = Object.keys(gearOwned).filter(function(s) { return !!gearOwned[s]; });
      html += '<div style="font-size:13px;color:#c8b880;margin:12px 0 6px;">— 已装配：武器 1 件 ＋ 装备 1 件 · 卖出/合成 —</div>';
      if (!equippedSlots.length) {
        html += '<div style="font-size:12px;color:#8a7a50;padding:6px;">（尚未装配任何装备，购买后可在此卖出或合成）</div>';
      } else {
        html += '<div style="display:flex;flex-direction:column;gap:6px;">';
        equippedSlots.forEach(function(slot) {
          const item = BRAWL_GEAR_SHOP_CLIENT.find(function(i) { return i.id === gearOwned[slot]; });
          if (!item) return;
          const refund = Math.max(1, Math.floor(item.cost / 2));
          const fuseTarget = item.fuseTo && BRAWL_GEAR_SHOP_CLIENT.find(function(i) { return i.id === item.fuseTo; });
          const fuseCost = BRAWL_FUSE_COST_CLIENT[item.star] || 3;
          html += '<div style="background:rgba(255,255,255,0.05);border:1px solid #6b5a2a;border-radius:8px;padding:7px 8px;">';
          html += '<div style="font-size:13px;font-weight:bold;">' + item.icon + ' ' + item.name + ' <span style="font-size:10px;color:#ffd700;">' + (item.star ? '★'.repeat(item.star) : '') + '</span> <span style="font-size:10px;color:#9a8a60;">[' + (BRAWL_SLOT_NAMES_CLIENT[slot] || slot) + ']</span></div>';
          html += '<div style="display:flex;gap:6px;margin-top:5px;">';
          html += '<button class="evo-gear-sell" data-slot="' + slot + '" style="flex:1;background:#7a3a2a;color:#fff;border:1px solid #a0503a;border-radius:6px;padding:5px;font-size:12px;">💰 卖出 +' + refund + '🪙</button>';
          if (fuseTarget) {
            const canFuse = gold >= fuseCost;
            html += '<button class="evo-gear-fuse" data-slot="' + slot + '" style="flex:1;background:' + (canFuse ? '#4a6a8a' : '#444') + ';color:#fff;border:1px solid ' + (canFuse ? '#6080a0' : '#555') + ';border-radius:6px;padding:5px;font-size:12px;">⚗️ 合成6★ ' + fuseTarget.icon + ' ' + fuseCost + '🪙</button>';
          } else {
            html += '<span style="flex:1;text-align:center;font-size:11px;color:#c8b880;line-height:26px;">已达6★</span>';
          }
          html += '</div></div>';
        });
        html += '</div>';
      }
    }

    if (isBrawl) {
      html += '<div style="font-size:13px;color:#c8b880;margin:12px 0 6px;">— 经验升级（最高90级，击杀野怪自动升级）—</div>';
      html += '<div style="background:rgba(127,224,138,0.08);border:1px solid #4a7a4f;border-radius:8px;padding:8px 10px;font-size:12px;line-height:1.6;">升级花费与 PVE 一致（2~20级 1 / 21~40级 3 / 41~60级 7 / 61~80级 10 / 81~90级 50 经验）<br>普通野怪 +10~30 经验 ｜ 精英野怪 +100~160 经验 ｜ 地图中央巨龙 +500~700 经验<br>每升 10 级：基础生命 +70%、基础护盾 +30%；武器等级随经验同步提升（每级武器攻击 +5%）。</div>';
    } else {
      html += '<div style="font-size:13px;color:#c8b880;margin:12px 0 6px;">— 升级（' + EVOLUTION_UPGRADE_COST_CLIENT + '金锭/次' + (maxed ? '，已满级' : '') + '）—</div>';
      html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">';
      EVOLUTION_UPGRADES_CLIENT.forEach(function(up) {
        const afford = !maxed && gold >= EVOLUTION_UPGRADE_COST_CLIENT;
        html += '<div class="evo-shop-item" data-upgrade="' + up.id + '" style="cursor:' + (afford ? 'pointer' : 'not-allowed') + ';opacity:' + (afford ? 1 : 0.5) + ';background:rgba(127,224,138,0.08);border:1px solid ' + (afford ? '#4a7a4f' : '#555') + ';border-radius:8px;padding:8px;">';
        html += '<div style="font-size:14px;font-weight:bold;">' + up.icon + ' ' + up.name + '</div>';
        html += '<div style="font-size:12px;color:#ffd700;">🪙 ' + EVOLUTION_UPGRADE_COST_CLIENT + '</div>';
        html += '</div>';
      });
      html += '</div>';
    }
    html += '<div style="font-size:11px;color:#8a7a50;margin-top:10px;">※ ' + (isBrawl
      ? '购物是免费行动；每回合+1金锭、击杀+3、占领祭坛再+1；每人3条命。只能装备 1 把武器 + 1 件装备，卖出返还一半金锭并腾出栏位；3/4/5★装备可花5/4/3金锭合成6★。野怪不会主动攻击，只有受到攻击才会还击！'
      : '购物是免费行动，不消耗移动/普攻/出牌次数；本模式每人有2次复活机会。') + '</div>';
    html += '</div>';
    modal.innerHTML = html;
    document.body.appendChild(modal);

    var closeBtn = $('evo-shop-close');
    if (closeBtn) closeBtn.onclick = function() { modal.remove(); };
    modal.querySelectorAll('.evo-shop-item').forEach(function(el) {
      el.onclick = function() {
        if (el.dataset.item) {
          const item = shopItems.find(function(i) { return i.id === el.dataset.item; });
          if (item && isBrawl) {
            if ((me.brawlGear || {})[item.slot]) { showToast('该装备位已装配，不能重复购买', 'error'); return; }
            var _busySlot = brawlCurrentGearSlotClient(me, item.slot === 'weapon');
            if (_busySlot) { showToast(item.slot === 'weapon' ? '只能装备1把武器，请先卖出' : '只能装备1件装备，请先卖出', 'error'); return; }
          }
          if (item && !isBrawl && item.once && (me.evolutionBought || []).indexOf(item.id) !== -1) { showToast('该装备每局只能购买一次', 'error'); return; }
          if (item && gold < item.cost) { showToast('金锭不足', 'error'); return; }
          send('game_action', { action: 'shop_buy', itemId: el.dataset.item });
        } else if (el.dataset.upgrade) {
          if (maxed) { showToast('已达10级，无法继续升级', 'error'); return; }
          if (gold < EVOLUTION_UPGRADE_COST_CLIENT) { showToast('金锭不足', 'error'); return; }
          send('game_action', { action: 'shop_buy', itemType: 'upgrade', upgradeId: el.dataset.upgrade });
        }
        // 800ms后按最新状态重开商店（刷新金锭/等级）
        setTimeout(function() {
          if (document.getElementById('evolution-shop-modal')) renderEvolutionShopModal();
        }, 800);
      };
    });
    // v33.80 卖出/合成按钮：单独绑定，避免父级点击冒泡干扰
    modal.querySelectorAll('.evo-gear-sell').forEach(function(btn) {
      btn.onclick = function(e) {
        e.stopPropagation();
        send('game_action', { action: 'shop_buy', shopAction: 'sell', slot: btn.dataset.slot });
        setTimeout(function() { if (document.getElementById('evolution-shop-modal')) renderEvolutionShopModal(); }, 800);
      };
    });
    modal.querySelectorAll('.evo-gear-fuse').forEach(function(btn) {
      btn.onclick = function(e) {
        e.stopPropagation();
        const ownedItem = BRAWL_GEAR_SHOP_CLIENT.find(function(i) { return i.id === (me.brawlGear || {})[btn.dataset.slot]; });
        const fc = ownedItem ? (BRAWL_FUSE_COST_CLIENT[ownedItem.star] || 3) : 0;
        if (gold < fc) { showToast('金锭不足，无法合成', 'error'); return; }
        send('game_action', { action: 'shop_buy', shopAction: 'fuse', slot: btn.dataset.slot });
        setTimeout(function() { if (document.getElementById('evolution-shop-modal')) renderEvolutionShopModal(); }, 800);
      };
    });
  }

  // ============ 技能系统 ============
  // ============ v30.3 长按技能查看详情（v32.68 起详情统一显示在右侧卡牌信息面板） ============
  var _skillPop = null;
  function hideSkillDetailPop() {
    if (_skillPop) {
      _skillPop.remove();
      _skillPop = null;
    }
    if (typeof window.hideCardInfoDock === 'function') window.hideCardInfoDock();
  }

  // v32.68 卡牌/技能效果统一显示在界面右侧「卡牌信息」面板（不再浮动遮挡）
  var _dockTimer = null;
  var DOCK_DEFAULT_HTML = '<div class="cib-empty">长按技能 / 右键卡牌<br>在右侧查看效果</div>';
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function showCardInfoDock(html, autoHideMs) {
    var dock = $('card-info-dock');
    // v32.74 玩家主动查看卡牌/技能详情时，4 秒内不让战斗效果日志覆盖
    _fxDockHold = Date.now() + 4000;
    if (!dock) return;
    var body = dock.querySelector('.card-info-body');
    if (!body) {
      body = document.createElement('div');
      body.className = 'card-info-body';
      dock.appendChild(body);
    }
    body.innerHTML = html +
      '<button class="card-info-close" onclick="hideCardInfoDock()">✕ 关闭</button>';
    if (_dockTimer) { clearTimeout(_dockTimer); _dockTimer = null; }
    if (autoHideMs) _dockTimer = setTimeout(hideCardInfoDock, autoHideMs);
  }
  window.hideCardInfoDock = function () {
    var dock = $('card-info-dock');
    if (dock) {
      var body = dock.querySelector('.card-info-body');
      if (body) body.innerHTML = DOCK_DEFAULT_HTML;
    }
    if (_dockTimer) { clearTimeout(_dockTimer); _dockTimer = null; }
  };
  window.showCardInfoDock = showCardInfoDock;

  function showSkillDetailPop(info) {
    showCardInfoDock(
      '<div class="cib-header">' +
      '<span class="cib-icon">' + (info.icon || '⚡') + '</span>' +
      '<span class="cib-name">' + esc(info.name || '') + '</span>' +
      '<span class="cib-type">' + esc(info.type || '技能') + '</span>' +
      '</div>' +
      '<div class="cib-cd">⏳ 冷却：' + (info.cd || 0) + '回合' + (info.cdNote || '') + '</div>' +
      '<div class="cib-desc">' + esc(info.desc || '') + '</div>',
      9000
    );
  }

  function attachSkillLongPress(btn, infoGetter, onLongPress) {
    var lpTimer = null;
    var lpFired = false;

    function startLP() {
      if (lpFired || _skillPop) return;
      lpTimer = setTimeout(function() {
        lpFired = true;
        try { if (navigator.vibrate) navigator.vibrate(30); } catch (e) {}
        if (typeof onLongPress === 'function') onLongPress();
        else showSkillDetailPop(infoGetter());
      }, 600);
    }
    function cancelLP() {
      if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; }
    }

    // 触屏
    btn.addEventListener('touchstart', function() { startLP(); }, { passive: true });
    btn.addEventListener('touchend', function() {
      cancelLP();
      // 长按触发后延迟重置，拦截随后派发的 click
      setTimeout(function() { lpFired = false; }, 350);
    });
    btn.addEventListener('touchmove', cancelLP, { passive: true });
    btn.addEventListener('touchcancel', cancelLP);
    // 鼠标
    btn.addEventListener('mousedown', startLP);
    btn.addEventListener('mouseup', function() {
      cancelLP();
      // 与touchend一致：延迟重置，保证长按后的click被拦截
      setTimeout(function() { lpFired = false; }, 350);
    });
    btn.addEventListener('mouseleave', function() { cancelLP(); lpFired = false; });
    // 阻止长按弹出系统菜单，保证600ms定时器能触发
    btn.addEventListener('contextmenu', function(e) { e.preventDefault(); });
    // 长按已触发时拦截点击释放技能
    btn.addEventListener('click', function(e) {
      if (lpFired) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    }, true);
  }

  function renderSkillBar() {
    const bar = $('skills-bar');

    // v32.13：操控分身时，技能栏切换为"分身技能"（合体/换位/控制|斩杀/位移/换回/退出）
    if (cloneControlId) {
      var usClone = $('ult-slot');
      if (usClone) { usClone.style.display = 'none'; usClone.innerHTML = ''; }
      renderCloneSkillBar(bar); return;
    }

    bar.classList.remove('clone-mode');
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    
    var ultSlotHide = $('ult-slot');
    if (!myPlayer || !myPlayer.alive) {
      bar.style.display = 'none';
      bar.innerHTML = ''; bar.dataset.skillSig = ''; // v32.14：隐藏时清空，避免残留旧的技能按钮
      if (ultSlotHide) { ultSlotHide.style.display = 'none'; ultSlotHide.innerHTML = ''; }
      return;
    }
    
    const abilities = myPlayer.characterAbilities || [];
    const ultimate = myPlayer.characterUltimate;
    // v32.95 阎魔刀：固定 8 技能组，快捷键 1/2/3/R/T/Y/U/I，每回合各限 1 次
    const isYamatoBar = abilities.some(a => a.id === 'yamato_slash');

    if (abilities.length === 0 && !ultimate) {
      bar.style.display = 'none';
      bar.innerHTML = ''; bar.dataset.skillSig = ''; // v32.14
      if (ultSlotHide) { ultSlotHide.style.display = 'none'; ultSlotHide.innerHTML = ''; }
      return;
    }
    // v32.95 阎魔刀无大招：右侧栏改为显示醒目「技力层数」徽章（不影响技能栏扇形布局）
    if (ultSlotHide && !ultimate) {
      if (isYamatoBar) {
        ultSlotHide.style.display = '';
        ultSlotHide.innerHTML = '<div class="yamato-tp-badge" title="技力：斩/挑/刺各回复1，次元斩回复4，满技力可强化次元斩·极">' +
          '<span class="yamato-tp-icon">🔷</span>' +
          '<span class="yamato-tp-num">' + (myPlayer.techniquePower || 0) + '</span>' +
          '<span class="yamato-tp-sep">/</span>' +
          '<span class="yamato-tp-max">' + (myPlayer.tpMax || 8) + '</span>' +
          '<span class="yamato-tp-label">技力</span></div>';
      } else {
        ultSlotHide.style.display = 'none'; ultSlotHide.innerHTML = '';
      }
    }

    bar.style.display = 'flex';
    bar.innerHTML = '';
    // v33.02 角色专属风格：给技能栏注入当前角色主题变量 + 风格族 class
    var _ct = charTheme(myPlayer.characterId);
    bar.classList.remove('char-themed');
    bar.classList.toggle('chara-ui', myPlayer.characterId === 'chara'); // v33.26 视频同款圆形技能UI
    bar.dataset.char = myPlayer.characterId || '';
    bar.dataset.charFamily = _ct.family;
    bar.classList.add('char-themed');
    bar.style.setProperty('--char-main', _ct.main);
    bar.style.setProperty('--char-glow', _ct.glow);
    bar.style.setProperty('--char-rgb', _ct.rgb);
    bar.dataset.skillSig = (myPlayer.characterAbilities || []).map(a => a.id).join(',') + '|' + (myPlayer.characterUltimate ? myPlayer.characterUltimate.id : '-');

    // v32.96：阎魔刀技能按解锁情况动态下发，角标必须按技能 id 固定映射（不能按数组索引，否则解锁顺序会错位）
    const yamatoKeyById = {
      yamato_slash: '1', yamato_lift: '2', yamato_thrust: '3',
      void_blade: 'R', samidare: 'T', phantom_blade: 'Y',
      dimensional_slash: 'U', dimensional_slash_max: 'I'
    };
    const yamatoUsed = myPlayer.yamatoUsedThisTurn || {};

    // 渲染普通技能
    abilities.forEach((ability, _skillIdx) => {
      const cd = (myPlayer.skillCooldowns && myPlayer.skillCooldowns[ability.id]) || 0;
      const usedThisTurn = isYamatoBar && !!yamatoUsed[ability.id];
      // v32.84 李蝶二号分身：小技能改为标准CD制（被动改为每次普攻随机减CD），不再显示充能次数
      const btn = document.createElement('button');
      btn.className = 'skill-btn' + (cd > 0 || usedThisTurn ? ' on-cooldown' : '');
      btn.dataset.skillId = ability.id; // v32.47 键位设置：稳定按键标识
      // v32.96 阎魔刀角标按技能 id 固定映射（斩1/挑2/刺3/R虚无/T五月/Y幻影/U次元/I次元极）
      const keyCap = isYamatoBar
        ? (yamatoKeyById[ability.id] ? `<span class="key-cap">${yamatoKeyById[ability.id]}</span>` : '')
        : (_skillIdx < 3 ? `<span class="key-cap">${_skillIdx + 1}</span>` : '');
      const l2CdHtml = usedThisTurn
        ? '<span class="skill-cd">已用</span>'
        : (cd > 0 ? `<span class="skill-cd">CD${cd}</span>` : '<span class="skill-cd ready">✓</span>');
      // v32.84：李蝶二号分身·剑气附魔激活时，技能按钮加紫色描边提示
      if (myPlayer.characterId === 'lidie2' && myPlayer.lidie2BladeAura) btn.classList.add('l2-aura');
      // v33.19 Sans MISS 可用时蓝光高亮：未锁定（可闪避）时常驻柔和蓝光脉冲，锁定中则不高亮
      if (ability.id === 'sans_miss' && !myPlayer.sansMissLocked) btn.classList.add('sans-miss-ready');
      // v33.28 Chara：双段由输入方式决定——按钮固定标注「点①长②」，不再随回合翻转段数
      var shownName = ability.name;
      var isCharaDual = myPlayer.characterId === 'chara' &&
        (ability.id === 'chara_true_blade' || ability.id === 'chara_spin_blade');
      if (isCharaDual) shownName += '·点①长②';
      btn.innerHTML = `
        ${keyCap}
        <span class="char-sigil-wrap">${characterSigil(myPlayer.characterId)}</span>
        <span class="skill-icon skill-glyph" data-glyph-icon="${ability.icon || '⚡'}" data-glyph-id="${ability.id}">${skillGlyph(ability.icon, ability.id)}</span>
        <span class="skill-name">${shownName}</span>
        ${l2CdHtml}
      `;
      btn.title = isCharaDual
        ? `${shownName}\n点按=一段 / 长按=二段\nCD: 一段1回合 / 二段2回合\n${ability.description}`
        : `${shownName}\nCD: ${ability.cd}回合\n${ability.description}`;
      // v33.28 Chara 双段：点按释放一段；长按释放二段（不再靠回合内点击次数切换）
      btn.onclick = () => useSkill(ability.id, isCharaDual ? 1 : undefined);
      // v30.3：长按600ms查看技能详情；v32.8 幻术分身长按改为选择复制目标
      // v33.28：Chara 真刀/旋刀长按改为释放二段
      attachSkillLongPress(btn, function() {
        const curCd = (myPlayer.skillCooldowns && myPlayer.skillCooldowns[ability.id]) || 0;
        return {
          icon: ability.icon, name: ability.name, type: '技能',
          cd: ability.cd || 0,
          cdNote: curCd > 0 ? '（当前剩余' + curCd + '回合）' : '',
          desc: ability.description || ''
        };
      }, isCharaDual ? (function() { vibrateDevice(18); useSkill(ability.id, 2); }) : (ability.id === 'illusion_clone' ? showCloneCopyModal : null));
      bar.appendChild(btn);
    });
    
    // 渲染大招
    if (ultimate) {
      const cd = (myPlayer.skillCooldowns && myPlayer.skillCooldowns[ultimate.id]) || 0;
      // 实体303：大招名称随形态切换（镰刀=虚化 / 太刀=实体）
      var ultName = ultimate.name;
      var ultIcon = ultimate.icon || '💥';
      if (myPlayer.characterId === 'entity303') {
        if (myPlayer.formState === 'tachi') { ultName = '实体'; ultIcon = '⬛'; }
        else { ultName = '虚化'; ultIcon = '🔄'; }
      }
      const btn = document.createElement('button');
      btn.className = 'skill-btn ultimate' + (cd > 0 ? ' on-cooldown' : '');
      btn.dataset.skillId = ultimate.id; // v32.47 键位设置：稳定按键标识
      // v32.84 李蝶二号分身：存在可斩杀目标（存活敌方且血量<10%）且大招可用时，高亮大招按钮
      if (myPlayer.characterId === 'lidie2' && ultimate.id === 'shadow_twin' && cd <= 0) {
        const hasExecTarget = (State.game.players || []).some(q =>
          q.alive && q.id !== myPlayer.id &&
          (!feSameTeam(myPlayer, q)) &&
          q.maxHp > 0 && q.hp / q.maxHp < 0.10);
        if (hasExecTarget) btn.classList.add('l2-exec-ready');
      }
      // v32.20：刹·大招【觉醒】按钮直接显示怒气值数量
      const isAwakenBtn = ultimate.id === 'awaken';
      const awakenRageVal = myPlayer.rage || 0;
      const ultCdHtml = isAwakenBtn
        ? `<span class="skill-cd ready">💜${awakenRageVal}</span>`
        : (cd > 0 ? `<span class="skill-cd">CD${cd}</span>` : '<span class="skill-cd ready">R</span>');
      btn.innerHTML = `
        <span class="key-cap key-cap-r">R</span>
        <span class="char-sigil-wrap">${characterSigil(myPlayer.characterId)}</span>
        <span class="skill-icon skill-glyph" data-glyph-icon="${ultIcon}" data-glyph-id="${ultimate.id}">${skillGlyph(ultIcon, ultimate.id)}</span>
        <span class="skill-name">${ultName}</span>
        ${ultCdHtml}
      `;
      btn.title = isAwakenBtn
        ? `【大招】觉醒（被动·冷却1回合）\n被击败时自动触发·不会立即死亡\n当前怒气：${awakenRageVal} 层（每层+5血/+1攻，每次觉醒永久+10血量上限）\n${ultimate.description}`
        : `【大招】${ultName}\nCD: ${ultimate.cd}回合\n${ultimate.description}`;
      btn.onclick = () => useSkill(ultimate.id);
      // v30.3：长按600ms查看大招详情
      attachSkillLongPress(btn, function() {
        const curCd = (myPlayer.skillCooldowns && myPlayer.skillCooldowns[ultimate.id]) || 0;
        const dynName = (myPlayer.characterId === 'entity303')
          ? ((myPlayer.formState === 'tachi') ? '实体' : '虚化')
          : ultName;
        return {
          icon: ultIcon, name: dynName, type: '大招',
          cd: ultimate.cd || 0,
          cdNote: curCd > 0 ? '（当前剩余' + curCd + '回合）' : '',
          desc: ultimate.description || ''
        };
      });
      // v32.44：大招按钮渲染到右侧独立栏（ult-slot）
      var ultSlot = $('ult-slot');
      if (ultSlot) {
        ultSlot.style.display = '';
        ultSlot.innerHTML = '';
        // v33.02 大招槽同步角色主题
        ultSlot.classList.toggle('chara-ui', myPlayer.characterId === 'chara');
        ultSlot.classList.add('char-themed');
        ultSlot.dataset.char = myPlayer.characterId || '';
        ultSlot.dataset.charFamily = _ct.family;
        ultSlot.style.setProperty('--char-main', _ct.main);
        ultSlot.style.setProperty('--char-glow', _ct.glow);
        ultSlot.style.setProperty('--char-rgb', _ct.rgb);
        ultSlot.appendChild(btn);
      } else {
        bar.appendChild(btn);
      }
    }
    // v32.47 键位设置：技能栏重建后恢复自定义布局
    if (window.Keybinds) { try { Keybinds.applyAll(); } catch (e) {} }
    // v32.89 大招按钮显隐变化后重新对齐底栏高度
    syncUltSlotSafeArea();
  }

  // v1.0.4 性能：技能按钮子节点引用缓存（此前每帧每按钮 2~4 次 querySelector，技能栏重建后自动失效重取）
  var _yamatoTpEl = null;
  function _skillBtnRefs(btn) {
    var r = btn._srefs;
    if (!r || !r.nameEl || r.nameEl.parentNode !== btn) {
      r = btn._srefs = {
        nameEl: btn.querySelector('.skill-name'),
        cd: btn.querySelector('.skill-cd'),
        icon: btn.querySelector('.skill-icon')
      };
    }
    return r;
  }
  function updateSkillBar() {
    const bar = $('skills-bar');

    // v32.13：分身操控模式下，分身技能 CD/形态变化时重建分身技能栏
    if (cloneControlId) {
      const clone = State.game.summons && State.game.summons.find(s => s.id === cloneControlId && s.hp > 0);
      if (!clone) { bar.style.display = 'none'; return; }
      if (!clone.skillCds) clone.skillCds = { merge_back: 0, swap_pos: 0, clone_stun: 0, clone_blink: 0 };
      const sig = 'CLONE|' + [clone.skillCds.merge_back || 0, clone.skillCds.swap_pos || 0, clone.skillCds.clone_stun || 0, clone.skillCds.clone_blink || 0, clone.stunPhase || 1, clone.copyOf ? 1 : 0].join(',');
      if (bar.dataset.skillSig !== sig) renderCloneSkillBar(bar);
      return;
    }

    if (bar.style.display === 'none') return;

    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    if (!myPlayer) return;

    // v31：技能组变化检测（作弊变身/BOSS阶段切换）——与上次渲染的技能签名不一致时整栏重建
    const abilitiesNow = myPlayer.characterAbilities || [];
    const ultimateNow = myPlayer.characterUltimate;
    const skillSig = abilitiesNow.map(a => a.id).join(',') + '|' + (ultimateNow ? ultimateNow.id : '-');
    if (bar.dataset.skillSig !== undefined && bar.dataset.skillSig !== skillSig && (abilitiesNow.length > 0 || ultimateNow)) {
      renderSkillBar();
      return;
    }
    bar.dataset.skillSig = skillSig;

    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    
    // 更新每个按钮的CD状态
    const buttons = bar.querySelectorAll('.skill-btn');
    const _abilitiesNow = myPlayer.characterAbilities || [];
    const _ultimateNow = myPlayer.characterUltimate;
    buttons.forEach(btn => {
      const _sr = _skillBtnRefs(btn);
      const skillName = _sr.nameEl ? _sr.nameEl.textContent : '';
      const abilities = _abilitiesNow;
      const ultimate = _ultimateNow;

      let ability = abilities.find(a => a.name === skillName);
      // A营双形态：按钮显示「破防」或「猛击」都对应 form_strike
      if (!ability && (skillName === '破防' || skillName === '猛击')) {
        ability = abilities.find(a => a.id === 'form_strike');
      }
      // 实体303：大招按钮显示「虚化」或「实体」都对应 form_shift；技能名随形态变化
      if (!ability && (skillName === '虚化' || skillName === '实体')) {
        ability = ultimate;
      }
      if (!ability && ultimate && ultimate.name === skillName) ability = ultimate;
      if (!ability) return;

      // v33.19 Sans MISS 蓝光随锁定状态实时同步（2s 锁定结束后恢复蓝光提示）
      if (ability.id === 'sans_miss') {
        if (myPlayer.sansMissLocked) btn.classList.remove('sans-miss-ready');
        else btn.classList.add('sans-miss-ready');
      }

      // 实体303：大招按钮动态名称/图标
      if (myPlayer.characterId === 'entity303' && ability === ultimate) {
        const wantName = myPlayer.formState === 'tachi' ? '实体' : '虚化';
        const wantIcon = myPlayer.formState === 'tachi' ? '⬛' : '🔄';
        const nameSpan = _sr.nameEl;
        const iconSpan = _sr.icon;
        if (nameSpan && nameSpan.textContent !== wantName) nameSpan.textContent = wantName;
        if (iconSpan && iconSpan.dataset.glyphIcon !== wantIcon) {
          iconSpan.dataset.glyphIcon = wantIcon;
          iconSpan.innerHTML = skillGlyph(wantIcon, ability.id);
        }
      }

      // 双形态动态名称/图标实时切换
      if (ability.id === 'form_strike') {
        const isSmash = myPlayer.formState === 'smash';
        const wantName = isSmash ? '猛击' : '破防';
        const wantIcon = isSmash ? '💥' : '⚔️';
        const nameSpan = _sr.nameEl;
        const iconSpan = _sr.icon;
        if (nameSpan && nameSpan.textContent !== wantName) nameSpan.textContent = wantName;
        if (iconSpan && iconSpan.dataset.glyphIcon !== wantIcon) {
          iconSpan.dataset.glyphIcon = wantIcon;
          iconSpan.innerHTML = skillGlyph(wantIcon, ability.id);
        }
        btn.title = (isSmash
          ? '【猛击】对2格内角色造成7伤害并施加易伤（受伤+20%），命中后切回破防\nCD: ' + ability.cd + '回合'
          : '【破防】突刺到3格内地块，对沿途目标造成3真伤并施加易伤（受伤+20%），命中后切换为猛击\nCD: ' + ability.cd + '回合');
      }

      // v32.20：刹·大招【觉醒】按钮实时显示怒气数量（被动技能，任何时候可点击查看）
      if (ability.id === 'awaken') {
        const cdSpanA = _sr.cd;
        if (cdSpanA) { cdSpanA.className = 'skill-cd ready'; cdSpanA.textContent = '💜' + (myPlayer.rage || 0); }
        btn.classList.remove('on-cooldown');
        btn.classList.add('stance-active');
        btn.title = '【大招】觉醒（被动·冷却1回合）\n被击败时自动触发·不会立即死亡\n当前怒气：' + (myPlayer.rage || 0) + ' 层（每层+5血/+1攻，每次觉醒永久+10血量上限）';
        btn.disabled = false;
        return;
      }

      // v32.20：刹·连斩姿态进行中——按钮高亮并显示剩余回合
      if (ability.id === 'blade_dance') {
        const bdLeft = myPlayer.bladeDanceTurns || 0;
        const cdSpanB = _sr.cd;
        if (bdLeft > 0) {
          btn.classList.add('stance-active');
          btn.classList.remove('on-cooldown');
          if (cdSpanB) { cdSpanB.className = 'skill-cd ready'; cdSpanB.textContent = '⚔' + bdLeft + '回合'; }
          return; // 姿态进行中保持高亮，不再走常规CD逻辑
        } else {
          btn.classList.remove('stance-active');
        }
      }

      const cd = (myPlayer.skillCooldowns && myPlayer.skillCooldowns[ability.id]) || 0;
      const cdSpan = _sr.cd;
      // v32.95 阎魔刀：每回合各限 1 次，本回合已用则置灰显示「已用」
      const isYamatoSkill = YAMATO_SKILL_IDS_LOCAL.indexOf(ability.id) >= 0;
      const usedThisTurn = isYamatoSkill && !!((myPlayer.yamatoUsedThisTurn || {})[ability.id]);

      if (usedThisTurn) {
        btn.classList.add('on-cooldown');
        if (cdSpan) { cdSpan.className = 'skill-cd'; cdSpan.textContent = '已用'; }
      } else if (cd > 0) {
        btn.classList.add('on-cooldown');
        if (cdSpan) { cdSpan.className = 'skill-cd'; cdSpan.textContent = 'CD' + cd; }
      } else if (isMyTurn || ability.id === 'sans_miss') {
        // v33.22 MISS 为非回合可用的受击响应技：非自己回合也显示 ready（不受 isMyTurn 限制）
        btn.classList.remove('on-cooldown');
        var readyText = '✓';
        if (ability.id === 'blood_assault') {
          readyText = '✓⚡' + (myPlayer.bloodAssaultCharges || 0);
        }
        if (cdSpan) { cdSpan.className = 'skill-cd ready'; cdSpan.textContent = readyText; }
      } else {
        btn.classList.add('on-cooldown');
      }

      // v33.22 MISS 响应技：非自己回合也可点（保留 2s 锁定惩罚），其余技能仍受回合限制
      btn.disabled = (ability.id === 'sans_miss')
        ? (!!myPlayer.sansMissLocked || cd > 0)
        : (!isMyTurn || cd > 0 || usedThisTurn);
    });

    // v32.44：大招按钮已移至右侧独立栏（ult-slot），这里单独刷新其CD/怒气显示
    var ultUltimate = myPlayer.characterUltimate;
    if (ultUltimate) {
      var ultSlot2 = $('ult-slot');
      // v1.0.4 性能：大招按钮节点缓存（重建后 parentNode 不匹配自动重取）
      var uBtn = ultSlot2 ? ultSlot2._ultBtn : null;
      if (ultSlot2 && (!uBtn || uBtn.parentNode !== ultSlot2)) {
        uBtn = ultSlot2._ultBtn = ultSlot2.querySelector('.skill-btn');
      }
      if (uBtn) {
        var ucd = (myPlayer.skillCooldowns && myPlayer.skillCooldowns[ultUltimate.id]) || 0;
        var cdElU = _skillBtnRefs(uBtn).cd;
        if (ultUltimate.id === 'awaken') {
          uBtn.classList.remove('on-cooldown');
          uBtn.disabled = false;
          if (cdElU) { cdElU.className = 'skill-cd ready'; cdElU.textContent = '💜' + (myPlayer.rage || 0); }
        } else {
          uBtn.classList.toggle('on-cooldown', ucd > 0);
          uBtn.disabled = !isMyTurn || ucd > 0;
          if (cdElU) { cdElU.className = 'skill-cd' + (ucd > 0 ? '' : ' ready'); cdElU.textContent = ucd > 0 ? 'CD' + ucd : 'R'; }
        }
        // v33.03「叮」音效：大招冷却完成那一刻播放（而非使用大招时）。
        // 仅当同一大招的 CD 由 >0 变为 0 才触发；换大招/新局重置基线，避免误响。
        if (ultUltimate.id !== 'awaken') {
          if (_ultCdPrev && _ultCdPrev.id === ultUltimate.id && _ultCdPrev.cd > 0 && ucd === 0) {
            try { AudioSystem.play('ultCooldown'); } catch (e) {}
          }
          _ultCdPrev = { id: ultUltimate.id, cd: ucd };
        } else if (_ultCdPrev) {
          _ultCdPrev = null;
        }
      }
    }
    // v32.95 阎魔刀：实时刷新右侧技力层数徽章（斩/刺/挑/次元斩会改变技力）
    // v1.0.4 性能：节点缓存（此前每帧一次 document.querySelector）
    var tpNumEl = _yamatoTpEl;
    if (!tpNumEl || !tpNumEl.parentNode) {
      tpNumEl = document.querySelector('#ult-slot .yamato-tp-num');
      _yamatoTpEl = tpNumEl;
    }
    if (tpNumEl && myPlayer.characterAbilities && myPlayer.characterAbilities.some(a => a.id === 'yamato_slash')) {
      var tpNow = '' + (myPlayer.techniquePower || 0);
      if (tpNumEl.textContent !== tpNow) tpNumEl.textContent = tpNow;
    }
  }
  
  // v32.50 点目标即释放的前置校验：返回 null 表示可施放，否则返回给玩家看的原因。
  // 目的——如果注定会被服务端拒绝，就别先把选目标状态清掉，让玩家还能按「取消」退出
  function canCastSkillNow(skillId) {
    const myPlayer = State.game ? State.game.players.find(p => p.id === State.game.myId) : null;
    if (!myPlayer) return '未找到你的角色';
    if (skillId === 'arrow_ult' && !State.pendingUltMode) return null; // 还有模式弹窗，不算问题
    if (skillId === 'blade_dance' && (myPlayer.bladeDanceTurns || 0) > 0) return '⚔️ 连斩姿态进行中，每回合自动发动两次';
    // v32.96 阎魔刀：衍生招式必须先打出对应连招解锁（服务端 yamatoComboReady 下发）
    const YAMATO_DERIVED_LOCAL = ['void_blade', 'samidare', 'phantom_blade', 'dimensional_slash', 'dimensional_slash_max'];
    if (YAMATO_DERIVED_LOCAL.indexOf(skillId) >= 0) {
      const listed = (myPlayer.characterAbilities || []).some(a => a.id === skillId);
      const ready = myPlayer.yamatoComboReady || {};
      if (!listed && !ready[skillId]) {
        var dn = { void_blade:'虚无刀界', samidare:'五月雨', phantom_blade:'幻影剑',
          dimensional_slash:'次元斩', dimensional_slash_max:'次元斩·极' }[skillId];
        return '【' + dn + '】尚未解锁，请先打出对应连招';
      }
    }
    // v32.95 阎魔刀：每回合各限 1 次，本回合已用立即拦下
    if (YAMATO_SKILL_IDS_LOCAL.indexOf(skillId) >= 0 && (myPlayer.yamatoUsedThisTurn || {})[skillId]) {
      var yn = { yamato_slash:'斩', yamato_lift:'挑', yamato_thrust:'刺', void_blade:'虚无刀界',
        samidare:'五月雨', phantom_blade:'幻影剑', dimensional_slash:'次元斩', dimensional_slash_max:'次元斩·极' }[skillId];
      return '【' + yn + '】本回合已使用过';
    }
    // v32.84 李蝶二号分身：小技能改为标准CD制（不再按充能判定）
    const cd = (myPlayer.skillCooldowns && myPlayer.skillCooldowns[skillId]) || 0;
    if (cd > 0) return '技能冷却中（剩余 ' + cd + ' 回合）';
    if (myPlayer.effects && myPlayer.effects.some(e => e.type === 'disable_skill')) return '技能被禁用';
    if (skillId === 'totem') return '不死图腾会自动触发';
    if (skillId === 'awaken') return '觉醒为被动大招，无需主动释放';
    return null;
  }
  window.canCastSkillNow = canCastSkillNow;

  function useSkill(skillId, stage) {
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    if (!myPlayer) return;

    // v33.28 Chara 双段：段数由输入方式决定——点按=1段、长按=2段。
    // 记录本次释放段数，贯穿到选点发包（releaseSkillNow / 直接释放分支）。
    State.charaCastStage = (skillId === 'chara_true_blade' || skillId === 'chara_spin_blade')
      ? (stage === 2 ? 2 : 1) : null;

    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    // v33.22：MISS 是受击响应技——别人回合攻击你时也必须能点按钮闪避，
    // 故 sans_miss 跳过回合拦截，直接下发到服务端（服务端 case 'sans_miss' 在受击窗口内会立即响应闪避）。
    // v34.01：李蝶一号【武术格挡】同为无冷却响应技，不在自己回合也能点击摆架势/响应窗口。
    // v34.03：李蝶一号变身后（烈炎/紫电）不再拥有武术格挡，仅武道形态放行跨回合点击。
    var _meL1 = (State.game && State.game.players || []).find(function (p) { return p && p.id === State.game.myId; });
    var _myL1Form = (_meL1 && _meL1.lidie1Form) || 'wudao';
    var _guardFree = skillId === 'ld1_guard' && _myL1Form === 'wudao';
    if (!isMyTurn && skillId !== 'sans_miss' && !_guardFree) {
      showToast('不是你的回合', 'error');
      return;
    }

    // v32.10：释放本体技能前先退出分身操控，避免分身面板残留、两套状态叠加
    if (cloneControlId) exitCloneControl();

    // v32.20 刹·连斩：姿态进行中时优先给出明确反馈（先于"冷却中"提示，避免误报）
    if (skillId === 'blade_dance' && (myPlayer.bladeDanceTurns || 0) > 0) {
      showToast('⚔️ 连斩姿态进行中（剩余 ' + myPlayer.bladeDanceTurns + ' 回合），每回合自动发动两次', 'info');
      return;
    }

    const cd = (myPlayer.skillCooldowns && myPlayer.skillCooldowns[skillId]) || 0;
    // v32.84 李蝶二号分身：小技能改为标准CD制（不再走充能制）
    if (cd > 0) {
      showToast('技能冷却中', 'error');
      return;
    }
    
    // 检查是否被禁用技能
    if (myPlayer.effects && myPlayer.effects.some(e => e.type === 'disable_skill')) {
      showToast('技能被禁用', 'error');
      return;
    }
    
    // 不死图腾：被动技能，点击提示
    if (skillId === 'totem') {
      showToast('不死图腾会在血量低于1时自动触发', 'info');
      return;
    }

    // v32.20 刹·觉醒：被动大招，点击查看当前怒气（不主动释放）
    if (skillId === 'awaken') {
      const rg = myPlayer.rage || 0;
      showToast('💜 觉醒为被动大招：被击败时自动触发。当前怒气 ' + rg + ' 层（每层+5血/+1攻，每次觉醒永久+10血量上限）', 'info');
      return;
    }

    // v32.20 刹·连斩：施放前给出范围情报（2格内敌人数）
    if (skillId === 'blade_dance') {
      const inR = State.game.players.filter(t => t.alive && t.id !== myPlayer.id && !feSameTeam(t, myPlayer)
        && (Math.abs(t.position.x - myPlayer.position.x) + Math.abs(t.position.y - myPlayer.position.y)) <= 2).length;
      showToast(inR > 0 ? ('⚔️ 连斩姿态开启！2格内 ' + inR + ' 名敌人将受到两波斩击') : '⚔️ 连斩姿态开启（当前2格内无敌人，可移动贴近后再结算）', inR > 0 ? 'info' : 'error');
      // 继续走下方"直接释放"逻辑
    }

    // v32.66 Mr.colder 赋能盾剑：施放前提示能量层数（继续走直接释放逻辑）
    if (skillId === 'empower_blade') {
      const ebEn = myPlayer.colderEnergy || 0;
      showToast('⚡ 赋能盾剑：3格内 5 点电磁伤害' + (ebEn > 0 ? '，消耗 ' + ebEn + ' 层能量追加 ' + ebEn + '×5 点电磁伤害（每层一段）' : '（当前无能量）'), ebEn > 0 ? 'info' : 'error');
    }

    // v32.93 末影龙·咆哮：无需选目标，施放前提示震慑数量后直接释放
    if (skillId === 'roar') {
      const roarN = State.game.players.filter(t => t.alive && t.id !== myPlayer.id && !feSameTeam(t, myPlayer)
        && (Math.abs(t.position.x - myPlayer.position.x) + Math.abs(t.position.y - myPlayer.position.y)) <= 4).length;
      showToast('🐲 【咆哮】震慑4格内 ' + roarN + ' 个目标（伤害-50%，每回合15伤，持续3回合）', roarN > 0 ? 'info' : 'error');
    }

    // 李蝶4号分身大招：三式箭术——先弹模式选择（自瞄/爆炸箭/闪光箭）
    // 注意：pendingUltMode 已设置时（从弹窗选了爆炸箭/闪光箭）不能再次弹窗，否则永远进不了选目标流程
    if (skillId === 'arrow_ult' && !State.pendingUltMode) {
      requestPauseTurnTimer();
      showArrowUltModal();
      return;
    }

    // v33.94 李蝶三号大招：反物质核弹——先弹引爆回合数选择（2~5回合），再进入选落点
    // pendingUltMode 存引爆回合数（数字2~5）；已选过则不重复弹窗
    if (skillId === 'antimatter_nuke' && !(State.pendingUltMode >= 2 && State.pendingUltMode <= 5)) {
      requestPauseTurnTimer();
      showNukeFuseModal();
      return;
    }

    // v33.96 李蝶一号大招【极炎震宗典】：满100能量后二选一永久变身（烈炎/紫电）
    if (skillId === 'ld1_transcend' && State.pendingUltMode !== 'lieyan' && State.pendingUltMode !== 'zidian') {
      requestPauseTurnTimer();
      showLidie1TransformModal();
      return;
    }

    // v34.18 时间行者：一技能「时间穿梭」先选正午~午夜任意时段，大招「错乱时空」先选过去3回合内任意一回合
    if (skillId === 'tt_time_jump') {
      requestPauseTurnTimer();
      showTimeJumpModal();
      return;
    }
    if (skillId === 'tt_chaos_timeline') {
      requestPauseTurnTimer();
      showChaosTimelineModal();
      return;
    }

    // v33.54 芥末：钢铁之心 / 傀儡召唤需要先选傀儡类型；场上已有傀儡时大招直接变为「傀儡收回」
    if (skillId === 'mustard_summon' || skillId === 'mustard_heart') {
      const myPuppets = (State.game.summons || []).filter(s => s && s.hp > 0 && s.ownerId === myPlayer.id && s.type === 'mustard_puppet');
      if (skillId === 'mustard_summon') {
        if (myPuppets.length) {
          // 已有傀儡 → 大招改为傀儡收回，无需选择类型
          State.pendingPuppetKind = null;
          send('game_action', { action: 'use_skill', skillId: 'mustard_summon' });
          requestResumeTurnTimer();
          return;
        }
        requestPauseTurnTimer();
        State.pendingPuppetKind = null;
        showMustardPuppetModal('summon');
        return;
      }
      if (!myPuppets.length) { showToast('场上没有可联系的傀儡，先用大招召唤', 'error'); return; }
      // v33.55 已链接傀儡时再次点击三技能：直接召回身边并冲击周围敌人（不弹选类型窗）
      const linkedPuppet = myPuppets.find(s => s.heartLinked && myPlayer.mustardHeartKind && s.puppetKind === myPlayer.mustardHeartKind);
      if (linkedPuppet) {
        State.pendingPuppetKind = null;
        send('game_action', { action: 'use_skill', skillId: 'mustard_heart' });
        requestResumeTurnTimer();
        return;
      }
      const kinds = myPuppets.map(s => s.puppetKind).filter((v, i, arr) => arr.indexOf(v) === i);
      if (kinds.length === 1) {
        State.pendingPuppetKind = kinds[0];
        send('game_action', { action: 'use_skill', skillId: 'mustard_heart', puppetKind: kinds[0] });
        State.pendingPuppetKind = null;
        requestResumeTurnTimer();
        return;
      }
      requestPauseTurnTimer();
      showMustardPuppetModal('heart', kinds);
      return;
    }

    // v33.54 河豚乔：无需选点的三个技能，施放前给出范围提示
    if (skillId === 'puffer_wave') showToast('🌊【浪涛】冲击周围2格内随机5个地块，命中敌人5寒冷伤害并中毒，地块化为水域', 'info');
    if (skillId === 'puffer_spike') showToast('☠️【毒刺】免疫下次受到的伤害，并对攻击者施加1层中毒', 'info');
    if (skillId === 'puffer_giant') showToast('💥【巨大化】4回合内减伤85%，受击反弹20%伤害并使周围2格敌人中毒', 'info');
    // v34.10 NULL 黑暗君主：无需选点的两个技能给出范围提示（与新增角色技能范围提示规范一致）
    if (skillId === 'null_spread') showToast('💀【湮灭扩散】以自身为中心2格内敌人各受15伤害并附加2层湮灭之息', 'info');
    if (skillId === 'null_reign') showToast('👑【君临】攻击+75%、移动+1、每层湮灭之息额外+5伤害，小技能CD刷新2回合，持续2大回合', 'info');
    if (skillId === 'dread_parry') showToast('👁️【死亡弹反】被攻击时0.6秒内点击弹反，成功后发射2发13灼热穿透黑激光', 'info');
    // v34.18 时间行者：时光倒流无需选目标，直接释放
    if (skillId === 'tt_rewind_heal') showToast('💠【时光倒流】周围3格友军恢复上回合损失血量，所有技能CD-1', 'info');
    // v34.34 溺尸王（战神之刃）：三个即时技能给出范围/效果提示
    if (skillId === 'wg_sweep') showToast('🌀【横扫】转动战神之刃，对周围2格目标造成20伤害', 'info');
    if (skillId === 'wg_empower') showToast('⚡【赋电】强化下一次普攻：命中后电流击目标周围2格敌人（12%目标生命上限）', 'info');
    if (skillId === 'wg_overload') showToast('🔋【超载】所有伤害转为可暴击电磁伤害，暴击率+20%，持续1大回合', 'info');
    // v34.35 死灵骑士 / Him（动画人生）
    if (skillId === 'nk_death_blade') showToast('🩸【亡灵之刃】点击周围3格内地块投刃：格上敌人7伤并留下亡灵之刃', 'info');
    if (skillId === 'nk_phantom_charge') showToast('👻【幽灵冲锋】点击3格内落点：位移并在前方1格投刃7伤', 'info');
    if (skillId === 'nk_soul_recall') showToast('🩸【回魂引】召回最近亡灵之刃，路径3+15%已损血量伤害并触发被动', 'info');
    if (skillId === 'nk_soul_liberation') showToast('💀【灵魂解放】4回合基础攻+3/移速+1，普攻变4格冲刺', 'info');
    if (skillId === 'him_lightning') showToast('⚡【闪电】4格内所有敌人8电磁伤害并附加50%法术脆弱', 'info');
    if (skillId === 'him_thunder_fall') showToast('🌩️【落雷】点击4格内地块：其上目标受到20电磁伤害', 'info');
    if (skillId === 'him_undead_legion') showToast('💀【不死军团】随机召唤1名不死军团成员助战2回合', 'info');
    // v1.0.2 血眼Herobrine / 掠夺者之王
    if (skillId === 'hb_spike') showToast('⬛【黑曜石刺】点击横竖方向地块伸出黑曜石刺（前方4格）：15伤害+40%破甲', 'info');
    if (skillId === 'hb_pillar') showToast('🗿【黑曜石柱】点击4格内地块落柱：击退其上敌人+10伤害，地块化为黑曜石柱', 'info');
    if (skillId === 'hb_burst') showToast('💥【曜石爆发】每根场上黑曜石柱对周围3格内最近目标造成15真实伤害', 'info');
    if (skillId === 'pk_axe_extend') showToast('🪓【斧延伸】4格内所有目标5伤害，每击中1个目标回复自身5血', 'info');
    if (skillId === 'pk_vex_synergy') showToast('👻【恼鬼协同】召唤3只恼鬼战斗3回合，并将最近的敌人传送到地图任意位置', 'info');
    if (skillId === 'pk_horse_charge') showToast('🐴【幽灵马冲锋】点击横竖方向地块冲锋（最多4格）：路径敌人15伤+50%法术易伤+推到落点前方，回50血', 'info');
    // v1.0.3 治愈系女神薇薇安
    if (skillId === 'vv_song') showToast('🎵【治愈之歌】立即并持续2大回合：每个自身回合为3格内队友恢复10%已损血量', 'info');
    if (skillId === 'vv_blink') showToast('💫【神出鬼没】点击4格内的队友：传送到TA身边并为其恢复20血量', 'info');
    if (skillId === 'vv_tree') showToast('🌳【方向树】点击3格内地块：召唤方向树（血25，可被摧毁），每个自身回合为2格内友军回10血', 'info');
    if (skillId === 'vv_mass_clones') showToast('👥【这世界有那么多人】召唤全体队友的复制体分身（一模一样、不攻击）迷惑对手，被击破时为对应队友回50血', 'info');

    // 末影珍珠/赐盾/尖牙/闪现/血袭突刺/A营破防(突刺形态)/凋灵之首/冲撞/303腥风/瞬身刀/火矢/瞬步/爆炸箭/史蒂夫矿车 需要选择目标位置（乱流v30.5改为即时AOE无需选目标）
    if (skillId === 'ender_pearl' || skillId === 'grant_shield' || skillId === 'fangs' || skillId === 'flash_dash' || skillId === 'blood_assault' || skillId === 'wither_skull' || skillId === 'charge_dash' || skillId === 'gale_dash' || skillId === 'flash_blade' || skillId === 'storm_flight' || skillId === 'fire_arrow' || skillId === 'blink_step' || skillId === 'blink_teleport' || skillId === 'dragon_breath' || skillId === 'illusion_clone' || skillId === 'lightning_rod' || skillId === 'riptide' || skillId === 'ice_chunk_impact' || skillId === 'ice_ult' || skillId === 'poison_arrow' || skillId === 'frost_fall' || skillId === 'creeper_soul_swap' || skillId === 'flame_slash' || skillId === 'fine_snow' || skillId === 'ash_burn' || skillId === 'ender_breath' || skillId === 'dragon_ram' || skillId === 'spit_out' || skillId === 'poke_dash' || skillId === 'blink_strike' || skillId === 'dash_slash' || skillId === 'blade_edge' || skillId === 'minecart' || skillId === 'bone_blaster' || skillId === 'bone_spike' || skillId === 'chara_true_blade' || skillId === 'chara_genocide' || (skillId === 'chara_spin_blade' && (State.charaCastStage || 1) === 2) || (skillId === 'arrow_ult' && State.pendingUltMode === 'explosion') || (skillId === 'form_strike' && (myPlayer.formState || 'break') !== 'smash') || skillId === 'tv_grab' || skillId === 'tv_charged_fist' || skillId === 'tv_suplex' || skillId === 'star_thrust' || skillId === 'midnight_slash' || skillId === 'mustard_slam' || skillId === 'sh_dash' || skillId === 'snot_bullet' || skillId === 'sneeze_cannon' || skillId === 'blackhole_orb' || skillId === 'antimatter_nuke' || skillId === 'wg_whirlwind' || skillId === 'ld1_dash' || skillId === 'ld1_flame_dash' || skillId === 'ld1_edge' || skillId === 'ld1_flower_spear' || skillId === 'ld1_five_thunder' || skillId === 'ld1_fire_ring' || skillId === 'ld1_thunder_thrust' || skillId === 'null_smoke' || skillId === 'dread_orb' || skillId === 'dread_hand' || skillId === 'tt_portal' || skillId === 'wg_thunder_strike' || skillId === 'nk_death_blade' || skillId === 'nk_phantom_charge' || skillId === 'him_thunder_fall' || skillId === 'hb_spike' || skillId === 'hb_pillar' || skillId === 'pk_horse_charge' || skillId === 'vv_blink' || skillId === 'vv_tree') {
      // v34.07 自动索敌：仅对"指定敌方位置"的攻击型地块技能自动选敌；位移/方向类不自动
      var AUTO_CELL_ATTACK = { fire_arrow: 1, frost_fall: 1, ice_ult: 1, ld1_five_thunder: 1,
        dragon_breath: 1, ender_breath: 1, poison_arrow: 1, ash_burn: 1, fine_snow: 1,
        flame_slash: 1, ice_chunk_impact: 1, lightning_rod: 1, moonfall: 1,
        ld1_edge: 1, ld1_flower_spear: 1,
        dread_orb: 1, dread_hand: 1, wg_thunder_strike: 1, nk_death_blade: 3, him_thunder_fall: 1,
        hb_pillar: 4 };
      if (AUTO_CELL_ATTACK[skillId] && tryAutoCastSkill(skillId, true)) return;
      requestPauseTurnTimer(); // 选目标期间暂停回合计时
      State.actionMode = 'skill_target';
      State.skillTargetId = skillId;
      State.pendingSkillTarget = null;
      State.cardTargetMode = false;
      State.selectedCard = null;
      var hintText;
      if (skillId === 'ender_pearl') hintText = '点击棋盘选择末影珍珠的目标位置（4格内）';
      else if (skillId === 'minecart') hintText = '🚋【矿车】点击上/下/左/右任一相邻格选择冲刺方向（最多4格，牵引沿途目标每格6伤害）';
      else if (skillId === 'grant_shield') hintText = '点击棋盘选择赐盾的位移位置（2格内）';
      else if (skillId === 'fangs') hintText = '点击棋盘选择尖牙方向（相邻格）';
      else if (skillId === 'bone_blaster') {
        State.sansBlasterOrigin = null;
        hintText = '💀【龙骨炮·第一步】点击地图任意一格作为发射点，召唤龙骨炮';
      }
      else if (skillId === 'bone_spike') hintText = '🦴【骨刺】点击棋盘选择骨刺射出的方向（前方4格）';
      else if (skillId === 'chara_true_blade') hintText = (State.charaCastStage || 1) === 1
        ? '🗡️【真刀·一段｜点按】点击棋盘选择剑气方向（路径5伤害+红刀标记，命中白刀触发分裂）'
        : '🗡️【真刀·二段｜长按】点击棋盘选择突进落点（最多5格，8伤害+红刀，命中白刀6段吸血）';
      else if (skillId === 'chara_spin_blade') hintText = '🌀【旋刀·二段｜长按】点击棋盘选择投掷方向（4格内路径受到2×距离伤害）';
      else if (skillId === 'chara_genocide') hintText = '🩸【屠杀】点击自身1格内的地块标记——蓄力一个大回合后降下12段随机角度斩击';
      else if (skillId === 'tv_grab') hintText = '🌀【吸掌】点击一个方向上的目标，拉回正反两个方向上的敌人（超过2个全部击晕）';
      else if (skillId === 'tv_charged_fist') hintText = '👊【蓄意轰拳】点击前方3格方向：正面目标15×上回合受击次数、周围敌人5×，伤害50%转护盾';
      else if (skillId === 'tv_suplex') hintText = '🤼【抱摔】点击3格内落点：落点周围2格敌人各受15伤害+30%易伤+击晕，自身获得3回合霸体、40护盾与10%免伤5回合';
      else if (skillId === 'flash_dash') hintText = '点击棋盘选择闪现的目标地图块（3格内，不刷新攻击）';
      else if (skillId === 'form_strike') hintText = '⚔️【破防】点击棋盘选择突刺落点（3格内，沿途造成3真伤+易伤）';
      else if (skillId === 'wither_skull') hintText = '💀【凋灵之首】点击棋盘选择落点（4格内，爆炸1格内敌人10伤+凋零）';
      else if (skillId === 'charge_dash') hintText = '💥【冲撞】点击棋盘选择冲锋落点（3格内，沿途敌人染上凋零）';
      else if (skillId === 'gale_dash') hintText = '💨【腥风】点击相邻格位移（落点周围1格敌人眩晕+流血）';
      else if (skillId === 'flash_blade') hintText = '⚡【瞬身刀】点击棋盘选择落点（直线4格内，落点周围1格10伤+侵蚀）';
      else if (skillId === 'storm_flight') hintText = '🌀【飞行】点击棋盘选择飞行落点（5格内，无视地形阻挡）';
      else if (skillId === 'fire_arrow') hintText = '🔥【火矢】点击棋盘选择落点（5格内，命中敌人5伤+点燃5回合）';
      else if (skillId === 'blink_step') hintText = '💨【瞬步】点击棋盘选择移动落点（2格内，刷新普攻次数）';
      else if (skillId === 'blink_teleport') hintText = '🌀【瞬移】点击棋盘选择落点（4格内任意位置，无视地形）';
      else if (skillId === 'dragon_breath') hintText = '🔥【龙息】点击棋盘选择落点（4格内，区域5回合每回合15伤）';
      else if (skillId === 'illusion_clone') hintText = (State.pendingCloneCopyOf ? '🎭【幻术分身】将复制【' + (State.game.players.find(p => p.alive && p.characterId === State.pendingCloneCopyOf) || {}).name + '】——点击本体纵横3格内的地块召唤' : '🎭【幻术分身】点击本体纵横3格内的地块召唤（长按技能可复制在场角色）');
      else if (skillId === 'arrow_ult') hintText = '💣【爆炸箭】点击棋盘选择落点（4格内，周围2格敌人10伤+点燃5回合）';
      else if (skillId === 'lightning_rod') hintText = '⚡【引雷】点击棋盘选择落点（4格内，7电磁伤害+1层导电，落点留三叉戟；雷雨+30%攻真伤+2层导电）';
      else if (skillId === 'wg_whirlwind') hintText = '🌀【旋风斩】点击棋盘选择位移落点（3格内，落点周围2格敌人各15电磁伤害）';
      else if (skillId === 'wg_thunder_strike') hintText = '🌩️【雷击】点击棋盘选择落点（4格内）：此地块上目标每回合受20电磁伤害，持续6回合';
      else if (skillId === 'nk_death_blade') hintText = '🩸【亡灵之刃】点击周围3格内地块：投刃标记，格上敌人7伤';
      else if (skillId === 'nk_phantom_charge') hintText = '👻【幽灵冲锋】点击3格内落点：位移3格并在前方1格投刃7伤';
      else if (skillId === 'him_thunder_fall') hintText = '🌩️【落雷】点击4格内地块：其上目标受到20电磁伤害';
      else if (skillId === 'hb_spike') hintText = '⬛【黑曜石刺】点击横竖方向的地块选择伸刺方向：前方最多4格地块伸出黑曜石刺，刺上目标15伤害+40%破甲';
      else if (skillId === 'hb_pillar') hintText = '🗿【黑曜石柱】点击4格内地块：击退其上敌人+10伤害，地块化为黑曜石柱（曜石爆发能量来源）';
      else if (skillId === 'pk_horse_charge') hintText = '🐴【幽灵马冲锋】点击横竖方向的地块选择冲锋方向：向前冲锋最多4格，路径敌人15伤+50%法术易伤+推到落点前方1格，自身回50血';
      else if (skillId === 'vv_blink') hintText = '💫【神出鬼没】点击4格内的队友：传送到TA身边并为其恢复20血量';
      else if (skillId === 'vv_tree') hintText = '🌳【方向树】点击3格内地块：召唤方向树（血25，可被摧毁），每个自身回合为周围2格内友军回10血';
      else if (skillId === 'blackhole_orb') hintText = '🕳️【黑洞能量体】点击棋盘选择落点（4格内）：每回合吸引周围3格敌人移1格，2回合后爆炸25电磁伤（距离衰减）+10%易伤';
      else if (skillId === 'antimatter_nuke') {
        var nukeFuse = State.pendingUltMode >= 2 && State.pendingUltMode <= 5 ? State.pendingUltMode : 3;
        hintText = '☢️【反物质核弹】点击棋盘选择落点（8格内）：' + nukeFuse + '回合后对5格内造成' +
          (40 * (1 + 0.3 * (nukeFuse - 3))) + '基础伤（距离衰减），每回合吸收周围敌人能量（2×敌人数），遇脉冲+10能量，每层+20%伤害';
      }
      // v33.96 李蝶一号分身
      else if (skillId === 'ld1_dash') hintText = '💨【无畏冲锋】点击棋盘选择冲锋方向（相邻格）：持续3回合每回合前进2格，途中撞敌即停并造成15伤害+强化普攻';
      else if (skillId === 'ld1_flame_dash') hintText = '🔥【烈焰冲锋】点击棋盘选择冲锋方向：持续2回合每回合前进3格，途中撞敌即停并造成15灼热伤害+强化普攻';
      else if (skillId === 'ld1_edge') hintText = '⚔️【锋芒】点击3格内的敌人：造成16伤害并附加15%易伤（2回合）';
      else if (skillId === 'ld1_flower_spear') hintText = '🌸【凤穿花】点击4格内的敌人：造成7电磁伤害并拉回身前，普攻强化为穿刺';
      else if (skillId === 'ld1_five_thunder') hintText = '⚡【极闪五雷杀】点击3格内的敌人：4次(7电磁+2真伤)+终结15+5%已损真伤';
      else if (skillId === 'ld1_fire_ring') hintText = '⭕【火圈】点击4格内的地块：火圈只能进不能出，每回合5灼热伤害2回合并点燃';
      else if (skillId === 'ld1_thunder_thrust') hintText = '⚡【雷光突刺】点击棋盘选择方向：位移4格，前方2格5真伤，普攻强化为大范围横扫';
      else if (skillId === 'riptide') hintText = '🌊【激流】点击棋盘选择冲浪落点（6格内顺流位移，沿途敌人7伤害' + ((myPlayer.drownedForm || 'melee') === 'melee' ? '，近战形态+10%' : '') + '，每回合最多3次，使用后引雷冷却-1）';
      else if (skillId === 'ice_chunk_impact') hintText = '🎯【冰块冲击】点击棋盘选择落点（4格内，命中角色15冰伤+🧊冰冻1回合）';
      else if (skillId === 'ice_ult') hintText = '🌨️【冰冰冰】点击敌人或冰山地形（2格内，弹射冰块每回合弹射最多5次，持续3回合）';
      else if (skillId === 'frost_fall') hintText = '❄️【落霜】点击棋盘选择落点（4格内，周围2格区域持续4回合每回合降下冰箭：15冰伤+减速2回合）';
      else if (skillId === 'creeper_soul_swap') hintText = '🌀【魂移】点击你的复制体（绿色高亮）与其交换位置并恢复10点生命';
      else if (skillId === 'flame_slash') hintText = '🔥【炎斩】点击棋盘选择剑气方向（周围1~3格），扇形范围内目标受5点灼热伤害并燃烧3回合，地块被火焰轰击' + ((myPlayer.zuiyeUltTurns || 0) > 0 ? '（崅炎：范围+1）' : '');
      else if (skillId === 'fine_snow') hintText = '🌨️【细雪】点击4格内的敌人（10点冰属性伤害+减速3回合）';
      // v32.60 末影龙
      else if (skillId === 'ender_breath') hintText = '🟣【龙息】点击棋盘选择落点（5格内，该地块及周围1格敌人每回合6灼热伤害，持续3回合）';
      else if (skillId === 'dragon_ram') hintText = '💥【冲撞】点击棋盘选择冲撞落点（3格内，落点周围1格5伤害+眩晕1回合）';
      else if (skillId === 'spit_out') hintText = '👅【吐出】点击2格内的任意地块，将吞噬的目标吐出';
      else if (skillId === 'poke_dash') hintText = '🗡️【戳刺】点击棋盘选择突刺落点（3格内，对落点前方一格目标造成13伤害，命中+1能量）';
      else if (skillId === 'ash_burn') hintText = '⚔️【焚烬】点击3格内的敌人（突进斩击7+10%已损血量的灼热伤害，随后返回原位）';
      else if (skillId === 'blink_strike') hintText = '⚡【一闪】点击4格内的敌人（闪现到其身前，造成两次完整普攻，可暴击/强普剑气，并使其流血5个小回合，回合结束返回原位）';
      else if (skillId === 'dash_slash') hintText = '🗡️【突刺】点击棋盘选择突刺落点（1~5格，路径上目标受到2次斩击各5伤害并流血）';
      else if (skillId === 'blade_edge') hintText = '🌪️【刀锋】点击棋盘选择剑气方向（周围1~3格，剑气每小回合前进3格，对该方向宽3格内所有目标造成9伤害）';
      else if (skillId === 'poison_arrow') hintText = '🏹【毒箭】点击敌人（4格内，15自然伤害+中毒每回合1血持续5回合）';
      else if (skillId === 'growth') hintText = '🌱【生长】将周围1格（8格）地块全部变为森林';
      else if (skillId === 'summon_spirits') hintText = '🧚【协同】在最多3个最近的森林地块召唤精灵射手（攻2血6距4，命中+1层中毒）';
      else if (skillId === 'nature_blessing') hintText = '🌳【万物有灵】所有精灵+50%攻+1甲，攻击视为自然伤害+自然涌动，持续5回合';
      else if (skillId === 'star_thrust') hintText = '✨【星辰突刺】点击3格内落点向指定方向位移（落点周围1格敌人各2伤，目标每层寂夜追加1次伤害）';
      else if (skillId === 'midnight_slash') hintText = '🌙【午夜斩击】点击3格内的敌人（瞬移到背后20段斩击+击飞+2道剑气）';
      else if (skillId === 'mustard_slam') hintText = '🔨【傀儡重砸】点击3格内的1个地块：令场上傀儡移动到该地块，对周围1格目标造成10伤害';
      else if (skillId === 'sh_dash') hintText = '💨【冲刺】点击横竖方向3格内的1个空地块：黑刃瞬身冲到该位置';
      else if (skillId === 'snot_bullet') hintText = '💦【鼻涕弹】点击5格内的1个地块：消耗1张鼻涕纸，对命中敌人造成9点伤害（视为普攻）；自身在水中/森林/岩浆分别造成寒冷/自然/灼热伤害，其余地形随机属性';
      else if (skillId === 'sneeze_cannon') hintText = '💨【喷嚏炮】点击横竖方向上任意1格选择发射方向：蓄力1大回合，期间吸引方向单位并吸收远程攻击（每发+10点伤害），随后轰出20伤害+3格击退并获得3张鼻涕纸';
      else if (skillId === 'null_smoke') hintText = '🌫️【黑雾】点击1~3格内的落点（无视地形）：位移并获得无法选中1大回合，期间不能被普攻或技能指定';
      else if (skillId === 'dread_orb') hintText = '🔮【凋灵法球】点击5格内1块地块：中心15灼热伤害，周围2格地块10灼热伤害';
      else if (skillId === 'dread_hand') hintText = '✋【死亡之手】点击3格内1块地块：造成4灼热伤害并点燃，附加禁锢1大回合（禁锢期间每受1次伤害CD-1）';
      else if (skillId === 'tt_portal') hintText = '🌀【传送门】点击5格内1块地块：原地与该地块各开一座配对传送门，队友踏入即可传送，存在2个大回合';
      else if (skillId === 'blood_assault') {
        const chg = myPlayer.bloodAssaultCharges || 0;
        hintText = '点击棋盘选择血袭突刺的落点（3格内，沿途' + (3 + chg * 2) + '段伤害）';
      }
      setHint(hintText);
      highlightSkillTargets(skillId);
      showSkillCancelOnly();
      return;
    }

    // A营猛击形态（双形态切换后）：对2格内角色使用
    if (skillId === 'form_strike' && myPlayer.formState === 'smash') {
      requestPauseTurnTimer(); // 选目标期间暂停回合计时
      State.actionMode = 'skill_target_piece';
      State.skillTargetId = skillId;
      State.pendingSkillTarget = null;
      State.cardTargetMode = false;
      State.selectedCard = null;
      setHint('⚔️【猛击】点击2格内的敌人造成7伤害+易伤（命中后切回破防）');
      highlightSkillTargets(skillId);
      showSkillCancelOnly();
      return;
    }

    // 飞刀/三叉戟/烟花火箭/血袭/魔眼/剑锋/303回刀/冲击/闪光箭/幻术之箭/回魂 需要选择目标敌人棋子
    if (skillId === 'flying_knife' || skillId === 'trident' || skillId === 'firework_rocket' || skillId === 'blood_strike' || skillId === 'demon_eye' || skillId === 'blade_mark' || skillId === 'reel_blade' || skillId === 'impact_shot' || skillId === 'dragon_charge' || skillId === 'illusion_arrow' || skillId === 'soul_recoil' || skillId === 'alloy_blade' || skillId === 'round_kick' || skillId === 'alloy_dagger' || skillId === 'devour' || skillId === 'judgement' || (skillId === 'arrow_ult' && State.pendingUltMode === 'flash') || skillId === 'yamato_thrust' || skillId === 'yamato_lift' || skillId === 'void_blade' || skillId === 'samidare' || skillId === 'dimensional_slash' || skillId === 'puffer_bounce' || skillId === 'mustard_arm' || skillId === 'sh_heavy' || skillId === 'wg_heavy_chop' || skillId === 'null_annihilate' || skillId === 'dread_eye' || skillId === 'hb_pierce' || skillId === 'pk_silver_axe') {
      // v32.65 吞噬：3格内没有可吞目标时直接提示并保持原状态，不进入空选目标态
      if (skillId === 'devour') {
        const dvAny = State.game.players.some(t => t.alive && t.id !== myPlayer.id && !feSameTeam(t, myPlayer) && !t.devouredBy && !t.isBoss
          && (Math.abs(t.position.x - myPlayer.position.x) + Math.abs(t.position.y - myPlayer.position.y)) <= 3)
          || (State.game.summons || []).some(s => {
            if (s.hp <= 0) return false;
            const so = State.game.players.find(p => p.id === s.ownerId);
            return so && !feSameTeam(so, myPlayer)
              && (Math.abs(s.position.x - myPlayer.position.x) + Math.abs(s.position.y - myPlayer.position.y)) <= 3;
          });
        if (!dvAny) {
          showToast('👄 3格内没有可吞噬的目标——先移动靠近敌人', 'info');
          safeSfx('error');
          return;
        }
      }
      // v34.07 自动索敌：锁定类技能点击即自动选敌释放
      if (tryAutoCastSkill(skillId, false)) return;
      requestPauseTurnTimer(); // 选目标期间暂停回合计时
      State.actionMode = 'skill_target_piece';
      State.skillTargetId = skillId;
      State.pendingSkillTarget = null;
      State.selectedCard = null;
      var rangeHint = skillId === 'ash_burn' ? '3格内' : skillId === 'fine_snow' ? '4格内' : skillId === 'flying_knife' ? '3格内' : (skillId === 'trident' || skillId === 'firework_rocket') ? '4格内' : skillId === 'blood_strike' ? '4格内' : skillId === 'reel_blade' ? '3格内(同行/列)' : skillId === 'dragon_charge' ? '5格内' : (skillId === 'impact_shot' || (skillId === 'arrow_ult' && State.pendingUltMode === 'flash')) ? '5格内' : skillId === 'alloy_dagger' ? '4格内(同行/列)' : skillId === 'sh_heavy' ? '2格内' : skillId === 'null_annihilate' ? '2格内' : '3格内';
      var nameHint = skillId === 'ash_burn' ? '焚烬' : skillId === 'fine_snow' ? '细雪' : skillId === 'flying_knife' ? '飞刀' : (skillId === 'trident' ? '三叉戟' : (skillId === 'firework_rocket' ? '烟花火箭' : (skillId === 'blood_strike' ? '血袭' : (skillId === 'blade_mark' ? '剑锋' : (skillId === 'reel_blade' ? '回刀' : (skillId === 'dragon_charge' ? '冲撞' : (skillId === 'impact_shot' ? '冲击' : (skillId === 'illusion_arrow' ? '幻术之箭' : (skillId === 'soul_recoil' ? '回魂' : skillId === 'alloy_blade' ? '合金弯刀' : skillId === 'round_kick' ? '横踢打击' : skillId === 'alloy_dagger' ? '合金匕首' : skillId === 'devour' ? '吞噬' : (skillId === 'arrow_ult' ? '闪光箭' : '魔眼'))))))))));
      // v32.95 阎魔刀单体技能专用提示（标注快捷键）
      const yamatoHint = { yamato_thrust: '【3·刺】造成普攻伤害并流血（回复1技力）', yamato_lift: '【2·挑】普攻伤害并击飞（回复1技力）',
        void_blade: '【R·虚无刀界】击晕目标1回合', samidare: '【T·五月雨】目标周围1格降下剑雨', dimensional_slash: '【U·次元斩】13伤害并回复4技力' };
      if (skillId === 'judgement') setHint('👁️【审判】点击场上一个目标发射能量团——3层以上骨刺标记者将被击晕并召来六发龙骨炮');
      else if (skillId === 'puffer_bounce') setHint('🐡【弹跳】点击3格内的敌人：5寒冷伤害+2层中毒，随后弹跳至目标身后地块');
      else if (skillId === 'mustard_arm') setHint('💪【傀儡之臂】点击3格内的敌人：15伤害并击晕（火傀儡联系时25伤害）');
      else if (skillId === 'sh_heavy') setHint('🗡️【重劈】点击2格内的1个敌人：造成15点伤害');
      else if (skillId === 'null_annihilate') setHint('🌑【湮灭之力】点击2格内的1个敌人：5伤害并附加5层湮灭之息（每层受击引爆4真伤+6%易伤）');
      else if (skillId === 'dread_eye') setHint('👁️【恐惧之眼】凝视1个目标：其每次受伤叠加1层恐惧，5层后带入6×6岩浆地狱空间单挑');
      else if (skillId === 'hb_pierce') setHint('🔺【穿刺】点击5格内的敌人：锥形黑曜石柱造成20伤害并清空其护甲值');
      else if (skillId === 'pk_silver_axe') setHint('🥈【银斧】点击3格内的敌人：投掷银斧造成7伤害并减速2回合');
      else if (skillId === 'wg_heavy_chop') setHint('🪓【重劈】点击3格内的1个敌人：造成10伤害并击晕2回合（霸体免疫）');
      else if (yamatoHint[skillId]) setHint('点击敌人棋子使用' + yamatoHint[skillId] + '（射程3格）');
      else setHint('点击敌人棋子选择' + nameHint + '目标（' + rangeHint + '）');
      highlightSkillTargets(skillId);
      showSkillCancelOnly();
      return;
    }

    // v32.79 村民国王：权杖 / 传承是「指定友方（含自己）」的技能。
    // 之前没进任何选目标分支，直接走到下面「其他技能直接使用」发出不带 targetId 的 use_skill，
    // 服务端必然回「请选择一个友方单位」→ 玩家视角就是技能点了没反应 / 报错。
    // 这里统一进入 skill_target_piece，由 releaseSkillNow 带上 targetId。
    if (isFriendlyTargetSkill(skillId)) {
      requestPauseTurnTimer();
      State.actionMode = 'skill_target_piece';
      State.skillTargetId = skillId;
      State.pendingSkillTarget = null;
      State.cardTargetMode = false;
      State.selectedCard = null;
      if (skillId === 'heritage') {
        setHint('📜【传承】点击绿色高亮的友方单位（可点自己）：其后每受到5点伤害获得1%增伤，最多100层');
      } else {
        setHint('👑【权杖】点击绿色高亮的友方单位（可点自己）：国王与该单位各自回复 10+7% 生命上限');
      }
      highlightSkillTargets(skillId);
      showSkillCancelOnly();
      return;
    }
    
    // 其他技能直接使用（散射、恼鬼、强化、不死图腾等）
    AudioSystem.play('click');
    // v33.28 Chara 旋刀一段（身边2格AOE，无需选点）直接释放时同样带段数，避免服务端回退误判
    if (skillId === 'chara_spin_blade' && State.charaCastStage) {
      send('game_action', { action: 'use_skill', skillId: skillId, stage: State.charaCastStage });
    } else if (skillId === 'ld1_transcend' && State.pendingUltMode) {
      // v33.98 李蝶一号【极炎震宗典】无目标直接释放：必须把弹窗选择的形态作为 mode 下发，
      // 否则服务端 ld1_transcend 收到空 mode → 回「请选择烈炎或紫电形态」，选了形态也不变身。
      send('game_action', { action: 'use_skill', skillId: skillId, mode: State.pendingUltMode });
    } else {
      send('game_action', { action: 'use_skill', skillId: skillId });
    }
  }
  
  // ============ v32.8 幻术师：复制分身选择弹窗（长按幻术分身技能触发） ============
  function showCloneCopyModal() {
    const existing = $('clone-copy-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'clone-copy-modal';
    modal.className = 'modal-overlay-v2';
    // 场上存活角色（按角色去重）
    const seen = new Set();
    const aliveChars = (State.game.players || []).filter(p => p.alive && p.characterId && !seen.has(p.characterId) && (seen.add(p.characterId), true));
    const charBtns = aliveChars.map(p => {
      return `<button class="secondary-btn clone-copy-char" data-cid="${p.characterId}" style="text-align:left;padding:10px 12px;">
        ${p.characterIcon || '🧙'} <b>${p.characterName || p.name}</b>（${p.name}在场）<br><span style="font-size:11px;opacity:.8;">复制该角色的攻击/血量/距离等属性，只能存在3个大回合</span>
      </button>`;
    }).join('');
    modal.innerHTML = `
      <div class="modal-box-v2" onclick="event.stopPropagation()">
        <div class="modal-title-v2">🎭 幻术分身 · 复制选择</div>
        <div class="modal-desc-v2">召唤普通分身，或长按选择复制一名在场角色（复制分身只能存在3个大回合，可随时手动换回普通分身）</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;max-height:46vh;overflow-y:auto;">
          <button class="secondary-btn" id="clone-copy-normal" style="text-align:left;padding:10px 12px;">
            👤 <b>普通幻术分身</b><br><span style="font-size:11px;opacity:.8;">攻5/血15/攻击距离2，无时间限制</span>
          </button>
          ${charBtns}
        </div>
        <button class="secondary-btn" id="clone-copy-cancel" style="margin-top:10px;">取消</button>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('#clone-copy-normal').onclick = function() {
      State.pendingCloneCopyOf = null;
      modal.remove();
      useSkill('illusion_clone');
    };
    modal.querySelectorAll('.clone-copy-char').forEach(b => {
      b.onclick = function() {
        State.pendingCloneCopyOf = b.dataset.cid;
        modal.remove();
        useSkill('illusion_clone');
      };
    });
    modal.querySelector('#clone-copy-cancel').onclick = function() { modal.remove(); };
    modal.addEventListener('click', function(e) { if (e.target === modal) modal.remove(); });
  }

  // ============ 李蝶4号分身：三式箭术模式选择 ============
  function showArrowUltModal() {
    const existing = $('arrow-ult-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'arrow-ult-modal';
    modal.className = 'modal-overlay-v2';
    modal.innerHTML = `
      <div class="modal-box-v2" onclick="event.stopPropagation()">
        <div class="modal-title-v2">🎯 三式箭术</div>
        <div class="modal-desc-v2">选择本次大招的箭术形态</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
          <button class="secondary-btn" id="arrow-ult-auto" style="text-align:left;padding:10px 12px;">
            🎯 <b>自瞄</b><br><span style="font-size:11px;opacity:.8;">3回合内每回合自动对攻击距离内所有敌人发射火矢</span>
          </button>
          <button class="secondary-btn" id="arrow-ult-explosion" style="text-align:left;padding:10px 12px;">
            💣 <b>爆炸箭</b><br><span style="font-size:11px;opacity:.8;">对4格内一个地块发射，周围2格敌人10伤+点燃5回合</span>
          </button>
          <button class="secondary-btn" id="arrow-ult-flash" style="text-align:left;padding:10px 12px;">
            ✨ <b>闪光箭</b><br><span style="font-size:11px;opacity:.8;">对5格内一个目标造成眩晕2回合</span>
          </button>
        </div>
        <button class="secondary-btn" style="width:100%;margin-top:10px;" id="arrow-ult-cancel">取消</button>
      </div>
    `;
    modal.addEventListener('click', () => {
      modal.remove();
      requestResumeTurnTimer();
    });
    document.body.appendChild(modal);

    const close = () => { modal.remove(); };
    $('arrow-ult-auto').onclick = (e) => {
      e.stopPropagation();
      close();
      AudioSystem.play('magic1');
      send('game_action', { action: 'use_skill', skillId: 'arrow_ult', mode: 'auto' });
      requestResumeTurnTimer();
    };
    $('arrow-ult-explosion').onclick = (e) => {
      e.stopPropagation();
      close();
      State.pendingUltMode = 'explosion';
      useSkill('arrow_ult');
    };
    $('arrow-ult-flash').onclick = (e) => {
      e.stopPropagation();
      close();
      State.pendingUltMode = 'flash';
      useSkill('arrow_ult');
    };
    $('arrow-ult-cancel').onclick = (e) => {
      e.stopPropagation();
      close();
      State.pendingUltMode = null;
      requestResumeTurnTimer();
    };
  }

  // ============ v33.94 李蝶三号大招：反物质核弹·引爆回合数选择 ============
  // 每回合基础伤害±30%（3回合40伤基准），冷却=引爆回合+2；蓄力越久爆发越高但冷却越长
  function showNukeFuseModal() {
    const existing = $('nuke-fuse-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'nuke-fuse-modal';
    modal.className = 'modal-overlay-v2';
    var opts = [
      { f: 2, dmg: 28, cd: 4 }, { f: 3, dmg: 40, cd: 5 },
      { f: 4, dmg: 52, cd: 6 }, { f: 5, dmg: 64, cd: 7 }
    ];
    var btns = opts.map(function (o) {
      return '<button class="secondary-btn" id="nuke-fuse-' + o.f + '" style="text-align:left;padding:10px 12px;">' +
        '☢️ <b>' + o.f + ' 回合引爆</b><br><span style="font-size:11px;opacity:.8;">基础伤害 ' + o.dmg +
        '（5格衰减+每层能量20%）· 冷却 ' + o.cd + ' 回合</span></button>';
    }).join('');
    modal.innerHTML = `
      <div class="modal-box-v2" onclick="event.stopPropagation()">
        <div class="modal-title-v2">☢️ 反物质核弹</div>
        <div class="modal-desc-v2">选择引爆倒计时——蓄力越久爆发越高，冷却也越长</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">${btns}</div>
        <button class="secondary-btn" style="width:100%;margin-top:10px;" id="nuke-fuse-cancel">取消</button>
      </div>
    `;
    modal.addEventListener('click', () => {
      modal.remove();
      State.pendingUltMode = null;
      requestResumeTurnTimer();
    });
    document.body.appendChild(modal);

    const close = () => { modal.remove(); };
    opts.forEach(function (o) {
      $('nuke-fuse-' + o.f).onclick = function (e) {
        e.stopPropagation();
        close();
        AudioSystem.play('magic1');
        State.pendingUltMode = o.f; // 数字，releaseSkillNow 通过 mode 字段下发
        useSkill('antimatter_nuke');
      };
    });
    $('nuke-fuse-cancel').onclick = function (e) {
      e.stopPropagation();
      close();
      State.pendingUltMode = null;
      requestResumeTurnTimer();
    };
  }

  // v33.96 李蝶一号【极炎震宗典】变身二选一弹窗
  function showLidie1TransformModal() {
    const existing = $('ld1-transform-modal');
    if (existing) existing.remove();
    const modal = document.createElement('div');
    modal.id = 'ld1-transform-modal';
    modal.className = 'modal-overlay-v2';
    var myP = (State.game && State.game.players || []).find(function (p) { return p.id === State.game.myId; });
    var energy = myP ? (myP.lidie1Energy || 0) : 0;
    if (energy < 100) {
      showToast('能量不足：每次造成伤害获得20能量，满100才能变身（当前' + energy + '/100）', 'error');
      requestResumeTurnTimer();
      return;
    }
    modal.innerHTML = `
      <div class="modal-box-v2" onclick="event.stopPropagation()">
        <div class="modal-title-v2">🔥 极炎震宗典</div>
        <div class="modal-desc-v2">能量已满！选择一种形态永久变身（本局不可再切换）</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
          <button class="secondary-btn" id="ld1-form-lieyan" style="text-align:left;padding:10px 12px;">
            🔥 <b>烈炎形态</b><br><span style="font-size:11px;opacity:.8;">攻7 甲4 血69 距2 · 烈焰冲锋/火圈/极炎霸体 · 大招烈炎空明斩（熔火横扫）</span>
          </button>
          <button class="secondary-btn" id="ld1-form-zidian" style="text-align:left;padding:10px 12px;">
            ⚡ <b>紫电形态</b><br><span style="font-size:11px;opacity:.8;">攻9 甲2 血40 距3 · 雷光突刺/凤穿花/雷影乱枪 · 大招极闪五雷杀（雷击+真伤）</span>
          </button>
        </div>
        <button class="secondary-btn" style="width:100%;margin-top:10px;" id="ld1-transform-cancel">取消</button>
      </div>
    `;
    modal.addEventListener('click', () => {
      modal.remove();
      State.pendingUltMode = null;
      requestResumeTurnTimer();
    });
    document.body.appendChild(modal);
    const close = () => { modal.remove(); };
    $('ld1-form-lieyan').onclick = function (e) {
      e.stopPropagation(); close(); AudioSystem.play('magic1');
      State.pendingUltMode = 'lieyan';
      useSkill('ld1_transcend');
    };
    $('ld1-form-zidian').onclick = function (e) {
      e.stopPropagation(); close(); AudioSystem.play('magic1');
      State.pendingUltMode = 'zidian';
      useSkill('ld1_transcend');
    };
    $('ld1-transform-cancel').onclick = function (e) {
      e.stopPropagation(); close(); State.pendingUltMode = null; requestResumeTurnTimer();
    };
  }

  // ============ v34.18 时间行者：时间穿梭·时段选择弹窗（正午~午夜） ============
  // 选择后立即施放并带 phase，服务端 ttSetTimePhase 广播 day_night_change → 同步左上角圆形时钟
  function showTimeJumpModal() {
    var existing = $('tt-time-jump-modal');
    if (existing) existing.remove();
    var opts = [
      { id: 'noon',      name: '中午（正午）', icon: '☀️', img: 'images/time/sun_noon.svg',      dot: 0 },
      { id: 'afternoon', name: '下午',        icon: '🌇', img: 'images/time/sun_afternoon.svg', dot: 1 },
      { id: 'dusk',      name: '黄昏',        icon: '🌆', img: 'images/time/sun_dusk.svg',      dot: 3 },
      { id: 'ziye',      name: '子夜',        icon: '🌃', img: 'images/time/moon_ziye.svg',     dot: 5 },
      { id: 'midnight',  name: '午夜',        icon: '🌙', img: 'images/time/moon_midnight.svg', dot: 6 }
    ];
    var btns = opts.map(function (o) {
      return '<button class="secondary-btn tt-time-opt" data-phase="' + o.id + '" style="text-align:left;padding:8px 12px;display:flex;align-items:center;gap:10px;">' +
        '<img src="' + o.img + '" alt="" style="width:26px;height:26px;object-fit:contain;">' +
        '<span><b>' + o.icon + ' ' + o.name + '</b><br><span style="font-size:11px;opacity:.8;">时钟 ' + o.dot + ' 点位 · 周围2格敌人各15伤害</span></span></button>';
    }).join('');
    var modal = document.createElement('div');
    modal.id = 'tt-time-jump-modal';
    modal.className = 'modal-overlay-v2';
    modal.innerHTML = `
      <div class="modal-box-v2" onclick="event.stopPropagation()">
        <div class="modal-title-v2">⏳ 时间穿梭</div>
        <div class="modal-desc-v2">选择正午到午夜的任意时间：对周围2格敌人造成15伤害，并同步左上角日相月相时钟</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;max-height:50vh;overflow-y:auto;">${btns}</div>
        <button class="secondary-btn" style="width:100%;margin-top:10px;" id="tt-time-jump-cancel">取消</button>
      </div>
    `;
    modal.addEventListener('click', function () {
      modal.remove();
      requestResumeTurnTimer();
    });
    document.body.appendChild(modal);
    var close = function () { modal.remove(); };
    modal.querySelectorAll('.tt-time-opt').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var phase = b.getAttribute('data-phase');
        close();
        AudioSystem.play('magic1');
        send('game_action', { action: 'use_skill', skillId: 'tt_time_jump', phase: phase });
        requestResumeTurnTimer();
      };
    });
    $('tt-time-jump-cancel').onclick = function (e) {
      e.stopPropagation(); close(); requestResumeTurnTimer();
    };
  }
  window.showTimeJumpModal = showTimeJumpModal;

  // ============ v34.18 时间行者：错乱时空·过去3回合选择弹窗 ============
  function showChaosTimelineModal() {
    var snaps = (State.game && State.game.timeSnapshots) || [];
    if (!snaps.length) {
      showToast('暂无可倒流的已结束回合', 'error');
      requestResumeTurnTimer();
      return;
    }
    var existing = $('tt-chaos-timeline-modal');
    if (existing) existing.remove();
    var btns = snaps.slice(-3).map(function (s) {
      return '<button class="secondary-btn tt-snapshot-opt" data-index="' + s.index + '" style="text-align:left;padding:10px 12px;">' +
        '🕰️ <b>第 ' + s.round + ' 回合</b><br><span style="font-size:11px;opacity:.8;">恢复该回合所有角色状态与位置 · 刷新队友大招 · 恢复队友30%生命</span></button>';
    }).join('');
    var modal = document.createElement('div');
    modal.id = 'tt-chaos-timeline-modal';
    modal.className = 'modal-overlay-v2';
    modal.innerHTML = `
      <div class="modal-box-v2" onclick="event.stopPropagation()">
        <div class="modal-title-v2">🕰️ 错乱时空</div>
        <div class="modal-desc-v2">回到过去3回合内任意一回合：恢复所有角色状态与位置，友方额外刷新大招并恢复30%生命</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;max-height:50vh;overflow-y:auto;">${btns}</div>
        <button class="secondary-btn" style="width:100%;margin-top:10px;" id="tt-chaos-timeline-cancel">取消</button>
      </div>
    `;
    modal.addEventListener('click', function () {
      modal.remove();
      requestResumeTurnTimer();
    });
    document.body.appendChild(modal);
    var close = function () { modal.remove(); };
    modal.querySelectorAll('.tt-snapshot-opt').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var idx = Number(b.getAttribute('data-index'));
        close();
        AudioSystem.play('magic1');
        send('game_action', { action: 'use_skill', skillId: 'tt_chaos_timeline', snapshotIndex: idx });
        requestResumeTurnTimer();
      };
    });
    $('tt-chaos-timeline-cancel').onclick = function (e) {
      e.stopPropagation(); close(); requestResumeTurnTimer();
    };
  }
  window.showChaosTimelineModal = showChaosTimelineModal;

  // ============ v33.54 芥末：傀儡类型选择弹窗（大招召唤 / 钢铁之心联系） ============
  function showMustardPuppetModal(purpose, availableKinds) {
    const existing = $('mustard-puppet-modal');
    if (existing) existing.remove();
    const all = [
      { kind: 'fire', icon: '🔥', name: '火傀儡', desc: '普攻5 / 血45 / 甲3 · 火焰突击：位移4格并点燃路径，CD1' },
      { kind: 'armored', icon: '💎', name: '武装傀儡', desc: '普攻3 / 血59 / 甲7 · 钻石工具：无视山脉阻挡与护甲' },
      { kind: 'dark', icon: '🖤', name: '黑暗石傀儡', desc: '普攻8 / 血45 / 甲3 · 红宝石剑：2格内15伤害，CD2' }
    ];
    const opts = (purpose === 'heart' && Array.isArray(availableKinds))
      ? all.filter(o => availableKinds.indexOf(o.kind) >= 0) : all;
    const modal = document.createElement('div');
    modal.id = 'mustard-puppet-modal';
    modal.className = 'modal-overlay-v2';
    modal.innerHTML = `
      <div class="modal-box-v2" onclick="event.stopPropagation()">
        <div class="modal-title-v2">🤖 ${purpose === 'heart' ? '钢铁之心 · 选择傀儡' : '傀儡召唤 · 选择类型'}</div>
        <div class="modal-desc-v2">${purpose === 'heart' ? '与场上一个傀儡建立联系，不同傀儡给予不同强化' : '选择要召唤的傀儡（傀儡每存活1回合，基础数值+20%）'}</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
          ${opts.map(o => `<button class="secondary-btn mustard-puppet-pick" data-kind="${o.kind}" style="text-align:left;padding:10px 12px;">
            ${o.icon} <b>${o.name}</b><br><span style="font-size:11px;opacity:.8;">${o.desc}</span>
          </button>`).join('')}
        </div>
        <button class="secondary-btn" style="width:100%;margin-top:10px;" id="mustard-puppet-cancel">取消</button>
      </div>
    `;
    modal.addEventListener('click', () => { modal.remove(); requestResumeTurnTimer(); });
    document.body.appendChild(modal);
    const close = () => { modal.remove(); };
    Array.prototype.forEach.call(modal.querySelectorAll('.mustard-puppet-pick'), btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const kind = btn.getAttribute('data-kind');
        close();
        State.pendingPuppetKind = kind;
        send('game_action', { action: 'use_skill', skillId: purpose === 'heart' ? 'mustard_heart' : 'mustard_summon', puppetKind: kind });
        State.pendingPuppetKind = null;
        requestResumeTurnTimer();
      };
    });
    $('mustard-puppet-cancel').onclick = (e) => {
      e.stopPropagation();
      close();
      requestResumeTurnTimer();
    };
  }

  function highlightSkillTargets(skillId) {
    clearHighlights();
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    if (!myPlayer) return;
    const px = myPlayer.position.x;
    const py = myPlayer.position.y;

    // v33.26 Chara：真刀/旋刀二段与屠杀的可选地块高亮
    if (skillId === 'chara_true_blade' || skillId === 'chara_genocide' || skillId === 'chara_spin_blade') {
      // v33.52：真刀二段位移斩击无视障碍物，建筑/山脉格也可作为方向落点
      const bcStage2 = skillId === 'chara_true_blade' && (State.charaCastStage || 1) === 2;
      const maxD = skillId === 'chara_genocide' ? 1 : skillId === 'chara_true_blade' && (State.charaCastStage || 1) === 2 ? 5 : 4;
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist < 1 || dist > maxD) continue;
          if (!(State.game.board[y] && State.game.board[y][x])) continue;
          if (!bcStage2 && isBuildingAtFE(x, y)) continue;
          highlightCell(x, y, 'move');
        }
      }
    }

    // v33.41 TV-壹：吸掌/蓄意轰拳可选方向（4格内），抱摔落点（3格内空地）
    // v33.42 TV满潜：三项技能距离 +1（高亮范围同步服务端）
    if (skillId === 'tv_grab' || skillId === 'tv_charged_fist' || skillId === 'tv_suplex') {
      const tvPotBonus = ((myPlayer.character && myPlayer.character.potentialMax) || myPlayer.potentialMax) ? 1 : 0;
      const tvRange = (skillId === 'tv_suplex' ? 3 : 4) + tvPotBonus;
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist < 1 || dist > tvRange) continue;
          if (!(State.game.board[y] && State.game.board[y][x]) || isBuildingAtFE(x, y)) continue;
          if (skillId === 'tv_suplex') {
            const taken = State.game.players.some(p => p.alive && p.id !== myPlayer.id && p.position.x === x && p.position.y === y) ||
              (State.game.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === x && s.position.y === y);
            if (taken) continue;
          }
          highlightCell(x, y, skillId === 'tv_suplex' ? 'move' : 'attack');
        }
      }
    }

    // v33.50 香蕉猫：星辰突刺高亮3格内可位移落点；午夜斩击仍高亮3格内敌人
    if (skillId === 'star_thrust') {
      for (var stHx = 0; stHx < boardCols(); stHx++) {
        for (var stHy = 0; stHy < boardRows(); stHy++) {
          var stHd = Math.abs(stHx - px) + Math.abs(stHy - py);
          if (stHd < 1 || stHd > 3 || isBuildingAtFE(stHx, stHy)) continue;
          if ((State.game.players || []).some(function (p) { return p && p.alive && p.position && p.position.x === stHx && p.position.y === stHy; })) continue;
          highlightCell(stHx, stHy, 'move');
        }
      }
    }
    if (skillId === 'midnight_slash') {
      (State.game.players || []).forEach(function (p) {
        if (!p.alive || p.id === myPlayer.id || !p.position) return;
        if (feSameTeam(p, myPlayer)) return;
        if (Math.abs(p.position.x - px) + Math.abs(p.position.y - py) <= 3) {
          const cellEl = document.querySelector('.board-cell[data-x="' + p.position.x + '"][data-y="' + p.position.y + '"]');
          if (cellEl) cellEl.classList.add('skill-range-danger');
          const piece = $('piece-' + p.id);
          const panel = $('panel-' + p.id);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }

    // v33.55 香蕉猫大招月辉坠星也加入3格内敌人高亮；v33.54 河豚乔弹跳 / 芥末傀儡之臂同
    if (skillId === 'puffer_bounce' || skillId === 'mustard_arm' || skillId === 'moonfall') {
      (State.game.players || []).forEach(function (p) {
        if (!p.alive || p.id === myPlayer.id || !p.position || feSameTeam(p, myPlayer)) return;
        if (Math.abs(p.position.x - px) + Math.abs(p.position.y - py) <= 3) {
          const cellEl = document.querySelector('.board-cell[data-x="' + p.position.x + '"][data-y="' + p.position.y + '"]');
          if (cellEl) cellEl.classList.add('skill-range-danger');
          const piece = $('piece-' + p.id);
          const panel = $('panel-' + p.id);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }
    // v34.18 时间行者：传送门落点高亮 5 格内空地块
    if (skillId === 'tt_portal') {
      for (var tpX = 0; tpX < boardCols(); tpX++) {
        for (var tpY = 0; tpY < boardRows(); tpY++) {
          var tpD = Math.abs(tpX - px) + Math.abs(tpY - py);
          if (tpD < 1 || tpD > 5 || !State.game.board[tpY] || !State.game.board[tpY][tpX]) continue;
          if (isBuildingAtFE(tpX, tpY)) continue;
          highlightCell(tpX, tpY, 'move');
        }
      }
    }
    if (skillId === 'puffer_wave') {
      for (let wx = 0; wx < boardCols(); wx++) {
        for (let wy = 0; wy < boardRows(); wy++) {
          const wd = Math.abs(wx - px) + Math.abs(wy - py);
          if (wd >= 1 && wd <= 2 && State.game.board[wy] && State.game.board[wy][wx]) highlightCell(wx, wy, 'move');
        }
      }
    }
    // 芥末傀儡重砸：3格内可指定地块（武装傀儡可无视山脉）
    if (skillId === 'mustard_slam') {
      const myPuppet = (State.game.summons || []).find(s => s && s.hp > 0 && s.type === 'mustard_puppet' && s.ownerId === myPlayer.id);
      const ignoreTerrain = !!(myPuppet && myPuppet.puppetKind === 'armored');
      for (let sx = 0; sx < boardCols(); sx++) {
        for (let sy = 0; sy < boardRows(); sy++) {
          const sd = Math.abs(sx - px) + Math.abs(sy - py);
          if (sd < 1 || sd > 3 || !State.game.board[sy] || !State.game.board[sy][sx]) continue;
          if (!ignoreTerrain && isBuildingAtFE(sx, sy)) continue;
          highlightCell(sx, sy, 'attack');
        }
      }
    }

    if (skillId === 'ender_pearl') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist >= 1 && dist <= 4 && (State.game.board[y] && State.game.board[y][x]) && !isBuildingAtFE(x, y)) {
            highlightCell(x, y, 'move');
          }
        }
      }
    }

    if (skillId === 'grant_shield') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist >= 1 && dist <= 2 && (State.game.board[y] && State.game.board[y][x]) && !isBuildingAtFE(x, y)) {
            highlightCell(x, y, 'move');
          }
        }
      }
    }

    // v32.4 暮色巫妖王：瞬移（4格内任意空格，无视地形）
    if (skillId === 'blink_teleport') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist < 1 || dist > 4) continue;
          if (!(State.game.board[y] && State.game.board[y][x]) || isBuildingAtFE(x, y)) continue;
          const occupant = State.game.players.some(p => p.alive && p.id !== myPlayer.id && p.position.x === x && p.position.y === y) ||
            (State.game.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === x && s.position.y === y);
          if (!occupant) highlightCell(x, y, 'move');
        }
      }
    }

    // 李蝶4号分身：火矢(5格落点，有敌人标红) / 瞬步(2格落点) / 爆炸箭(4格落点) / 闪光箭(5格敌人)
    if (skillId === 'fire_arrow' || skillId === 'blink_step' || (skillId === 'arrow_ult' && State.pendingUltMode === 'explosion')) {
      const hlRange = skillId === 'fire_arrow' ? 5 : skillId === 'blink_step' ? 2 : 4;
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist < 1 || dist > hlRange) continue;
          if (!(State.game.board[y] && State.game.board[y][x]) || isBuildingAtFE(x, y)) continue;
          const enemyHere = State.game.players.some(p => p.alive && p.id !== myPlayer.id && !feSameTeam(p, myPlayer) && p.position.x === x && p.position.y === y);
          if (enemyHere) {
            highlightCell(x, y, 'danger');
          } else if (skillId === 'blink_step') {
            const occupant = State.game.players.some(p => p.alive && p.id !== myPlayer.id && p.position.x === x && p.position.y === y);
            if (!occupant) highlightCell(x, y, 'move');
          } else if (skillId === 'fire_arrow') {
            highlightCell(x, y, 'move');
          } else {
            highlightCell(x, y, 'danger');
          }
        }
      }
    }

    // v33.85 战神之刃形态：旋风斩(3格位移落点) / 重劈(3格敌人标红)
    if (skillId === 'wg_whirlwind' || skillId === 'wg_heavy_chop') {
      const wgRange = 3;
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist < 1 || dist > wgRange) continue;
          if (!(State.game.board[y] && State.game.board[y][x])) continue;
          if (skillId === 'wg_whirlwind') {
            if (State.game.board[y][x].passable === false || isBuildingAtFE(x, y)) continue;
            if (State.game.players.some(p => p.alive && p.position.x === x && p.position.y === y)) continue;
            if ((State.game.summons || []).some(s => s.hp > 0 && s.position.x === x && s.position.y === y)) continue;
            highlightCell(x, y, 'move');
          } else {
            const foe = State.game.players.some(p => p.alive && p.id !== myPlayer.id && !feSameTeam(p, myPlayer) && p.position.x === x && p.position.y === y);
            if (foe) highlightCell(x, y, 'danger');
          }
        }
      }
    }

    // v34.35 死灵骑士 / Him（动画人生）选点高亮
    if (skillId === 'nk_death_blade' || skillId === 'nk_phantom_charge' || skillId === 'him_thunder_fall') {
      const nkRange = skillId === 'nk_death_blade' ? 3 : (skillId === 'nk_phantom_charge' ? 3 : 4);
      for (let x = 0; x < boardCols(); x++) for (let y = 0; y < boardRows(); y++) {
        const d = Math.abs(x - px) + Math.abs(y - py);
        if (d < 1 || d > nkRange) continue;
        if (!(State.game.board[y] && State.game.board[y][x])) continue;
        highlightCell(x, y, d === 1 ? 'danger' : 'move');
      }
    }
    // v1.0.2 血眼Herobrine：黑曜石刺（横竖方向前4格）/ 黑曜石柱（4格菱形落点）/ 幽灵马冲锋（横竖方向4格）
    if (skillId === 'hb_spike' || skillId === 'pk_horse_charge') {
      const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      dirs.forEach(dv => {
        for (let i = 1; i <= 4; i++) {
          const nx = px + dv[0] * i, ny = py + dv[1] * i;
          if (nx < 0 || ny < 0 || nx >= boardCols() || ny >= boardRows()) break;
          if (!(State.game.board[ny] && State.game.board[ny][nx])) break;
          const foe = State.game.players.some(p => p.alive && p.id !== myPlayer.id && !feSameTeam(p, myPlayer) && p.position.x === nx && p.position.y === ny);
          highlightCell(nx, ny, foe ? 'danger' : 'move');
        }
      });
    }
    if (skillId === 'hb_pillar') {
      for (let x = 0; x < boardCols(); x++) for (let y = 0; y < boardRows(); y++) {
        const d = Math.abs(x - px) + Math.abs(y - py);
        if (d < 1 || d > 4) continue;
        if (!(State.game.board[y] && State.game.board[y][x])) continue;
        if (State.game.board[y][x].id === 'obsidian_pillar') continue;
        const foe = State.game.players.some(p => p.alive && p.id !== myPlayer.id && !feSameTeam(p, myPlayer) && p.position.x === x && p.position.y === y);
        highlightCell(x, y, foe ? 'danger' : 'move');
      }
    }
    // v34.34 溺尸王（战神之刃）·雷击（4格落点，有敌人标红）
    if (skillId === 'wg_thunder_strike') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist < 1 || dist > 4) continue;
          if (!(State.game.board[y] && State.game.board[y][x])) continue;
          const enemyHere = State.game.players.some(p => p.alive && p.id !== myPlayer.id && !feSameTeam(p, myPlayer) && p.position.x === x && p.position.y === y);
          highlightCell(x, y, enemyHere ? 'danger' : 'move');
        }
      }
    }

    // v32.31 溺尸王：引雷(4格落点，有敌人标红) / 激流(6格冲浪落点，地形可通行且落点无人)
    if (skillId === 'lightning_rod' || skillId === 'riptide') {
      const dkRange = skillId === 'lightning_rod' ? 4 : 6;
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist < 1 || dist > dkRange) continue;
          if (!(State.game.board[y] && State.game.board[y][x]) || isBuildingAtFE(x, y)) continue;
          if (skillId === 'riptide' && State.game.board[y][x].passable === false) continue;
          if (skillId === 'riptide' && State.game.players.some(p => p.alive && p.id !== myPlayer.id && p.position.x === x && p.position.y === y)) continue;
          const enemyHere = State.game.players.some(p => p.alive && p.id !== myPlayer.id && !feSameTeam(p, myPlayer) && p.position.x === x && p.position.y === y);
          highlightCell(x, y, enemyHere && skillId === 'lightning_rod' ? 'danger' : 'move');
        }
      }
    }

    // v1.0.3 薇薇安：神出鬼没(4格内队友格标绿) / 方向树(3格落点，可通行空格)
    if (skillId === 'vv_blink' || skillId === 'vv_tree') {
      const vvRange = skillId === 'vv_blink' ? 4 : 3;
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist < 1 || dist > vvRange) continue;
          if (!(State.game.board[y] && State.game.board[y][x])) continue;
          if (skillId === 'vv_tree' && (isBuildingAtFE(x, y) || State.game.board[y][x].passable === false)) continue;
          const allyHere = skillId === 'vv_blink' && State.game.players.some(p => p.alive && p.id !== myPlayer.id && feSameTeam(p, myPlayer) && p.position.x === x && p.position.y === y);
          const occupiedHere = State.game.players.some(p => p.alive && p.position.x === x && p.position.y === y);
          if (skillId === 'vv_blink') {
            if (allyHere) highlightCell(x, y, 'heal');
          } else {
            if (!occupiedHere) highlightCell(x, y, 'move');
          }
        }
      }
    }

    // v33.78 李蝶三号分身：黑洞能量体(4格落点) / 反物质核弹(8格落点)
    if (skillId === 'blackhole_orb' || skillId === 'antimatter_nuke') {
      const ld3Range = skillId === 'blackhole_orb' ? 4 : 8;
      const occupiedByField = (x, y) => (State.game.ld3Fields || []).some(f => f.x === x && f.y === y);
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist < 1 || dist > ld3Range) continue;
          if (!(State.game.board[y] && State.game.board[y][x]) || isBuildingAtFE(x, y)) continue;
          if (occupiedByField(x, y)) continue;
          highlightCell(x, y, 'move');
        }
      }
    }

    // v32.32 冰术师：冰块冲击(4格落点，有敌人标红) / 冰冰冰(v32.34弹射冰块：2格内敌人或冰山地形)
    if (skillId === 'ice_chunk_impact' || skillId === 'ice_ult') {
      const imRange = skillId === 'ice_chunk_impact' ? 4 : 2;
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist < 1 || dist > imRange) continue;
          const cellData = State.game.board[y] && State.game.board[y][x];
          if (!cellData || isBuildingAtFE(x, y)) continue;
          const enemyHere = State.game.players.some(p => p.alive && p.id !== myPlayer.id && !feSameTeam(p, myPlayer) && p.position.x === x && p.position.y === y);
          const isIce = cellData.id === 'ice';
          if (skillId === 'ice_chunk_impact') {
            highlightCell(x, y, enemyHere ? 'danger' : 'move');
          } else {
            // 冰冰冰：只高亮敌人所在格或冰山格
            if (enemyHere || isIce) highlightCell(x, y, 'danger');
          }
        }
      }
    }

    // v32.41 苦力怕魂移：高亮自己的复制体
    if (skillId === 'creeper_soul_swap') {
      (State.game.summons || []).forEach(function(sm) {
        if (sm.type !== 'creeper_clone' || sm.ownerId !== myPlayer.id || sm.hp <= 0) return;
        highlightCell(sm.position.x, sm.position.y, 'move');
      });
    }

    // v32.66 Mr.colder：戳刺（3格内落点高亮；落点前方一格有敌人标红）
    if (skillId === 'poke_dash') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const pdD = Math.abs(x - px) + Math.abs(y - py);
          if (pdD < 1 || pdD > 3) continue;
          if (!(State.game.board[y] && State.game.board[y][x]) || isBuildingAtFE(x, y)) continue;
          if (State.game.players.some(p => p.alive && p.id !== myPlayer.id && p.position.x === x && p.position.y === y)) continue;
          highlightCell(x, y, 'move');
          const pdFx = x + Math.sign(x - px), pdFy = y + Math.sign(y - py);
          const pdFoe = State.game.players.some(p => p.alive && p.id !== myPlayer.id && !feSameTeam(p, myPlayer) && p.position.x === pdFx && p.position.y === pdFy);
          if (pdFoe) highlightCell(pdFx, pdFy, 'danger');
        }
      }
    }

    // v32.83 李蝶二号分身：一闪(4格内敌人标红) / 突刺(1~5格落点) / 刀锋(1~3格方向格)
    if (skillId === 'blink_strike') {
      State.game.players.forEach(t => {
        if (!t.alive || t.id === myPlayer.id || feSameTeam(t, myPlayer)) return;
        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= 4) {
          highlightCell(t.position.x, t.position.y, 'danger');
          const l2Piece = $(`piece-${t.id}`);
          if (l2Piece) l2Piece.classList.add('targetable');
          const l2Panel = $(`panel-${t.id}`);
          if (l2Panel) l2Panel.classList.add('targetable');
        }
      });
    }
    if (skillId === 'dash_slash') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const l2D = Math.abs(x - px) + Math.abs(y - py);
          if (l2D < 1 || l2D > 5) continue;
          if (!(State.game.board[y] && State.game.board[y][x]) || isBuildingAtFE(x, y)) continue;
          if (State.game.players.some(p => p.alive && p.id !== myPlayer.id && p.position.x === x && p.position.y === y)) continue;
          highlightCell(x, y, 'move');
        }
      }
    }
    if (skillId === 'blade_edge') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const l2Cheb = Math.max(Math.abs(x - px), Math.abs(y - py));
          if (l2Cheb < 1 || l2Cheb > 3) continue;
          if (isBuildingAtFE(x, y)) continue;
          highlightCell(x, y, 'move');
        }
      }
    }

    // v32.40 流浪者：落霜(4格落点) / 细雪(4格内敌人标红)
    if (skillId === 'frost_fall') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const ffDist = Math.abs(x - px) + Math.abs(y - py);
          if (ffDist < 1 || ffDist > 4) continue;
          if (isBuildingAtFE(x, y)) continue;
          highlightCell(x, y, 'move');
        }
      }
    }
    if (skillId === 'fine_snow') {
      State.game.players.forEach(t => {
        if (!t.alive || t.id === myPlayer.id || feSameTeam(t, myPlayer)) return;
        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= 4) highlightCell(t.position.x, t.position.y, 'danger');
      });
    }

    // v32.60 末影龙：龙息(5格落点) / 冲撞(3格落点) / 吐出(2格落点)
    if (skillId === 'ender_breath' || skillId === 'dragon_ram' || skillId === 'spit_out') {
      const edRange = skillId === 'ender_breath' ? 5 : (skillId === 'dragon_ram' ? 3 : 2);
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const edDist = Math.abs(x - px) + Math.abs(y - py);
          if (edDist < (skillId === 'ender_breath' ? 1 : 1) || edDist > edRange) continue;
          if (isBuildingAtFE(x, y)) continue;
          highlightCell(x, y, 'move');
        }
      }
    }
    if (skillId === 'devour') {
      State.game.players.forEach(t => {
        if (!t.alive || t.id === myPlayer.id || feSameTeam(t, myPlayer) || t.devouredBy || t.isBoss) return;
        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= 3) {
          highlightCell(t.position.x, t.position.y, 'danger');
          // v32.70 棋子加 targetable：否则棋子层 pointer-events:none，触屏/鼠标都点不中
          const dvPiece = $(`piece-${t.id}`);
          if (dvPiece) dvPiece.classList.add('targetable');
          const dvPanel = $(`panel-${t.id}`);
          if (dvPanel) dvPanel.classList.add('targetable');
        }
      });
      (State.game.summons || []).forEach(s => {
        if (s.hp <= 0) return;
        const sOwner = State.game.players.find(p => p.id === s.ownerId);
        if (sOwner && !feSameTeam(sOwner, myPlayer)) {
          if (Math.abs(s.position.x - px) + Math.abs(s.position.y - py) <= 3) {
            highlightCell(s.position.x, s.position.y, 'danger');
            const dvSum = $(`summon-${s.id}`);
            if (dvSum) dvSum.classList.add('targetable');
          }
        }
      });
    }

    // v32.42 罪烨：炎斩方向格（周围1~3格）/ 焚烬目标（3格内敌人标红）
    if (skillId === 'flame_slash') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const zyDx = x - px, zyDy = y - py;
          const zyCheb = Math.max(Math.abs(zyDx), Math.abs(zyDy));
          if (zyCheb < 1 || zyCheb > 3) continue;
          if (isBuildingAtFE(x, y)) continue;
          highlightCell(x, y, 'move');
        }
      }
    }
    if (skillId === 'ash_burn') {
      State.game.players.forEach(t => {
        if (!t.alive || t.id === myPlayer.id || feSameTeam(t, myPlayer)) return;
        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= 3) highlightCell(t.position.x, t.position.y, 'danger');
      });
    }
    // v32.35 德鲁伊毒箭：4格内敌人（含敌方召唤物）标红
    if (skillId === 'poison_arrow') {
      State.game.players.forEach(t => {
        if (!t.alive || t.id === myPlayer.id || feSameTeam(t, myPlayer)) return;
        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= 4) highlightCell(t.position.x, t.position.y, 'danger');
      });
      (State.game.summons || []).forEach(s => {
        if (s.hp <= 0) return;
        const sOwner = State.game.players.find(p => p.id === s.ownerId);
        if (sOwner && !feSameTeam(sOwner, myPlayer)) {
          if (Math.abs(s.position.x - px) + Math.abs(s.position.y - py) <= 4) highlightCell(s.position.x, s.position.y, 'danger');
        }
      });
    }

    if (skillId === 'impact_shot' || (skillId === 'arrow_ult' && State.pendingUltMode === 'flash')) {
      State.game.players.forEach(target => {
        if (!target.alive || target.id === myPlayer.id) return;
        if (feSameTeam(target, myPlayer)) return;
        const dist = Math.abs(px - target.position.x) + Math.abs(py - target.position.y);
        if (dist <= 5) {
          const cellEl = document.querySelector(`.board-cell[data-x="${target.position.x}"][data-y="${target.position.y}"]`);
          if (cellEl) cellEl.classList.add('skill-range-danger');
          const piece = $(`piece-${target.id}`);
          const panel = $(`panel-${target.id}`);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }

    if (skillId === 'storm_flight') {
      // 凋灵风暴·飞行：高亮5格内落点（无视地形，但不可落在吞噬格/占用格上）
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist < 1 || dist > 5) continue;
          const cellData = State.game.board[y] && State.game.board[y][x];
          if (!cellData) continue;
          const isAbsorbed = cellData.absorbed || (State.game.absorbedTiles || []).some(t => t.x === x && t.y === y);
          if (isAbsorbed) continue;
          if (isBuildingAtFE(x, y)) continue;
          const occupant = State.game.players.some(p => p.alive && p.id !== myPlayer.id && p.position.x === x && p.position.y === y)
            || (State.game.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === x && s.position.y === y);
          if (occupant) continue;
          highlightCell(x, y, 'move');
        }
      }
    }

    if (skillId === 'flash_dash') {
      // 闪现：高亮3格内所有可位移的地图块
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist >= 1 && dist <= 3 && (State.game.board[y] && State.game.board[y][x]) && !isBuildingAtFE(x, y)) {
            const occupant = State.game.players.some(p => p.alive && p.id !== myPlayer.id && p.position.x === x && p.position.y === y);
            if (!occupant) highlightCell(x, y, 'move');
          }
        }
      }
    }

    // v32.8 幻术师：幻术分身（本体纵横3格内落点，丝线预览）
    if (skillId === 'illusion_clone') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dxC = x - px, dyC = y - py;
          if (dxC !== 0 && dyC !== 0) continue;
          const dist = Math.abs(dxC) + Math.abs(dyC);
          if (dist < 1 || dist > 3) continue;
          if (!(State.game.board[y] && State.game.board[y][x]) || isBuildingAtFE(x, y)) continue;
          const occupant = State.game.players.some(p => p.alive && p.position.x === x && p.position.y === y)
            || (State.game.summons || []).some(s => s.hp > 0 && !s.ghost && s.position.x === x && s.position.y === y);
          if (occupant) continue;
          highlightCell(x, y, 'move');
        }
      }
    }

    // v32.8 幻术师：幻术之箭（3格内敌人）/ 回魂（3格内敌人）
    if (skillId === 'illusion_arrow' || skillId === 'soul_recoil') {
      State.game.players.forEach(target => {
        if (!target.alive || target.id === myPlayer.id) return;
        if (feSameTeam(target, myPlayer)) return;
        const dist = Math.abs(px - target.position.x) + Math.abs(py - target.position.y);
        if (dist <= 3) {
          const piece = $(`piece-${target.id}`);
          const panel = $(`panel-${target.id}`);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }

    // v32.7 执行之龙（终焉之力变身可用）：龙息高亮4格内落点
    if (skillId === 'dragon_breath') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist < 1 || dist > 4) continue;
          if (!(State.game.board[y] && State.game.board[y][x])) continue;
          highlightCell(x, y, 'move');
        }
      }
    }

    // v32.7 执行之龙：冲撞高亮5格内敌人
    if (skillId === 'dragon_charge') {
      State.game.players.forEach(target => {
        if (!target.alive || target.id === myPlayer.id) return;
        if (feSameTeam(target, myPlayer)) return;
        const dist = Math.abs(px - target.position.x) + Math.abs(py - target.position.y);
        if (dist <= 5) {
          const cellEl = document.querySelector(`.board-cell[data-x="${target.position.x}"][data-y="${target.position.y}"]`);
          if (cellEl) cellEl.classList.add('skill-range-danger');
          const piece = $(`piece-${target.id}`);
          const panel = $(`panel-${target.id}`);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }

    if (skillId === 'blood_strike' || skillId === 'demon_eye') {
      // 血袭(4格)/魔眼(3格)：高亮范围内敌人（v30.3：队友不再标为可选）
      const bsRange = skillId === 'blood_strike' ? 4 : 3;
      State.game.players.forEach(target => {
        if (!target.alive || target.id === myPlayer.id) return;
        if (feSameTeam(target, myPlayer)) return;
        const dist = Math.abs(px - target.position.x) + Math.abs(py - target.position.y);
        if (dist <= bsRange) {
          const cellEl = document.querySelector(`.board-cell[data-x="${target.position.x}"][data-y="${target.position.y}"]`);
          if (cellEl) cellEl.classList.add('skill-range-danger');
          const piece = $(`piece-${target.id}`);
          const panel = $(`panel-${target.id}`);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }

    if (skillId === 'blood_assault') {
      // 血袭突刺：高亮3格内落点；有敌人的直线格子标红提示贯穿路径
      const myEnemyIds = new Set();
      State.game.players.forEach(p => {
        if (p.alive && p.id !== myPlayer.id && !(feTeamMode() && p.team === myPlayer.team)) myEnemyIds.add(p.id);
      });
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist >= 1 && dist <= 3 && (State.game.board[y] && State.game.board[y][x]) && !isBuildingAtFE(x, y)) {
            const occupant = State.game.players.some(p => p.alive && p.id !== myPlayer.id && p.position.x === x && p.position.y === y);
            if (occupant) continue;
            // 简易直线判定：同行/同列/对角线（与Bresenham路径近似），路径上有敌人用danger高亮
            const sameLine = (x === px || y === py || Math.abs(x - px) === Math.abs(y - py));
            highlightCell(x, y, sameLine ? 'danger' : 'move');
          }
        }
      }
      void myEnemyIds;
    }

    if (skillId === 'form_strike') {
      // A营双形态：破防=高亮3格内落点（直线格子标红提示贯穿路径）；猛击=高亮2格内敌人
      if ((myPlayer.formState || 'break') === 'smash') {
        State.game.players.forEach(target => {
          if (!target.alive || target.id === myPlayer.id) return;
          if (feSameTeam(target, myPlayer)) return;
          const dist = Math.abs(px - target.position.x) + Math.abs(py - target.position.y);
          if (dist <= 2) {
            const cellEl = document.querySelector(`.board-cell[data-x="${target.position.x}"][data-y="${target.position.y}"]`);
            if (cellEl) cellEl.classList.add('skill-range-danger');
            const piece = $(`piece-${target.id}`);
            const panel = $(`panel-${target.id}`);
            if (piece) piece.classList.add('targetable');
            if (panel) panel.classList.add('targetable');
          }
        });
      } else {
        for (let x = 0; x < boardCols(); x++) {
          for (let y = 0; y < boardRows(); y++) {
            const dist = Math.abs(x - px) + Math.abs(y - py);
            if (dist >= 1 && dist <= 3 && (State.game.board[y] && State.game.board[y][x]) && !isBuildingAtFE(x, y)) {
              const occupant = State.game.players.some(p => p.alive && p.id !== myPlayer.id && p.position.x === x && p.position.y === y);
              if (occupant) continue;
              const sameLine = (x === px || y === py || Math.abs(x - px) === Math.abs(y - py));
              highlightCell(x, y, sameLine ? 'danger' : 'move');
            }
          }
        }
      }
    }

    if (skillId === 'wither_skull') {
      // 凋灵之首：高亮4格内所有地块；敌人所在格及周围1格标红提示爆炸范围
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist >= 1 && dist <= 4 && (State.game.board[y] && State.game.board[y][x]) && !isBuildingAtFE(x, y)) {
            highlightCell(x, y, 'move');
          }
        }
      }
      State.game.players.forEach(t => {
        if (!t.alive || t.id === myPlayer.id) return;
        if (feSameTeam(t, myPlayer)) return;
        const cellEl = document.querySelector(`.board-cell[data-x="${t.position.x}"][data-y="${t.position.y}"]`);
        if (cellEl) cellEl.classList.add('skill-range-danger');
      });
    }

    if (skillId === 'charge_dash') {
      // 冲撞：高亮3格内落点；直线格子标红提示沿途凋零
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist >= 1 && dist <= 3 && (State.game.board[y] && State.game.board[y][x]) && !isBuildingAtFE(x, y)) {
            const occupant = State.game.players.some(p => p.alive && p.id !== myPlayer.id && p.position.x === x && p.position.y === y);
            if (occupant) continue;
            const sameLine = (x === px || y === py || Math.abs(x - px) === Math.abs(y - py));
            highlightCell(x, y, sameLine ? 'danger' : 'move');
          }
        }
      }
    }

    if (skillId === 'blade_mark' || skillId === 'reel_blade') {
      // 剑锋/回刀：高亮3格内敌人（回刀限同行/列；v30.3：队友不再标为可选）
      State.game.players.forEach(target => {
        if (!target.alive || target.id === myPlayer.id) return;
        if (feSameTeam(target, myPlayer)) return;
        const dist = Math.abs(px - target.position.x) + Math.abs(py - target.position.y);
        if (skillId === 'reel_blade' && target.position.x !== px && target.position.y !== py) return;
        if (dist <= 3) {
          const cellEl = document.querySelector(`.board-cell[data-x="${target.position.x}"][data-y="${target.position.y}"]`);
          if (cellEl) cellEl.classList.add('skill-range-danger');
          const piece = $(`piece-${target.id}`);
          const panel = $(`panel-${target.id}`);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }

    // v32.17 刹：合金弯刀/横踢打击——高亮3格内敌人（单体目标）
    if (skillId === 'alloy_blade' || skillId === 'round_kick') {
      State.game.players.forEach(target => {
        if (!target.alive || target.id === myPlayer.id) return;
        if (feSameTeam(target, myPlayer)) return;
        const dist = Math.abs(px - target.position.x) + Math.abs(py - target.position.y);
        if (dist <= 3) {
          const cellEl = document.querySelector(`.board-cell[data-x="${target.position.x}"][data-y="${target.position.y}"]`);
          if (cellEl) cellEl.classList.add('skill-range-danger');
          const piece = $(`piece-${target.id}`);
          const panel = $(`panel-${target.id}`);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }

    // v32.23 白昼·合金匕首：高亮同行/列4格内敌人（直线贯穿）
    if (skillId === 'alloy_dagger') {
      State.game.players.forEach(target => {
        if (!target.alive || target.id === myPlayer.id) return;
        if (feSameTeam(target, myPlayer)) return;
        if (target.position.x !== px && target.position.y !== py) return;
        const dist = Math.abs(px - target.position.x) + Math.abs(py - target.position.y);
        if (dist <= 4) {
          const cellEl = document.querySelector(`.board-cell[data-x="${target.position.x}"][data-y="${target.position.y}"]`);
          if (cellEl) cellEl.classList.add('skill-range-danger');
          const piece = $(`piece-${target.id}`);
          const panel = $(`panel-${target.id}`);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }

    // v32.23 白昼·斩击：高亮自身周围2格（AOE范围提示）
    if (skillId === 'slash_strike' || skillId === 'fishing_rod') {
      const aoeR = skillId === 'slash_strike' ? 2 : 5;
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist <= aoeR && dist > 0 && (State.game.board[y] && State.game.board[y][x])) {
            highlightCell(x, y, 'danger');
          }
        }
      }
    }

    // v32.17 刹·连斩：高亮自身周围2格（发动范围提示）
    if (skillId === 'blade_dance') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist <= 2 && (State.game.board[y] && State.game.board[y][x])) {
            highlightCell(x, y, 'danger');
          }
        }
      }
    }

    if (skillId === 'gale_dash') {
      // 腥风：高亮相邻4格空地块；敌人周围1格标红提示眩晕范围
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist !== 1 || !(State.game.board[y] && State.game.board[y][x]) || isBuildingAtFE(x, y)) continue;
          const occupant = State.game.players.some(p => p.alive && p.id !== myPlayer.id && p.position.x === x && p.position.y === y);
          if (!occupant) highlightCell(x, y, 'move');
        }
      }
      State.game.players.forEach(t => {
        if (!t.alive || t.id === myPlayer.id) return;
        if (feSameTeam(t, myPlayer)) return;
        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= 2) {
          const cellEl = document.querySelector(`.board-cell[data-x="${t.position.x}"][data-y="${t.position.y}"]`);
          if (cellEl) cellEl.classList.add('skill-range-danger');
        }
      });
    }

    if (skillId === 'flash_blade') {
      // 瞬身刀：高亮直线4格内落点（直线格子标红提示斩击范围）
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist >= 1 && dist <= 4 && (x === px || y === py) && (State.game.board[y] && State.game.board[y][x]) && !isBuildingAtFE(x, y)) {
            const occupant = State.game.players.some(p => p.alive && p.id !== myPlayer.id && p.position.x === x && p.position.y === y);
            if (occupant) continue;
            highlightCell(x, y, 'danger');
          }
        }
      }
    }

    if (skillId === 'minecart') {
      // v32.92 矿车：高亮上下左右相邻格（选择冲刺方向）
      [[0,-1],[0,1],[-1,0],[1,0]].forEach(d => {
        const nx = px + d[0], ny = py + d[1];
        if (nx >= 0 && nx < boardCols() && ny >= 0 && ny < boardRows() && State.game.board[ny] && State.game.board[ny][nx]) {
          highlightCell(nx, ny, 'danger');
        }
      });
    }

    if (skillId === 'sneeze_cannon') {
      // v1.0 方向修复：喷嚏炮此前完全没有方向高亮，玩家点斜角格会被主轴归一化到"意想不到"的方向，
      // 看起来就像技能朝错方向发射。这里明确高亮横竖四条射线，选点与结算方向完全一致。
      [[0,-1],[0,1],[-1,0],[1,0]].forEach(function (d) {
        for (var i = 1; i <= Math.max(boardCols(), boardRows()); i++) {
          var nx = px + d[0] * i, ny = py + d[1] * i;
          if (nx < 0 || nx >= boardCols() || ny < 0 || ny >= boardRows()) break;
          if (!(State.game.board[ny] && State.game.board[ny][nx])) continue;
          highlightCell(nx, ny, 'danger');
          var scCell = document.querySelector('.board-cell[data-x="' + nx + '"][data-y="' + ny + '"]');
          if (scCell) scCell.classList.add('skill-dir-cell');
        }
      });
    }

    if (skillId === 'flying_knife') {
      State.game.players.forEach(target => {
        if (!target.alive || target.id === myPlayer.id) return;
        const dist = Math.abs(px - target.position.x) + Math.abs(py - target.position.y);
        if (dist <= 3) {
          const cellEl = document.querySelector(`.board-cell[data-x="${target.position.x}"][data-y="${target.position.y}"]`);
          if (cellEl) cellEl.classList.add('skill-range-danger');
          const piece = $(`piece-${target.id}`);
          const panel = $(`panel-${target.id}`);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }
    
    // 艾利克斯技能
    if (skillId === 'trident' || skillId === 'firework_rocket') {
      State.game.players.forEach(target => {
        if (!target.alive || target.id === myPlayer.id) return;
        const dist = Math.abs(px - target.position.x) + Math.abs(py - target.position.y);
        if (dist <= 4) {
          const cellEl = document.querySelector(`.board-cell[data-x="${target.position.x}"][data-y="${target.position.y}"]`);
          if (cellEl) cellEl.classList.add('skill-range-danger');
          const piece = $(`piece-${target.id}`);
          const panel = $(`panel-${target.id}`);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }
    
    if (skillId === 'fangs') {
      // 尖牙：高亮相邻8个方向格子
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (dx === 0 && dy === 0) continue;
          const x = px + dx;
          const y = py + dy;
          if (x >= 0 && x < boardCols() && y >= 0 && y < boardRows() && (State.game.board[y] && State.game.board[y][x])) {
            highlightCell(x, y, 'danger');
          }
        }
      }
    }

    // v32.16 召唤物可被技能攻击：单目标伤害/控制技能可指定射程内的敌方召唤物
    const SKILL_SUMMON_RANGES = {
      flying_knife: 3, trident: 4, firework_rocket: 4, blood_strike: 4, demon_eye: 3,
      form_strike: 2, blade_mark: 3, reel_blade: 3, impact_shot: 5, dragon_charge: 5,
      illusion_arrow: 3, soul_recoil: 3, alloy_blade: 3, alloy_dagger: 4
    };
    const summonRange = skillId === 'arrow_ult'
      ? (State.pendingUltMode === 'flash' ? 5 : 0)
      : (SKILL_SUMMON_RANGES[skillId] || 0);
    if (summonRange > 0 && !(skillId === 'form_strike' && (myPlayer.formState || 'break') !== 'smash')) {
      (State.game.summons || []).forEach(sm => {
        if (!sm || sm.hp <= 0 || sm.type === 'fang') return;
        const owner = State.game.players.find(p => p.id === sm.ownerId);
        if (!owner || feSameTeam(owner, myPlayer)) return;
        const dist = Math.abs(px - sm.position.x) + Math.abs(py - sm.position.y);
        if (skillId === 'reel_blade' && sm.position.x !== px && sm.position.y !== py) return;
        if (dist > summonRange) return;
        const cellEl = document.querySelector(`.board-cell[data-x="${sm.position.x}"][data-y="${sm.position.y}"]`);
        if (cellEl) cellEl.classList.add('skill-range-danger');
        const el = $('summon-' + sm.id);
        if (el) el.classList.add('targetable');
      });
    }

    // v32.94 阎魔刀单体技能：高亮3格内存活敌人，并补 .targetable（棋子层 pointer-events:none，否则手机点不中）
    if (['yamato_thrust', 'yamato_lift', 'void_blade', 'samidare', 'dimensional_slash'].indexOf(skillId) >= 0) {
      (State.game.players || []).forEach(function (foe) {
        if (!foe || !foe.alive || !foe.position || foe.id === myPlayer.id || feSameTeam(foe, myPlayer)) return;
        if (Math.abs(foe.position.x - myPlayer.position.x) + Math.abs(foe.position.y - myPlayer.position.y) > 3) return;
        highlightCell(foe.position.x, foe.position.y, 'danger');
        var piece = $('piece-' + foe.id);
        var panel = $('panel-' + foe.id);
        if (piece) piece.classList.add('targetable');
        if (panel) panel.classList.add('targetable');
      });
    }

    // v32.79 友方指定类技能（权杖 / 传承）：高亮自己与全部存活友军。
    // 棋子层是 pointer-events:none，只有 .targetable 能命中；不补 targetable 时手机触屏点不到友军。
    // 服务端对这两个技能没有射程限制，所以这里也不按距离过滤。
    if (isFriendlyTargetSkill(skillId)) {
      (State.game.players || []).forEach(function (ally) {
        if (!ally || !ally.alive || !ally.position) return;
        if (ally.id !== myPlayer.id && !feSameTeam(ally, myPlayer)) return;
        var cellEl = document.querySelector('.board-cell[data-x="' + ally.position.x + '"][data-y="' + ally.position.y + '"]');
        if (cellEl) cellEl.classList.add('skill-range-ally');
        var piece = $('piece-' + ally.id);
        var panel = $('panel-' + ally.id);
        if (piece) { piece.classList.add('targetable'); piece.classList.add('ally-target'); }
        if (panel) { panel.classList.add('targetable'); panel.classList.add('ally-target'); }
      });
    }

    // v34.07 后加角色技能范围提示（李蝶一号三形态 / 猪灵祭司）——统一走既有高亮 class，
    // 保持与旧角色一致的视觉与点击语义（棋子层 pointer-events:none，必须补 targetable）。
    // 1) 李蝶一号·武道：锋芒（3格敌人标红）
    if (skillId === 'ld1_edge') {
      (State.game.players || []).forEach(function (t) {
        if (!t || !t.alive || !t.position || t.id === myPlayer.id || feSameTeam(t, myPlayer)) return;
        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= 3) {
          var cellEl = document.querySelector('.board-cell[data-x="' + t.position.x + '"][data-y="' + t.position.y + '"]');
          if (cellEl) cellEl.classList.add('skill-range-danger');
          var piece = $('piece-' + t.id), panel = $('panel-' + t.id);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
      (State.game.summons || []).forEach(function (s) {
        if (!s || s.hp <= 0 || !s.position || s.ghost) return;
        var so = (State.game.players || []).find(function (p) { return p.id === s.ownerId; });
        if (!so || feSameTeam(so, myPlayer)) return;
        if (Math.abs(s.position.x - px) + Math.abs(s.position.y - py) <= 3) {
          highlightCell(s.position.x, s.position.y, 'danger');
          var sEl = $('summon-' + s.id);
          if (sEl) sEl.classList.add('targetable');
        }
      });
    }
    // 2) 李蝶一号·紫电：凤穿花（4格敌人标红）/ 五雷杀（3格敌人标红，自动索敌已覆盖）
    if (skillId === 'ld1_flower_spear' || skillId === 'ld1_five_thunder') {
      var ld1TRange = skillId === 'ld1_flower_spear' ? 4 : 3;
      (State.game.players || []).forEach(function (t) {
        if (!t || !t.alive || !t.position || t.id === myPlayer.id || feSameTeam(t, myPlayer)) return;
        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= ld1TRange) {
          var cellEl = document.querySelector('.board-cell[data-x="' + t.position.x + '"][data-y="' + t.position.y + '"]');
          if (cellEl) cellEl.classList.add('skill-range-danger');
          var piece = $('piece-' + t.id), panel = $('panel-' + t.id);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }
    // 3) 李蝶一号·烈炎：空明斩（4格内所有目标横扫，标红提示命中范围）
    if (skillId === 'ld1_flame_slash') {
      (State.game.players || []).forEach(function (t) {
        if (!t || !t.alive || !t.position || t.id === myPlayer.id || feSameTeam(t, myPlayer)) return;
        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= 4) highlightCell(t.position.x, t.position.y, 'danger');
      });
      (State.game.summons || []).forEach(function (s) {
        if (!s || s.hp <= 0 || !s.position || s.ghost) return;
        var so = (State.game.players || []).find(function (p) { return p.id === s.ownerId; });
        if (!so || feSameTeam(so, myPlayer)) return;
        if (Math.abs(s.position.x - px) + Math.abs(s.position.y - py) <= 4) highlightCell(s.position.x, s.position.y, 'danger');
      });
    }
    // 4) 李蝶一号·方向/落点类：无畏冲锋、烈焰冲锋、雷光突刺（八方向落点）、火圈（4格落点）
    if (skillId === 'ld1_dash' || skillId === 'ld1_flame_dash' || skillId === 'ld1_thunder_thrust' || skillId === 'ld1_fire_ring') {
      for (let x = 0; x < boardCols(); x++) {
        for (let y = 0; y < boardRows(); y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (skillId === 'ld1_fire_ring') {
            // 火圈：4格内任意地块落点
            if (dist < 1 || dist > 4) continue;
            if (!(State.game.board[y] && State.game.board[y][x]) || isBuildingAtFE(x, y)) continue;
            highlightCell(x, y, 'move');
          } else {
            // 冲锋/突刺：八方向射线落点（主轴方向），不含自身
            if (dist < 1) continue;
            const dx = x - px, dy = y - py;
            const mainAxisX = Math.abs(dx) >= Math.abs(dy);
            if (mainAxisX && dy !== 0) continue;
            if (!mainAxisX && dx !== 0) continue;
            highlightCell(x, y, 'move');
          }
        }
      }
    }
    // 5) 猪灵祭司：光灵箭（3格内敌人标红）/ 光环（3格内友军高亮，直接释放无需点选，仅范围提示）
    if (skillId === 'light_arrow') {
      (State.game.players || []).forEach(function (t) {
        if (!t || !t.alive || !t.position || t.id === myPlayer.id || feSameTeam(t, myPlayer)) return;
        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= 3) highlightCell(t.position.x, t.position.y, 'danger');
      });
      (State.game.summons || []).forEach(function (s) {
        if (!s || s.hp <= 0 || !s.position || s.ghost) return;
        var so = (State.game.players || []).find(function (p) { return p.id === s.ownerId; });
        if (!so || feSameTeam(so, myPlayer)) return;
        if (Math.abs(s.position.x - px) + Math.abs(s.position.y - py) <= 3) highlightCell(s.position.x, s.position.y, 'danger');
      });
    }
    if (skillId === 'halo') {
      (State.game.players || []).forEach(function (ally) {
        if (!ally || !ally.alive || !ally.position) return;
        if (ally.id !== myPlayer.id && !feSameTeam(ally, myPlayer)) return;
        if (Math.abs(ally.position.x - px) + Math.abs(ally.position.y - py) <= 3) {
          var cellEl = document.querySelector('.board-cell[data-x="' + ally.position.x + '"][data-y="' + ally.position.y + '"]');
          if (cellEl) cellEl.classList.add('skill-range-ally');
        }
      });
    }

    // v34.10 NULL 黑暗君主：湮灭之力（2格敌人标红）/ 黑雾（1~3格落点，无视地形）
    if (skillId === 'null_annihilate') {
      (State.game.players || []).forEach(function (t) {
        if (!t || !t.alive || !t.position || t.id === myPlayer.id || feSameTeam(t, myPlayer)) return;
        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= 2) {
          var cellEl = document.querySelector('.board-cell[data-x="' + t.position.x + '"][data-y="' + t.position.y + '"]');
          if (cellEl) cellEl.classList.add('skill-range-danger');
          var piece = $('piece-' + t.id), panel = $('panel-' + t.id);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }
    if (skillId === 'null_smoke') {
      for (var nx = 0; nx < boardCols(); nx++) {
        for (var ny = 0; ny < boardRows(); ny++) {
          var nd = Math.abs(nx - px) + Math.abs(ny - py);
          if (nd < 1 || nd > 3) continue;
          if (!(State.game.board[ny] && State.game.board[ny][nx])) continue;
          if ((State.game.players || []).some(function (q) { return q && q.alive && q.position && q.position.x === nx && q.position.y === ny; })) continue;
          if ((State.game.summons || []).some(function (s) { return s && s.hp > 0 && !s.ghost && s.position && s.position.x === nx && s.position.y === ny; })) continue;
          highlightCell(nx, ny, 'move');
        }
      }
    }
    // v34.11 恐惧魔王：凋灵法球(5格)/死亡之手(3格)高亮可选地块；恐惧之眼(6格)高亮敌人
    if (skillId === 'dread_orb' || skillId === 'dread_hand') {
      var drRange = skillId === 'dread_orb' ? 5 : 3;
      for (var drx = 0; drx < boardCols(); drx++) {
        for (var dry = 0; dry < boardRows(); dry++) {
          var drd = Math.abs(drx - px) + Math.abs(dry - py);
          if (drd < 1 || drd > drRange || !(State.game.board[dry] && State.game.board[dry][drx])) continue;
          var enemyAt = (State.game.players || []).some(function (q) {
            return q && q.alive && q.position && q.position.x === drx && q.position.y === dry && !feSameTeam(q, myPlayer);
          });
          highlightCell(drx, dry, enemyAt ? 'danger' : 'move');
        }
      }
    }
    if (skillId === 'dread_eye') {
      (State.game.players || []).forEach(function (t) {
        if (!t || !t.alive || !t.position || t.id === myPlayer.id || feSameTeam(t, myPlayer)) return;
        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= 6) {
          var cellEl = document.querySelector('.board-cell[data-x="' + t.position.x + '"][data-y="' + t.position.y + '"]');
          if (cellEl) cellEl.classList.add('skill-range-danger');
          var piece = $('piece-' + t.id), panel = $('panel-' + t.id);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }
    // v1.0.2 血眼Herobrine·穿刺（5格）/ 掠夺者之王·银斧（3格）
    if (skillId === 'hb_pierce' || skillId === 'pk_silver_axe') {
      var _hbRange = skillId === 'hb_pierce' ? 5 : 3;
      (State.game.players || []).forEach(function (t) {
        if (!t || !t.alive || !t.position || t.id === myPlayer.id || feSameTeam(t, myPlayer)) return;
        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= _hbRange) {
          var cellEl = document.querySelector('.board-cell[data-x="' + t.position.x + '"][data-y="' + t.position.y + '"]');
          if (cellEl) cellEl.classList.add('skill-range-danger');
          var piece = $('piece-' + t.id), panel = $('panel-' + t.id);
          if (piece) piece.classList.add('targetable');
          if (panel) panel.classList.add('targetable');
        }
      });
    }
  }
  
  // ============ 大招全屏视频（BloodAbyss 血袭突刺 / A营 心流） ============
  // 三阶段过渡：黑幕渐入(0.4s) → 视频浮现(0.45s) → 播完整体淡出(0.45s)
  // 优化：先预加载视频，canplay/loadeddata 后才开始过渡序列，避免黑屏卡顿感
  function playUltimateVideo(videoUrl, onEnd) {
    var src = videoUrl || 'videos/blood_assault_ult.mp4';
    var old = document.getElementById('ult-video-overlay');
    if (old) old.remove();
    var overlay = document.createElement('div');
    overlay.id = 'ult-video-overlay';
    overlay.className = 'ult-video-darkening'; // 初始：黑幕透明、视频隐藏
    var video = document.createElement('video');
    video.src = src;
    video.autoplay = true;
    // v33.69 大招动画提速：视频 1.35 倍速播放（保留音画同步），缩短观战等待
    video.playbackRate = 1.35;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.preload = 'auto';
    var closeTimer = null;
    var closed = false;
    var transitionStarted = false;
    function closeUltVideo() {
      if (closed || !overlay.parentNode) return;
      closed = true;
      clearTimeout(closeTimer);
      overlay.classList.add('ult-video-closing'); // 整体淡出
      // v33.69 大招提速：收尾淡出 480ms→320ms
      setTimeout(function() { if (overlay.parentNode) overlay.remove(); }, 320);
      if (typeof onEnd === 'function') { try { onEnd(); } catch(e) {} }
    }
    // 视频就绪后才开始暗屏过渡（黑幕渐入与视频淡入同步，加载不卡白屏）
    function startTransition() {
      if (transitionStarted || closed) return;
      transitionStarted = true;
      requestAnimationFrame(function() {
        requestAnimationFrame(function() {
          if (!closed) overlay.classList.remove('ult-video-darkening');
        });
      });
    }
    video.oncanplay = startTransition;
    video.onloadeddata = startTransition;
    video.onplaying = startTransition;
    video.onended = closeUltVideo;
    video.onerror = closeUltVideo;
    overlay.appendChild(video);
    document.body.appendChild(overlay);
    // 保险1：1.2秒内无论是否加载完成都开始过渡（防止个别机型不触发canplay）
    setTimeout(startTransition, 1200);
    // v33.69 大招提速：最长自动关闭 8.5s→6.2s（视频已 1.35 倍速，仍留足兜底）
    closeTimer = setTimeout(closeUltVideo, 6200);
  }

  // ============ v34.06 李蝶一号神话皮肤「水墨破阵」============
  // 大招/变身视频按施法者皮肤切换；技能/普攻/棋盘/击杀/死亡特效统一水墨化。
  var INK_SKIN_ID = 'skin-lidie1-inkbreak';
  var INK_VIDEO = {
    shopBg: 'videos/lidie1_ink_shop_bg.mp4',
    flame: 'videos/lidie1_ink_flame_ult.mp4',
    thunder: 'videos/lidie1_ink_thunder_ult.mp4',
    transcend: 'videos/lidie1_ink_transcend.mp4'
  };
  var INK_FORM_IMAGE = {
    wudao: 'images/lidie1_ink_wudao.jpg',
    lieyan: 'images/lidie1_ink_lieyan.jpg',
    zidian: 'images/lidie1_ink_zidian.jpg'
  };
  function isInkSkin(skinId) { return skinId === INK_SKIN_ID; }
  function casterHasInkSkin(playerId) { return isInkSkin(casterSkinOf(playerId)); }
  // 大招视频：水墨皮肤用专属动画，视频结束回传确认后由服务端结算伤害+局内特效
  function playLidie1UltVideo(kind, d, onDone) {
    if (!casterHasInkSkin(d.playerId)) {
      // 默认动画（保留原精确播放调用，兼容历史断言）
      if (kind === 'flame_slash') playUltimateVideo('videos/lidie1_flame_ult.mp4', onDone);
      else playUltimateVideo('videos/lidie1_thunder_ult.mp4', onDone);
      return;
    }
    playUltimateVideo(kind === 'flame_slash' ? INK_VIDEO.flame : INK_VIDEO.thunder, onDone);
  }
  // 极炎震宗典（变身）：水墨皮肤播放专属视频，播完展示玩家选择的对应形态头像
  function playInkTranscendVideo(form, onDone) {
    var srcImg = INK_FORM_IMAGE[form] || INK_FORM_IMAGE.wudao;
    var formName = form === 'lieyan' ? '烈炎' : (form === 'zidian' ? '紫电' : '武道');
    playUltimateVideo(INK_VIDEO.transcend, function () {
      showInkFormReveal(srcImg, formName, onDone);
    });
  }
  // 视频播完后的形态头像展示：淡入水墨贴图 + 形态名，1.5s 后自然淡出
  function showInkFormReveal(imgSrc, formName, onDone) {
    var old = document.getElementById('ink-form-reveal');
    if (old) old.remove();
    var overlay = document.createElement('div');
    overlay.id = 'ink-form-reveal';
    overlay.className = 'ink-form-reveal';
    overlay.innerHTML = '<div class="ink-form-reveal-card">' +
      '<div class="ink-form-reveal-img piece-img" style="background-image:url(\'' + imgSrc + '\')"></div>' +
      '<div class="ink-form-reveal-name">' + (formName || '武道') + '形态</div></div>';
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('ink-form-reveal-in'); });
    setTimeout(function () {
      overlay.classList.add('ink-form-reveal-out');
      setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 420);
    }, 1500);
    if (typeof onDone === 'function') { try { onDone(); } catch (e) {} }
  }
  // 水墨棋子/棋盘状态：我方装备皮肤时给棋盘加标记，CSS 切换水墨棋盘背景
  function syncInkBoardTheme() {
    var bc = $('board-container');
    if (!bc) return;
    var inkOn = false;
    if (State.game && State.game.players) {
      var me = State.game.players.find(function (p) { return p.id === State.game.myId; });
      inkOn = !!(me && isInkSkin(me.equippedSkin));
    }
    bc.classList.toggle('inkbreak-board', inkOn);
  }
  // 水墨命中特效：墨色飞溅 + 一笔淡墨扫过（轻量，仅蝶一水墨皮肤触发）
  function spawnInkHitFx(targetId, big) {
    var c = pieceCenterInLayer(targetId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    var el = document.createElement('div');
    el.className = 'ink-hit-fx' + (big ? ' ink-hit-big' : '');
    el.style.left = c.x + 'px'; el.style.top = c.y + 'px';
    var ps = Math.max(28, Math.min(80, c.size || 48));
    el.style.setProperty('--piece-size', Math.round(ps) + 'px');
    var drops = '';
    var n = big ? 16 : 10;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var d = (0.35 + Math.random() * 0.75) * ps;
      drops += '<i style="--ix:' + Math.round(Math.cos(a) * d) + 'px;--iy:' + Math.round(Math.sin(a) * d) +
        'px;--isz:' + (2 + Math.round(Math.random() * 5)) + 'px;--id:' + Math.round(Math.random() * 90) + 'ms"></i>';
    }
    el.innerHTML = drops + '<b class="ink-splash"></b><b class="ink-stroke"></b>';
    layer.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 900);
  }
  // 水墨击杀特效：一道墨水写出的撇盖住击杀目标头像（挂 #game-screen 顶层）
  function playInkKillSlash(victimId) {
    var c = pieceCenterInLayer(victimId);
    var layer = $('game-screen') || $('effects-layer');
    if (!c || !layer) return false;
    var el = document.createElement('div');
    el.className = 'kill-skin-fx kill-ink-slash';
    el.style.left = c.x + 'px'; el.style.top = c.y + 'px';
    var ps = Math.max(28, Math.min(80, c.size || 48));
    el.style.setProperty('--piece-size', Math.round(ps) + 'px');
    el.innerHTML = '<b class="ink-stroke-main"></b><b class="ink-stroke-tail"></b><b class="ink-blot"></b>';
    layer.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1900);
    return true;
  }
  // 水墨死亡特效（挥墨）：角色化作墨水散开——大量墨点向外扩散 + 淡墨晕染
  function playInkDeathFx(victimId) {
    var c = pieceCenterInLayer(victimId);
    var layer = $('game-screen') || $('effects-layer');
    if (!c || !layer) return false;
    var el = document.createElement('div');
    el.className = 'kill-skin-fx kill-ink-dissolve';
    el.style.left = c.x + 'px'; el.style.top = c.y + 'px';
    var ps = Math.max(28, Math.min(80, c.size || 48));
    el.style.setProperty('--piece-size', Math.round(ps) + 'px');
    var motes = '';
    var n = 30;
    for (var j = 0; j < n; j++) {
      var a = (Math.PI * 2 * j) / n + Math.random() * 0.4;
      var d = (0.6 + Math.random() * 1.5) * ps;
      var rise = (Math.random() * 0.7) * ps;
      motes += '<i style="--dx:' + Math.round(Math.cos(a) * d) + 'px;--dy:' + Math.round(Math.sin(a) * d - rise) +
        'px;--ms:' + (2 + Math.round(Math.random() * 6)) + 'px;--md:' + Math.round(Math.random() * 260) + 'ms"></i>';
    }
    el.innerHTML = motes + '<b class="ink-dissolve-core"></b><b class="ink-dissolve-wash"></b>';
    layer.appendChild(el);
    State._deathSkinVictims = State._deathSkinVictims || {};
    State._deathSkinVictims[String(victimId)] = true;
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
      if (State._deathSkinVictims) delete State._deathSkinVictims[String(victimId)];
    }, 2900);
    return true;
  }
  // v34.06 水墨破阵：获胜专属水墨结算画面 + 6句随机江湖台词
  var INK_VICTORY_LINES = [
    '酣战一场，痛快！',
    '此战得胜，好一场交手！',
    '险胜一招，多谢赐教',
    '胜负已定，尘埃落定。',
    '一招定局，不必多言。',
    '此战已了，江湖再会。'
  ];
  // 我方是否装备水墨破阵（结算时从当前对局玩家快照读取，避免引用已清空的 State.game）
  function myInkSkinEquipped(snapshot) {
    if (isInkSkin(State.equippedSkins && State.equippedSkins.lidie1)) return true;
    if (isInkSkin(State.equippedSkin)) return true;
    var me = snapshot && Array.isArray(snapshot) && snapshot.find(function (p) { return p.id === (snapshot.myId || State.game && State.game.myId); });
    return !!(me && isInkSkin(me.equippedSkin));
  }
  function showInkVictorySettlement() {
    var old = document.getElementById('ink-victory-settlement');
    if (old) old.remove();
    var line = INK_VICTORY_LINES[Math.floor(Math.random() * INK_VICTORY_LINES.length)];
    var overlay = document.createElement('div');
    overlay.id = 'ink-victory-settlement';
    overlay.className = 'ink-victory-settlement';
    overlay.innerHTML =
      '<div class="ink-vs-wash"></div>' +
      '<div class="ink-vs-inner">' +
        '<div class="ink-vs-stamp">胜</div>' +
        '<div class="ink-vs-line">' + line + '</div>' +
        '<button class="ink-vs-continue" id="ink-vs-continue">收卷 · 继续</button>' +
      '</div>';
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('ink-vs-in'); });
    try { AudioSystem.play('victory'); } catch (e) {}
    var close = function () {
      overlay.classList.add('ink-vs-out');
      setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 420);
    };
    var btn = document.getElementById('ink-vs-continue');
    if (btn) btn.onclick = close;
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    // 8秒无操作自动收卷，避免卡住结算
    setTimeout(close, 8000);
    return line;
  }
  // 暴露测试钩子
  try {
    window.__v3406 = window.__v3406 || {};
    window.__v3406.INK_SKIN_ID = INK_SKIN_ID;
    window.__v3406.INK_VIDEO = INK_VIDEO;
    window.__v3406.INK_FORM_IMAGE = INK_FORM_IMAGE;
    window.__v3406.isInkSkin = isInkSkin;
    window.__v3406.syncInkBoardTheme = syncInkBoardTheme;
    window.__v3406.showInkFormReveal = showInkFormReveal;
    window.__v3406.playInkKillSlash = playInkKillSlash;
    window.__v3406.playInkDeathFx = playInkDeathFx;
    window.__v3406.INK_VICTORY_LINES = INK_VICTORY_LINES;
    window.__v3406.showInkVictorySettlement = showInkVictorySettlement;
  } catch (e) {}

  // v33.58 角色语音：技能 ID → 台词槽位；大招优先，普通技能按技能表顺序映射 s1/s2/s3。
  function voiceKindForSkill(charId, skillId) {
    var defs = (typeof window !== 'undefined' && window.CHARACTER_DEFINITIONS) || {};
    var def = defs[charId];
    if (!def) return null;
    if (def.ultimate && def.ultimate.id === skillId) return 'ult';
    var abilities = def.abilities || [];
    for (var i = 0; i < abilities.length; i++) {
      if (abilities[i].id === skillId) return ['s1', 's2', 's3'][i] || null;
    }
    return null;
  }
  // v33.64 语音少量出现：技能 20%、场景（卡牌/普攻/移动）8%。
  // 用户要求不要频繁开口；低概率 + audio.js 全局冷却，台词只在关键时刻偶尔出现。
  var VOICE_CHANCE = { skill: 0.20, scene: 0.08 };
  function playCharacterVoice(caster, skillId) {
    try {
      if (!caster || !caster.characterId || !AudioSystem || !AudioSystem.playVoice) return;
      if (Math.random() >= VOICE_CHANCE.skill) return;
      var kind = voiceKindForSkill(caster.characterId, skillId);
      if (kind) AudioSystem.playVoice(caster.characterId, kind);
    } catch (e) {}
  }
  // v33.60 场景语音：卡牌/普攻/移动。按 playerId 从快照取 characterId；
  // 蝶二/蝶四/无语音角色在 VOICE_LIB 中无对应条目，playVoice 会自动跳过。
  function playSceneVoice(playerId, kind) {
    try {
      if (!playerId || !State.game || !AudioSystem || !AudioSystem.playVoice) return;
      if (Math.random() >= VOICE_CHANCE.scene) return;
      var p = (State.game.players || []).find(function (q) { return q.id === playerId; });
      if (p && p.characterId) AudioSystem.playVoice(p.characterId, kind, { volume: 0.9, throttle: 1600 });
    } catch (e) {}
  }

  function handleSkillUsedEvent(d) {
    const caster = State.game.players.find(p => p.id === d.playerId);
    const skillId = d.skillId;
    const targets = d.targets || [];
    const bonusDamage = d.bonusDamage;
    // v33.02 角色专属特效：设置施法者角色上下文，技能演出期间粒子/光环按角色风格染色
    setFxCharId(caster && caster.characterId, 1800);
    // v33.58 技能语音（蝶二/蝶四走视频原声，其余走 AI 合成）
    playCharacterVoice(caster, skillId);

    // v32.98 每日任务：仅本人释放技能计入进度（PVE/PVP 按当前战斗模式分流）
    try {
      if (caster && State.game.myId && caster.id === State.game.myId && window.DailyQuest) {
        window.DailyQuest.report((State._pveBattleActive ? 'pve' : 'pvp') + '_skill', 1);
      }
    } catch (e) {}

    // 释放技能期间暂停回合计时（视频技能在视频结束回调中恢复，其余动画后1.6s恢复）
    requestPauseTurnTimer();

    // v32.46 大招运镜：识别是否为大招（BOSS走快照characterUltimate，其余走角色定义表）
    try {
      var _ultDef = caster && caster.characterUltimate;
      if (!_ultDef) {
        var _defs = (typeof window !== 'undefined' && window.CHARACTER_DEFINITIONS) || {};
        var _cd = _defs[caster && caster.characterId];
        if (_cd && _cd.ultimate) _ultDef = _cd.ultimate;
      }
      if (_ultDef && skillId === _ultDef.id) {
        cameraFocusUltimateCaster(d.playerId);
        // v33.03「叮」音效改为「大招冷却完成」那一刻播放（见 updateSkillBar 的 CD 归零检测），
        // 使用大招时不再播放——原 v32.99 的 900ms 延迟播放已移除。
      }
    } catch (e) {}
    
    // 技能图标映射
    const skillIcons = {
      'door_shield': '🛡️', 'ender_pearl': '🟣', 'minecart': '🛒',
      'netherite_sword': '🗡️', 'flying_knife': '🔪', 'stomp': '👣',
      'grant_shield': '🛡️', 'clock_of_time': '⏰',
      'trident': '🔱', 'scatter_shot': '🏹', 'shield_bash': '🛡️', 'firework_rocket': '🎆',
      'fangs': '🦷', 'vexes': '👻', 'empower': '⚡', 'totem': '🏴',
      'parry': '⚔️', 'blood_strike': '🩸', 'demon_eye': '👁️', 'blood_assault': '🗡️',
      'wither_skull': '💀', 'charge_dash': '💥', 'wither_power': '🛡️', 'wither_storm': '🌪️',
      'fire_arrow': '🔥', 'impact_shot': '💥', 'blink_step': '💨', 'arrow_ult': '🎯',
      'dragon_breath': '🔥', 'dragon_charge': '💥', 'shockwave': '🌊', 'nameless_domain': '🌌',
      'shield_staff': '🛡️', 'zombie_staff': '🧟', 'blink_teleport': '🌀', 'sword_oath': '⚔️',
      'code_space': '🖥️', 'turbulence': '🌊', 'flash_blade': '⚡', 'blood_scythe': '🌑',
      'illusion_clone': '🎭', 'illusion_arrow': '🏹', 'soul_recoil': '💨', 'illusion_space': '🌌',
      'alloy_blade': '🔪', 'round_kick': '🦵', 'blade_dance': '⚔️', 'awaken': '💜',
      'alloy_dagger': '🗡️', 'fishing_rod': '🎣', 'slash_strike': '⚔️', 'time_stop': '⏱️',
      'lightning_rod': '⚡', 'riptide': '🌊', 'drowned_form_switch': '🔄', 'trident_carnival': '🎊',
      // v33.85 溺尸王·战神之刃形态专属技能
      'wg_whirlwind': '🌀', 'wg_heavy_chop': '🪓', 'wg_current': '⚡', 'wg_induction': '🔱',
      // v34.34 溺尸王（战神之刃）独立角色
      'wg_sweep': '🌀', 'wg_empower': '⚡', 'wg_overload': '🔋', 'wg_thunder_strike': '🌩️',
      'nk_death_blade': '🗡️', 'nk_phantom_charge': '👻', 'nk_soul_recall': '🩸', 'nk_soul_liberation': '💀',
      'him_lightning': '⚡', 'him_thunder_fall': '🌩️', 'him_undead_legion': '💀', 'him_god_will': '✨',
      'hb_spike': '⬛', 'hb_pillar': '🗿', 'hb_pierce': '🔺', 'hb_burst': '💥',
      'pk_axe_extend': '🪓', 'pk_silver_axe': '🥈', 'pk_vex_synergy': '👻', 'pk_horse_charge': '🐴',
      'vv_song': '🎵', 'vv_blink': '💫', 'vv_tree': '🌳', 'vv_mass_clones': '👥',
      'ice_wall': '🧊', 'ice_chunk_impact': '🎯', 'ice_shield': '🛡️', 'ice_ult': '🌨️', 'slow_arrow': '🏹', 'wanderer_cloak': '🧥', 'fine_snow': '🌨️', 'frost_fall': '❄️', 'creeper_copy': '👥', 'creeper_vanish': '👻', 'creeper_blast': '💥', 'creeper_soul_swap': '🌀', 'flame_slash': '🔥', 'ash_burn': '⚔️', 'ember_ghost': '👻', 'jun_yan_armor': '🗡️',
      'poke_dash': '🗡️', 'sword_shield': '🛡️', 'heavy_slam': '🔨', 'empower_blade': '⚡',
      // v33.96 李蝶一号分身（三形态）
      'ld1_dash': '💨', 'ld1_edge': '⚔️', 'ld1_guard': '🛡️', 'ld1_transcend': '🔥',
      'ld1_flame_dash': '🔥', 'ld1_fire_ring': '⭕', 'ld1_flame_body': '🛡️', 'ld1_flame_slash': '🔥',
      'ld1_thunder_thrust': '⚡', 'ld1_flower_spear': '🌸', 'ld1_shadow_spear': '🌀', 'ld1_five_thunder': '⚡',
      // v33.78 李蝶三号分身
      'blackhole_orb': '🕳️', 'pulse_shock': '〰️', 'dark_orb': '🔮', 'antimatter_nuke': '☢️',
      // v32.83 李蝶二号分身
      'blink_strike': '⚡', 'dash_slash': '🗡️', 'blade_edge': '🌪️', 'shadow_twin': '👥',
      'ender_breath': '🟣', 'dragon_ram': '💥', 'wing_flap': '🌪️', 'roar': '🐲', 'devour': '👄', 'spit_out': '👅',
      'poison_arrow': '🏹', 'growth': '🌱', 'summon_spirits': '🧚', 'nature_blessing': '🌳',
      'royal_scepter': '👑', 'emerald_splash': '💚', 'heritage': '📜', 'kingdom': '🏰',
      // v32.94 阎魔刀装备技能 + 连招特殊技
      'yamato_slash': '⚔️', 'yamato_thrust': '🗡️', 'yamato_lift': '🌪️',
      'void_blade': '🌀', 'samidare': '🌧️', 'phantom_blade': '👻',
      'dimensional_slash': '⚔️', 'dimensional_slash_max': '🌟',
      // v33.17 传说之下联动·Sans
      'bone_blaster': '💀', 'sans_miss': '💨', 'bone_spike': '🦴', 'judgement': '👁️',
      // v33.26 Chara
      'chara_true_blade': '🗡️', 'chara_spin_blade': '🌀', 'chara_slash_combo': '⚔️', 'chara_genocide': '🩸',
      // v33.41 TV-壹
      'tv_empower': '💪', 'tv_grab': '🌀', 'tv_charged_fist': '👊', 'tv_suplex': '🤼',
      // v33.49 香蕉猫
      'starfield_domain': '🌌', 'star_thrust': '✨', 'midnight_slash': '🌙', 'moonfall': '☄️',
      // v33.54 河豚乔 / 芥末
      'puffer_bounce': '🐡', 'puffer_wave': '🌊', 'puffer_spike': '☠️', 'puffer_giant': '💥',
      'puffer_giant_reflect': '💥', 'mustard_arm': '💪', 'mustard_slam': '🔨',
      'mustard_heart': '❤️', 'mustard_summon': '🤖', 'mustard_recall': '🤖', 'ruby_blade': '💎',
      // v33.61 蛇刃Him
      'sh_dash': '💨', 'sh_sweep': '🌀', 'sh_heavy': '🗡️', 'sh_charge': '⚡', 'sh_bind': '🌀',
      'sh_extend': '🐍', 'sh_coil': '🌀', 'sh_hook': '⛓️', 'sh_storm': '🌪️',
      // v33.73 SSR
      'snot_bullet': '💦', 'snot_make': '🧻', 'thigh_slap': '🦵', 'sneeze_cannon': '💨',
      'ssr_snot_bullet': '💦', 'ssr_snot_make': '🧻', 'ssr_thigh_slap': '🦵',
      // v34.10 NULL 黑暗君主
      'null_annihilate': '🌑', 'null_smoke': '🌫️', 'null_spread': '💀', 'null_reign': '👑',
      // v34.11 恐惧魔王
      'dread_orb': '🔮', 'dread_hand': '✋', 'dread_parry': '⚡', 'dread_eye': '👁️',
      // v34.18 时间行者
      'tt_time_jump': '⏳', 'tt_portal': '🌀', 'tt_rewind_heal': '💠', 'tt_chaos_timeline': '🕰️'
    };
    const skillNames = {
'door_shield': '门板', 'ender_pearl': '末影珍珠', 'minecart': '矿车',
    'netherite_sword': '下界合金剑', 'flying_knife': '飞刀', 'stomp': '践踏',
    'grant_shield': '赐盾', 'clock_of_time': '时之钟',
    'trident': '三叉戟', 'scatter_shot': '散射', 'shield_bash': '盾击', 'firework_rocket': '烟花火箭',
    'fangs': '尖牙', 'vexes': '恼鬼', 'empower': '强化', 'totem': '不死图腾',
    'light_arrow': '光灵箭', 'halo': '光环', 'flash_dash': '闪现', 'glorious_days': '光辉岁月',
    'parry': '弹反', 'blood_strike': '血袭', 'demon_eye': '魔眼', 'blood_assault': '血袭突刺',
    'wither_skull': '凋灵之首', 'charge_dash': '冲撞', 'wither_power': '凋灵之力', 'wither_storm': '凋灵风暴',
    'fire_arrow': '火矢', 'impact_shot': '冲击', 'blink_step': '瞬步', 'arrow_ult': '三式箭术',
    'dragon_breath': '龙息', 'dragon_charge': '冲撞', 'shockwave': '冲击波', 'nameless_domain': '无名之地',
    'shield_staff': '护盾法杖', 'zombie_staff': '僵尸法杖', 'blink_teleport': '瞬移', 'sword_oath': '誓约之剑',
    'code_space': '代码空间', 'turbulence': '乱流', 'flash_blade': '瞬身刀', 'reel_blade': '回刀',
    'illusion_clone': '幻术分身', 'illusion_arrow': '幻术之箭', 'soul_recoil': '回魂', 'illusion_space': '幻术空间',
    'alloy_blade': '合金弯刀', 'round_kick': '横踢打击', 'blade_dance': '连斩', 'awaken': '觉醒',
    'alloy_dagger': '合金匕首', 'fishing_rod': '鱼竿', 'slash_strike': '斩击', 'time_stop': '时停',
    'lightning_rod': '引雷', 'riptide': '激流', 'drowned_form_switch': '转换', 'trident_carnival': '三叉戟狂欢',
    // v33.85 溺尸王·战神之刃形态专属技能
    'wg_whirlwind': '旋风斩', 'wg_heavy_chop': '重劈', 'wg_current': '电磁', 'wg_induction': '引电',
    // v34.34 溺尸王（战神之刃）独立角色
    'wg_sweep': '横扫', 'wg_empower': '赋电', 'wg_overload': '超载', 'wg_thunder_strike': '雷击',
    'nk_death_blade': '亡灵之刃', 'nk_phantom_charge': '幽灵冲锋', 'nk_soul_recall': '回魂引', 'nk_soul_liberation': '灵魂解放',
    'him_lightning': '闪电', 'him_thunder_fall': '落雷', 'him_undead_legion': '不死军团', 'him_god_will': '神之意志',
    'hb_spike': '黑曜石刺', 'hb_pillar': '黑曜石柱', 'hb_pierce': '穿刺', 'hb_burst': '曜石爆发',
    'pk_axe_extend': '斧延伸', 'pk_silver_axe': '银斧', 'pk_vex_synergy': '恼鬼协同', 'pk_horse_charge': '幽灵马冲锋',
    'vv_song': '治愈之歌', 'vv_blink': '神出鬼没', 'vv_tree': '方向树', 'vv_mass_clones': '这世界有那么多人',
    'ice_wall': '冰墙', 'ice_chunk_impact': '冰块冲击', 'ice_shield': '冰盾', 'ice_ult': '冰冰冰', 'slow_arrow': '缓慢之箭', 'wanderer_cloak': '流浪斗篷', 'fine_snow': '细雪', 'frost_fall': '落霜', 'creeper_copy': '复制', 'creeper_vanish': '隐匿', 'creeper_blast': '自爆', 'creeper_soul_swap': '魂移', 'flame_slash': '炎斩', 'ash_burn': '焚烬', 'ember_ghost': '余火', 'jun_yan_armor': '崅炎',
    'poke_dash': '戳刺', 'sword_shield': '剑盾', 'heavy_slam': '重击', 'empower_blade': '赋能盾剑',
    'ender_breath': '龙息', 'dragon_ram': '冲撞', 'wing_flap': '振翼', 'roar': '咆哮', 'devour': '吞噬', 'spit_out': '吐出',
    'poison_arrow': '毒箭', 'growth': '生长', 'summon_spirits': '协同', 'nature_blessing': '万物有灵',
    'royal_scepter': '权杖', 'emerald_splash': '绿宝石水花', 'heritage': '传承', 'kingdom': '王国',
    // v33.96 李蝶一号分身（三形态）
    'ld1_dash': '无畏冲锋', 'ld1_edge': '锋芒', 'ld1_guard': '武术格挡', 'ld1_transcend': '极炎震宗典',
    'ld1_flame_dash': '烈焰冲锋', 'ld1_fire_ring': '火圈', 'ld1_flame_body': '极炎霸体', 'ld1_flame_slash': '烈炎空明斩',
    'ld1_thunder_thrust': '雷光突刺', 'ld1_flower_spear': '凤穿花', 'ld1_shadow_spear': '雷影乱枪', 'ld1_five_thunder': '极闪五雷杀',
    // v33.78 李蝶三号分身
    'blackhole_orb': '黑洞能量体', 'pulse_shock': '脉冲震荡', 'dark_orb': '暗能法球', 'antimatter_nuke': '反物质核弹',
    // v32.83 李蝶二号分身
    'blink_strike': '一闪', 'dash_slash': '突刺', 'blade_edge': '刀锋', 'shadow_twin': '魂影双生',
    // v32.94 阎魔刀装备技能 + 连招特殊技
    'yamato_slash': '斩', 'yamato_thrust': '刺', 'yamato_lift': '挑',
    'void_blade': '虚无刀界', 'samidare': '五月雨', 'phantom_blade': '幻影剑',
    'dimensional_slash': '次元斩', 'dimensional_slash_max': '次元斩·极',
    // v33.17 传说之下联动·Sans
    'bone_blaster': '龙骨炮', 'sans_miss': 'MISS', 'bone_spike': '骨刺', 'judgement': '审判',
    // v33.26 Chara
    'chara_true_blade': '真刀', 'chara_spin_blade': '旋刀', 'chara_slash_combo': '连砍', 'chara_genocide': '屠杀',
    // v33.41 TV-壹
    'tv_empower': '强化', 'tv_grab': '吸掌', 'tv_charged_fist': '蓄意轰拳', 'tv_suplex': '抱摔',
    // v33.49 香蕉猫
    'starfield_domain': '星辰领域', 'star_thrust': '星辰突刺', 'midnight_slash': '午夜斩击', 'moonfall': '月辉坠星',
    // v33.54 河豚乔 / 芥末
    'puffer_bounce': '弹跳', 'puffer_wave': '浪涛', 'puffer_spike': '毒刺', 'puffer_giant': '巨大化',
    'puffer_giant_reflect': '巨大化·反伤', 'mustard_arm': '傀儡之臂', 'mustard_slam': '傀儡重砸',
    'mustard_heart': '钢铁之心', 'mustard_summon': '傀儡召唤', 'mustard_recall': '傀儡收回', 'ruby_blade': '红宝石剑',
    // v33.61 蛇刃Him
    'sh_dash': '冲刺', 'sh_sweep': '横扫', 'sh_heavy': '重劈', 'sh_charge': '蓄力', 'sh_bind': '缠绕',
    'sh_extend': '伸展', 'sh_coil': '盘旋', 'sh_hook': '突钩', 'sh_storm': '蛇刃风暴',
    // v33.73 SSR
    'snot_bullet': '鼻涕弹', 'snot_make': '制造', 'thigh_slap': '拍腿', 'sneeze_cannon': '喷嚏炮',
    'ssr_snot_bullet': '鼻涕弹', 'ssr_snot_make': '制造', 'ssr_thigh_slap': '拍腿',
    'null_annihilate': '湮灭之力', 'null_smoke': '黑雾', 'null_spread': '湮灭扩散', 'null_reign': '君临',
    'dread_orb': '凋灵法球', 'dread_hand': '死亡之手', 'dread_parry': '死亡弹反', 'dread_eye': '恐惧之眼',
    // v34.18 时间行者
    'tt_time_jump': '时间穿梭', 'tt_portal': '传送门', 'tt_rewind_heal': '时光倒流', 'tt_chaos_timeline': '错乱时空',
    'ssr_cannon_fire': '喷嚏炮·轰出'
    };

    const skillIcon = skillIcons[skillId] || '⚡';
    const skillName = skillNames[skillId] || '技能';

    // 受伤音效：目标实际受到伤害时播放（弹反免疫不播）
    const hasRealDamage = targets.some(t => t.damage > 0) && !d.parried;
    if (hasRealDamage) {
      setTimeout(function() { AudioSystem.play('hurt'); }, 150);
    }

    // 判定技能类型
    const isAOE = ['door_shield', 'netherite_sword', 'stomp', 'clock_of_time', 'minecart', 'scatter_shot', 'firework_rocket', 'fangs', 'vexes', 'glorious_days', 'light_arrow', 'blood_assault', 'form_strike', 'sweep', 'wither_skull', 'wither_storm', 'blood_scythe', 'code_space', 'zombie_staff', 'sword_oath', 'blade_dance', 'yamato_slash', 'samidare', 'dimensional_slash_max', 'tv_grab', 'tv_charged_fist', 'tv_suplex', 'puffer_wave', 'puffer_giant', 'mustard_slam', 'mustard_recall', 'sh_sweep', 'sh_extend', 'sh_hook', 'sh_storm', 'tt_time_jump', 'tt_rewind_heal', 'tt_chaos_timeline'].includes(skillId);
    const isUltimate = ['netherite_sword', 'clock_of_time', 'firework_rocket', 'totem', 'glorious_days', 'blood_assault', 'heart_flow', 'wither_storm', 'sword_oath', 'awaken', 'dimensional_slash_max', 'judgement', 'chara_genocide', 'tv_suplex', 'puffer_giant', 'mustard_summon', 'mustard_recall', 'sh_storm', 'tt_chaos_timeline'].includes(skillId);
    const isTeleport = ['ender_pearl', 'grant_shield', 'flash_dash', 'blood_assault', 'blood_strike', 'form_strike', 'charge_dash', 'gale_dash', 'flash_blade', 'blink_teleport', 'round_kick', 'phantom_blade', 'tv_suplex', 'puffer_bounce', 'mustard_slam', 'sh_dash', 'sh_hook', 'tt_portal'].includes(skillId);
    const isShield = skillId === 'grant_shield' || skillId === 'shield_bash' || skillId === 'totem' || skillId === 'halo' || skillId === 'wither_power' || skillId === 'shield_staff' || skillId === 'sword_oath' || skillId === 'tv_charged_fist' || skillId === 'tv_suplex' || skillId === 'puffer_spike' || skillId === 'puffer_giant' || skillId === 'mustard_heart' || skillId === 'sh_bind' || skillId === 'sh_coil';
    
    // === 播放音效（每个技能尽量使用不同音效：Mixkit 免费采样 + 合成音） ===
    switch (skillId) {
      // —— 战士 / 物理 ——
      case 'netherite_sword': AudioSystem.play('impactBig'); break;
      case 'stomp': AudioSystem.play('explosionBig'); break;
      case 'sweep': AudioSystem.play('slash2'); break;
      case 'flying_knife': AudioSystem.play('arrowShot'); break;
      case 'trident': AudioSystem.play('arrowHit'); break;
      case 'scatter_shot': AudioSystem.play('scatterShot'); break;
      case 'door_shield': AudioSystem.play('block'); break;
      case 'shield_bash': AudioSystem.play('metalHit'); break;
      case 'grant_shield': AudioSystem.play('magic2'); break;
      case 'shield_staff': AudioSystem.play('magic2'); break;
      case 'wither_power': AudioSystem.play('magic3'); break;
      case 'totem': AudioSystem.play('magic1'); break;
      case 'heart_flow': AudioSystem.play('magic1'); break;
      case 'empower': AudioSystem.play('magicCast'); break;
      case 'clock_of_time': AudioSystem.play('clockOfTime'); break;
      case 'halo': AudioSystem.play('halo'); break;
      case 'light_arrow': AudioSystem.play('lightArrow'); break;
      case 'glorious_days': AudioSystem.play('gloriousDays'); break;
      case 'flash_dash': AudioSystem.play('flashDash'); break;
      case 'gale_dash': AudioSystem.play('whooshFast'); break;
      // —— 血魔法 ——
      case 'parry': AudioSystem.play('clang'); break;
      case 'blood_strike': AudioSystem.play('bloodStrike'); AudioSystem.play('swordStab'); break;
      case 'blood_assault': AudioSystem.play('bloodAssault'); AudioSystem.play('swordStab'); break;
      case 'blood_scythe': AudioSystem.play('slashHeavy'); break;
      case 'reel_blade': AudioSystem.play('slash1'); AudioSystem.play('clang'); break;
      case 'flash_blade': AudioSystem.play('slash2'); AudioSystem.play('whooshFast'); break;
      case 'demon_eye': AudioSystem.play('demonEye'); break;
      case 'blade_mark': AudioSystem.play('magic3'); break;
      case 'form_strike': AudioSystem.play('hit2'); AudioSystem.play('whooshFast'); break;
      case 'form_shift': AudioSystem.play('magicCast'); break;
      // —— 唤魔者 ——
      case 'fangs': AudioSystem.play('slash3'); break;
      case 'vexes': AudioSystem.play('magic3'); break;
      case 'zombie_staff': AudioSystem.play('magic3'); break;
      // —— 末影 / 位移 ——
      case 'ender_pearl': AudioSystem.play('whooshFast'); break;
      case 'blink_step': AudioSystem.play('whooshFast'); break;
      case 'blink_teleport': AudioSystem.play('enderPearl'); break;
      case 'charge_dash': AudioSystem.play('minecart'); break;
      case 'minecart': AudioSystem.play('minecart'); break;
      // —— 射手 / 李蝶4号 ——
      case 'fire_arrow': AudioSystem.play('arrowShot'); break;
      case 'lightning_rod': AudioSystem.play('explosion_sfx'); break;
      case 'riptide': AudioSystem.play('magic3'); break;
      case 'drowned_form_switch': AudioSystem.play('magic3'); break;
      case 'trident_carnival': AudioSystem.play('lightning'); setTimeout(function(){ AudioSystem.play('explosionBig'); }, 120); break;
      // —— v33.85 溺尸王·战神之刃形态 ——
      case 'wg_whirlwind': AudioSystem.play('slashHeavy'); AudioSystem.play('whooshFast'); break;
      case 'wg_heavy_chop': AudioSystem.play('slashHeavy'); setTimeout(function(){ AudioSystem.play('impactBig'); }, 100); break;
      case 'wg_current': AudioSystem.play('lightning'); break;
      case 'wg_induction': AudioSystem.play('lightning'); setTimeout(function(){ AudioSystem.play('explosionEpic'); }, 140); break;
      // —— v34.34 溺尸王（战神之刃）独立角色 ——
      case 'wg_sweep': AudioSystem.play('slashHeavy'); AudioSystem.play('whooshFast'); break;
      case 'wg_empower': AudioSystem.play('lightning'); break;
      case 'wg_overload': AudioSystem.play('lightning'); setTimeout(function(){ AudioSystem.play('magic3'); }, 90); break;
      case 'wg_thunder_strike': AudioSystem.play('lightning'); setTimeout(function(){ AudioSystem.play('explosionEpic'); }, 160); break;
      case 'nk_death_blade': case 'nk_phantom_charge': case 'nk_soul_recall':
        AudioSystem.play('slashHeavy'); setTimeout(function(){ AudioSystem.play('magic3'); }, 90); break;
      case 'nk_soul_liberation': AudioSystem.play('explosionEpic'); setTimeout(function(){ AudioSystem.play('slashHeavy'); }, 140); break;
      case 'him_lightning': case 'him_thunder_fall':
        AudioSystem.play('lightning'); setTimeout(function(){ AudioSystem.play('explosionEpic'); }, 120); break;
      case 'him_undead_legion': AudioSystem.play('magic3'); break;
      // —— v1.0.2 血眼Herobrine / 掠夺者之王 ——
      case 'hb_spike': AudioSystem.play('slashHeavy'); setTimeout(function(){ AudioSystem.play('magic3'); }, 90); break;
      case 'hb_pillar': AudioSystem.play('impactBig'); setTimeout(function(){ AudioSystem.play('magic3'); }, 120); break;
      case 'hb_pierce': AudioSystem.play('slashHeavy'); setTimeout(function(){ AudioSystem.play('explosionBig'); }, 120); break;
      case 'hb_burst': case 'hb_burst_start': AudioSystem.play('explosionEpic'); setTimeout(function(){ AudioSystem.play('magic3'); }, 140); break;
      case 'pk_axe_extend': AudioSystem.play('slashHeavy'); AudioSystem.play('whooshFast'); break;
      case 'pk_silver_axe': AudioSystem.play('arrowShot'); setTimeout(function(){ AudioSystem.play('hit2'); }, 100); break;
      case 'pk_vex_synergy': AudioSystem.play('magic3'); break;
      case 'pk_horse_charge': AudioSystem.play('whooshFast'); setTimeout(function(){ AudioSystem.play('explosionBig'); }, 140); break;
      // —— v1.0.3 治愈系女神薇薇安 ——
      case 'vv_song': AudioSystem.play('heal'); AudioSystem.play('magic2'); break;
      case 'vv_blink': AudioSystem.play('teleport'); AudioSystem.play('heal'); break;
      case 'vv_tree': AudioSystem.play('magic3'); AudioSystem.play('magic1'); break;
      case 'vv_mass_clones': AudioSystem.play('magic2'); setTimeout(function(){ AudioSystem.play('magic3'); }, 120); break;
      // —— v32.32 冰术师 ——
      case 'ice_wall': AudioSystem.play('magic3'); AudioSystem.play('freeze'); break;
      case 'poison_arrow': AudioSystem.play('arrowShot'); AudioSystem.play('hit2'); break;
      case 'growth': AudioSystem.play('magic3'); AudioSystem.play('magic2'); break;
      case 'summon_spirits': AudioSystem.play('magic3'); AudioSystem.play('magic2'); break;
      case 'nature_blessing': AudioSystem.play('magic3'); AudioSystem.play('explosionBig'); break;
      case 'ice_chunk_impact': AudioSystem.play('freeze'); AudioSystem.play('impactBig'); break;
      case 'ice_shield': AudioSystem.play('magic2'); AudioSystem.play('freeze'); break;
      case 'ice_ult': AudioSystem.play('freeze'); AudioSystem.play('explosionBig'); break;
      // —— v32.40 流浪者 ——
      case 'slow_arrow': AudioSystem.play('arrowShot'); AudioSystem.play('freeze'); break;
      case 'wanderer_cloak': AudioSystem.play('magic2'); AudioSystem.play('magic1'); break;
      case 'fine_snow': AudioSystem.play('arrowShot'); AudioSystem.play('freeze'); break;
      case 'frost_fall': AudioSystem.play('freeze'); AudioSystem.play('explosionBig'); break;
      // v32.60 末影龙
      case 'ender_breath': AudioSystem.play('cannonBeam'); break;
      case 'dragon_ram': AudioSystem.play('explosion_sfx'); break;
      case 'wing_flap': AudioSystem.play('explosionBig'); break;
      case 'roar': AudioSystem.play('magic3'); break; // v32.93 咆哮
      case 'devour': AudioSystem.play('magic3'); break;
      // —— v32.41 苦力怕 ——
      case 'creeper_copy': AudioSystem.play('magic1'); AudioSystem.play('magic2'); break;
      case 'creeper_vanish': AudioSystem.play('magic2'); break;
      case 'creeper_blast': AudioSystem.play('explosionBig'); AudioSystem.play('explosion'); break;
      case 'creeper_soul_swap': AudioSystem.play('teleport'); AudioSystem.play('heal'); break;
      case 'flame_slash': AudioSystem.play('explosion'); AudioSystem.play('slashHeavy'); break;
      case 'ash_burn': AudioSystem.play('whooshFast'); AudioSystem.play('slashHeavy'); break;
      case 'ember_ghost': AudioSystem.play('magicCast'); break;
      case 'jun_yan_armor': AudioSystem.play('charge'); AudioSystem.play('explosionBig'); break;
      // v32.83 李蝶二号分身
      case 'blink_strike': AudioSystem.play('whooshFast'); break;
      case 'dash_slash': AudioSystem.play('whooshFast'); AudioSystem.play('slashHeavy'); break;
      case 'blade_edge': AudioSystem.play('whooshFast'); break;
      case 'shadow_twin': AudioSystem.play('magicCast'); break;
      // —— v32.66 Mr.colder ——
      case 'poke_dash': AudioSystem.play('whooshFast'); AudioSystem.play('slashHeavy'); break;
      case 'sword_shield': AudioSystem.play('clang'); AudioSystem.play('magic2'); break;
      case 'heavy_slam': AudioSystem.play('impactBig'); AudioSystem.play('explosion_sfx'); break;
      case 'empower_blade': AudioSystem.play('charge'); AudioSystem.play('explosionEpic'); break;
      case 'impact_shot': AudioSystem.play('arrowHit'); break;
      case 'arrow_ult': AudioSystem.play('arrowShot'); AudioSystem.play('magic1'); break;
      case 'sword_oath': AudioSystem.play('swordStab'); AudioSystem.play('magic1'); break;
      // —— 凋灵 ——
      case 'wither_skull': AudioSystem.play('cannonShot'); break;
      case 'wither_storm': AudioSystem.play('explosionEpic'); break;
      // —— 实体303 ——
      case 'turbulence': AudioSystem.play('whooshFast'); AudioSystem.play('magicCast'); break;
      case 'code_space': AudioSystem.play('magic1'); AudioSystem.play('magicCast'); break;
      // —— 幻术师 ——
      case 'illusion_clone': AudioSystem.play('magic3'); break;
      case 'illusion_arrow': AudioSystem.play('arrowShot'); break;
      case 'soul_recoil': AudioSystem.play('magic1'); break;
      case 'illusion_space': AudioSystem.play('magic2'); AudioSystem.play('magicCast'); break;
      // —— 刹（刺客）——
      case 'alloy_blade': AudioSystem.play('slashHeavy'); AudioSystem.play('clang'); break;
      case 'round_kick': AudioSystem.play('hit2'); AudioSystem.play('whooshFast'); break;
      // v32.23 白昼
      case 'alloy_dagger':
        AudioSystem.play('slash1'); AudioSystem.play('slash2');
        setTimeout(function() { AudioSystem.play('clang'); }, 120);
        break;
      case 'fishing_rod':
        AudioSystem.play('whooshFast');
        setTimeout(function() { AudioSystem.play('hit1'); }, 180);
        break;
      case 'slash_strike':
        AudioSystem.play('slashHeavy'); AudioSystem.play('slash3');
        setTimeout(function() { AudioSystem.play('impactBig'); }, 150);
        break;
      case 'time_stop':
        // 时停多段音效（magicCast→magic3→beam→爆炸序列）在下方大招特效段播放
        break;
      case 'blade_dance': AudioSystem.play('slash1'); AudioSystem.play('slash3'); break;
      case 'awaken': AudioSystem.play('impactBig'); AudioSystem.play('explosionEpic'); break;
      // —— BOSS·凋灵风暴 ——
      case 'storm_skull': AudioSystem.play('cannonShot'); break;
      case 'storm_ray': AudioSystem.play('cannonBeam'); break;
      case 'storm_flight': AudioSystem.play('whooshFast'); AudioSystem.play('impactBig'); break;
      case 'summon_symbiote': AudioSystem.play('magic3'); AudioSystem.play('magicCast'); break;
      // —— BOSS·执行之龙（终末之诗）——
      case 'dragon_breath': AudioSystem.play('cannonBeam'); break;
      case 'dragon_charge': AudioSystem.play('whooshFast'); AudioSystem.play('hit2'); break;
      case 'shockwave': AudioSystem.play('explosionBig'); break;
      case 'nameless_domain': AudioSystem.play('impactBig'); AudioSystem.play('magic2'); break;
      // v32.79 村民国王：辅助技能用治疗/圣光音色，不再落 default 的打击音
      case 'royal_scepter': AudioSystem.play('heal'); break;
      case 'emerald_splash': AudioSystem.play('magic2'); AudioSystem.play('heal'); break;
      case 'heritage': AudioSystem.play('magicCast'); AudioSystem.play('halo'); break;
      case 'kingdom': AudioSystem.play('halo'); AudioSystem.play('explosionBig'); break;
      // —— v33.41 TV-壹：拳法打击音 ——
      case 'tv_empower': AudioSystem.play('punch'); AudioSystem.play('magicCast'); break;
      case 'tv_grab': AudioSystem.play('whooshFast'); AudioSystem.play('punch'); break;
      case 'tv_charged_fist': AudioSystem.play('punch'); AudioSystem.play('impactBig'); break;
      case 'tv_suplex': AudioSystem.play('impactBig'); AudioSystem.play('punch'); break;
      // —— v33.49 香蕉猫：星辰/斩击/陨石音 ——
      case 'starfield_domain': AudioSystem.play('magicCast'); AudioSystem.play('halo'); break;
      case 'star_thrust': AudioSystem.play('whooshFast'); AudioSystem.play('slash2'); break;
      case 'midnight_slash': AudioSystem.play('slashHeavy'); AudioSystem.play('impactBig'); break;
      case 'moonfall': AudioSystem.play('explosionEpic'); AudioSystem.play('magic3'); break;
      // —— v33.54 河豚乔 / 芥末 ——
      case 'puffer_bounce': AudioSystem.play('whooshFast'); AudioSystem.play('magic2'); break;
      case 'puffer_wave': AudioSystem.play('magicCast'); AudioSystem.play('magic3'); break;
      case 'puffer_spike': AudioSystem.play('clang'); break;
      case 'puffer_giant': AudioSystem.play('explosionBig'); AudioSystem.play('magic3'); break;
      case 'mustard_arm': AudioSystem.play('punch'); AudioSystem.play('magic2'); break;
      case 'mustard_slam': AudioSystem.play('impactBig'); AudioSystem.play('block'); break;
      case 'mustard_heart': AudioSystem.play('halo'); break;
      case 'mustard_summon': AudioSystem.play('magicCast'); AudioSystem.play('halo'); break;
      case 'mustard_recall': AudioSystem.play('magic3'); AudioSystem.play('impactBig'); break;
      // —— v33.73 SSR ——
      case 'ssr_snot_bullet': AudioSystem.play('magic2'); break;
      case 'ssr_snot_make': AudioSystem.play('magicCast'); break;
      case 'ssr_thigh_slap': AudioSystem.play('punch'); AudioSystem.play('impactBig'); break;
      case 'ssr_cannon_charge': AudioSystem.play('magicCast'); break;
      case 'ssr_cannon_absorb': AudioSystem.play('block'); break;
      case 'ssr_cannon_fire': AudioSystem.play('explosionEpic'); AudioSystem.play('whooshFast'); break;
      case 'ssr_hiccup': AudioSystem.play('magic2'); break;
      case 'ssr_no_stress': AudioSystem.play('hurt'); break;
      // —— v34.10 NULL 黑暗君主：黑雾/湮灭低沉音色 ——
      case 'null_annihilate': AudioSystem.play('magic2'); AudioSystem.play('hit2'); break;
      case 'null_smoke': AudioSystem.play('magic2'); AudioSystem.play('whooshFast'); break;
      case 'null_spread': AudioSystem.play('magic3'); AudioSystem.play('impactBig'); break;
      case 'null_reign': AudioSystem.play('magicCast'); AudioSystem.play('explosionBig'); break;
      // —— v34.18 时间行者：时空音色 ——
      case 'tt_time_jump': AudioSystem.play('magic3'); AudioSystem.play('whooshFast'); break;
      case 'tt_portal': AudioSystem.play('magicCast'); AudioSystem.play('halo'); break;
      case 'tt_rewind_heal': AudioSystem.play('heal'); AudioSystem.play('halo'); break;
      case 'tt_chaos_timeline': AudioSystem.play('explosionEpic'); AudioSystem.play('magic3'); break;
      // —— 爆炸类 ——
      case 'firework_rocket': AudioSystem.play('explosionEpic'); break;
      default: AudioSystem.play('skillHit');
    }
    
    // === 释放者特效 ===
    if (caster) {
      // 在释放者位置显示技能图标
      createSkillIconPopup(caster.position.x, caster.position.y, skillIcon);
      
      // 释放者粒子
      var casterParticleType = isUltimate ? 'fire' : (isTeleport ? 'physical' : 'fire');
      createParticlesById(d.playerId, casterParticleType, isUltimate ? 20 : 10);
      if (isUltimate) shakeBoard('heavy'); // v32.27：大招 heavy 震屏
    }

    // v32.78 技能表现：按技能 / 元素追加蓄力环、命中环、光束与粒子（纯视觉）
    try { playSkillVfx(d, skillId, isUltimate, targets); } catch (e) {}

    // === 技能特定动画 ===
    switch (skillId) {
      case 'door_shield':
        // V26 门板重做：自身+15护盾+清除负面效果（不再AOE）
        createShieldEffectById(d.playerId);
        createSkillIconPopupById(d.playerId, '🛡️');
        createParticlesById(d.playerId, 'ice', 10);
        showSkillFloatText(d.playerId, '+15🛡️', 'skill-shield-value');
        // 净化负面：金色净化粒子延迟弹出
        setTimeout(function() {
          createParticlesById(d.playerId, 'heal', 14);
          showSkillFloatText(d.playerId, '✨净化负面!', 'heal');
        }, 350);
        break;
        
      case 'ender_pearl':
        // 传送粒子特效
        createTeleportEffect(d.playerId);
        break;

      case 'shield_staff':
        // v32.4 护盾法杖：目标友军盾特效
        targets.forEach(function(t) {
          if (t.shield) {
            createShieldEffectById(t.id);
            createParticlesById(t.id, 'ice', 10);
            showSkillFloatText(t.id, '+20🛡️', 'skill-shield-value');
          }
        });
        break;

      case 'zombie_staff':
        // v32.4 僵尸法杖：召唤特效
        createSkillIconPopupById(d.playerId, '🧟');
        createParticlesById(d.playerId, 'heal', 14);
        break;

      case 'illusion_clone':
        // v32.9 幻术分身：紫色召唤特效
        createSkillIconPopupById(d.playerId, '🎭');
        createParticlesById(d.playerId, 'physical', 16);
        showSkillFloatText(d.playerId, '🎭幻术分身!', 'skill-ultimate-golden');
        break;

      case 'illusion_arrow':
        // v32.9 幻术之箭：紫色箭矢特效
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'damage');
          createParticlesById(t.id, 'physical', 12);
          showSkillFloatText(t.id, '-' + t.damage, 'skill-damage');
        });
        break;

      case 'soul_recoil':
        // v32.9 回魂：位移 + 幽影粒子
        createTeleportEffect(d.playerId);
        targets.forEach(function(t) {
          createParticlesById(t.id, 'physical', 12);
          showSkillFloatText(t.id, '-' + t.damage + ' 💨回魂', 'skill-damage');
        });
        break;

      case 'illusion_space':
        // v32.9 幻术空间：紫色领域展开
        createSkillAOE(d.playerId, 110, 'stun');
        createParticlesById(d.playerId, 'heal', 20);
        showSkillFloatText(d.playerId, '🌌幻术空间展开!', 'skill-ultimate-golden');
        shakeBoard();
        break;

      case 'blink_teleport':
        // v32.4 瞬移：暗影传送特效
        createTeleportEffect(d.playerId);
        createParticlesById(d.playerId, 'physical', 12);
        break;

      case 'sword_oath': {
        // v32.4 誓约之剑：金色横扫——全屏金色闪光 + 目标金色粒子
        var oathFlash = document.createElement('div');
        oathFlash.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;background:radial-gradient(circle,rgba(255,215,0,0.35),rgba(255,215,0,0) 70%);pointer-events:none;z-index:880;transition:opacity .8s;';
        document.body.appendChild(oathFlash);
        setTimeout(function() { oathFlash.style.opacity = '0'; }, 150);
        setTimeout(function() { if (oathFlash.parentNode) oathFlash.remove(); }, 1000);
        targets.forEach(function(t) {
          if (t.damage > 0) {
            createParticlesById(t.id, 'fire', 14);
            showSkillFloatText(t.id, '-' + t.damage + '⚔️', 'skill-damage-value');
          } else if (t.heal > 0 || t.shield > 0) {
            createParticlesById(t.id, 'heal', 12);
            if (t.heal > 0) showSkillFloatText(t.id, '+' + t.heal + '💚', 'heal');
            if (t.shield > 0) showSkillFloatText(t.id, '+10🛡️', 'skill-shield-value');
          }
        });
        break;
      }
        
      case 'minecart':
        // 十字方向冲刺轨迹
        createMinecartTrails(d.playerId);
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'aoe');
          createParticlesById(t.id, 'physical', 10);
        });
        // v32.67 愤怒的史蒂夫：矿车拉拽蓝色粒子
        // v33.34：装配皮肤时不显示原版特效——愤怒史蒂夫用蓝色拉拽粒子替换原版物理粒子
        if (casterSkinOf(d.playerId) === 'skin-steve-angry') {
          targets.forEach(function(t) { spawnSkinPullFx(t.id); });
        }
        targets.forEach(function(t) {
          showSkillFloatText(t.id, '-' + t.damage, 'skill-damage');
        });
        break;
        
      case 'netherite_sword':
        // 大招 - 紫色巨剑风暴：以角色为中心，挥舞巨剑 + 紫色环形粒子
        // 全屏紫色闪 + 角色位置紫色冲击波 + 紫色环形粒子 + 巨剑旋转
        // v32.67 愤怒的史蒂夫：大招整体变蓝色剑气
        createSteveUltimateFx(d.playerId, targets, casterSkinOf(d.playerId) === 'skin-steve-angry');
        // combo时显示特殊跳字（音效已在上面 common 部分播放）
        var isCombo = targets.length > 0 && bonusDamage >= 12;
        targets.forEach(function(t) {
          var label = isCombo ? '💥⚔️-' + t.damage : '⚔️-' + t.damage;
          showSkillFloatText(t.id, label, casterSkinOf(d.playerId) === 'skin-steve-angry' ? 'skill-ultimate-blue' : 'skill-ultimate-purple');
        });
        break;
        
      case 'flying_knife':
        // 单体技能 - 飞刀光束到目标
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'damage');
          createSkillIconPopupById(t.id, '🔪');
          createParticlesById(t.id, 'physical', 8);
          showSkillFloatText(t.id, '-' + t.damage, 'skill-damage');
        });
        break;
        
      case 'stomp':
        // 地面践踏AOE
        createSkillAOE(d.playerId, 56, 'stun');
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'stun');
          createSkillIconPopupById(t.id, '💫');
          createParticlesById(t.id, 'physical', 10);
        });
        targets.forEach(function(t) {
          showSkillFloatText(t.id, t.damage > 0 ? '-' + t.damage + ' 眩晕!' : '💫眩晕!', t.damage > 0 ? 'skill-damage' : 'skill-stun');
        });
        AudioSystem.play('stun');
        break;
        
      case 'grant_shield':
        // 赐盾 - 传送 + 护盾
        createTeleportEffect(d.playerId);
        // 显示护盾效果在友军目标上
        targets.forEach(function(t) {
          if (t.shieldGiven) {
            createShieldEffectById(t.id);
            createParticlesById(t.id, 'ice', 8);
            showSkillFloatText(t.id, '+🛡️', 'skill-shield-value');
          }
        });
        break;
        
      case 'clock_of_time':
        // 大招 - 时之钟：全屏时间流动 + 月光照耀 + 淡金色粒子流
        createGolemUltimateFx(d.playerId, targets);
        AudioSystem.play('clockOfTime');
        break;
        
      case 'trident':
        // 三叉戟 - 单体光束 + 真实伤害跳字
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'damage');
          createSkillIconPopupById(t.id, '🔱');
          createParticlesById(t.id, 'physical', 10);
          var tridentText = t.trueDamage ? '-' + t.damage + '(真伤' + t.trueDamage + ')' : '-' + t.damage;
          showSkillFloatText(t.id, tridentText, 'skill-damage');
        });
        break;
        
      case 'scatter_shot':
        // 散射 - 4格范围AOE（无落点，中心为释放者）
        const casterScatter = State.game.players.find(p => p.id === d.playerId);
        if (casterScatter) {
          createSkillAOEAtCell(casterScatter.position.x, casterScatter.position.y, 120, 'damage');
        }
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'aoe');
          createParticlesById(t.id, 'physical', 8);
          showSkillFloatText(t.id, '-' + t.damage, 'skill-damage');
        });
        break;
        
      case 'fangs':
        // 尖牙 - 在召唤者位置显示特效
        createParticlesById(d.playerId, 'physical', 12);
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'damage');
          createParticlesById(t.id, 'physical', 8);
          showSkillFloatText(t.id, '-' + t.damage, 'skill-damage');
        });
        break;
        
      case 'vexes':
        // 恼鬼 - 召唤特效
        createParticlesById(d.playerId, 'ice', 12);
        if (State.game.summons) {
          State.game.summons.filter(s => s.ownerId === d.playerId && s.type === 'vex').forEach(s => {
            createSkillIconPopup(s.position.x, s.position.y, '👻');
          });
        }
        break;
        
      case 'empower':
        // 强化 - 自身BUFF特效
        createParticlesById(d.playerId, 'ice', 15);
        createShieldEffectById(d.playerId);
        showSkillFloatText(d.playerId, '强化!', 'skill-shield-value');
        break;
        
      case 'totem':
        // 不死图腾 - 复活特效
        createParticlesById(d.playerId, 'ice', 25);
        createShieldEffectById(d.playerId);
        showSkillFloatText(d.playerId, '+10❤️ +3⚔️ +9🛡️', 'skill-shield-value');
        shakeBoard();
        break;
        
      case 'shield_bash':
        // 盾击 - 自身护盾
        createShieldEffectById(d.playerId);
        createParticlesById(d.playerId, 'ice', 12);
        showSkillFloatText(d.playerId, '+🛡️15', 'skill-shield-value');
        break;
        
      case 'firework_rocket':
        // 大招 - 烟花火箭：火箭飞向主目标，以目标为中心烟花粒子爆炸
        createAlexFireworkUltimateFx(d.playerId, targets);
        break;

      case 'light_arrow':
        // 光灵箭 - AOE：对3格内每个敌人射出神圣光束 + 圣粒子 + 白色标记
        createSkillAOE(d.playerId, 60, 'damage');
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'ultimate');
          createSkillIconPopupById(t.id, '✨');
          createParticlesById(t.id, 'ice', 12);
        });
        targets.forEach(function(t, i) {
          setTimeout(function() { showSkillFloatText(t.id, '-15 ✨圣光标记', 'skill-damage'); }, i * 120);
        });
        break;

      case 'halo':
        // 光环 - 在释放者位置显示发光圆环 + 所有友军身上冒出 +生命 粒子
        createPiglinHaloFx(d.playerId, targets);
        showSkillFloatText(d.playerId, '🌟光环', 'skill-heal');
        break;

      case 'flash_dash':
        // 闪现 - 传送粒子 + 残影
        createTeleportEffect(d.playerId);
        showSkillFloatText(d.playerId, '💫闪现', 'skill-movement');
        break;

      case 'glorious_days':
        // 大招 - 光辉岁月：金色太阳光柱 + 金色光环脉冲
        createPiglinGloriousFx(d.playerId, targets);
        showSkillFloatText(d.playerId, '🌞光辉岁月', 'skill-ultimate-golden');
        break;

      case 'parry':
        // 弹反 - 红色粒子环绕 + 姿态提示
        createParticlesById(d.playerId, 'fire', 18);
        createShieldEffectById(d.playerId);
        showSkillFloatText(d.playerId, '⚔️弹反', 'skill-stun');
        break;

      // v33.41 TV-壹：拳法四技能
      case 'tv_empower':
        createParticlesById(d.playerId, 'physical', 16);
        createShieldEffectById(d.playerId);
        showSkillFloatText(d.playerId, '💪强化·必暴·免控', 'skill-shield');
        break;
      case 'tv_grab':
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'punch');
          createParticlesById(t.id, 'physical', 8);
        });
        showSkillFloatText(d.playerId, '🌀吸掌', 'skill-movement');
        break;
      case 'tv_charged_fist':
        targets.forEach(function(t) { createSkillBeam(d.playerId, t.id, 'punch'); });
        createSkillAOE(d.playerId, 120, 'punch');
        showSkillFloatText(d.playerId, '👊蓄意轰拳', 'skill-damage');
        break;
      case 'tv_suplex':
        createTeleportEffect(d.playerId);
        createSkillAOE(d.playerId, 180, 'punch');
        createShieldEffectById(d.playerId);
        showSkillFloatText(d.playerId, '🤼抱摔·霸体3回合', 'skill-ultimate');
        break;
      // v33.49 香蕉猫技能释放者特效
      case 'starfield_domain':
        createSkillAOE(d.playerId, 200, 'magic');
        showSkillFloatText(d.playerId, '🌌星辰领域', 'skill-ultimate');
        break;
      case 'star_thrust':
        createTeleportEffect(d.playerId);
        showSkillFloatText(d.playerId, '✨星辰突刺', 'skill-movement');
        break;
      case 'midnight_slash':
        createTeleportEffect(d.playerId);
        showSkillFloatText(d.playerId, '🌙午夜斩击', 'skill-damage');
        break;
      case 'moonfall':
        createSkillAOE(d.playerId, 220, 'magic');
        showSkillFloatText(d.playerId, '☄️月辉坠星', 'skill-ultimate');
        break;
      // v33.54 河豚乔 / 芥末 释放者特效（细节演出在 fx_event 的 playPufferMustardFx）
      case 'puffer_bounce':
        targets.forEach(function (t) { createSkillBeam(d.playerId, t.id, 'shield'); });
        createTeleportEffect(d.playerId);
        showSkillFloatText(d.playerId, '🐡弹跳·毒2层', 'skill-movement');
        break;
      case 'puffer_wave':
        createSkillAOE(d.playerId, 180, 'shield');
        createParticlesById(d.playerId, 'ice', 12);
        showSkillFloatText(d.playerId, '🌊浪涛', 'skill-damage');
        break;
      case 'puffer_spike':
        createShieldEffectById(d.playerId);
        showSkillFloatText(d.playerId, '☠️毒刺·免伤1次', 'skill-shield');
        break;
      case 'puffer_giant':
        createSkillAOE(d.playerId, 220, 'ultimate');
        createShieldEffectById(d.playerId);
        showSkillFloatText(d.playerId, '💥巨大化·减伤85%', 'skill-ultimate');
        break;
      case 'mustard_arm':
        targets.forEach(function (t) { createSkillBeam(d.playerId, t.id, 'punch'); });
        showSkillFloatText(d.playerId, '💪傀儡之臂·击晕', 'skill-damage');
        break;
      case 'mustard_slam':
        createSkillAOE(d.playerId, 150, 'punch');
        showSkillFloatText(d.playerId, '🔨傀儡重砸', 'skill-damage');
        break;
      case 'mustard_heart':
        createShieldEffectById(d.playerId);
        showSkillFloatText(d.playerId, '❤️钢铁之心', 'skill-shield');
        break;
      case 'mustard_summon':
        createSkillAOE(d.playerId, 180, 'ultimate');
        showSkillFloatText(d.playerId, '🤖傀儡召唤', 'skill-ultimate');
        break;
      case 'mustard_recall':
        createSkillAOE(d.playerId, 200, 'ultimate');
        showSkillFloatText(d.playerId, '🤖傀儡收回·击晕', 'skill-ultimate');
        break;
      // —— v33.73 SSR ——
      case 'ssr_snot_bullet':
        if (d.to) createSkillAOEAtCell(d.to.x, d.to.y, 120, 'water');
        showSkillFloatText(d.ownerId || d.playerId, '💦鼻涕弹·' + (d.element || ''), 'skill-damage');
        break;
      case 'ssr_snot_make':
        showSkillFloatText(d.ownerId || d.playerId, '🧻+' + (d.gain || 0) + '鼻涕纸', 'skill-shield');
        break;
      case 'ssr_thigh_slap':
        createSkillAOE(d.ownerId || d.playerId, 160, 'punch');
        showSkillFloatText(d.ownerId || d.playerId, '🦵拍腿·攻+吸血', 'skill-ultimate');
        break;
      case 'ssr_cannon_charge':
        createSkillAOE(d.ownerId || d.playerId, 180, 'ultimate');
        showSkillFloatText(d.ownerId || d.playerId, '💨喷嚏炮·蓄力', 'skill-ultimate');
        break;
      case 'ssr_cannon_absorb':
        showSkillFloatText(d.ownerId || d.playerId, '🌬️吸收+10点', 'skill-shield');
        break;
      case 'ssr_cannon_fire':
        createSkillAOE(d.ownerId || d.playerId, 240, 'ultimate');
        showSkillFloatText(d.ownerId || d.playerId, '🤧喷嚏炮·轰出！', 'skill-ultimate');
        break;
      case 'ssr_hiccup':
        showSkillFloatText(d.playerId || d.ownerId, '🫧打嗝·清负面', 'skill-heal');
        break;
      case 'ssr_no_stress':
        showSkillFloatText(d.playerId || d.ownerId, '😤不吃压力', 'skill-shield');
        break;
      // —— v34.10 NULL 黑暗君主：湮灭之息 / 黑雾 / 湮灭扩散 / 君临 ——
      case 'null_annihilate':
        targets.forEach(function (t) {
          if (!t || !t.id) return;
          createSkillBeam(d.playerId, t.id, 'void');
          createParticlesById(t.id, 'ice', 8);
        });
        showSkillFloatText(d.playerId, '🌑湮灭之力·5层', 'skill-damage');
        break;
      case 'null_smoke':
        createTeleportEffect(d.playerId);
        if (d.to) spawnNullMistCell(d.to.x, d.to.y, 150, 1100);
        spawnNullMistOn(d.playerId, 130, 1000);
        showSkillFloatText(d.playerId, '🌫️黑雾·无法选中', 'skill-shield');
        break;
      case 'null_spread':
        spawnNullMistCell(d.x, d.y, 240, 1000);
        showSkillFloatText(d.playerId, '💀湮灭扩散·2格', 'skill-damage');
        break;
      case 'null_reign':
        spawnNullMistOn(d.playerId, 260, 1500);
        createSkillAOE(d.playerId, 240, 'ultimate');
        showSkillFloatText(d.playerId, '👑君临·攻+75%', 'skill-ultimate');
        break;
      // v34.18 时间行者：时间穿梭 / 传送门 / 时光倒流 / 错乱时空
      case 'tt_time_jump':
        createSkillAOE(d.playerId, 200, 'magic');
        showSkillFloatText(d.playerId, '⏳时间穿梭·15伤', 'skill-damage');
        break;
      case 'tt_portal':
        createTeleportEffect(d.playerId);
        showSkillFloatText(d.playerId, '🌀传送门·2大回合', 'skill-movement');
        break;
      case 'tt_rewind_heal':
        createSkillAOE(d.playerId, 210, 'shield');
        showSkillFloatText(d.playerId, '💠时光倒流·回血/CD-1', 'skill-heal');
        break;
      case 'tt_chaos_timeline':
        createSkillAOE(d.playerId, 280, 'ultimate');
        showSkillFloatText(d.playerId, '🕰️错乱时空', 'skill-ultimate');
        break;

      case 'blood_strike':
        // 血袭 - 突进至目标身边：血色光束 + 传送粒子 + 回血跳字
        targets.forEach(function(t) {
          if (t.damage < 0) {
            showSkillFloatText(d.playerId, '+' + (-t.damage) + '❤️', 'skill-heal');
          }
        });
        createTeleportEffect(d.playerId);
        createParticlesById(d.playerId, 'fire', 12);
        showSkillFloatText(d.playerId, '🩸血袭 +25%⚔️', 'skill-damage');
        break;

      case 'demon_eye':
        // 魔眼 - 目标身上红色十字标记
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'stun');
          createSkillIconPopupById(t.id, '✚');
          createParticlesById(t.id, 'fire', 10);
          showSkillFloatText(t.id, '✚魔眼标记', 'skill-stun');
        });
        break;

      case 'blood_assault': {
        // 大招 - 血袭突刺：全屏视频 + 多段伤害跳字 + 血色粒子（视频播放期间暂停回合计时）
        requestPauseTurnTimer();
        playUltimateVideo(null, function() { requestResumeTurnTimer(); });
        var ultSelf = null;
        targets.forEach(function(t) { if (t.toX !== undefined) ultSelf = t; });
        targets.forEach(function(t) {
          if (t.damage > 0) {
            // 分段显示伤害跳字
            for (var i = 0; i < (t.hits || 1); i++) {
              (function(idx, tid) {
                setTimeout(function() {
                  showSkillFloatText(tid, '-' + (t.perHit || 3), 'skill-ultimate-purple');
                  createParticlesById(tid, 'fire', 6);
                }, 400 + idx * 260);
              })(i, t.id);
            }
          }
        });
        setTimeout(function() {
          createParticlesById(d.playerId, 'fire', 25);
          if (ultSelf) showSkillFloatText(d.playerId, '🗡️血袭突刺', 'skill-ultimate-golden');
          // 吸血跳字
          targets.forEach(function(t) {
            if (t.damage < 0) {
              setTimeout(function() { showSkillFloatText(d.playerId, '+' + (-t.damage) + '🩸', 'skill-heal'); }, 300);
            }
          });
        }, 400 + 260 * 3);
        shakeBoard();
        break;
      }

      case 'alloy_blade': {
        // v33.68 刹·合金弯刀：紫色斩击 + 电磁粒子 + 破盾跳字（伤害已改为电磁属性）
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'damage');
          playSpriteFx(t.id, 'slash_purple');
          createParticlesById(t.id, 'lightning', 10); // v33.68：电磁伤害粒子
          if (t.parried) {
            showSkillFloatText(t.id, '⚔️弹反!', 'heal');
          } else if (t.damage > 0) {
            showSkillFloatText(t.id, '-' + t.damage + '⚡' + (t.shieldBroken ? ' 🛡️破' + t.shieldBroken : ''), 'skill-damage');
          }
        });
        showSkillFloatText(d.playerId, '🔪⚡合金弯刀', 'skill-ultimate-purple');
        break;
      }

      case 'round_kick': {
        // v32.17 刹·横踢打击：位移特效 + 击退 + 削甲提示
        createTeleportEffect(d.playerId);
        createParticlesById(d.playerId, 'physical', 10);
        targets.forEach(function(t) {
          if (t.knockback !== undefined) {
            createParticlesById(t.id, 'physical', 8);
            showSkillFloatText(t.id, '🦵击退' + t.knockback + '格 甲-50%', 'skill-damage');
          }
        });
        showSkillFloatText(d.playerId, '🦵横踢打击', 'skill-movement');
        shakeBoard();
        break;
      }

      case 'blade_dance': {
        // v32.20 刹·连斩：姿态开启——紫色粒子环绕 + 2格范围紫光闪烁（首轮已即时结算）
        createParticlesById(d.playerId, 'ice', 20);
        showSkillFloatText(d.playerId, '⚔️连斩姿态', 'skill-ultimate-purple');
        (function() {
          var caster = State.game.players.find(p => p.id === d.playerId);
          if (!caster) return;
          var cells = [];
          for (var dx = -2; dx <= 2; dx++) {
            for (var dy = -2; dy <= 2; dy++) {
              if (Math.abs(dx) + Math.abs(dy) > 2) continue;
              var el = document.querySelector('.board-cell[data-x="' + (caster.position.x + dx) + '"][data-y="' + (caster.position.y + dy) + '"]');
              if (el) { el.classList.add('blade-dance-flash'); cells.push(el); }
            }
          }
          setTimeout(function() { cells.forEach(function(el) { el.classList.remove('blade-dance-flash'); }); }, 700);
        })();
        break;
      }

      case 'awaken': {
        // v32.17 刹·觉醒：全屏大招视频 + 紫色粒子爆发（无CD自动触发）
        requestPauseTurnTimer();
        playUltimateVideo('videos/sha_awaken.mp4', function() { requestResumeTurnTimer(); });
        createParticlesById(d.playerId, 'ice', 30);
        showSkillFloatText(d.playerId, '💜觉醒!' + (d.rageUsed ? (' 消耗' + d.rageUsed + '怒气') : ''), 'skill-ultimate-purple');
        shakeBoard();
        break;
      }

      // ============ v32.23 白昼（战士）技能特效 ============
      case 'alloy_dagger': {
        // 合金匕首：直线贯穿光束 + 斩击特效 + 剑气跳字
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'damage');
          playSpriteFx(t.id, 'slash_purple');
          createParticlesById(t.id, 'ice', 8);
          if (t.parried) {
            showSkillFloatText(t.id, '⚔️弹反!', 'heal');
          } else if (t.damage > 0) {
            showSkillFloatText(t.id, '-' + t.damage + ' ⚡剑气x' + (t.swordQi || 1), 'skill-damage');
          }
        });
        showSkillFloatText(d.playerId, '🗡️合金匕首', 'skill-ultimate-purple');
        break;
      }

      case 'fishing_rod': {
        // v33.68 鱼竿：拉拽位移 + 火属性粒子 + 伤害跳字 + 剑气（伤害已改为火属性）
        AudioSystem.play('whooshFast');
        targets.forEach(function(t) {
          createSkillBeam(t.id, d.playerId, 'stun');
          createParticlesById(t.id, 'fire', 10); // v33.68：火属性伤害粒子
          if (t.parried) {
            showSkillFloatText(t.id, '⚔️弹反!', 'heal');
          } else if (t.damage > 0) {
            showSkillFloatText(t.id, '-' + t.damage + '🔥' + (t.pulled ? ' 🎣被拉扯 ⚡剑气x' + (t.swordQi || 1) : ' ⚡剑气x' + (t.swordQi || 1)), 'skill-damage');
          }
        });
        showSkillFloatText(d.playerId, '🎣🔥鱼竿', 'skill-movement');
        break;
      }

      case 'slash_strike': {
        // 斩击：2格AOE紫光闪烁 + 斩击特效 + 剑气跳字
        (function() {
          var caster = State.game.players.find(p => p.id === d.playerId);
          if (!caster) return;
          var cells = [];
          for (var dx = -2; dx <= 2; dx++) {
            for (var dy = -2; dy <= 2; dy++) {
              if (Math.abs(dx) + Math.abs(dy) > 2) continue;
              var el = document.querySelector('.board-cell[data-x="' + (caster.position.x + dx) + '"][data-y="' + (caster.position.y + dy) + '"]');
              if (el) { el.classList.add('blade-dance-flash'); cells.push(el); }
            }
          }
          setTimeout(function() { cells.forEach(function(el) { el.classList.remove('blade-dance-flash'); }); }, 700);
        })();
        targets.forEach(function(t) {
          playSpriteFx(t.id, 'slash_purple');
          createParticlesById(t.id, 'ice', 10);
          if (t.parried) {
            showSkillFloatText(t.id, '⚔️弹反!', 'heal');
          } else if (t.damage > 0) {
            showSkillFloatText(t.id, '-' + t.damage + ' ⚡剑气x' + (t.swordQi || 2), 'skill-damage');
          }
        });
        showSkillFloatText(d.playerId, '⚔️斩击', 'skill-ultimate-purple');
        shakeBoard();
        break;
      }

      case 'time_stop': {
        // 大招·时停：全屏大招视频 + 时停多段音效 + 剑气爆发跳字
        requestPauseTurnTimer();
        playUltimateVideo('videos/baizhou_ult.mp4', function() { requestResumeTurnTimer(); });
        // 多段音效：时停滴答 → 蓄力 → 连环剑气爆发 → 冲击
        AudioSystem.play('magicCast');
        setTimeout(function() { AudioSystem.play('magic3'); }, 250);
        setTimeout(function() { AudioSystem.play('beam'); }, 500);
        setTimeout(function() { AudioSystem.play('explosionSfx'); }, 750);
        setTimeout(function() { AudioSystem.play('explosionBig'); }, 950);
        setTimeout(function() { AudioSystem.play('impactBig'); }, 1150);
        targets.forEach(function(t) {
          if (t.stacks > 0) {
            createParticlesById(t.id, 'ice', 16);
            createSkillIconPopupById(t.id, '⏱️');
            showSkillFloatText(t.id, '-' + t.damage + ' ⏱️消耗' + t.stacks + '层剑气 易伤' + (t.stacks * 10) + '%', 'skill-ultimate-purple');
          } else {
            // v32.24：剑气被清空时给个明确提示
            createSkillIconPopupById(t.id, '⚡');
            showSkillFloatText(t.id, '⚡剑气清空', 'skill-damage');
          }
        });
        (function() {
          var selfT = targets.find(function(t) { return t.armorBoost; });
          if (selfT) {
            createShieldEffectById(d.playerId);
            createParticlesById(d.playerId, 'ice', 20);
            showSkillFloatText(d.playerId, '⏱️时停! +4🛡️(3回合)', 'skill-ultimate-golden');
          }
        })();
        shakeBoard();
        break;
      }

      case 'form_strike': {
        // A营双形态：破防突刺（位移+真伤+易伤） / 猛击（7伤+易伤）
        var fsSelf = null;
        targets.forEach(function(t) { if (t.toX !== undefined) fsSelf = t; });
        if (fsSelf) {
          // 破防形态：突刺位移特效 + 沿途真伤跳字
          createTeleportEffect(d.playerId);
          createParticlesById(d.playerId, 'physical', 14);
          targets.forEach(function(t) {
            if (t.trueDamage > 0) {
              createSkillBeam(d.playerId, t.id, 'damage');
              createSkillIconPopupById(t.id, '⚔️');
              createParticlesById(t.id, 'physical', 8);
              showSkillFloatText(t.id, '-' + t.trueDamage + ' 真伤 ✦易伤', 'skill-damage');
            }
          });
          setTimeout(function() {
            showSkillFloatText(d.playerId, '⚔️' + (d.formState === 'smash' ? '切换猛击!' : '破防突刺'), 'skill-movement');
          }, 350);
        } else {
          // 猛击形态：光束 + 伤害跳字
          targets.forEach(function(t) {
            if (t.parried) {
              showSkillFloatText(t.id, '⚔️弹反!', 'heal');
            } else if (t.damage > 0) {
              createSkillBeam(d.playerId, t.id, 'damage');
              createSkillIconPopupById(t.id, '💥');
              createParticlesById(t.id, 'fire', 10);
              showSkillFloatText(t.id, '-' + t.damage + ' ✦易伤', 'skill-damage');
            }
          });
          showSkillFloatText(d.playerId, '⚔️切回破防', 'skill-movement');
        }
        shakeBoard();
        break;
      }

      case 'sweep':
        // A营横扫：2格AOE旋风 + 每目标伤害与移动限制提示
        createSkillAOE(d.playerId, 64, 'stun');
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'aoe');
          playSpriteFx(t.id, 'slash_classic');
          createParticlesById(t.id, 'physical', 8);
          showSkillFloatText(t.id, t.parried ? '⚔️弹反!' : ('-' + t.damage + ' 🌀限移动'), t.parried ? 'heal' : 'skill-damage');
        });
        break;

      case 'blade_mark':
        // A营剑锋：目标身上距离标记
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'stun');
          createSkillIconPopupById(t.id, '📏');
          createParticlesById(t.id, 'ice', 8);
          showSkillFloatText(t.id, '📏剑锋标记', 'skill-stun');
        });
        break;

      case 'heart_flow': {
        // A营大招心流：全屏视频 + 自身增益特效（视频播放期间暂停回合计时）
        requestPauseTurnTimer();
        playUltimateVideo('videos/heart_flow_ult.mp4', function() { requestResumeTurnTimer(); });
        createParticlesById(d.playerId, 'ice', 25);
        createShieldEffectById(d.playerId);
        setTimeout(function() {
          showSkillFloatText(d.playerId, '🌊心流 +5⚔️', 'skill-ultimate-golden');
        }, 300);
        shakeBoard();
        break;
      }

      case 'wither_skull': {
        // 凋灵之首：落点爆炸 + 每目标伤害与凋零提示
        var witherSkinBlue = casterSkinOf(d.playerId) === 'skin-wither-mcwar';
        targets.forEach(function(t) {
          if (t.parried) {
            createSkillBeam(d.playerId, t.id, 'damage');
            showSkillFloatText(t.id, '💀弹反!', 'heal');
          } else if (t.damage > 0) {
            createSkillBeam(d.playerId, t.id, 'damage');
            // v33.34：装配 MC战纪皮肤时不显示原版凋灵龙卷+火焰，改为专属蓝色爆炸
            if (witherSkinBlue) {
              spawnSkinBlueExplosion(t.id);
            } else {
              playSpriteFx(t.id, 'tornado', { cls: 'tint-wither', scaleMul: 1.15 });
              createParticlesById(t.id, 'fire', 14);
            }
            createSkillIconPopupById(t.id, '💀');
            showSkillFloatText(t.id, '-' + t.damage + ' ☠️凋零', 'skill-damage');
          }
        });
        createSkillAOE(d.playerId, 70, 'damage');
        shakeBoard();
        break;
      }

      case 'charge_dash': {
        // 冲撞：位移特效 + 沿途凋零提示
        createTeleportEffect(d.playerId);
        createParticlesById(d.playerId, 'physical', 14);
        targets.forEach(function(t) {
          if (t.witherApplied) {
            createSkillBeam(d.playerId, t.id, 'stun');
            playSpriteFx(t.id, 'tornado', { cls: 'tint-wither' });
            createSkillIconPopupById(t.id, '☠️');
            createParticlesById(t.id, 'ice', 10);
            showSkillFloatText(t.id, '☠️染上凋零', 'skill-stun');
          }
        });
        setTimeout(function() {
          showSkillFloatText(d.playerId, '💥冲撞!', 'skill-movement');
        }, 300);
        shakeBoard();
        break;
      }

      // ============ v32.31 溺尸王 ============
      case 'lightning_rod':
        // 引雷：雷劈落点 + 导电跳字（电磁·黄色）
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'stun');
          createSkillIconPopupById(t.id, '⚡');
          createParticlesById(t.id, 'spark', 14);
          showSkillFloatText(t.id, '-' + t.damage + (t.conductive > 0 ? ' 导电x' + (t.conductive || 0) : ''), 'float-elem-lightning');
        });
        shakeBoard();
        break;

      case 'riptide':
        // 激流：位移水花 + 沿途伤害跳字
        setMoveCurve(d.playerId, 'dash');
        createTeleportEffect(d.playerId);
        createParticlesById(d.playerId, 'ice', 16);
        targets.forEach(function(t) {
          if (t.parried) showSkillFloatText(t.id, '🌊弹反!', 'heal');
          else if (t.damage > 0) {
            createSkillIconPopupById(t.id, '🌊');
            createParticlesById(t.id, 'ice', 10);
            showSkillFloatText(t.id, '-' + t.damage + ' 激流', 'skill-damage');
          }
        });
        setTimeout(function() {
          showSkillFloatText(d.playerId, '激流冲浪!', 'skill-movement');
        }, 300);
        break;

      case 'drowned_form_switch':
        // 转换：形态切换提示
        createParticlesById(d.playerId, 'spark', 16);
        setTimeout(function() {
          showSkillFloatText(d.playerId, d.targets && d.targets[0] && d.targets[0].newForm === 'ranged' ? '🔱切换远程形态' : '🔱切换近战形态', 'skill-movement');
        }, 200);
        break;

      // v33.96 李蝶一号分身特效（轻量表现）
      case 'ld1_transform':
        // v34.06 水墨破阵：变身播放专属视频，播完展示玩家选择的对应形态头像
        if (isInkSkin(d.skinId) || casterHasInkSkin(d.playerId)) {
          requestPauseTurnTimer();
          playInkTranscendVideo(d.form, function () { requestResumeTurnTimer(); });
        } else {
          createParticlesById(d.playerId, d.form === 'zidian' ? 'lightning' : 'fire', 18);
          setTimeout(function() {
            showSkillFloatText(d.playerId, '🔥' + (d.name || '变身') + '形态', 'skill-movement');
          }, 180);
        }
        break;
      case 'ld1_charge_step':
        if (d.path && d.path.length) {
          var lastStep = d.path[d.path.length - 1];
          try { createSkillIconPopup(lastStep.x, lastStep.y, d.dirX || d.dirY ? '💨' : '💨'); } catch (e) {}
        }
        break;
      case 'ld1_charge_hit':
        // v34.06 水墨破阵：冲锋命中改墨点飞溅
        if (casterHasInkSkin(d.playerId)) spawnInkHitFx(d.targetId, true);
        else createParticlesById(d.targetId, 'physical', 12);
        break;
      case 'ld1_enhanced_sweep':
      case 'ld1_enhanced_pierce':
      case 'ld1_enhanced_normal':
        // v34.06 水墨破阵：强化普攻起手改淡墨晕染
        if (casterHasInkSkin(d.playerId)) spawnInkHitFx(d.playerId, false);
        else if (d.playerId) createParticlesById(d.playerId, 'spark', 10);
        break;
      case 'ld1_flame_slash':
        // v33.97 烈炎大招·烈炎空明斩：先播全屏动画，动画结束后回传确认，伤害+局内特效由服务端结算
        // v34.06 水墨破阵：装备皮肤时播放水墨专属大招动画
        requestPauseTurnTimer();
        playLidie1UltVideo('flame_slash', d, function () {
          send('ult_video_done', { token: d.ultVideoToken, kind: 'flame_slash' });
          requestResumeTurnTimer();
        });
        break;
      case 'ld1_five_thunder':
        // v33.97 紫电大招·极闪五雷杀：先播全屏动画，动画结束后回传确认，伤害+局内特效由服务端结算
        // v34.06 水墨破阵：装备皮肤时播放水墨专属大招动画
        requestPauseTurnTimer();
        playLidie1UltVideo('five_thunder', d, function () {
          send('ult_video_done', { token: d.ultVideoToken, kind: 'five_thunder' });
          requestResumeTurnTimer();
        });
        break;

      case 'trident_carnival': {
        // v33.55 三叉戟狂欢精致化：雷柱落下 + 蓝白核心爆炸 + 环形闪电 + 导电跳字
        var _tcSpots = [];
        targets.forEach(function(t) { if (t.x !== undefined && t.y !== undefined && !_tcSpots.some(s => s.x === t.x && s.y === t.y)) _tcSpots.push({ x: t.x, y: t.y }); });
        _tcSpots.forEach(function(s, i) {
          setTimeout(function() {
            createBlueShockwave(s.x, s.y, 1.2);
            var cc = l2CellCenter(s.x, s.y);
            if (cc) {
              bcFxEl('tc-blast-core', cc.x - 34, cc.y - 34, 68, 68, 0, 520);
              bcFxEl('tc-blast-bolt', cc.x - 8, cc.y - 90, 16, 180, 0, 460);
              for (var bi = 0; bi < 8; bi++) {
                var ba = (bi / 8) * Math.PI * 2;
                bcFxEl('tc-blast-spark', cc.x - 4, cc.y - 4, 8, 8, bi * 30, 560,
                  { '--tc-dx': Math.cos(ba) * 62 + 'px', '--tc-dy': Math.sin(ba) * 62 + 'px' });
              }
            }
            if (window.FX && typeof window.FX.burst === 'function') {
              var _fc = fxCellCenter(s.x, s.y);
              window.FX.burst(_fc.x, _fc.y, 'lightning', 22, { speed: 200, sizeMul: 1.3, gravity: 60 });
            }
            try { AudioSystem.play('explosionBig'); } catch (e) {}
          }, i * 150);
        });
        targets.forEach(function(t) {
          if (t.parried) showSkillFloatText(t.id, '🎊弹反!', 'heal');
          else if (t.damage > 0) {
            createSkillIconPopupById(t.id, '⚡');
            createParticlesById(t.id, 'ice', 22);
            playSpriteFx(t.id, 'slash_blue');
            showSkillFloatText(t.id, '-' + t.damage + (t.conductive > 0 ? ' 导电x' + t.conductive : ''), 'float-elem-lightning');
          }
        });
        shakeBoard('heavy');
        break;
      }

      // ============ v32.32 冰术师 ============
      case 'ice_wall':
        // 冰墙：自身冰霜爆发 + 护盾特效（地形变化走 terrain_changed 事件）
        createParticlesById(d.playerId, 'ice', 26);
        createShieldEffectById(d.playerId);
        createSkillAOE(d.playerId, 50, 'stun');
        setTimeout(function() {
          showSkillFloatText(d.playerId, '🧊冰墙! +10盾' + (caster ? ' ' + caster.name : ''), 'float-elem-ice');
        }, 200);
        shakeBoard();
        break;

      case 'ice_chunk_impact':
        // 冰块冲击：冰块飞向落点 + 冰冻跳字
        targets.forEach(function(t) {
          if (t.parried) showSkillFloatText(t.id, '🎯弹反!', 'heal');
          else if (t.damage > 0 || t.frozen) {
            createSkillBeam(d.playerId, t.id, 'stun');
            createSkillIconPopupById(t.id, '🧊');
            createParticlesById(t.id, 'ice', 20);
            playSpriteFx(t.id, 'slash_blue');
            showSkillFloatText(t.id, '-' + t.damage + (t.frozen ? ' 冰冻1回合' : (t.controlImmune ? ' 免疫控制' : '')), 'float-elem-ice');
          }
        });
        shakeBoard();
        break;

      // ============ v32.40 流浪者 ============
      case 'slow_arrow':
        // 缓慢之箭：对每个受击目标冰蓝跳字+减速
        targets.forEach(function(t) {
          if (t.damage > 0 || t.slowed) {
            createSkillBeam(d.playerId, t.id, 'stun');
            createSkillIconPopupById(t.id, '🏹');
            createParticlesById(t.id, 'ice', 14);
            showSkillFloatText(t.id, '-' + t.damage + (t.slowed ? ' ⛓️减速' : ''), 'float-elem-ice');
          }
        });
        break;
      case 'wanderer_cloak':
        createShieldEffectById(d.playerId);
        createParticlesById(d.playerId, 'ice', 16);
        setTimeout(function() { showSkillFloatText(d.playerId, '🧥斗篷! 免疫下次攻击 +闪', 'float-elem-ice'); }, 200);
        break;
      case 'fine_snow':
        targets.forEach(function(t) {
          if (t.parried) showSkillFloatText(t.id, '⚔️弹反!', 'heal');
          else if (t.damage > 0 || t.slowed) {
            createSkillBeam(d.playerId, t.id, 'stun');
            createSkillIconPopupById(t.id, '🌨️');
            createParticlesById(t.id, 'ice', 18);
            playSpriteFx(t.id, 'slash_blue');
            showSkillFloatText(t.id, '-' + t.damage + (t.slowed ? ' ⛓️减速3回合' : ''), 'float-elem-ice');
          }
        });
        shakeBoard();
        break;
      case 'frost_fall':
        if (d.x !== undefined && d.y !== undefined) renderFrostZones();
        createSkillAOE(d.playerId, 60, 'stun');
        shakeBoard();
        break;

      // ============ v32.41 苦力怕 ============
      case 'creeper_copy':
        createParticlesById(d.playerId, 'nature', 20);
        if (d.x !== undefined && d.y !== undefined) {
          const copyCell = document.querySelector('.board-cell[data-x="' + d.x + '"][data-y="' + d.y + '"]');
          if (copyCell) copyCell.classList.add('creeper-copy-flash');
          setTimeout(function() { if (copyCell) copyCell.classList.remove('creeper-copy-flash'); }, 900);
        }
        showSkillFloatText(d.playerId, '👥 复制体!', 'float-elem-nature');
        break;
      case 'creeper_vanish':
        showSkillFloatText(d.playerId, '👻 隐匿', 'float-elem-neutral');
        createParticlesById(d.playerId, 'ice', 12);
        break;
      case 'creeper_blast':
        if (d.x !== undefined && d.y !== undefined) {
          createSkillAOEAtCell(d.x, d.y, 150, 'damage');
          showExplosionFx({ x: d.x, y: d.y }, '');
        }
        shakeBoard('heavy');
        setTimeout(function() { shakeBoard(); }, 260);
        break;
      case 'creeper_soul_swap':
        createParticlesById(d.playerId, 'nature', 18);
        showSkillFloatText(d.playerId, '🌀 魂移 +' + (d.heal || 0), 'float-elem-nature');
        break;
      // ============ v32.42 罪烨 ============
      case 'flame_slash':
        // v32.49 月牙型火焰斩击特效（朝扇形方向）
        createCrescentFlame(d.playerId, d.dirX, d.dirY);
        if (d.cells && d.cells.length) {
          d.cells.forEach(function(c, i) {
            setTimeout(function() {
              var cellEl = document.querySelector('.board-cell[data-x="' + c.x + '"][data-y="' + c.y + '"]');
              if (cellEl) { cellEl.classList.add('zuiye-flame-cell'); setTimeout(function() { if (cellEl) cellEl.classList.remove('zuiye-flame-cell'); }, 700); }
              // v32.48 炎斩特效：每格火刃斩击（随机旋转角度）
              playSpriteFxAtCell(c.x, c.y, 'slash_fire', { rotate: (Math.random() * 140 - 70) | 0 });
              createParticlesAtCell(c.x, c.y, 'fire', 6);
            }, i * 40);
          });
          // 爆心：施法者面前第一格火焰爆发
          setTimeout(function() {
            var c0 = d.cells[0];
            if (c0) { showExplosionFx({ x: c0.x, y: c0.y }, ''); createParticlesAtCell(c0.x, c0.y, 'fire', 14); }
          }, 60);
        }
        createSkillAOE(d.playerId, 70, 'damage');
        shakeBoard('heavy');
        setTimeout(function() { shakeBoard(); }, 240);
        break;
      case 'ash_burn':
        targets.forEach(function(t) {
          if (t.parried) showSkillFloatText(t.id, '⚔️弹反!', 'heal');
          else if (t.damage > 0) {
            createSkillIconPopupById(t.id, '⚔️');
            createParticlesById(t.id, 'fire', 18);
            playSpriteFx(t.id, 'slash_fire');
            showSkillFloatText(t.id, '-' + t.damage + (t.xSlash ? ' ✕斩' : ''), 'float-elem-fire');
          }
        });
        shakeBoard();
        break;
      case 'ember_ghost':
        createShieldEffectById(d.playerId);
        createParticlesById(d.playerId, 'fire', 16);
        showSkillFloatText(d.playerId, '👻 余火虚影', 'float-elem-neutral');
        break;
      case 'jun_yan_armor':
        createShieldEffectById(d.playerId);
        createParticlesById(d.playerId, 'fire', 34);
        showSkillFloatText(d.playerId, '🗡️崅炎铠甲合体! 攻+5 甲+5', 'float-elem-fire');
        shakeBoard();
        break;

      // ============ v32.84 李蝶二号分身 ============
      // 说明：lidie2 子事件已迁移至 playLidie2Fx（handleMessage 的 'fx_event' 分支调用），
      // 走轻量广播 broadcastFx，仅下发事件字段、不触发全量重渲染，消除释放技能后的卡顿。

      case 'ice_shield':
        // 冰盾：护盾特效 + 冰霜粒子
        createShieldEffectById(d.playerId);
        createParticlesById(d.playerId, 'ice', 20);
        setTimeout(function() {
          showSkillFloatText(d.playerId, '🛡️冰盾 +10盾 +1甲' + (caster ? ' ' + caster.name : ''), 'float-elem-ice');
        }, 200);
        break;

      case 'ice_ult': {
        // 冰冰冰(v32.34弹射冰块)：初次命中跳字（发射点蓝色粒子由 ice_shard_cast 事件负责）
        targets.forEach(function(t) {
          if (t.parried) showSkillFloatText(t.id, '🌨️弹反!', 'heal');
          else if (t.damage > 0) {
            createSkillIconPopupById(t.id, '🌨️');
            createParticlesById(t.id, 'ice', 9);
            playSpriteFx(t.id, 'slash_blue');
            showSkillFloatText(t.id, '-' + t.damage, 'float-elem-ice');
          }
        });
        break;
      }

      // ============ v32.35 德鲁伊 ============
      case 'poison_arrow': {
        // 毒箭：绿色毒液粒子 + 命中跳字（发射动画由 poison_arrow_shot 事件负责）
        targets.forEach(function(t) {
          if (t.parried) showSkillFloatText(t.id, '🏹弹反!', 'heal');
          else if (t.damage > 0 || t.poisoned) {
            if (t.damage > 0) {
              createSkillIconPopupById(t.id, '🏹');
              createParticlesById(t.id, 'poison', 12);
              showSkillFloatText(t.id, '-' + t.damage, 'float-elem-nature');
            }
            if (t.poisoned) {
              setTimeout(function() { showSkillFloatText(t.id, '中毒!', 'float-elem-nature'); }, 350);
            }
          }
        });
        break;
      }

      case 'growth': {
        // 生长：施法者周围绿色粒子涌出
        createParticlesById(d.playerId, 'heal', 22);
        showSkillFloatText(d.playerId, '🌱生长!', 'float-elem-nature');
        break;
      }

      case 'summon_spirits': {
        // 协同：召唤闪光
        createParticlesById(d.playerId, 'heal', 14);
        showSkillFloatText(d.playerId, '🧚协同! 召唤' + (d.count || 0) + '个精灵', 'float-elem-nature');
        break;
      }

      case 'nature_blessing': {
        // 万物有灵：金色自然光环
        createShieldEffectById(d.playerId);
        createParticlesById(d.playerId, 'heal', 24);
        setTimeout(function() {
          showSkillFloatText(d.playerId, '🌳万物有灵! 精灵强化5回合', 'skill-ultimate-golden');
        }, 200);
        break;
      }

      case 'wither_power':
        // 凋灵之力：护盾特效
        createShieldEffectById(d.playerId);
        createParticlesById(d.playerId, 'ice', 18);
        setTimeout(function() {
          showSkillFloatText(d.playerId, '🛡️凋灵之力 +20盾', 'skill-ultimate-golden');
        }, 250);
        break;

      case 'wither_storm':
        // 凋灵风暴起爆：大范围AOE + 凋零
        createSkillAOE(d.playerId, 90, 'damage');
        // v32.67 MC战纪皮肤：风暴变蓝——施放者蓝色爆炸 + 每目标蓝色粒子/爆炸
        var witherStormSkin = casterSkinOf(d.playerId) === 'skin-wither-mcwar';
        if (witherStormSkin) spawnSkinBlueExplosion(d.playerId);
        targets.forEach(function(t) {
          if (t.parried) {
            showSkillFloatText(t.id, '🌪️弹反!', 'heal');
          } else if (t.damage > 0) {
            createSkillBeam(d.playerId, t.id, 'aoe');
            // v33.34：装配 MC战纪皮肤时不显示原版凋灵龙卷，改专属蓝色爆炸
            if (witherStormSkin) {
              spawnSkinBlueExplosion(t.id);
              createParticlesById(t.id, 'spark', 12);
            } else {
              playSpriteFx(t.id, 'tornado', { cls: 'tint-wither', scaleMul: 1.2 });
              createParticlesById(t.id, 'ice', 12);
            }
            createSkillIconPopupById(t.id, '☠️');
            showSkillFloatText(t.id, '-' + t.damage + ' ☠️凋零', 'skill-damage');
          }
        });
        setTimeout(function() {
          showSkillFloatText(d.playerId, '🌪️凋灵风暴 4回合', 'skill-ultimate-golden');
        }, 400);
        shakeBoard();
        break;

      case 'wither_storm_tick':
        // 风暴牵引回合：全场震动 + 凋灵位置风暴提示 + 每个被波及敌人伤害跳字
        shakeBoard();
        if (caster) {
          createSkillIconPopup(caster.position.x, caster.position.y, '🌪️');
          createParticlesById(d.playerId, 'ice', 12);
        }
        targets.forEach(function(t) {
          if (t.damage > 0) {
            createSkillIconPopupById(t.id, '🌪️');
            playSpriteFx(t.id, 'tornado', { cls: 'tint-wither' });
            createParticlesById(t.id, 'ice', 8);
            showSkillFloatText(t.id, '-' + t.damage + ' 🌪️', 'skill-damage');
          }
        });
        break;

      case 'wither_storm_end':
        // 风暴结束：吞噬凋零回血 + 易伤提示
        createParticlesById(d.playerId, 'fire', 25);
        setTimeout(function() {
          showSkillFloatText(d.playerId, '☠️吞噬' + (d.stacks || 0) + '层 +' + (d.heal || 0) + '血', 'heal');
        }, 250);
        targets.forEach(function(t) {
          createSkillIconPopupById(t.id, '☠️');
          showSkillFloatText(t.id, '✦受伤+10%', 'skill-stun');
        });
        shakeBoard();
        break;

      // ============ 李蝶4号分身 ============
      case 'fire_arrow':
        // 火矢：释放者→目标火线 + 燃烧粒子 + 跳字
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'damage');
          playSpriteFx(t.id, 'slash_fire');
          createSkillIconPopupById(t.id, '🔥');
          createParticlesById(t.id, 'fire', 12);
          showSkillFloatText(t.id, '-' + t.damage + ' 🔥点燃5回合', 'skill-damage');
        });
        break;

      case 'impact_shot':
        // 冲击：冲击线 + 物理粒子 + 击退跳字
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'aoe');
          createParticlesById(t.id, 'physical', 14);
          showSkillFloatText(t.id, '-' + t.damage + (t.knockback ? ' 💥击退' + t.knockback + '格' : ''), 'skill-damage');
        });
        shakeBoard();
        break;

      case 'blink_step':
        // 瞬步：传送粒子
        createTeleportEffect(d.playerId);
        showSkillFloatText(d.playerId, '💨瞬步 刷新普攻', 'skill-stun');
        break;

      case 'arrow_ult':
        // 三式箭术：自瞄=金色环绕；爆炸箭=AOE+火粒子；闪光箭=眩晕提示
        // v32.3：大招释放粒子特效加强——释放者位置爆发环形金色/雷电粒子
        createParticlesById(d.playerId, 'thunder', 16);
        createParticlesById(d.playerId, 'heal', 16);
        createSkillIconPopupById(d.playerId, '🎯');
        if (targets.length === 1 && targets[0].autoAim) {
          createParticlesById(d.playerId, 'heal', 18);
          createSkillAOE(d.playerId, 70, 'heal');
          showSkillFloatText(d.playerId, '🎯自瞄 3回合', 'skill-ultimate-golden');
        } else if (targets.some(function(t) { return t.stun; })) {
          targets.forEach(function(t) {
            createSkillBeam(d.playerId, t.id, 'heal');
            createSkillIconPopupById(t.id, '✨');
            createParticlesById(t.id, 'thunder', 12);
            showSkillFloatText(t.id, '✨眩晕2回合', 'skill-stun');
          });
        } else {
          createSkillAOE(d.playerId, 90, 'damage');
          targets.forEach(function(t) {
            if (t.damage > 0) {
              createSkillBeam(d.playerId, t.id, 'damage');
              playSpriteFx(t.id, 'slash_fire');
              createSkillIconPopupById(t.id, '💣');
              createParticlesById(t.id, 'fire', 14);
              showSkillFloatText(t.id, '-' + t.damage + ' 🔥点燃', 'skill-damage');
            }
          });
          shakeBoard();
        }
        break;

      // ============ 终末之诗：执行之龙技能特效 ============
      case 'dragon_breath':
        // 龙息：落点区域火环爆发 + 灼烧粒子
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'damage');
          playSpriteFx(t.id, 'slash_fire');
          createSkillIconPopupById(t.id, '🔥');
          createParticlesById(t.id, 'fire', 16);
          showSkillFloatText(t.id, '-' + t.damage + ' 🔥龙息', 'skill-damage');
        });
        shakeBoard();
        showToast('🔥 龙息笼罩大地——区域内每回合受到15伤害（持续5回合）', 'error');
        break;

      case 'dragon_charge':
        // 冲撞：冲锋位移 + 撞击粒子（靠墙28伤加重演出）
        createTeleportEffect(d.playerId);
        // v32.36：冲撞用"先慢后快"蓄力冲刺曲线 + 镜头跟随冲锋
        setMoveCurve(d.playerId, 'dash');
        targets.forEach(function(t) {
          createParticlesById(t.id, 'physical', t.wallSlam ? 22 : 12);
          showSkillFloatText(t.id, '-' + t.damage + (t.wallSlam ? ' 撞墙!' : ' 冲撞'), 'skill-damage');
        });
        shakeBoard();
        break;

      case 'shockwave':
        // 冲击波：全屏震+AOE环+击退
        createSkillAOE(d.playerId, 110, 'damage');
        targets.forEach(function(t) {
          createParticlesById(t.id, 'physical', 14);
          showSkillFloatText(t.id, '-' + t.damage + ' 🌊击退', 'skill-damage');
        });
        shakeBoard();
        break;

      case 'nameless_domain':
        // 无名之地：领域展开演出（全屏紫黑渐晕 + 法则能量刷新）
        showDomainOverlay();
        createParticlesById(d.playerId, 'ice', 30);
        showSkillFloatText(d.playerId, '🌌无名之地 5回合', 'skill-ultimate-purple');
        shakeBoard();
        showToast('🌌 【无名之地】展开——玩家无法伤害执行之龙，击败法则能量削弱它！', 'error');
        break;

      // ============ 实体303 ============
      case 'blood_scythe':
        // 血镰：2格AOE + 血镰印记提示
        createSkillAOE(d.playerId, 80, 'damage');
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'damage');
          playSpriteFx(t.id, 'slash_fire');
          createSkillIconPopupById(t.id, '🌑');
          createParticlesById(t.id, 'blood', 10);
          showSkillFloatText(t.id, '🌑血镰印记 🩸', 'skill-damage');
        });
        setTimeout(function() {
          showSkillFloatText(d.playerId, '🌑血镰 每回合5伤×2', 'skill-ultimate-golden');
        }, 300);
        shakeBoard();
        break;

      case 'gale_dash':
        // 腥风：位移 + 眩晕/流血
        createTeleportEffect(d.playerId);
        createParticlesById(d.playerId, 'ice', 14);
        targets.forEach(function(t) {
          if (t.toX !== undefined) return;
          createSkillBeam(d.playerId, t.id, 'stun');
          playSpriteFx(t.id, 'slash_blue');
          createSkillIconPopupById(t.id, '💫');
          createParticlesById(t.id, 'ice', 8);
          showSkillFloatText(t.id, '💫眩晕 🩸流血', 'skill-stun');
        });
        setTimeout(function() {
          showSkillFloatText(d.playerId, '💨腥风突进!', 'skill-movement');
        }, 300);
        break;

      case 'reel_blade': {
        // 回刀：拉扯特效 + 流血
        var rbT = targets.find(function(t) { return t.pulled; });
        if (rbT) {
          createSkillBeam(d.playerId, rbT.id, 'damage');
          playSpriteFx(rbT.id, 'slash_purple');
          createSkillIconPopupById(rbT.id, '⛓️');
          createParticlesById(rbT.id, 'blood', 12);
          showSkillFloatText(rbT.id, '⛓️被拉扯 🩸流血', 'skill-damage');
        }
        setTimeout(function() {
          showSkillFloatText(d.playerId, '⛓️回刀!', 'skill-movement');
        }, 300);
        break;
      }

      case 'flash_blade':
        // 瞬身刀：直线位移 + 落点AOE斩击 + 侵蚀
        createTeleportEffect(d.playerId);
        createParticlesById(d.playerId, 'fire', 16);
        targets.forEach(function(t) {
          if (t.toX !== undefined) return;
          if (t.parried) {
            showSkillFloatText(t.id, '⚡弹反!', 'heal');
          } else if (t.damage > 0) {
            createSkillBeam(d.playerId, t.id, 'damage');
            playSpriteFx(t.id, 'slash_fire');
            createSkillIconPopupById(t.id, '⚡');
            createParticlesById(t.id, 'fire', 12);
            showSkillFloatText(t.id, '-' + t.damage + ' 🧪侵蚀', 'skill-damage');
          }
        });
        setTimeout(function() {
          showSkillFloatText(d.playerId, '⚡瞬身刀!', 'skill-movement');
        }, 300);
        shakeBoard();
        break;

      case 'turbulence': {
        // v30.5 乱流改版：十字5格即时AOE（绿色龙卷特效）；代码空间内全空间席卷
        var tbSelf = null;
        targets.forEach(function(t) { if (t.turbulenceHits !== undefined) tbSelf = t; });
        var tbScale = (tbSelf && tbSelf.inCodeSpace) ? 1.7 : 1.35;
        createParticlesById(d.playerId, 'poison', 16);
        setTimeout(function() {
          showSkillFloatText(d.playerId, (tbSelf && tbSelf.inCodeSpace) ? '🌊乱流席卷代码空间!' : '🌊乱流爆发!', 'skill-movement');
        }, 250);
        targets.forEach(function(t) {
          if (t.turbulenceHits !== undefined) return;
          playSpriteFx(t.id, 'tornado', { cls: 'tint-green', scaleMul: tbScale });
          createParticlesById(t.id, 'poison', 10);
          showSkillFloatText(t.id, t.parried ? '弹反!' : '-' + t.damage, 'skill-damage');
        });
        shakeBoard();
        break;
      }

      case 'code_space':
        // 代码空间：大范围绿色特效（区域视觉由渲染层绘制）
        createSkillAOE(d.playerId, 110, 'stun');
        createParticlesById(d.playerId, 'heal', 20);
        setTimeout(function() {
          showSkillFloatText(d.playerId, '🖥️代码空间展开!', 'skill-ultimate-golden');
        }, 300);
        shakeBoard();
        break;

      case 'form_shift': {
        // 形态切换：换贴图 + 全屏提示（重新渲染技能栏显示新形态技能组）
        createParticlesById(d.playerId, 'fire', 25);
        createShieldEffectById(d.playerId);
        var newForm = d.formState === 'tachi' ? 'tachi' : 'scythe';
        setTimeout(function() {
          showSkillFloatText(d.playerId, newForm === 'tachi' ? '🔄虚化→太刀形态!' : '🔄实体→镰刀形态!', 'skill-ultimate-golden');
        }, 300);
        setTimeout(function() { renderSkillBar(); }, 350);
        shakeBoard();
        break;
      }

      // ============ v32.68 Mr.colder 电磁演出：黄色跳字 ============
      case 'heavy_slam':
        // 重击：剑盾砸地——目标电磁黄跳字 + 火花粒子（光波在 heavy_slam_cast 事件扩散）
        targets.forEach(function(t) {
          if (t.parried) showSkillFloatText(t.id, '🌊弹反!', 'heal');
          else if (t.damage > 0) {
            createSkillIconPopupById(t.id, '🔨');
            createParticlesById(t.id, 'spark', 12);
            showSkillFloatText(t.id, '-' + t.damage + (t.stunned ? ' 💫眩晕1回合' : ' ⚡'), 'float-elem-lightning');
          }
        });
        break;

      case 'empower_blade':
        // 赋能盾剑：多段电磁——目标电磁黄跳字（层数段数标注），光波在 empower_blade_cast 事件扩散
        targets.forEach(function(t) {
          if (t.parried) showSkillFloatText(t.id, '🌊弹反!', 'heal');
          else if (t.damage > 0) {
            createSkillIconPopupById(t.id, '⚡');
            createParticlesById(t.id, 'spark', 14);
            showSkillFloatText(t.id, '-' + t.damage + (t.segments > 1 ? ' ⚡×' + t.segments + '段' : ' ⚡'), 'float-elem-lightning');
          }
        });
        break;

      // ============ v32.79 村民国王：增益类技能不走通用伤害演出 ============
      // 旧实现落到 default 分支，targets 里只有 { id, heritage/heal/splash/kingdom }，
      // 于是对友方目标画出红色伤害光束并弹出「-undefined」跳字——这是传承最直观的 bug 表现。
      case 'royal_scepter':
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'heal');
          createParticlesById(t.id, 'heal', 12);
          showSkillFloatText(t.id, '👑权杖·治疗', 'heal');
        });
        break;

      case 'emerald_splash':
        targets.forEach(function(t) {
          createParticlesById(t.id, 'heal', 10);
        });
        showSkillFloatText(d.playerId, '💚绿宝石水花', 'heal');
        break;

      case 'heritage':
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'heal');
          createParticlesById(t.id, 'heal', 14);
          showSkillFloatText(t.id, '📜传承·生效', 'heal');
        });
        break;

      case 'kingdom':
        createParticlesById(d.playerId, 'heal', 20);
        showSkillFloatText(d.playerId, '🏰王国·展开', 'heal');
        break;

      default:
        // 通用处理
        targets.forEach(function(t) {
          createSkillBeam(d.playerId, t.id, 'damage');
          createParticlesById(t.id, 'fire', 8);
          showSkillFloatText(t.id, '-' + t.damage, 'skill-damage');
        });
    }

    // 非视频技能：动画结束后恢复回合计时（视频技能在 playUltimateVideo 结束回调中恢复）
    // v33.69 大招提速：通用演出等待 1600ms→1100ms（关键帧演出仍在 1s 内完成）
    if (skillId !== 'blood_assault' && skillId !== 'heart_flow') {
      setTimeout(function() { requestResumeTurnTimer(); }, 1100);
    }

    // 辅助函数：获取targets的bonus信息
    function tOrBonus(arr, bonus) { return arr.length > 0 ? '' : ''; }
  }

  function setHint(text) {
    $('hint-text').textContent = text;
  }

  function showTurnTransition() {
    const current = State.game.players.find(p => p.id === State.game.currentPlayerId);
    if (!current) return;
    
    const el = $('turn-transition');
    const text = $('turn-transition-text');
    
    const isMe = current.id === State.game.myId;
    text.textContent = isMe ? '你的回合!' : `${current.name} 的回合`;
    // v33.08：按敌我关系着色（自己蓝/队友绿/敌人红），去掉写死的两色
    var ttRel = feRelation(current.id, current.team);
    text.className = 'turn-transition-text name-' + ttRel;
    text.style.color = '';
    
    el.classList.remove('show');
    void el.offsetWidth; // 触发重排
    el.classList.add('show');
    
    setTimeout(() => el.classList.remove('show'), 1500);
  }

  // ============ 游戏更新处理 ============
  function onGameUpdate(data) {
    const event = data.event;
    const d = data.data || data;
    
    // 清除board rect缓存，每次事件重新计算
    clearBoardRectCache();
    
    // 更新游戏状态
    if (d.board) State.game.board = d.board;
    // v32.89 增量快照：players 可能是「仅变化的玩家」补丁，按 id 合并；
    // 全量（首帧 / 成员增减）时直接替换。客户端其余渲染函数只读 State.game.players。
    if (d.players) {
      if (d.playersPartial) {
        if (!Array.isArray(State.game.players)) State.game.players = [];
        for (var _pi = 0; _pi < d.players.length; _pi++) {
          var _np = d.players[_pi];
          var _idx = -1;
          for (var _pj = 0; _pj < State.game.players.length; _pj++) {
            if (State.game.players[_pj] && State.game.players[_pj].id === _np.id) { _idx = _pj; break; }
          }
          if (_idx >= 0) State.game.players[_idx] = _np;
          else State.game.players.push(_np);
        }
      } else {
        State.game.players = d.players;
      }
    }
    if (d.turn !== undefined) State.game.turn = d.turn;
    if (d.currentPlayerId !== undefined) State.game.currentPlayerId = d.currentPlayerId;
    if (d.myHand !== undefined) State.game.myHand = d.myHand;
    // v32.83 PVE：接管队友后 myId 变化 → 同步更新
    if (d.myId !== undefined && d.myId !== null) State.game.myId = d.myId;
    // v32.88 PVE 队友托管状态（null = 非 PVE）
    if (d.pveAllyAuto !== undefined) State.game.pveAllyAuto = d.pveAllyAuto;
    // v33.53 危机合约波次同步
    if (d.pveContract !== undefined) { State.game.pveContract = d.pveContract; renderContractHud(); }
    // v33.77 第十三章炮台实体状态同步（血量/占领方/存活）→ 供格子耐久条渲染
    if (d.islandBattle !== undefined) State.game.islandBattle = d.islandBattle;
    if (d.actionUsed !== undefined) State.game.actionUsed = d.actionUsed;
    if (d.log) State.game.log = d.log;
    if (d.summons !== undefined) State.game.summons = d.summons;
    if (d.villageBuildings !== undefined) State.game.villageBuildings = d.villageBuildings;
    if (d.defenderSpawnX !== undefined) State.game.defenderSpawnX = d.defenderSpawnX;
    // V26 小地刺：同步地面陷阱数据（{"x,y": {ownerId, team, damage, duration}}）
    if (d.groundTraps !== undefined) State.game.groundTraps = d.groundTraps;
    // v1.0 亡灵之刃：服务端广播的地块状态必须落到 State.game，否则地图上看不到投刃标记
    if (d.undeadBlades !== undefined) State.game.undeadBlades = d.undeadBlades;
    // v33.78 李蝶三号分身：暗能场地实体同步与渲染
    if (d.ld3Fields !== undefined) {
      State.game.ld3Fields = d.ld3Fields;
      renderLd3Fields();
    }
    // 实体303：乱流特效 / 代码空间区域
    if (d.turbulences !== undefined) State.game.turbulences = d.turbulences;
    if (d.codeSpace !== undefined) State.game.codeSpace = d.codeSpace;
    // BOSS挑战-风暴猎人：阶段/被吞噬地块同步
    if (d.absorbedTiles !== undefined) {
      State.game.absorbedTiles = d.absorbedTiles;
      renderAbsorbedTiles();
    }
    if (d.bossPhase !== undefined && d.bossPhase !== null) State.game.bossPhase = d.bossPhase;
    // v32.3：终末之诗——领域/龙息区域同步与渲染
    if (d.bossType !== undefined) State.game.bossType = d.bossType;
    if (d.domain !== undefined) {
      State.game.domain = d.domain;
      if (d.domain && d.domain.turnsLeft > 0) showDomainOverlay();
      else removeDomainOverlay();
    }
    if (d.breathZones !== undefined) {
      State.game.breathZones = d.breathZones;
      renderBreathZones();
    }
    if (d.frostZones !== undefined) {
      State.game.frostZones = d.frostZones;
      renderFrostZones();
    }
    // v32.60 末影龙：紫色龙息领域同步与渲染
    if (d.enderBreathZones !== undefined) {
      State.game.enderBreathZones = d.enderBreathZones;
      renderEnderBreathZones();
    }
    // v34.18 时间行者：传送门与可倒流回合快照同步
    if (d.portals !== undefined) {
      State.game.portals = d.portals;
      renderPortals();
    }
    // v34.25 TNT 放置标记与引爆演出
    if (d.plantedTnts !== undefined) {
      State.game.plantedTnts = d.plantedTnts;
      renderPlantedTnts();
    }
    if (event === 'tnt_explode' && typeof d.x === 'number' && typeof d.y === 'number') {
      try { AudioSystem.play('explosionSfx'); } catch (e) {}
      spawnTntExplosionFx(d.x, d.y, d.radius || 3);
    }
    if (d.timeSnapshots !== undefined) State.game.timeSnapshots = d.timeSnapshots;
    // v34.19 恐惧之眼·地狱空间状态同步：服务端经 broadcastGameState 下发 hellDuel（进入/回合/结束）
    if (d.hellDuel !== undefined) State.game.hellDuel = d.hellDuel;
    // v34.21 火/电磁属性攻击击中地图块 → 点亮该地块周围1格视野（仅我方攻击点亮；即时刷新棋子/地块/面板）
    if (event === 'vision_reveal' && typeof d.x === 'number' && typeof d.y === 'number') {
      var _vp = (State.game && State.game.players) || [];
      var _meV = _vp.find(function (p) { return p.id === State.game.myId; });
      var _srcV = _vp.find(function (p) { return p.id === d.ownerId; });
      var _mineV = (d.ownerId == null) || !!(_meV && _srcV &&
        (_meV.id === _srcV.id || (_meV.team !== undefined && _meV.team === _srcV.team)));
      if (_mineV && revealVisionAround(d.x, d.y, d.r || 1)) {
        renderBoard();
        renderPlayers();
      }
    }
    // v32.26 天候 + 祭坛同步
    if (d.weather !== undefined && d.weather !== null) {
      const prevId = State.game.weather ? State.game.weather.id : null;
      State.game.weather = d.weather;
      renderWeatherBanner(prevId !== null);
    }
    if (d.altar !== undefined) {
      State.game.altar = d.altar;
      renderAltarCells();
    }
    // v33.79 古城多祭坛：同步占领者高亮
    if (d.altars !== undefined) {
      State.game.altars = d.altars;
      renderAltarCells();
    }
    // v33.49 昼夜时间系统同步
    if (d.dayNight !== undefined && d.dayNight !== null) {
      var prevDnId = State.game.dayNight ? State.game.dayNight.id : null;
      if (prevDnId !== d.dayNight.id) {
        window.dispatchEvent(new CustomEvent('daynight-change', { detail: d.dayNight }));
      }
      State.game.dayNight = d.dayNight;
      renderDayNightIndicator();
    }
    // v32：BOSS顶部血条（boss模式且boss存活时显示）
    updateBossHpBar();

    // v32.59 PVE 关卡 BOSS 血条 / 怪物受击同步
    if (State.game && State.game.mode === 'pve' && window.PVE && typeof window.PVE.syncBossBar === 'function') {
      try { window.PVE.syncBossBar(State.game.players); } catch (e) {}
      // v34.29 BOSS 血条出现/消失后重算顶部占用高度，棋盘与左右栏自动避让
      invalidateBoardLayout(); scheduleUIRender();
    }

    // S5：村庄建筑/小地刺数据变化时增量重渲染（renderBuildings/renderGroundTraps 内部有hash幂等保护）
    if ((d.villageBuildings !== undefined || d.groundTraps !== undefined || d.undeadBlades !== undefined) && State.cellSize) {
      renderBuildings();
      renderGroundTraps();
    renderConductiveCells();
    }
    // 实体303：乱流/代码空间增量渲染
    if (State.cellSize) {
      renderTurbulences();
      renderCodeSpace();
    }
    
    // v32.9：分身阵亡/消失或已非我方回合 → 自动收起控制条，避免残留在屏幕上遮挡视野
    if (cloneControlId) {
      const _cl = (State.game.summons || []).find(s => s.id === cloneControlId && s.hp > 0 && s.type === 'illusion_clone');
      if (!_cl || State.game.currentPlayerId !== State.game.myId) exitCloneControl();
    }

    // 处理不同事件
    switch (event) {
      // v34.19 地狱空间视角切换即时生效：不依赖 rAF 合帧，避免节流导致视角滞留主地图
      case 'dread_hell_enter':
      case 'dread_hell_end':
      case 'hell_turn':
      case 'hell_move':
      case 'hell_attack':
      case 'hell_skill':
        renderHellDuel();
        break;
      case 'fire_arrow_hit':
        // 李蝶4号分身：火矢命中跳字（含自瞄自动射击）
        showFloatText(d.targetId, '-' + (d.damage || 5) + ' 🔥', 'damage');
        createParticlesById(d.targetId, 'fire', 8);
        break;
      // ===== v33.78 李蝶三号分身 · 暗能/反物质体系 =====
      case 'ld3_blackhole_spawn':
        if (d.x !== undefined && d.y !== undefined) {
          try { createSkillIconPopup(d.x, d.y, '🕳️'); spawnTerrainParticles(d.x, d.y, 'shadow'); } catch (e) {}
        }
        break;
      case 'ld3_blackhole_explode':
        if (d.x !== undefined && d.y !== undefined) {
          try { createSkillIconPopup(d.x, d.y, '💥'); spawnTerrainParticles(d.x, d.y, 'spark'); } catch (e) {}
        }
        try { AudioSystem.play('explosion_sfx'); } catch (e) {}
        break;
      case 'ld3_pulse_blast':
        if (d.x !== undefined && d.y !== undefined) {
          try { createSkillIconPopup(d.x, d.y, '〰️'); spawnTerrainParticles(d.x, d.y, 'spark'); } catch (e) {}
        }
        try { AudioSystem.play('ability'); } catch (e) {}
        break;
      case 'ld3_attract':
        if (d.to) {
          try { spawnTerrainParticles(d.to.x, d.to.y, 'shadow'); } catch (e) {}
        }
        break;
      // v33.96 李蝶一号分身：变身/能量/冲锋/火圈/雷影乱枪/强化普攻反馈
      case 'ld1_transform_state':
        if (d.form) {
          var l1FormName = d.form === 'lieyan' ? '烈炎' : (d.form === 'zidian' ? '紫电' : '武道');
          showToast('🔥 李蝶一号永久化身为【' + l1FormName + '形态】！', 'warning');
          try { AudioSystem.play('magic3'); } catch (e) {}
          var lp = (State.game.players || []).find(function (p) { return p.id === d.playerId; });
          if (lp) lp.lidie1Form = d.form;
        }
        break;
      case 'ld1_guard_success':
        showToast('🛡️ 武术格挡成功！免疫本次攻击', 'success');
        break;
      case 'ld1_charge_start':
        if (d.playerId === State.game.myId) showToast('💨 冲锋开始：每回合沿方向推进，撞敌即停', 'info');
        break;
      case 'ld1_fire_ring_spawn':
        if (d.x !== undefined && d.y !== undefined) {
          try { createSkillIconPopup(d.x, d.y, '⭕'); spawnTerrainParticles(d.x, d.y, 'fire'); } catch (e) {}
        }
        break;
      case 'ld3_nuke_spawn':
        if (d.x !== undefined && d.y !== undefined) {
          try { createSkillIconPopup(d.x, d.y, '☢️'); spawnTerrainParticles(d.x, d.y, 'shadow'); } catch (e) {}
        }
        // v33.94：提示自定义引爆回合
        if (d.fuse) showToast('☢️ 反物质核弹部署：' + d.fuse + ' 回合后引爆（冷却 ' + (d.fuse + 2) + ' 回合）', 'info');
        break;
      case 'ld3_nuke_explode':
        if (d.x !== undefined && d.y !== undefined) {
          try { createSkillIconPopup(d.x, d.y, '☢️'); spawnTerrainParticles(d.x, d.y, 'spark'); } catch (e) {}
        }
        showToast('☢️ 反物质核弹引爆！' + (d.energy || 0) + '层能量，' + (d.damage || 40) + '点基础伤害', 'warning');
        try { AudioSystem.play('explosion_sfx'); } catch (e) {}
        break;
      case 'ld3_orb_shield':
        if (d.targetId) showFloatText(d.targetId, '+' + (d.shield || 0) + ' 🛡️', 'shield');
        break;
      case 'ld3_orb_spawn':
        if (d.playerId) showFloatText(d.playerId, '🔮 暗能法球', 'buff');
        break;
      case 'ld3_nuke_energy':
        if (d.x !== undefined && d.y !== undefined) {
          try { createSkillIconPopup(d.x, d.y, '⚡+' + (d.amount || 0)); } catch (e) {}
        }
        break;
      // ===== v33.77 铁壁提督关 · 炮台占领/齐射/耐久 =====
      case 'fort_turret_captured':
        if (d.x !== undefined && d.y !== undefined) {
          createSkillIconPopup(d.x, d.y, '🎖️');
          try { spawnTerrainParticles(d.x, d.y, 'spark'); } catch (e) {}
        }
        showToast('🎖️ 炮台已占领——炮口调转，开始轰击敌军！', 'success');
        try { AudioSystem.play('block'); } catch (e) {}
        break;
      case 'fort_turret_fire':
        if (d.x !== undefined && d.y !== undefined) {
          try { createSkillIconPopup(d.x, d.y, '💥'); } catch (e) {}
        }
        if (d.targetId) {
          showFloatText(d.targetId, '-' + (d.damage || 0) + ' 💥', 'crit');
          createParticlesById(d.targetId, 'fire', 10);
        }
        try { AudioSystem.play('cannonShot'); } catch (e) {}
        break;
      case 'fort_turret_damaged':
        if (d.x !== undefined && d.y !== undefined) {
          try { createSkillIconPopup(d.x, d.y, '🧨'); } catch (e) {}
        }
        break;
      case 'dot_tick':
        // 燃烧/持续伤害每回合跳字
        showFloatText(d.targetId, '-' + (d.damage || 0) + ' 🔥燃烧', 'damage');
        break;
      // ===== v32.26 天候 / 祭坛 / 地形 =====
      case 'weather_change':
        if (d.weather) {
          State.game.weather = d.weather;
          renderWeatherBanner(true);
          AudioSystem.play('turnChange');
        }
        break;
      // ===== v33.49 昼夜时间系统 =====
      case 'day_night_change':
        if (d.dayNight) {
          State.game.dayNight = d.dayNight;
          renderDayNightIndicator(true);
          AudioSystem.play('turnChange');
        }
        break;
      // v34.18 时间行者：传送门跃迁提示
      case 'tt_portal_teleport':
        showToast('🌀 踏入传送门，空间跃迁完成', 'info');
        AudioSystem.play('magic3');
        break;
      case 'weather_strike':
        showFloatText(d.targetId, '-' + (d.damage || 0) + (d.reason === 'storm' ? ' ⚡雷击' : ' 🌡️酷暑'), 'damage');
        if (d.reason === 'storm') {
          // v32.27：雷击落点闪电柱 + heavy 震屏
          spawnStormStrikeFx(d.targetId);
          shakeBoard('heavy');
        }
        AudioSystem.play(d.reason === 'storm' ? 'explosion_sfx' : 'hurt');
        break;
      case 'weather_chill':
        showToast('🧊 冰雹：全场护甲 -1（每个大回合）', 'info');
        break;
      case 'altar_captured':
        renderAltarCells();
        showToast('🪬 ' + (d.holderName || '有人') + ' 占领了远古祭坛！', 'info');
        AudioSystem.play('coin');
        {
          // v32.27：祭坛占领光环脉冲
          var _capCell = document.querySelector('#game-board .board-cell[data-x="' + d.x + '"][data-y="' + d.y + '"]');
          if (_capCell) {
            _capCell.classList.remove('altar-pulse');
            void _capCell.offsetWidth;
            _capCell.classList.add('altar-pulse');
          }
        }
        break;
      // v33.79 无极限乱斗：古城多祭坛占领 / 增益 / 淘汰
      case 'brawl_altar_captured':
        if (State.game && Array.isArray(State.game.altars)) {
          var capA = State.game.altars.find(function(a) { return a.x === d.x && a.y === d.y; });
          if (capA) { capA.holderId = d.playerId; capA.holderName = d.holderName; }
        }
        renderAltarCells();
        showToast('🪬 ' + (d.holderName || '有人') + ' 占领了古城祭坛！', 'info');
        AudioSystem.play('coin');
        break;
      case 'brawl_altar_buff':
        showFloatText(d.playerId, '+1🪙 / +' + (d.shield || 0) + '🛡️', 'heal');
        break;
      case 'brawl_eliminated':
        showToast('💀 ' + (State.game.players.find(function(p){ return p.id === d.playerId; }) || {}).name + ' 的3条命已耗尽，被淘汰！', 'error');
        break;
      case 'altar_buff':
        if (d.shield) showFloatText(d.playerId, '+' + d.shield + '🛡️', 'shield');
        if (d.heal) showFloatText(d.playerId, '+' + d.heal + '❤️', 'heal');
        if (d.gold) showFloatText(d.playerId, '+' + d.gold + '🪙', 'heal'); // v32.30：祭坛金锭
        spawnAltarBuffFx(d.playerId); // v32.27：金色波纹
        break;
      case 'terrain_strike':
        // v32.30：毒雾真伤跳字（自然属性·绿色）
        showFloatText(d.targetId, '-' + (d.damage || 0), 'float-elem-nature');
        AudioSystem.play('hurt');
        break;
      case 'conductive_shock':
        // v32.31 溺尸王被动：雷雨引动导电的电磁伤害跳字（电磁·黄色）
        showFloatText(d.targetId, '-' + (d.damage || 0), 'float-elem-lightning');
        AudioSystem.play('explosion_sfx');
        break;
      case 'hp_float':
        // v32.32 通用血量跳字：延迟+去重，补齐未覆盖的伤害路径（含来源标注/元素着色）
        handleHpFloatEvent(d);
        break;
      // ===== v32.59 GOS 关卡怪物演出：苦力怕自爆 / BOSS 技能 =====
      case 'pve_explode':
        pveExplodeFx(d);
        break;
      case 'pve_fuse':
        pveFuseFx(d.playerId);
        break;
      case 'pve_boss_cast':
        pveBossCastFx(d);
        break;
      case 'pve_boss_enrage':
        pveBossEnrageFx(d);
        break;
      // ===== v33.09 BOSS 机制差异化演出 =====
      case 'pve_boss_mechanic':
        pveBossMechanicFx(d);
        break;
      // ===== v33.44 第三幕 · 白银之城：潜行守卫 / 矛兵流血 / 弓箭手燃烧 =====
      case 'pve_guard_alert':
        showToast('👁️ ' + (d.name || '国王守卫') + '发现了你！守卫加入战斗', 'error');
        if (d.playerId != null) showSkillFloatText(d.playerId, '👁️ 暴露！', 'skill-damage');
        break;
      case 'pve_attack_bleed':
        if (d.targetId != null) showSkillFloatText(d.targetId, '🩸 流血', 'skill-damage');
        break;
      case 'pve_attack_burn':
        if (d.targetId != null) showSkillFloatText(d.targetId, '🔥 燃烧', 'skill-damage');
        break;
      case 'pve_mark_explode':
        pveMarkExplodeFx(d);
        break;
      case 'pve_curse_tick':
        pveCurseTickFx(d);
        break;
      // ===== v32.60 末影龙演出：龙息/冲撞/振翼/吞噬 =====
      case 'ender_breath_cast':
        (function() {
          // v33.34：装配 MC战纪皮肤时不显示原版绿色龙息粒子，改专属紫色环绕
          var edSkin = d.skinId === 'skin-enderdragon-mcwar';
          if (!edSkin) {
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              if (Math.abs(dx) + Math.abs(dy) > 1) continue;
              createParticlesAtCell(d.x + dx, d.y + dy, 'poison', 8);
            }
          }
          // v32.67 MC战纪皮肤：龙息命中敌人时粒子环绕
          if (edSkin && Array.isArray(d.hitIds)) {
            d.hitIds.forEach(function(tid) { spawnSkinOrbitFx(tid, 'skin-orbit-purple', 8); });
          }
          AudioSystem.play('cannonBeam');
          showToast('🟣 紫色龙息笼罩该区域，持续3回合！', 'info');
        })();
        break;
      case 'ender_breath_tick':
        (d.zones || []).forEach(z => createParticlesAtCell(z.x, z.y, 'poison', 5));
        break;
      case 'dragon_ram':
        (function() {
          createParticlesAtCell(d.x, d.y, 'physical', 12);
          AudioSystem.play('explosion_sfx');
          if (d.hits > 0) showToast('💥 冲撞命中 ' + d.hits + ' 个目标并眩晕1回合！', 'info');
        })();
        break;
      case 'wing_flap':
        (function() {
          AudioSystem.play('explosionBig');
          showToast('🌪️ 振翼！' + (d.hits || 0) + ' 个敌人被击退3格', 'info');
        })();
        break;
      // v32.93 末影龙·咆哮：施放 / 龙息 / 每回合余震 / 昭阳护盾
      case 'roar_cast':
        (function() {
          createParticlesAtCell(d.x, d.y, 'poison', 20);
          AudioSystem.play('magic3');
          showToast('🐲 咆哮！震慑 ' + ((d.targets && d.targets.length) || 0) + ' 个目标', 'error');
        })();
        break;
      case 'roar_breath':
        (function() {
          (d.targets || []).forEach(function (tid) { createParticlesById(tid, 'fire', 12); });
          AudioSystem.play('cannonBeam');
        })();
        break;
      case 'roar_tick':
        (function() {
          if (d.fields && d.fields.length) {
            AudioSystem.play('hurt');
            showToast('🐲 咆哮余震：震慑目标受到15点伤害', 'info');
          }
        })();
        break;
      case 'gear_shield_gain':
        (function() {
          if (typeof showSkillFloatText === 'function') {
            showSkillFloatText(d.targetId, '☀️护盾+' + (d.shield || 0), 'heal');
          }
        })();
        break;
      // v33.51 曜黑盾·汲血为盾 / 巨兽守护·巨兽之息
      case 'gear_obsidian_shield':
        (function() {
          if (typeof showSkillFloatText === 'function') showSkillFloatText(d.attackerId, '🛡️护盾+' + (d.amount || 0), 'heal');
          if (typeof createParticlesById === 'function') createParticlesById(d.attackerId, 'ice', 10);
        })();
        break;
      case 'gear_beast_guard':
        (function() {
          if (typeof showSkillFloatText === 'function') showSkillFloatText(d.attackerId, '🐗生命上限+' + (d.amount || 0), 'heal');
        })();
        break;
      // v33.09 BOSS 护盾（君权神授 / 敛财 / 装订）
      case 'shield_gain':
        (function() {
          if (typeof showSkillFloatText === 'function') {
            showSkillFloatText(d.targetId, '🛡️+' + (d.amount || 0), 'heal');
          }
        })();
        break;
      case 'devour_start':
        (function() {
          // v33.34：装配 MC战纪皮肤时不显示原版绿色吞噬粒子，改专属爆血
          var dvSkin = d.skinId === 'skin-enderdragon-mcwar';
          if (!dvSkin) createParticlesById(d.targetId, 'poison', 16);
          // v32.67 MC战纪皮肤：吞噬时敌人爆血粒子
          if (dvSkin && d.targetId) {
            spawnSkinBloodFx(d.targetId);
          }
          AudioSystem.play('magic3');
          showToast('👄 吞噬！' + (d.targetId ? '目标被吞入末影龙体内' : ''), 'error');
        })();
        break;
      case 'devour_tick':
        showFloatText(d.targetId, '-10', 'float-elem-poison');
        AudioSystem.play('hurt');
        break;
      case 'devour_spit_ready':
        (function() {
          if (State.game && d.dragonId === State.game.myId) {
            // v32.70：只在真正轮到我方时才进入/提示（否则点了会被回合校验拦掉）
            if (enterSpitTargeting()) {
              showToast('👅 可以吐出目标了！点击2格内的任意地块', 'info');
            }
          }
        })();
        break;
      case 'devour_spit':
        (function() {
          createParticlesAtCell(d.x, d.y, 'poison', 12);
          AudioSystem.play('magicCast');
        })();
        break;
      // ===== v32.61 GOS 武器被动演出 =====
      case 'wpn_burn':
        createParticlesById(d.targetId, 'fire', 10);
        showFloatText(d.targetId, '燃烧', 'float-elem-fire');
        break;
      case 'wpn_corrode':
        showFloatText(d.targetId, '护甲-1', 'float-elem-poison');
        AudioSystem.play('hurt');
        break;
      // ===== v32.87 新武器被动演出 =====
      case 'wpn_cangsha':
        // 苍杀叠层：攻击者身上紫色暴击印记
        if (d.attackerId) {
          showFloatText(d.attackerId, '💀' + (d.stacks || 1), 'float-elem-neutral');
          createParticlesById(d.attackerId, 'fire', 6);
        }
        break;
      case 'wpn_arrow_rain':
        // 天堂陨落：目标位置降下箭雨 + 周围命中格
        (function() {
          var center = d.targetId ? l2PieceCenter(d.targetId) : null;
          if (center) { createL2BladeMark(d.x, d.y); createParticlesById(d.targetId, 'blood', 8); }
          (d.hits || []).forEach(function(h) { showFloatText(h.id, '🌠-' + (d.damage || 0), 'float-elem-fire'); });
        })();
        shakeBoard();
        break;
      case 'wpn_erode':
        showFloatText(d.targetId, '🧪护甲-1', 'float-elem-poison');
        createParticlesById(d.targetId, 'poison', 8);
        AudioSystem.play('hurt');
        break;
      case 'wpn_snake_bite':
        // v33.62 蛇刃·撕咬：五段蛇刃咬击 + 削甲提示
        (function () {
          var hits = d.hits || [];
          createParticlesById(d.targetId, 'blood', Math.min(30, 6 + hits.length * 4));
          hits.forEach(function (h, i) {
            if (h && h.id) showFloatText(h.id, '🐍-' + (h.damage || 0), 'float-elem-blood');
          });
          if (hits.length) showFloatText(d.targetId, '🟩护甲-' + hits.length, 'float-elem-poison');
        })();
        shakeBoard();
        AudioSystem.play('hurt');
        break;
      // ===== v32.94 新装备词条 + 阎魔刀连招演出 =====
      case 'wpn_universe_ready':
        showToast('🌌 寰宇·破甲：下3次普攻必定暴击！', 'info');
        AudioSystem.play('magic3');
        break;
      case 'wpn_blood_shadow':
        (function() {
          (d.hits || []).forEach(function(h) { createParticlesAtCell(h.x, h.y, 'blood', 10); });
          if (d.targetId) showFloatText(d.targetId, '🩸流血', 'float-elem-blood');
        })();
        break;
      case 'wpn_blood_shadow_form':
        showToast('🩸 血影刀切换为' + (d.form === 'tachi' ? '太刀形态（技能+20%）' : '镰刀形态（范围流血）'), 'info');
        AudioSystem.play('magic2');
        break;
      case 'gear_lava_burn':
        (function() {
          createParticlesAtCell(d.x, d.y, 'fire', 16);
          (d.targetIds || []).forEach(function(tid) { createParticlesById(tid, 'fire', 10); });
        })();
        break;
      case 'aurora_heal':
        showFloatText(d.targetId, '🌈+' + (d.heal || 0), 'float-heal');
        AudioSystem.play('heal');
        break;
      case 'revive':
        showToast('🌃 守夜复生：满血复活！', 'info');
        createParticlesById(d.targetId, 'holy', 24);
        AudioSystem.play('magic3');
        break;
      case 'yamato_void_blade':
        showFloatText(d.targetId, '🌀眩晕', 'float-elem-void');
        createParticlesById(d.targetId, 'void', 14);
        AudioSystem.play('magic3');
        break;
      case 'yamato_samidare':
        (function() {
          createParticlesAtCell(d.x, d.y, 'slash', 18);
          (d.hits || []).forEach(function(h) { createParticlesAtCell(h.x, h.y, 'slash', 10); });
        })();
        shakeBoard();
        break;
      case 'yamato_dimension':
        createParticlesById(d.targetId, 'void', 18);
        showFloatText(d.targetId, '⚔️次元斩', 'float-elem-void');
        AudioSystem.play('cannonBeam');
        break;
      case 'yamato_dimension_max':
        (function() {
          createParticlesAtCell(d.x, d.y, 'void', 30);
          (d.hits || []).forEach(function(h) { createParticlesAtCell(h.x, h.y, 'void', 12); });
          showToast('🌟 次元斩·极！', 'error');
        })();
        shakeBoard();
        AudioSystem.play('cannonBeam');
        break;
      // ===== v32.68 Mr.colder 演出：技能光波扩散 + 格挡音效/蓝色光波 =====
      case 'heavy_slam_cast':
        (function() {
          createBlueShockwave(d.x, d.y);
          shakeBoard();
        })();
        break;
      case 'empower_blade_cast':
        (function() {
          createBlueShockwave(d.x, d.y);
          createParticlesAtCell(d.x, d.y, 'spark', 18);
          if (d.energyUsed > 0) showToast('⚡ 赋能盾剑：消耗 ' + d.energyUsed + ' 层能量，每层追加一段5点电磁伤害！', 'info');
        })();
        break;
      case 'colder_block':
        (function() {
          var bp = State.game.players.find(function(p) { return p.id === d.targetId; });
          if (bp) createBlueShockwave(bp.position.x, bp.position.y);
          createParticlesById(d.targetId, 'ice', 12);
          AudioSystem.play('clang');
          showFloatText(d.targetId, '🛡️格挡 -' + (d.blocked || 0), 'float-elem-ice');
          if (bp && bp.id === State.game.myId) showToast('🛡️ 格挡成功！自身强化并积攒能量（当前' + (d.energy || 0) + '层）', 'success');
        })();
        break;
      case 'ice_shard_cast':
        // v32.34 冰冰冰重构：弹射冰块发射（蓝色粒子）
        createIceShardBurst(d.x, d.y);
        AudioSystem.play('freeze');
        break;
      case 'ice_shard_bounce':
        // v32.34 弹射冰块：逐点蓝色粒子弹射 + 命中跳字
        handleIceShardBounceEvent(d);
        break;
      case 'ice_shard_gone':
        // v32.34 弹射冰块能量耗尽消散
        createIceShardBurst(d.x, d.y);
        AudioSystem.play('freeze');
        break;
      case 'elem_burst':
        // v32.35 属性爆发/法术爆发跳字
        (function() {
          var burstNames = { spell: '🌀法术爆发', fire: '🔥灼热爆发', ice: '❄️寒冷爆发', lightning: '⚡电磁爆发', nature: '🌿自然爆发' };
          var burstCls = { spell: 'float-elem-neutral', fire: 'float-elem-fire', ice: 'float-elem-ice', lightning: 'float-elem-lightning', nature: 'float-elem-nature' };
          var bName = burstNames[d.kind] || '💥属性爆发';
          showSkillFloatText(d.targetId, bName + ' -' + d.damage, burstCls[d.kind] || 'float-elem-neutral');
          createParticlesById(d.targetId, d.kind === 'spell' ? 'ice' : (d.kind === 'lightning' ? 'thunder' : (d.kind === 'nature' ? 'poison' : d.kind)), 14);
        })();
        break;
      case 'elem_strike':
        // v32.49 属性侵凌：3次/6次阈值触发跳字
        (function() {
          var esName = { fire: '🔥燃烧侵凌', ice: '❄️寒侵减速', nature: '🌿侵蚀', lightning: '⚡导电+1' };
          var esBig = { fire: '💥灼热爆炸', ice: '🧊冰冻！', nature: '🌿毒侵中毒', lightning: '⚡💥超载' };
          if (d.stage >= 3) {
            showSkillFloatText(d.targetId, (esBig[d.element] || '💥侵凌') + (d.damage ? ' -' + d.damage : ''), 'float-elem-' + (d.element === 'lightning' ? 'lightning' : d.element));
            createParticlesById(d.targetId, d.element === 'lightning' ? 'thunder' : (d.element === 'nature' ? 'poison' : d.element), 22);
          } else {
            showSkillFloatText(d.targetId, (esName[d.element] || '✨侵凌'), 'float-elem-' + (d.element === 'lightning' ? 'lightning' : d.element));
          }
        })();
        break;
      case 'zuiye_ash_dash':
        // v32.42 焚烬：闪现突进/返回特效
        createTeleportEffect(d.playerId);
        AudioSystem.play('whooshFast');
        break;
      case 'zuiye_phantom_shift':
        // v32.42 余火虚影受击位移
        createParticlesById(d.targetId, 'fire', 12);
        showSkillFloatText(d.targetId, '👻虚影闪避', 'float-elem-neutral');
        AudioSystem.play('teleport');
        break;
      case 'zuiye_burn':
        createParticlesById(d.targetId, 'fire', 8);
        showSkillFloatText(d.targetId, '🔥燃烧' + (d.duration || 3) + '回合!', 'float-elem-fire');
        break;
      case 'zuiye_x_slash':
        playSpriteFx(d.targetId, 'slash_fire');
        break;
      // ============ v32.75 村民国王 ============
      case 'royal_scepter_cast':
        createParticlesById(d.playerId, 'heal', 10);
        if (d.targetId) { createParticlesById(d.targetId, 'heal', 14); showSkillFloatText(d.targetId, '👑权杖', 'heal'); }
        AudioSystem.play('heal');
        break;
      case 'emerald_splash_cast':
        createParticlesById(d.playerId, 'heal', 12);
        break;
      case 'emerald_splash_hit':
        if (d.targetId) { createParticlesById(d.targetId, 'heal', 8); showSkillFloatText(d.targetId, '💚宝石' + (d.index || 1), 'heal'); }
        AudioSystem.play('heal');
        break;
      case 'heritage_mark':
        if (d.targetId) {
          createParticlesById(d.targetId, 'heal', 10);
          showSkillFloatText(d.targetId, '📜传承 ' + (d.stacks || 0) + '层', 'heal');
        }
        AudioSystem.play('magicCast');
        break;
      // v32.79 传承叠层实时反馈：每累计5点伤害都会推进层数，弹一次「+N层」跳字
      case 'heritage_stack':
        if (d.targetId) {
          createParticlesById(d.targetId, 'heal', 6);
          showSkillFloatText(d.targetId, '📜+' + (d.gained || 1) + '层 增伤' + Math.round((d.damageAmp || 0) * 100) + '%', 'heal');
        }
        break;
      case 'kingdom_cast':
        createParticlesById(d.playerId, 'heal', 24);
        spawnKingdomWave(d.playerId);
        shakeBoard();
        AudioSystem.play('explosionBig');
        break;
      case 'kingdom_wave':
        spawnKingdomWave(d.playerId);
        AudioSystem.play('heal');
        break;
      case 'kingdom_end':
        showSkillFloatText(d.targetId, '王国消散', 'float-elem-neutral');
        break;
      case 'zuiye_ult_cast':
        createParticlesById(d.playerId, 'fire', 36);
        createShieldEffectById(d.playerId);
        shakeBoard();
        AudioSystem.play('explosionBig');
        break;
      case 'zuiye_shield_gain':
        createShieldEffectById(d.targetId);
        showSkillFloatText(d.targetId, '🔥火盾+' + (d.shield || 5), 'float-elem-fire');
        break;
      case 'zuiye_ult_end':
        showSkillFloatText(d.playerId, '崅炎铠甲解体', 'float-elem-neutral');
        break;
      case 'forest_heal':
        // v32.35 德鲁伊森林回血
        showSkillFloatText(d.targetId, '🌿+' + d.heal, 'heal');
        createParticlesById(d.targetId, 'heal', 8);
        break;
      case 'kill_feedback':
        // v32.35 击杀特效反馈：血爆+冲击+烟花+击杀跳字+震屏+红闪+击杀者金光
        (function() {
          // v33.45：玩家装配的死亡特效皮肤在场上任意角色死亡时都触发；
          // 没装配时才回退死亡方皮肤。击杀特效（血爆/冲击/烟花）与音效全部保留。
          var myKillSkin = State.equippedSkin;
          var isKillSkin = myKillSkin === 'skin-kill-shatter' || myKillSkin === 'skin-kill-breach' || myKillSkin === 'skin-kill-erase';
          var deathSkin = (isKillSkin ? myKillSkin : null) || d.victimSkinId || casterSkinOf(d.victimId);
          // v34.06 水墨破阵：击杀者装备皮肤→墨撇盖住击杀目标头像；死亡者装备皮肤→挥墨散开
          var killerInk = isInkSkin(d.killerSkinId) || casterHasInkSkin(d.killerId);
          var victimInk = isInkSkin(deathSkin) || isInkSkin(d.victimSkinId) || casterHasInkSkin(d.victimId);
          if (victimInk) {
            playInkDeathFx(d.victimId);
          } else {
            playKillSkinFx(d.victimId, deathSkin);
          }
          if (killerInk) playInkKillSlash(d.victimId);
          // 水墨击杀不叠彩色血爆/烟花，避免破坏墨色统一
          if (!killerInk && !victimInk) {
            createParticlesById(d.victimId, 'blood', 26);
            createParticlesById(d.victimId, 'fire', 14);
            createImpactBurst(d.victimId);
            createFireworkBurst(d.victimId, true);
          }
          // v32.90：文字类反馈只在玩家本人击杀时出现；队友/敌人击杀保留粒子/震屏等
          // 打击感，但不再弹「击杀」跳字与字幕，避免误以为是自己击杀。
          if (isPlayerKill(d)) showSkillFloatText(d.victimId, '💀击杀!', 'skill-ultimate-golden');
          shakeBoard('heavy');
          var bc = $('board-container');
          if (bc) {
            bc.classList.remove('kill-flash'); void bc.offsetWidth;
            bc.classList.add('kill-flash');
            setTimeout(function() { bc.classList.remove('kill-flash'); }, 750);
          }
          if (d.killerId) {
            var kel = $('piece-' + d.killerId);
            if (kel) {
              kel.classList.remove('kill-pulse'); void kel.offsetWidth;
              kel.classList.add('kill-pulse');
              setTimeout(function() { kel.classList.remove('kill-pulse'); }, 1600);
            }
          }
        })();
        // v33.01 击杀反馈统一延迟 0.67 秒：先让受击音(hit2)播完，再用加大的击杀音效收尾，避免遮盖。
        // showKillSubtitle / showKillFeed / 音效选择都放进延迟块，保持音画同步；受击音 hit2 仍即时播放。
        setTimeout(function () {
          if (!State.game) return; // 新局已开始则不再弹上一局击杀反馈
          showKillSubtitle(d);   // v32.90 仅玩家本人击杀时显示（函数内部判定 killerId）
          var _kfOk = showKillFeed(d);  // v33.05 击杀 UI（内部判定本人击杀 + 本局总击杀数累加）
          // 按本局累计总击杀数选音效：1-4 短促提示、第 5 杀起用五杀音效；他人击杀保留爆炸音
          if (_kfOk) {
            var _kc = (window.__killFeed && window.__killFeed.state().count) || 1;
            AudioSystem.play(_kc >= 5 ? 'kill5' : 'kill1to4');
            // v33.63 蝶四击杀语音：本人击杀时按击杀者角色播放 kill 语音（视频原声）
            if (d.killerId && State.game && State.game.players) {
              var _kvP = State.game.players.find(function (p) { return String(p.id) === String(d.killerId); });
              if (_kvP && _kvP.characterId) {
                try { AudioSystem.playVoice(_kvP.characterId, 'kill', { volume: 0.9 }); } catch (e) {}
              }
            }
          } else {
            AudioSystem.play('explosionBig');
          }
        }, 670);
        AudioSystem.play('hit2'); // 受击音即时播放，0.67 秒后击杀音效才响，不再被遮盖
        break;
      case 'poison_arrow_shot':
        // v32.35 毒箭发射动画：施法者→目标绿色弹道
        (function() {
          var shooter = State.game.players.find(function(p) { return p.id === d.playerId; });
          if (shooter && shooter.position) {
            createParticlesById(d.playerId, 'poison', 6);
            createParticlesById(d.targetId, 'poison', 10);
            playSpriteFx(d.targetId, 'slash_classic');
          }
        })();
        break;
      case 'growth_cast':
        // v32.35 生长：施法点绿色光环
        (function() {
          var gShooter = State.game.players.find(function(p) { return p.id === d.playerId; });
          if (gShooter && gShooter.position) createParticlesById(d.playerId, 'heal', 16);
        })();
        AudioSystem.play('magic2');
        break;
      case 'spirits_summoned':
        AudioSystem.play('magic2');
        break;
      case 'nature_blessing_cast':
        // v32.35 万物有灵：全体精灵金色闪光
        (State.game.summons || []).forEach(function(s) {
          if (s.type === 'spirit_archer') createParticlesById(s.id, 'heal', 8);
        });
        AudioSystem.play('magic2');
        break;
      case 'lightning_strike':
        // v32.31 引雷落点闪光（三叉戟由 groundTraps 增量渲染）
        if (typeof spawnBurstAt === 'function' && State.cellSize) {
          try { spawnBurstAt(d.x, d.y, 'spark'); } catch (e) {}
        }
        AudioSystem.play('explosion_sfx');
        break;
      // ===== v33.85 溺尸王·战神之刃形态专属技能（精致特效） =====
      case 'wg_whirlwind':
        playWargodWhirlwindFx(d);
        break;
      // ===== v34.34 溺尸王（战神之刃）独立角色技能演出 =====
      case 'wg_sweep':
      case 'wg_empower':
      case 'wg_overload':
      case 'wg_thunder_strike':
      case 'wg_empower_splash':
      case 'wg_thunder_strike_tick':
        playWargodStandaloneFx(event, d);
        break;
      case 'nk_blade_place': case 'nk_blade_pickup': case 'nk_passive': case 'nk_blade_recall':
      case 'nk_phantom_charge': case 'nk_soul_liberation': case 'nk_liberation_dash':
      case 'him_lightning': case 'him_thunder_fall': case 'him_legion': case 'him_possess': case 'him_revive':
        playNecroHimFx(event, d);
        break;
      // ===== v1.0.2 血眼Herobrine / 掠夺者之王 演出 =====
      case 'hb_spike': case 'hb_pillar': case 'hb_pierce': case 'hb_burst': case 'hb_burst_start':
      case 'hb_empower_ready': case 'pk_axe_extend': case 'pk_silver_axe': case 'pk_vex_synergy':
      case 'pk_vex_teleport': case 'pk_horse_charge': case 'pk_empower':
        playObsidianPillagerFx(event, d);
        break;
      // ===== v1.0.3 治愈系女神薇薇安 演出 =====
      case 'vv_song': case 'vv_blink': case 'vv_tree': case 'vv_tree_heal':
      case 'vv_clone_spawn': case 'vv_clone_heal': case 'vv_mass_clones':
      case 'glorious_days_open': case 'glorious_days_ally_heal':
        playVivianHolyFx(event, d);
        break;
      case 'wg_heavy_chop':
        playWargodHeavyChopFx(d);
        break;
      case 'wg_current':
        playWargodCurrentFx(d);
        break;
      case 'wg_induction':
        playWargodInductionFx(d);
        break;
      case 'fog_dispelled':
        // v32.32 驱散迷雾UI变化：迷雾消散动画 + 明显的半透明状态
        (function() {
          var cellEl = document.querySelector('.board-cell[data-x="' + d.x + '"][data-y="' + d.y + '"]');
          if (cellEl) {
            cellEl.classList.add('fog-dissolving');
            setTimeout(function() { cellEl.classList.remove('fog-dissolving'); cellEl.classList.add('fog-dispelled'); }, 900);
          }
        })();
        showToast('🌫️ 迷雾被驱散了（2回合后恢复）', 'info');
        break;
      case 'fog_restored':
        showToast('🌫️ 迷雾重新聚拢', 'info');
        break;
      case 'terrain_changed':
        applyTerrainChange(d);
        if (d.reason === 'water_bucket_flood') {
          AudioSystem.play('shield');
          try { createParticlesAtCell(d.x, d.y, 'blue', 12); } catch (e) {}
        }
        break;
      case 'water_extinguish':
        try {
          showFloatText(d.targetId, '💧灭火', 'shield');
          createParticles(d.targetId, 'blue', 10);
        } catch (e) {}
        break;
      case 'knockback_move':
        // 冲击击退位移跳字
        showFloatText(d.playerId, '💥被击退!', 'shield');
        break;
      case 'move':
        handleMoveEvent(d);
        break;
      case 'attack':
        handleAttackEvent(d);
        break;
      case 'attack_blocked':
        handleAttackBlockedEvent(d);
        break;
      case 'attack_dodged':
        handleAttackDodgedEvent(d);
        break;
      case 'shop_purchased':
        // v32.16 终极进化：商店购物反馈（状态由快照同步）
        if (d.playerId === State.game.myId) {
          if (d.kind === 'upgrade') {
            showToast('📈 升级成功！等级 ' + (d.evolLevel || 0) + '/10，剩余金锭 ' + (d.gold || 0), 'info');
          } else {
            showToast('🛒 购买成功！剩余金锭 ' + (d.gold || 0), 'info');
          }
        }
        break;
      case 'shop_sold':
        // v33.80 无极限乱斗：卖出装备反馈
        if (d.playerId === State.game.myId) {
          showToast('💰 已卖出装备，返还 ' + (d.refund || 0) + '🪙，剩余 ' + (d.gold || 0) + '🪙', 'info');
        }
        break;
      case 'shop_fused':
        // v33.80 无极限乱斗：合成6★装备反馈
        if (d.playerId === State.game.myId) {
          showToast('⚗️ 合成成功！获得6★装备，剩余 ' + (d.gold || 0) + '🪙', 'info');
        }
        break;
      case 'gold_gained':
        if (d.playerId === State.game.myId) {
          var gain = (typeof d.amount === 'number' ? d.amount : 1);
          var reasonTxt = d.reason === 'kill' ? '（击败对手）' : (d.reason === 'altar' ? '（祭坛）' : '（回合）');
          if (State.game.mode === 'brawl' || reasonTxt.indexOf('回合') < 0) {
            showToast('🪙 +' + gain + '金锭' + reasonTxt + '（当前' + (d.gold || 0) + '）', 'info');
          } else {
            showToast('🪙 +1金锭（当前' + (d.gold || 0) + '）', 'info');
          }
        }
        break;
      // v34.14 无极限大改：经验/等级/野怪事件半透明纯文字字幕
      case 'brawl_exp_gained':
        if (d.playerId === State.game.myId) {
          pushBattleSubtitle('⭐ +' + (d.amount || 0) + ' 经验（Lv.' + (d.level || 1) + ' · ' + (d.exp || 0) + '/' + (d.expNext || 0) + '）｜⚔️ 武器 Lv.' + (d.weaponLevel || 1), 'system', 2600);
        }
        break;
      case 'brawl_level_up':
        if (d.playerId === State.game.myId) {
          pushBattleSubtitle('🎉 升级！当前 Lv.' + (d.level || 1) + '/90（每10级基础生命+70%、基础护盾+30%）', 'system', 3400);
        }
        break;
      case 'brawl_monster_killed':
        pushBattleSubtitle('👾 ' + (d.killerId === State.game.myId ? '你' : '对手') + ' 击败 ' + (d.monsterName || '野怪') + '，获得 ' + (d.exp || 0) + ' 经验', 'system', 2600);
        break;
      case 'brawl_wild_counter':
        if (d.attackerId === State.game.myId) {
          pushBattleSubtitle('👾 ' + (d.monsterName || '野怪') + ' 受击还击，对你造成 ' + (d.damage || 0) + ' 点伤害', 'system', 2200);
        }
        break;
      case 'brawl_wild_spawn':
        if (d.wildKind === 'dragon') {
          pushBattleSubtitle('🐉 地图中央的巨龙苏醒了！击败可获得 500~700 经验', 'system', 3400);
        }
        break;
      case 'blade_dance_wave':
        // v32.17 刹·连斩波次：对施放者周围2格敌人播紫斩特效与跳字
        (function() {
          const caster = State.game.players.find(p => p.id === d.playerId);
          if (!caster) return;
          State.game.players.forEach(t => {
            if (!t.alive || t.id === caster.id) return;
            if (Math.abs(t.position.x - caster.position.x) + Math.abs(t.position.y - caster.position.y) > 2) return;
            playSpriteFx(t.id, 'slash_purple');
            createParticlesById(t.id, 'ice', 6);
            showSkillFloatText(t.id, '-10 ⚔️甲-1', 'skill-damage');
          });
        })();
        break;
      case 'summon_killed':
        // v32.16：召唤物被技能/卡牌消灭——快照会同步移除，这里只播反馈
        showToast(d.summonType === 'symbiote' ? '🌀 凋零共生体被消灭！' : '召唤物被消灭！', 'info');
        // v33.01 与 kill_feedback 一致延迟 0.67 秒，避免受击音遮盖击杀音效
        setTimeout(function () {
          if (!State.game) return;
          showKillSubtitle(d);   // v32.90 玩家本人击杀召唤物同样显示字幕
          var _kfOk2 = showKillFeed(d);  // v32.98 击杀 UI（召唤物走 summonType → 头像映射）
          if (_kfOk2) {
            var _kc2 = (window.__killFeed && window.__killFeed.state().count) || 1;
            AudioSystem.play(_kc2 >= 5 ? 'kill5' : 'kill1to4');
          }
        }, 670);
        break;
      case 'use_card':
        handleCardEvent(d);
        break;
      case 'ai_thinking':
        handleAIThinkingEvent(d);
        break;
      case 'charge':
        handleChargeEvent(d);
        break;
      case 'turn_change':
        // v32.8/v32.15：回合切换——先清理上回合的分身操控态，再在新回合开始时按需自动接管
        if (cloneControlId) exitCloneControl();
        handleTurnChangeEvent(d);
        // v32.15：只要我方分身仍存活，每个我方回合都自动进入分身操控（用户需求）
        autoEnterCloneControlIfAny(d);
        // v32.60 末影龙：我的回合开始且仍有待吐出目标 → 自动进入吐出选点（事件兜底）
        setTimeout(function () {
          var meT = State.game && State.game.players ? State.game.players.find(function (p) { return p.id === State.game.myId; }) : null;
          if (meT && meT.spitPending && meT.alive) enterSpitTargeting();
        }, 400);
        break;
      case 'clone_merged':
        // v32.10 合体：分身消失 → 立即关闭操控面板（此前前端无此分支，面板会残留）
        if (cloneControlId === d.summonId) exitCloneControl();
        createSkillIconPopupById(d.playerId, '✨');
        createParticlesById(d.playerId, 'shield', 14);
        showToast('✨ 分身已与本体合体，本体获得 10 点护盾', 'info');
        break;
      case 'clone_controlled':
        // v32.8：分身被操控——移动走快照同步；攻击/斩杀播放受击反馈
        if (d.action === 'attack' && d.targetId && d.damage > 0) {
          if (d.targetType === 'summon') {
            const el = $('summon-' + d.targetId);
            if (el) { el.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(3px,-2px)' }, { transform: 'translate(0,0)' }], { duration: 200 }); }
          } else {
            AudioSystem.play('hurt');
            showFloatText(d.targetId, '-' + d.damage, 'damage');
          }
        } else if (d.action === 'attack' && d.parried) {
          showFloatText(d.targetId, '弹反!', 'shield');
        } else if (d.action === 'clone_stun' && d.phase === 2 && d.targetId) {
          // 二段斩杀
          if (!d.parried) {
            AudioSystem.play('hurt');
            showFloatText(d.targetId, '💀斩杀!', 'damage');
            createParticles(d.targetId, 'hit', 18);
            shakeBoard();
          } else {
            showFloatText(d.targetId, '弹反!', 'shield');
          }
        } else if (d.action === 'clone_stun' && d.phase === 1) {
          showToast('👁️ 【控制】已切换为二段形态：再次点击可发动斩杀', 'info');
        } else if (d.action === 'clone_revert' && d.expired) {
          showToast('⏳ 复制分身已到期，换回普通分身', 'info');
        }
        // 状态已同步（moveUsed/attackUsed/skillCds/stunPhase），刷新控制条与高亮
        // v32.12：仅当事件来自我当前操控的那个分身时才刷新（避免他人/AI分身事件误刷新面板）
        if (cloneControlId && (!d.summonId || String(d.summonId) === String(cloneControlId))) refreshCloneControlUI();
        break;
      case 'skill_used':
        handleSkillUsedEvent(d);
        break;
      case 'turn_timer_paused':
        setTurnTimerPaused(d.remaining);
        break;
      case 'turn_timer_resumed':
        setTurnTimerResumed(d.remaining);
        break;
      // v33.35 Chara 大招冻结：服务端停表并让敌人跳过回合，这里只提示，不改本地计时状态机。
      case 'chara_ult_freeze':
        if (d.frozen) showToast('🩸【屠杀】时间冻结——敌人无法行动！', 'error');
        break;
      case 'chara_ult_freeze_skip':
        showToast('🩸 时间冻结，敌方回合被跳过', 'info');
        break;
      // v33.40：斩击逐刀演出期间的行动锁提示；服务端保证刀光放完才解锁。
      case 'chara_ult_presentation':
        if (d.locked) showToast('🩸【屠杀】斩击演出中，暂不能行动', 'info');
        break;
      case 'chara_ult_presentation_skip':
        showToast('🩸 斩击演出中，当前回合暂缓', 'info');
        break;
      case 'chara_ult_presentation_end':
        break;
      case 'summon_attack':
        handleSummonAttackEvent(d);
        break;
      case 'summon_move':
        handleSummonMoveEvent(d);
        break;
      case 'dodge_pending':
        showFloatText(d.targetId, '考虑闪避中...', 'shield');
        break;
      case 'building_attack':
        handleBuildingAttackEvent(d);
        break;
      case 'player_respawn':
        handlePlayerRespawnEvent(d);
        break;
      // v31.2：治疗事件（含猪灵祭司大招波及队友时的转化治疗）
      case 'heal':
        if (d.targetId) {
          showFloatText(d.targetId, '+' + (d.heal || 0), 'heal');
          createParticles(d.targetId, 'heal', 14);
          if (d.gloriousDays) showFloatText(d.targetId, '🌟圣光', 'heal');
        }
        break;
      // v31.2：生命之契濒死保命
      case 'life_contract_save':
        if (d.targetId || d.playerId) {
          const saveId = d.targetId || d.playerId;
          showFloatText(saveId, '📜 生命之契! +1', 'heal');
          createParticles(saveId, 'heal', 30);
          shakeBoard();
          showToast('📜 生命之契燃起——强行恢复1点生命，免于死亡！', 'info');
        }
        break;
      // v32.14 幻术师：使用1技能召唤分身后【自动进入分身操控】，无需再点击分身
      // （v32.12 曾改为手动点击进入；现按用户要求恢复自动进入，但仅在召唤那一刻触发一次，
      //   不再像旧版那样"每回合自动弹出"打断操作）
      case 'clone_summoned':
        if (d.playerId === State.game.myId && d.summonId) {
          renderPieces();
          if (State.game.currentPlayerId === State.game.myId) {
            enterCloneControl(d.summonId);
            showToast('🎭 分身已就位——已自动进入操控（本体由AI自动战斗）', 'info');
          } else {
            // 兜底：非我方回合（极少见）时不强夺控制权，退回手动提示
            showToast('🎭 分身已就位——点击分身即可进入操控（本体由AI自动战斗）', 'info');
            setHint('🎭 点击你的分身进入操控（直接点棋盘则操作本体）');
          }
        } else {
          showToast('🎭 对手召唤了幻术分身！', 'info');
        }
        break;
      // v32.8 幻术师：回魂位移（位置走快照同步）
      case 'recoil_move':
        break;
      // v32.8 幻术师：幻术空间展开
      case 'illusion_space_start':
        showFloatText(d.playerId, '🌌幻术空间!', 'shield');
        createParticles(d.playerId, 'heal', 24);
        showToast('🌌 幻术空间展开：3回合内免死一次，分身伤害+20%', 'info');
        break;
      // v32.8 幻术师：幻术空间免死触发
      case 'illusion_space_save':
        if (d.playerId || d.targetId) {
          const spaceSaveId = d.playerId || d.targetId;
          showFloatText(spaceSaveId, '🌌 免死! +5/+20盾', 'heal');
          createParticles(spaceSaveId, 'heal', 30);
          shakeBoard();
          showToast('🌌 幻术空间撕裂死亡——恢复5血并获得20护盾！', 'info');
        }
        break;
      // ============ BOSS挑战-风暴猎人事件 ============
      case 'boss_storm_skull':
        handleBossStormSkullEvent(d);
        break;
      case 'boss_flight':
        handleBossFlightEvent(d);
        break;
      case 'boss_storm_ray':
        handleBossStormRayEvent(d);
        break;
      case 'boss_phase_change':
        handleBossPhaseChangeEvent(d);
        break;
      // v33.71 十三章 13-8：岛主觉醒二阶段——红色大脸突脸 + 全军剧情杀演出
      case 'island_phase2':
        handleIslandPhase2Event(d);
        break;
      case 'symbiote_summoned':
        handleSymbioteSummonedEvent(d);
        break;
      case 'symbiote_killed':
        // 共生体被消灭：凋灵风暴扣除50血
        if (d.bossId) {
          showFloatText(d.bossId, '-50 共生体被消灭!', 'crit');
          createParticles(d.bossId, 'fire', 25);
          shakeBoard();
        }
        break;
      case 'storm_pull_move':
        showFloatText(d.playerId, '被风暴牵引!', 'magic');
        break;
      case 'tile_absorbed':
        handleTileAbsorbedEvent(d);
        break;
      case 'boss_absorb_buff':
        handleBossAbsorbBuffEvent(d);
        break;
      case 'storm_armor_cheat':
        handleStormArmorCheatEvent(d);
        break;
      case 'dragon_force_cheat':
        // 终焉之力：静默变身执行之龙（无提示，仅棋子处播放粒子）
        if (d.playerId) createParticles(d.playerId, 'ice', 20);
        break;
      // ============ 终末之诗：执行之龙事件 ============
      case 'domain_start':
        showDomainOverlay();
        showToast('🌌 【无名之地】展开（5回合）——击败法则能量才能伤害执行之龙！', 'error');
        break;
      case 'domain_end':
        removeDomainOverlay();
        showToast('🌌 【无名之地】已消散——执行之龙失去法则庇护！', 'success');
        break;
      case 'law_energy_spawn':
        showToast('✨ 法则能量出现了——击败它对执行之龙造成50伤害！', 'info');
        break;
      case 'law_energy_killed':
        if (d.bossId) {
          showFloatText(d.bossId, '-50 法则反噬!', 'crit');
          createParticles(d.bossId, 'ice', 25);
        }
        if (d.position) {
          createSkillIconPopup(d.position.x, d.position.y, '💥');
        }
        shakeBoard();
        break;
      case 'code_space_heal':
        if (d.playerId) {
          showFloatText(d.playerId, '+' + (d.heal || 5) + ' 🖥️', 'heal');
          createParticles(d.playerId, 'heal', 8);
        }
        break;
      // ============ v32.84 李蝶二号分身（状态同步类事件，走 game_update 全量快照） ============
      // 这些事件由服务器经 broadcastGameState 下发（需同步血量/CD/阵亡状态），
      // 视觉演出复用 playLidie2Fx（此处不额外触发重渲染，onGameUpdate 末尾已统一 scheduleUIRender）。
      case 'lidie2_blade_tick':
      case 'lidie2_execute':
      case 'lidie2_shadow_twin':
      case 'lidie2_cd_reduce':
        playLidie2Fx(d);
        break;
      // ============ v32.88 PVE 队友托管 ============
      case 'pve_ally_manual':
        // 队友回合交给玩家：服务端已把该单位 isAI 置 false，重开倒计时对齐真人 30s
        updateAllyAutoBtn();
        try { startTurnTimer(); } catch (e) {}
        showToast('🎮 队友【' + (d.playerName || '队友') + '】的回合由你操作', 'info');
        break;
      case 'pve_ally_auto':
        updateAllyAutoBtn();
        break;
    }

    // v32.89 按需执行：增量快照后，纯特效事件（只带 event/damage/targetId 等）不携带
    // 任何状态字段，没必要重跑整条渲染链。只在这些状态字段出现（或关键事件）时才刷新。
    // myId / actionUsed 每次都随消息下发，但不作为渲染触发条件。
    var _needUI = !!UI_FORCE_RENDER_EVENTS[d.event];
    if (!_needUI) {
      for (var _uk in d) {
        if (UI_RENDER_KEYS[_uk]) { _needUI = true; break; }
      }
    }
    // 刷新UI（rAF合帧：同一帧内到达的多个事件只渲染一次）
    if (_needUI) scheduleUIRender();
  }

  // v32.89 事件驱动的渲染触发表：只列「状态真的改变」的字段 / 事件
  var UI_RENDER_KEYS = {
    players: 1, playersPartial: 1, board: 1, summons: 1, log: 1, turn: 1,
    currentPlayerId: 1, myHand: 1, myHandCount: 1, drawnCards: 1,
    bossPhase: 1, bossType: 1, absorbedTiles: 1, domain: 1,
    breathZones: 1, enderBreathZones: 1, frostZones: 1,
    blockedTiles: 1, groundTraps: 1, undeadBlades: 1, iceShards: 1, witherStorm: 1,
    turbulences: 1, codeSpace: 1, villageBuildings: 1, defenderSpawnX: 1,
    weather: 1, altar: 1, pveAllyAuto: 1, pveContract: 1,
    islandBattle: 1, // v33.77 炮台耐久/占领态变化需刷新格子
    hellDuel: 1,     // v34.11 恐惧之眼·地狱空间独立回合/血量/位置
    portals: 1, timeSnapshots: 1, // v34.18 时间行者：传送门与可倒流回合快照
    plantedTnts: 1, // v34.25 已放置 TNT 标记
    summonId: 1, from: 1, to: 1   // 召唤物移动需要更新棋子位置
  };
  var UI_FORCE_RENDER_EVENTS = {
    turn_change: 1, game_over: 1, pve_takeover: 1,
    pve_ally_manual: 1, pve_ally_auto: 1, player_respawn: 1,
    dread_hell_enter: 1, dread_hell_end: 1, hell_turn: 1,
    vision_reveal: 1, // v34.21 火/电磁点亮视野后刷新显示
    tnt_placed: 1, tnt_explode: 1 // v34.25 TNT 放置/引爆刷新格子与特效
  };

  // ============ v34.11 恐惧之眼·独立地狱空间 UI（6×6 岩浆单挑）============
  var _lastHellSig = '';
  var _hellUiMode = 'move';
  var _hellUiBound = false;
  function renderHellDuel() {
    var container = $('board-container');
    if (!container) return;
    var hell = State.game && State.game.hellDuel;
    var root = document.getElementById('hell-duel-overlay');
    var screen = $('game-screen');
    var myId = State.game && State.game.myId;
    // v34.19 只有地狱决斗的两名参与者切换视角；旁观者留在主地图（主地图已移除双方棋子/面板）
    var inHell = !!(hell && hell.active && (hell.dreadId === myId || hell.targetId === myId));
    if (!inHell) {
      if (root) root.remove();
      if (screen) screen.classList.remove('in-hell-duel');
      _lastHellSig = '';
      _hellUiMode = 'move';
      // v34.22 修复「无法行动」：overlay 被 remove() 后其 click 监听一并销毁，
      // 必须复位绑定标记，否则下一次进入地狱空间时新建的 overlay 没有事件监听、按钮全部失效。
      _hellUiBound = false;
      return;
    }
    // v34.17 视角整体带入地狱空间：主地图/血条/技能栏让位给地狱单挑界面
    if (screen) screen.classList.add('in-hell-duel');
    if (!root) {
      root = document.createElement('div');
      root.id = 'hell-duel-overlay';
      container.appendChild(root);
      _hellUiBound = false;
    }
    var units = hell.players || [];
    var meHell = units.find(function(u) { return u.id === myId; });
    var foeHell = units.find(function(u) { return u.id !== myId; });
    var myTurn = hell.currentPlayerId === myId && !!meHell;
    var sig = JSON.stringify([
      hell.turn, hell.currentPlayerId, _hellUiMode,
      units.map(function(u) { return [u.id, u.hp, u.image, u.position && u.position.x, u.position && u.position.y, u.moved, u.acted, u.cooldowns]; })
    ]);
    if (sig === _lastHellSig && root.childNodes.length) return;
    _lastHellSig = sig;

    var cells = '';
    for (var yy = 0; yy < 6; yy++) {
      for (var xx = 0; xx < 6; xx++) {
        var u = units.find(function(uu) { return uu.position && uu.position.x === xx && uu.position.y === yy; });
        var dist = (meHell && meHell.position) ? (Math.abs(xx - meHell.position.x) + Math.abs(yy - meHell.position.y)) : 99;
        var cls = 'hell-duel-cell';
        if (myTurn && ((_hellUiMode === 'move' && !u && dist <= (meHell.moveRange || 2)) ||
                       (_hellUiMode === 'orb' && dist <= 5))) cls += ' hell-active-target';
        var inner = '';
        if (u) {
          var avatar = u.image
            ? '<div class="hell-duel-avatar piece-img" style="background-image:url(\'' + u.image + '\')"></div>'
            : '<div class="hell-duel-avatar">' + (u.icon || '👁️') + '</div>';
          inner = '<div class="hell-duel-unit' + (hell.currentPlayerId === u.id ? ' hell-current' : '') + '">' +
            avatar + '<span class="hell-duel-unit-hp">' + u.hp + '</span></div>';
        }
        cells += '<div class="' + cls + '" data-hx="' + xx + '" data-hy="' + yy + '">' + inner + '</div>';
      }
    }
    var hpLine = units.map(function(u) {
      var av = u.image ? '<span class="hell-duel-hp-avatar piece-img" style="background-image:url(\'' + u.image + '\')"></span>' : (u.icon || '👁️');
      return '<span class="hell-duel-hp-item">' + av + (u.name || u.id) + ' ' + u.hp + '/' + u.maxHp + '</span>';
    }).join('');
    var distFoe = (meHell && foeHell && meHell.position && foeHell.position)
      ? (Math.abs(meHell.position.x - foeHell.position.x) + Math.abs(meHell.position.y - foeHell.position.y)) : 99;
    var canAttack = myTurn && !meHell.acted && distFoe <= (meHell.attackRange || 1);
    var isDread = meHell && meHell.id === hell.dreadId;
    var btns = '';
    btns += '<button data-hact="move" ' + (myTurn && !meHell.moved ? '' : 'disabled') + '>' + (_hellUiMode === 'move' ? '▶' : '') + '移动</button>';
    if (isDread) {
      btns += '<button data-hact="orb" ' + (myTurn && !meHell.acted && !(meHell.cooldowns && meHell.cooldowns.dread_orb > 0) ? '' : 'disabled') + '>凋灵法球</button>';
      btns += '<button data-hact="hand" ' + (myTurn && !meHell.acted && !(meHell.cooldowns && meHell.cooldowns.dread_hand > 0) ? '' : 'disabled') + '>死亡之手</button>';
    }
    btns += '<button data-hact="attack" ' + (canAttack ? '' : 'disabled') + '>普攻</button>';
    btns += '<button data-hact="end" ' + (myTurn ? '' : 'disabled') + '>结束回合</button>';
    root.innerHTML =
      '<div class="hell-duel-title">👁️ 恐惧之眼 · 地狱空间</div>' +
      '<div class="hell-duel-sub">6×6 岩浆单挑 · 独立回合 ' + (hell.turn || 1) + ' · ' + (myTurn ? '你的回合' : '对方回合') + '</div>' +
      '<div class="hell-duel-grid">' + cells + '</div>' +
      '<div class="hell-duel-hp">' + hpLine + '</div>' +
      '<div class="hell-duel-actions">' + btns + '</div>';

    if (!_hellUiBound) {
      _hellUiBound = true;
      root.addEventListener('click', function(ev) {
        var t = ev.target;
        while (t && t !== root && !t.getAttribute('data-hx') && !t.getAttribute('data-hact')) t = t.parentNode;
        if (!t || t === root) return;
        var hx = t.getAttribute('data-hx');
        var hy = t.getAttribute('data-hy');
        var act = t.getAttribute('data-hact');
        if (hx !== null && hy !== null) {
          var x = parseInt(hx, 10), y = parseInt(hy, 10);
          if (_hellUiMode === 'orb') {
            send('game_action', { action: 'hell_skill', skillId: 'dread_orb', x: x, y: y });
            _hellUiMode = 'move';
          } else {
            send('game_action', { action: 'hell_move', x: x, y: y });
          }
          return;
        }
        if (act === 'move') { _hellUiMode = 'move'; _lastHellSig = ''; renderHellDuel(); }
        else if (act === 'orb') { _hellUiMode = 'orb'; _lastHellSig = ''; renderHellDuel(); }
        else if (act === 'hand') { send('game_action', { action: 'hell_skill', skillId: 'dread_hand' }); }
        else if (act === 'attack') {
          var foe = (State.game.hellDuel && State.game.hellDuel.players || []).find(function(u) { return u.id !== State.game.myId; });
          if (foe) send('game_action', { action: 'hell_attack', targetId: foe.id });
        }
        else if (act === 'end') { send('game_action', { action: 'hell_end_turn' }); }
      });
    }
  }
  window.renderHellDuel = renderHellDuel;

  // UI刷新调度器：合并同一帧内的多次刷新请求
  var _uiRenderPending = false;
  function scheduleUIRender() {
    if (_uiRenderPending) return;
    _uiRenderPending = true;
    requestAnimationFrame(function() {
      _uiRenderPending = false;
      if (!State.game) return;
      renderBoard();
      renderPlayers();
      renderHand();
      updateTurnInfo();
      updateActionButtons();
      updateSkillBar();
      updateLog();
      renderHellDuel();
      // v32.89 大招按钮防遮挡：右栏底部对齐底栏实际高度
      syncUltSlotSafeArea();
      // v34.12 局内字幕贴合底栏上方
      syncSubtitleBottom();
      // v32.3：执行之龙二阶段紫色环绕粒子（幂等）
      updateDragonAura();
    });
  }
  // v1.0.4 性能基准钩子：同步跑一遍完整 UI 渲染链（不含 rAF 合帧），供性能探针/专项测试测量
  window.__uiRenderChain = function () {
    renderBoard();
    renderPlayers();
    renderHand();
    updateTurnInfo();
    updateActionButtons();
    updateSkillBar();
    updateLog();
    renderHellDuel();
    syncUltSlotSafeArea();
    syncSubtitleBottom();
    updateDragonAura();
  };
  // v1.0.4 分段计时钩子：返回链上每个函数单次平均耗时（ms），供性能探针定位热点
  window.__uiRenderTimings = function (n) {
    n = Math.max(1, n | 0 || 20);
    var fns = [
      ['renderBoard', renderBoard], ['renderPlayers', renderPlayers], ['renderHand', renderHand],
      ['updateTurnInfo', updateTurnInfo], ['updateActionButtons', updateActionButtons],
      ['updateSkillBar', updateSkillBar], ['updateLog', updateLog], ['renderHellDuel', renderHellDuel],
      ['syncUltSlotSafeArea', syncUltSlotSafeArea], ['syncSubtitleBottom', syncSubtitleBottom],
      ['updateDragonAura', updateDragonAura],
      ['renderPieces', renderPieces], ['renderTerrainStates', renderTerrainStates],
      ['renderBuildings', renderBuildings], ['renderGroundTraps', renderGroundTraps],
      ['renderConductiveCells', renderConductiveCells], ['renderPlantedTnts', renderPlantedTnts],
      ['renderCloneThreads', renderCloneThreads], ['renderHpSidePanel', renderHpSidePanel]
    ];
    var out = {};
    for (var i = 0; i < fns.length; i++) {
      var fn = fns[i][1];
      for (var w = 0; w < 3; w++) fn();
      var t0 = performance.now();
      for (var k = 0; k < n; k++) fn();
      out[fns[i][0]] = +(((performance.now() - t0) / n).toFixed(3));
    }
    return out;
  };

  // ============ v32.89 大招按钮防遮挡 ============
  // 底栏高度随内容（提示条/确认条/手牌行数）变化，右栏若固定 bottom 会被底栏盖住大招按钮。
  // 这里读取底栏实际高度，动态把右栏 bottom 抬到它之上（+8px 间距）。
  function syncUltSlotSafeArea() {
    if (!State.game) return;
    var right = document.querySelector('#game-screen .battle-right');
    var left = document.querySelector('#game-screen .battle-left');
    // v32.89：底栏高度走布局缓存，不再每次刷新强制同步布局；值未变也不写 DOM
    // v32.90：左栏同样让位，避免最下方的队友/敌人血条被底部操作按钮遮挡
    var dims = getChromeDims();
    var bh = dims.bh;
    if (bh > 0) {
      var val = (Math.ceil(bh) + 8) + 'px';
      if (right && right.style.bottom !== val) right.style.bottom = val;
      if (left && left.style.bottom !== val) left.style.bottom = val;
    }
    // v33.16 遮挡修复：左右信息栏原用 CSS 固定 top:56/58，但顶栏实测可达 99px，
    // 最上方队友/敌人面板会被顶栏盖住。按实测顶栏高度动态对齐。
    if (dims.th > 0) {
      var topVal = (Math.ceil(dims.th) + 2) + 'px';
      if (right && right.style.top !== topVal) right.style.top = topVal;
      if (left && left.style.top !== topVal) left.style.top = topVal;
    }
    // v34.29：向全局暴露纯顶栏高度与 BOSS 血条高度，供血条贴顶栏下缘、竖屏提示避让
    var pureTopH = (dims.topH > 0 ? dims.topH : dims.th) + 'px';
    if (document.documentElement.style.getPropertyValue('--hud-top-h') !== pureTopH) {
      document.documentElement.style.setProperty('--hud-top-h', pureTopH);
    }
    var bossH = Math.max(0, dims.th - (dims.topH > 0 ? dims.topH : dims.th)) + 'px';
    if (document.documentElement.style.getPropertyValue('--boss-h') !== bossH) {
      document.documentElement.style.setProperty('--boss-h', bossH);
    }
  }

  function handleMoveEvent(d) {
    AudioSystem.play('move');
    playSceneVoice(d.playerId, 'move'); // v33.60 移动语音（概率触发）
    if (d.terrainEffect) {
      if (d.terrainEffect.type === 'burn') {
        showFloatText(d.playerId, `-${d.terrainEffect.damage}`, 'damage');
        AudioSystem.play('hurt');
      }
    }
    // V26 小地刺：踩中伤害+定身（刀剑刺入音效）
    if (d.spikeHit) {
      AudioSystem.play('spikeTrap');
      showFloatText(d.playerId, `-${d.spikeHit.hpDamage} 定身!`, 'damage');
      createParticles(d.playerId, 'physical', 12);
      shakeBoard();
    }
  }

  // ============ V25 保卫村庄：建筑攻击/玩家复活事件动画 ============
  function handleBuildingAttackEvent(d) {
    // 弹反（塔射攻方被弹反）
    if (d.parried) {
      AudioSystem.play('parryFx');
      showFloatText(d.targetId, '弹反!', 'shield');
      return;
    }
    if (d.targetId && State.game.players.some(p => p.id === d.targetId)) {
      // 塔射击/反击玩家棋子
      AudioSystem.play('arrowShot');
      setTimeout(function() { AudioSystem.playAny(['hit1', 'hit2', 'hit3'], 0.7); }, 70);
      AudioSystem.play('hurt');
      showFloatText(d.targetId, `-${d.damage}`, 'damage');
      createParticles(d.targetId, 'physical', 6);
      shakeBoard();
    } else {
      // 玩家攻击建筑：建筑抖动 + 跳字 + 石块粒子
      AudioSystem.playAny(['slash1', 'slash2', 'slash3']);
      setTimeout(function() { AudioSystem.playAny(['hit1', 'hit2', 'hit3'], 0.7); }, 55);
      showFloatText(d.buildingId, `-${d.damage}`, 'damage');
      createParticles(d.buildingId, 'physical', 8);
      const bEl = $('building-' + d.buildingId);
      if (bEl) {
        bEl.classList.remove('hit-shake');
        void bEl.offsetWidth;
        bEl.classList.add('hit-shake');
        setTimeout(() => bEl.classList.remove('hit-shake'), 400);
      }
    }
    // 建筑被摧毁提示
    if (d.buildingHp !== undefined && d.buildingHp <= 0) {
      AudioSystem.play('explosion');
      showToast(`💥 ${d.buildingName} 被摧毁！`, 'success');
      createParticles(d.buildingId, 'fire', 20);
      shakeBoard();
    }
  }

  function handlePlayerRespawnEvent(d) {
    AudioSystem.play('totem');
    const piece = $('piece-' + d.playerId);
    if (piece) {
      piece.classList.add('respawn-flash');
      setTimeout(() => piece.classList.remove('respawn-flash'), 1200);
    }
    createParticles(d.playerId, 'heal', 12);
    if (d.respawnsLeft !== null && d.respawnsLeft !== undefined) {
      showFloatText(d.playerId, `复活! 剩${d.respawnsLeft}次`, 'heal');
    } else {
      showFloatText(d.playerId, '复活!', 'heal');
    }
  }

  function handleAttackEvent(d) {
    // v33.91 记录本次攻击者，供重击强化层取角色主题色（并发下以最近一次普攻为准）
    window._lastAttackerId = d.attackerId;
    playSceneVoice(d.attackerId, 'attack'); // v33.60 普攻语音（概率触发）
    // v33.41 TV-壹：拳法角色普攻一律使用拳头击打音，不播刀剑挥砍
    var _tvPuncher = !!(State.game && State.game.players && State.game.players.some(function (p) {
      return p.id === d.attackerId && p.characterId === 'tv_yi';
    }));
    // v33.31：心流（A营大招）期间普攻——去除全屏视频，改用蓝色锐利斩击特效。
    // 不再暂停/恢复回合计时（视频才需要暂停），斩击与下方普通刀光/受击特效叠加呈现。
    if (d.flowActive && !d.parried) {
      playFlowAttackSlash(d.attackerId, d.targetId, !!d.isCritical);
    }

    // 音效：普攻挥砍（随机变体）+ 命中打击感 + 护盾弹开 / 弹反
    if (d.parried) {
      // 弹反：金属格挡撞击 + 刺入
      AudioSystem.playAny(['clang', 'deflect']);
      AudioSystem.play('swordStab');
    } else if (d.shieldAbsorb > 0) {
      // 目标有护盾：武器被弹开（钝响）+ 挥砍 + 受伤
      if (_tvPuncher) AudioSystem.play('punch');
      else AudioSystem.playAny(['slash1', 'slash2', 'slash3'], 0.6);
      setTimeout(function() { AudioSystem.play('deflect'); }, 60);
      setTimeout(function() { AudioSystem.play('hurt'); }, 120);
    } else {
      // 正常命中：挥砍 + 命中冲击（打击感）
      if (_tvPuncher) {
        AudioSystem.play('punch');
        setTimeout(function() { AudioSystem.play('punch'); }, 140);
      } else {
        AudioSystem.playAny(d.isCritical ? ['slashHeavy', 'slash1'] : ['slash1', 'slash2', 'slash3']);
        setTimeout(function() { AudioSystem.playAny(['hit1', 'hit2', 'hit3'], d.isCritical ? 0.95 : 0.75); }, 55);
      }
      setTimeout(function() { AudioSystem.play('hurt'); }, 100);
    }

    // 飘字（v32.32：标明伤害来源）
    var _atkSrc = '';
    var _atkSrcPlayer = State.game.players.find(function(p) { return p.id === d.attackerId; });
    if (_atkSrcPlayer && d.attackerId !== d.targetId) _atkSrc = ' ' + (_atkSrcPlayer.characterIcon || '') + _atkSrcPlayer.name;
    if (d.parried) {
      // 弹反：目标免疫，攻击者受到反弹伤害
      showFloatText(d.targetId, '⚔️弹反! 免疫', 'heal');
      createParticles(d.targetId, 'fire', 12);
      if (d.reflectDamage > 0) {
        setTimeout(function() {
          showFloatText(d.attackerId, '-' + d.reflectDamage + ' 反弹', 'crit');
          createParticles(d.attackerId, 'fire', 8);
        }, 250);
      }
    } else if (d.isCritical) {
      showFloatText(d.targetId, '-' + d.damage + ' 暴击!' + _atkSrc, 'crit');
      createParticles(d.targetId, 'fire', 8);
      showCritSubtitle({ attackerId: d.attackerId, damage: d.damage }); // v32.98 暴击字幕（仅本人暴击）
    } else {
      showFloatText(d.targetId, '-' + d.damage + _atkSrc, 'float-elem-neutral'); // v32.33：无属性普攻默认白色
      createParticles(d.targetId, 'physical', 5);
    }

    // v34.06 水墨破阵：蝶一普攻改水墨墨点飞溅（替换原刀光/粒子，避免颜色冲突）
    var _inkAtk = casterHasInkSkin(d.attackerId) &&
      State.game.players.some(function (p) { return p.id === d.attackerId && p.characterId === 'lidie1'; });
    if (_inkAtk) {
      spawnInkHitFx(d.targetId, d.isCritical || (d.damage || 0) >= 15);
    } else {
      // 刀光特效
      createSwordSlash(d.attackerId, d.targetId);
    }

    // v33.91 角色专属普攻特效：柔和弧形刀光 + 角色 sigil 命中钉（贴合场景，不叠过亮）
    var _heavyHit = d.isCritical || (d.damage || 0) >= 15;
    if (!d.parried) spawnSignatureAttack(d.attackerId, d.targetId, _heavyHit);

    // v33.91 重击专属冲击层：仅暴击/高伤触发，收束的漫画冲击（不盖飘字/UI）
    if (!d.parried && _heavyHit) spawnHeavyImpact(d.targetId, !!d.isCritical);

    // 受击爆发特效（水墨皮肤用墨点替代彩色爆发）
    if (!_inkAtk) createImpactBurst(d.targetId);

    // 流血特效（水墨皮肤不叠红色血溅，保持墨色统一）
    if (!_inkAtk) createBloodEffect(d.targetId);

    // v29.5：血溅受击雪碧图（OGA CC0，非弹反命中时播放）
    if (!d.parried && !_inkAtk) {
      playSpriteFx(d.targetId, 'blood_hit');
    }

    // 攻击线特效（水墨皮肤改淡墨笔锋连线）
    if (_inkAtk) {
      try { createInkAttackBeam(d.attackerId, d.targetId); } catch (e) {}
    } else {
      createAttackBeam(d.attackerId, d.targetId);
    }

    // 受击闪烁（延迟到renderBoard之后执行）——v32.27：暴击/重击用更重的红闪
    setTimeout(function() {
      var target = $('piece-' + d.targetId) || $('summon-' + d.targetId);
      if (target) {
        var flashCls = (d.isCritical || (d.damage || 0) >= 15) ? 'hit-crit' : 'hit-flash';
        target.classList.add(flashCls);
        setTimeout(function() { target.classList.remove(flashCls); }, 400);
      }
      var attacker = $('piece-' + d.attackerId);
      if (attacker) {
        attacker.classList.add('attacking');
        setTimeout(function() { attacker.classList.remove('attacking'); }, 380);
      }
    }, 50);

    // 震动效果（v32.27：暴击/重击 heavy 震屏）
    shakeBoard((d.isCritical || (d.damage || 0) >= 15) ? 'heavy' : 'normal');
  }

  function handleSummonAttackEvent(d) {
    // 召唤物（恼鬼）攻击动画
    AudioSystem.playAny(d.isCritical ? ['slashHeavy', 'slash1'] : ['slash1', 'slash2', 'slash3']);
    setTimeout(function() { AudioSystem.playAny(['hit1', 'hit2', 'hit3'], 0.7); }, 55);
    setTimeout(function() { AudioSystem.play('hurt'); }, 100);

    if (d.isCritical) {
      showFloatText(d.targetId, '-' + d.damage + ' 暴击!', 'crit');
      createParticles(d.targetId, 'fire', 8);
    } else {
      showFloatText(d.targetId, '-' + d.damage, 'damage');
      createParticles(d.targetId, 'physical', 5);
    }

    // 受击爆发特效
    createImpactBurst(d.targetId);
    // 流血特效
    createBloodEffect(d.targetId);

    // 受击闪烁（延迟到renderBoard之后）
    setTimeout(function() {
      var target = $('piece-' + d.targetId);
      if (target) {
        target.classList.add('hit-flash');
        setTimeout(function() { target.classList.remove('hit-flash'); }, 350);
      }
    }, 50);

    // 从召唤物位置到目标画攻击线
    var summonEl = $('summon-' + d.summonId);
    var targetEl = $('piece-' + d.targetId);
    if (summonEl && targetEl) {
      var boardRect = getBoardRect();
      var aRect = summonEl.getBoundingClientRect();
      var tRect = targetEl.getBoundingClientRect();
      var x1 = aRect.left - boardRect.left + aRect.width / 2;
      var y1 = aRect.top - boardRect.top + aRect.height / 2;
      var x2 = tRect.left - boardRect.left + tRect.width / 2;
      var y2 = tRect.top - boardRect.top + tRect.height / 2;
      var dx = x2 - x1;
      var dy = y2 - y1;
      var len = Math.sqrt(dx * dx + dy * dy);
      var angle = Math.atan2(dy, dx) * 180 / Math.PI;
      var beam = document.createElement('div');
      beam.className = 'attack-beam';
      beam.style.left = x1 + 'px';
      beam.style.top = (y1 - 2) + 'px';
      beam.style.width = len + 'px';
      beam.style.setProperty('--fxang', angle + 'deg');
      beam.style.transformOrigin = '0 50%';
      beam.style.background = 'linear-gradient(90deg, #cc44ff, #ff44aa)';
      // v33.01 修复：坐标基准是未缩放的 board-container，必须挂到不参与 translate(pan)+scale(zoom)
      // 的 effects-layer（与 createAttackBeam 一致）；旧版挂到 board-wrapper 会被二次变换导致错位。
      $('effects-layer').appendChild(beam);
      setTimeout(function() { if (beam.parentNode) beam.parentNode.removeChild(beam); }, 400);
    }

    // 图腾触发特效
    if (d.totemTriggered) {
      createParticlesById(d.targetId, 'ice', 25);
      createShieldEffectById(d.targetId);
      showSkillFloatText(d.targetId, '+10❤️ +3⚔️ +9🛡️', 'skill-shield-value');
      shakeBoard();
    }

    shakeBoard();
  }

  function handleSummonMoveEvent(d) {
    // 召唤物移动动画 - 短暂闪烁
    var summonEl = $('summon-' + d.summonId);
    if (summonEl) {
      summonEl.style.transition = 'left 0.3s ease, top 0.3s ease';
      AudioSystem.play('move');
      createParticles(d.summonId, 'physical', 5);
    }
  }

  // ============ 闪避提示（v32.45 常驻闪避键：平时暗淡，受击询问时高亮，点击=闪避，长按=不闪避） ============
  var dodgeTimerInterval = null;

  function showDodgePrompt(data) {
    var btn = $('btn-dodge');
    var label = $('dodge-btn-label');
    if (!btn || !label) return;
    State._dodgePending = true;
    btn.classList.add('dodge-ready');
    var info = '预计伤害' + data.estimatedDamage + (data.isCritical ? '(暴击)' : '')
      + ' · 闪避卡' + (data.dodgeCards !== undefined ? data.dodgeCards : '?') + '张'
      + ' · 剩余次数' + (data.dodgesLeft !== undefined ? data.dodgesLeft : '?') + '/3';
    btn.title = '受击询问中：点击=闪避，长按=不闪避\n' + info;
    label.textContent = '闪避!';
    showToast('💨 ' + (data.sourceName ? data.sourceName + ' ' : '') + '即将造成 ' + data.estimatedDamage + ' 伤害——点击闪避键闪避，长按放弃', 'info');
    AudioSystem.play('cardPlay');

    // 倒计时：直接显示在按钮上
    var remaining = Math.floor((data.timeout || 2000) / 1000);
    label.textContent = '闪避 ' + remaining + 's';
    if (dodgeTimerInterval) clearInterval(dodgeTimerInterval);
    dodgeTimerInterval = setInterval(function() {
      remaining--;
      if (remaining <= 0) {
        clearInterval(dodgeTimerInterval);
        dodgeTimerInterval = null;
        hideDodgePrompt(); // 超时视为不闪避（与服务端原逻辑一致）
      } else {
        label.textContent = remaining <= 3 ? ('闪避! ' + remaining) : ('闪避 ' + remaining + 's');
        if (remaining <= 3) btn.classList.add('dodge-urgent');
      }
    }, 1000);
  }

  // ============ v33.17 Sans【MISS】受击闪避窗口 ============
  var sansMissTimer = null;
  function showSansMissPrompt(data) {
    hideSansMissPrompt(false);
    var root = document.createElement('div');
    root.id = 'sans-miss-overlay';
    // v33.20 窗口改为普通0.5s / 审判1s，文案随服务端下发的 windowMs 动态显示
    var winMs = (data && data.windowMs) || 500;
    var judgement = !!(data && data.judgement);
    // v33.96 李蝶一号【武术格挡】复用同一窗口，仅文案不同
    var isL1Guard = !!(data && data.missType === 'ld1_guard');
    var isDreadParry = !!(data && data.missType === 'dread_parry');
    var missTitle = isDreadParry ? '弹反' : (isL1Guard ? '格挡' : 'MISS');
    var missSub = isDreadParry ? ((winMs / 1000).toFixed(1) + 's 死亡弹反窗口')
      : (isL1Guard ? ((winMs / 1000).toFixed(1) + 's 格挡窗口')
      : ((judgement ? '审判 · ' : '') + (winMs / 1000).toFixed(1) + 's 闪避窗口'));
    root.innerHTML =
      '<div class="sans-miss-ring"></div>' +
      '<button class="sans-miss-btn' + (judgement || isL1Guard || isDreadParry ? ' judgement' : '') + (isDreadParry ? ' dread-parry' : '') + '" id="sans-miss-btn">' +
        '<span class="sans-miss-title">' + missTitle + '</span>' +
        '<span class="sans-miss-sub">' + missSub + '</span>' +
        '<span class="sans-miss-bar"><i></i></span>' +
      '</button>';
    (document.body || document.documentElement).appendChild(root);
    try {
      var bar = root.querySelector('.sans-miss-bar i');
      if (bar) bar.style.animationDuration = winMs + 'ms';
    } catch (e) {}
    var btn = root.querySelector('#sans-miss-btn');
    if (btn) btn.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      respondSansMiss();
    });
    try { AudioSystem.play('cardPlay'); } catch (e) {}
    if (sansMissTimer) clearTimeout(sansMissTimer);
    sansMissTimer = setTimeout(function () { hideSansMissPrompt(false); }, winMs + 120);
    try { window.__sansMiss = window.__sansMiss || {}; window.__sansMiss.active = true; window.__sansMiss.windowMs = winMs; } catch (e) {}
  }
  function hideSansMissPrompt(success) {
    var root = document.getElementById('sans-miss-overlay');
    if (root) {
      if (success) {
        root.classList.add('miss-ok');
        setTimeout(function () { if (root.parentNode) root.parentNode.removeChild(root); }, 320);
      } else if (root.parentNode) {
        root.parentNode.removeChild(root);
      }
    }
    if (sansMissTimer) { clearTimeout(sansMissTimer); sansMissTimer = null; }
    try { window.__sansMiss = window.__sansMiss || {}; window.__sansMiss.active = false; } catch (e) {}
  }
  // v33.34 统一 MISS 闪避入口：屏幕按钮与键盘 S 键共用，避免两条路径漂移导致 PC 端按键无法闪避。
  function respondSansMiss() {
    if (!window.__sansMiss || !window.__sansMiss.active) return false;
    try { send('sans_miss_response', {}); } catch (e) {}
    try { if (window.FX && window.FX.ring) window.FX.ring(0, 0, 'spark'); } catch (e2) {}
    hideSansMissPrompt(true);
    return true;
  }
  window.__respondSansMiss = respondSansMiss;

  function hideDodgePrompt() {
    State._dodgePending = false;
    var btn = $('btn-dodge');
    var label = $('dodge-btn-label');
    if (btn) { btn.classList.remove('dodge-ready'); btn.classList.remove('dodge-urgent'); }
    if (label) label.textContent = '闪避';
    if (dodgeTimerInterval) {
      clearInterval(dodgeTimerInterval);
      dodgeTimerInterval = null;
    }
    updateDodgeArmedUI();
  }

  // v32.50 待闪避态：已按下闪避键，下次受击自动闪避（服务端 state.dodgeArmed）
  function updateDodgeArmedUI(armed) {
    if (armed !== undefined) State._dodgeArmed = !!armed;
    var btn = $('btn-dodge');
    var label = $('dodge-btn-label');
    if (!btn) return;
    var isArmed = !!State._dodgeArmed && !State._dodgePending;
    btn.classList.toggle('dodge-armed', isArmed);
    if (label && !State._dodgePending) {
      label.textContent = isArmed ? '待闪避' : '闪避';
    }
    // 更新快捷键提示角标
    var cap = btn.querySelector('.key-cap');
    if (cap) cap.textContent = 'S';
  }

  // 统一下发闪避请求：有挂起询问→接受；已待闪避→取消；否则→进入待闪避（服务端判定）
  function requestDodge() {
    if (!State._gameActive) { showToast('对局未开始', 'info'); return; }
    if (State._dodgePending) { respondDodge(true); return; }
    var wasArmed = !!State._dodgeArmed;
    send('dodge_request', { kind: wasArmed ? 'cancel' : 'dodge' });
    if (wasArmed) { updateDodgeArmedUI(false); showToast('💨 已取消待闪避', 'info'); }
  }
  window.requestDodge = requestDodge;
  // v32.50 稳定入口：键盘/按钮走这里，测试也可安全包一层钩子（原实现被覆写后键盘就拿不到新实现）
  function triggerDodgeKey() { requestDodge(); }
  window.__triggerDodgeKey = triggerDodgeKey;
  // 常驻闪避键点击：受击询问→闪避；否则→进入/取消待闪避
  window.onDodgeBtnClick = function() {
    requestDodge();
  };
  // 长按闪避键 = 不闪避
  (function() {
    var t = null;
    document.addEventListener('DOMContentLoaded', function() {
      var btn = $('btn-dodge');
      if (!btn) return;
      var fired = false;
      btn.addEventListener('touchstart', function() {
        fired = false;
        t = setTimeout(function() { fired = true; if (State._dodgePending) respondDodge(false); }, 550);
      }, { passive: true });
      btn.addEventListener('touchend', function() { if (t) { clearTimeout(t); t = null; } }, { passive: true });
      btn.addEventListener('click', function() { if (fired) { fired = false; } });
    });
  })();

  window.respondDodge = function(accept) {
    hideDodgePrompt();
    send('dodge_response', { accept: accept });
  };

  function handleCardEvent(d) {
    AudioSystem.play('cardPlay');
    playSceneVoice(d.playerId, 'card'); // v33.60 卡牌语音（概率触发）

    const card = d.card;
    const effect = d.effect || {};
    
    // AI卡牌：显示大型卡牌弹出动画
    const cardPlayer = State.game.players.find(p => p.id === d.playerId);
    if (cardPlayer && cardPlayer.isAI) {
      showAICardPopup(d.playerId, d.targetId, card);
    }
    
    // 弹反（BloodAbyss）：目标免疫卡牌伤害并反弹给出牌者
    if (effect.parried) {
      AudioSystem.play('clang');
      showFloatText(d.targetId, '⚔️弹反! 免疫', 'heal');
      createParticles(d.targetId, 'fire', 12);
      if (effect.reflectDamage > 0) {
        setTimeout(function() {
          showFloatText(d.playerId, '-' + effect.reflectDamage + ' 反弹', 'crit');
          createParticles(d.playerId, 'fire', 8);
        }, 250);
      }
    }
    
    // 根据卡牌ID和类型播放特定效果
    const damageCards = ['tnt_minecart', 'arrow', 'wind_charge', 'pointed_dripstone', 'anvil', 'fire_charge', 'volley', 'firework_crossbow', 'guardian_eye'];
    const healCards = ['golden_apple', 'heal_potion_1', 'heal_potion_2'];
    const controlCards = ['obsidian', 'boat', 'cobweb', 'minecart', 'shulker_bullet'];
    const dotCards = ['lava_bucket', 'sand_gravel', 'flint_and_steel'];
    
    if (card.type === 'damage' || damageCards.includes(card.id)) {
      // 卡牌音效：TNT/TNT矿车爆炸、火箭弩、火球、箭矢、铁砧、风弹、地刺……
      if (card.id === 'tnt' || card.id === 'tnt_minecart') {
        AudioSystem.play('explosionSfx');
        if (card.id === 'tnt_minecart') setTimeout(function() { AudioSystem.play('minecart', 0.5); }, 30);
      } else if (card.id === 'firework_crossbow') {
        AudioSystem.play('explosionEpic');
      } else if (card.id === 'fire_charge') {
        AudioSystem.play('explosionBig');
      } else if (card.id === 'arrow' || card.id === 'volley') {
        AudioSystem.play('arrowShot');
        setTimeout(function() { AudioSystem.play('arrowHit', 0.8); }, 90);
      } else if (card.id === 'anvil') {
        AudioSystem.play('impactBig');
        setTimeout(function() { AudioSystem.play('metalHit'); }, 60);
      } else if (card.id === 'wind_charge') {
        AudioSystem.play('whooshFast');
      } else if (card.id === 'pointed_dripstone') {
        AudioSystem.play('slash3');
      } else {
        AudioSystem.playAny(['slash1', 'slash2', 'slash3']);
      }
      
      if (effect.damage) {
        AudioSystem.play('hurt');
        const text = effect.trueDamage ? `-${effect.damage} 真伤!` : `-${effect.damage}`;
        const cls = effect.trueDamage ? 'true-damage' : (effect.isCritical ? 'crit' : 'damage');
        showFloatText(d.targetId, text, cls);
        createParticles(d.targetId, 'fire', 15);
      }

      // 护盾吸收卡牌伤害：武器被弹开音效
      if (effect.shieldAbsorb > 0) {
        AudioSystem.play('deflect');
        setTimeout(function() {
          showFloatText(d.targetId, `🛡️吸收${effect.shieldAbsorb}`, 'shield');
          createParticles(d.targetId, 'ice', 8);
        }, 200);
      }
      
      // 溅射伤害
      if (effect.splashDamage) {
        effect.splashDamage.forEach(s => {
          if (s.parried) {
            showFloatText(s.id, '⚔️弹反! 免疫', 'heal');
            createParticles(s.id, 'fire', 10);
            if (s.reflectDamage > 0) {
              setTimeout(function() {
                showFloatText(d.playerId, '-' + s.reflectDamage + ' 反弹', 'crit');
                createParticles(d.playerId, 'fire', 6);
              }, 250);
            }
            return;
          }
          showFloatText(s.id, `-${s.damage} 溅射!`, 'damage');
          if (s.shieldAbsorb > 0) {
            setTimeout(function() {
              showFloatText(s.id, `🛡️吸收${s.shieldAbsorb}`, 'shield');
            }, 200);
          }
          createParticles(s.id, 'fire', 8);
        });
      }
      
      // 击杀效果
      if (effect.instakill) {
        showFloatText(d.targetId, '秒杀!', 'crit');
        createParticles(d.targetId, 'fire', 30);
        shakeBoard();
      }
    }
    
    else if (card.type === 'heal' || healCards.includes(card.id)) {
      AudioSystem.play('heal');
      if (d.targetId && effect.heal) {
        showFloatText(d.targetId, `+${effect.heal}`, 'heal');
        createParticles(d.targetId, 'heal', 12);
      }
    }
    
    else if (card.type === 'shield' || card.id === 'block') {
      AudioSystem.play('shield');
      if (d.targetId) {
        showFloatText(d.targetId, '🛡️', 'shield');
        createParticles(d.targetId, 'ice', 8);
      }
    }
    
    else if (dotCards.includes(card.id)) {
      AudioSystem.play('poison');
      createParticles(d.targetId, 'poison', 10);
    }
    
    else if (controlCards.includes(card.id)) {
      AudioSystem.play('freeze');
      createParticles(d.targetId, 'ice', 12);
      if (effect.bleed) {
        showFloatText(d.targetId, `-${effect.bleed}`, 'damage');
        if (effect.shieldAbsorb > 0) {
          setTimeout(function() {
            showFloatText(d.targetId, `🛡️吸收${effect.shieldAbsorb}`, 'shield');
          }, 200);
        }
      }
    }
    
    else if (card.id === 'water_bucket') {
      AudioSystem.play('shield');
      createParticles(d.targetId, 'heal', 15);
    }
    
    else if (card.id === 'ender_pearl') {
      if (effect.teleport) {
        AudioSystem.play('enderPearl');
        AudioSystem.play('teleport');
        // 在旧位置（d.playerId原位置可能已更新）和新位置都生成传送粒子
        createParticles(d.playerId, 'physical', 15);
        if (effect.position) {
          // 在新位置上额外生成紫色粒子
          var piece = document.querySelector('.board-cell[data-x="' + effect.position.x + '"][data-y="' + effect.position.y + '"]');
          if (piece) {
            for (var i = 0; i < 12; i++) {
              var p = document.createElement('div');
              p.className = 'ender-particle';
              p.style.left = (Math.random() * 100) + '%';
              p.style.top = (Math.random() * 100) + '%';
              p.style.animationDelay = (Math.random() * 0.3) + 's';
              piece.appendChild(p);
            }
            setTimeout(function() {
              piece.querySelectorAll('.ender-particle').forEach(function(n) { n.remove(); });
            }, 1500);
          }
          showFloatText(d.playerId, '✨ 瞬移' + (effect.distance || '?') + '格', 'teleport');
        }
      } else if (effect.chase) {
        AudioSystem.playAny(['slash1', 'slash2', 'slash3']);
        setTimeout(function() { AudioSystem.playAny(['hit1', 'hit2', 'hit3'], 0.75); }, 60);
        showFloatText(d.targetId, `-${effect.damage} 追击!`, 'damage');
        createParticles(d.targetId, 'fire', 10);
      } else {
        AudioSystem.play('heal');
        if (effect.removed && effect.removed > 0) {
          showFloatText(d.targetId, '✨清除' + effect.removed + '个负面', 'heal');
        }
        createParticles(d.targetId, 'heal', 8);
      }
    }
    
    else if (card.id === 'dodge') {
      AudioSystem.play('shield');
      createParticles(d.targetId, 'ice', 8);
    }
    
    else if (card.id === 'fishing_rod') {
      AudioSystem.play('whooshFast');
      if (effect.pulled) {
        createParticles(d.targetId, 'physical', 10);
      }
    }
    
    else if (card.id === 'lightning_rod') {
      AudioSystem.play('lightning');
      createParticles(d.targetId, 'fire', 12);
    }
    
    else if (card.id === 'charged_rail') {
      AudioSystem.play('charge');
      createParticles(d.playerId, 'fire', 15);
    }
    
    else if (card.id === 'tianji_dragon_cannon') {
      // v33.93 天机屠龙炮：专属特效（炮口蓄能 → 贯穿光束 → 龙形星爆）+ 双闪避（卡牌【闪】/Sans MISS）
      AudioSystem.play('cannonShot');
      setTimeout(function() { AudioSystem.play('cannonBeam'); }, 160);
      setTimeout(function() { AudioSystem.play('cannonImpact'); AudioSystem.play('explosionEpic', 0.9); }, 420);
      playDragonCannonFx(d.playerId, d.targetId);
      setTimeout(function() {
        showFloatText(d.targetId, '秒杀!', 'crit');
        shakeBoard();
      }, 380);
    }
    
    else if (card.id === 'strength_potion') {
      AudioSystem.play('charge');
      createParticles(d.targetId, 'fire', 20);
      showFloatText(d.targetId, '💪攻击+50%', 'buff');
    }

    else if (card.id === 'kill') {
      AudioSystem.play('slashHeavy');
      setTimeout(function() { AudioSystem.playAny(['hit1', 'hit2', 'hit3'], 0.85); }, 60);
      if (effect.damage) {
        showFloatText(d.targetId, `-${effect.damage}`, 'damage');
        createParticles(d.targetId, 'fire', 10);
      }
    }
    
    else if (card.id === 'milk') {
      AudioSystem.play('heal');
      createParticles(d.targetId, 'heal', 10);
    }
    
    else if (card.id === 'food') {
      AudioSystem.play('heal');
      createParticles(d.targetId, 'heal', 8);
    }
    
    else if (card.id === 'beacon') {
      AudioSystem.play('charge');
      createParticles(d.targetId, 'fire', 20);
    }
    
    else if (card.id === 'redstone') {
      AudioSystem.play('charge');
      createParticles(d.targetId, 'fire', 10);
    }
    
    else if (card.id === 'ender_thunder') {
      AudioSystem.play('charge');
      createParticles(d.targetId, 'fire', 15);
    }
    
    else if (card.id === 'telescope') {
      AudioSystem.play('cardPlay');
      createParticles(d.targetId, 'physical', 8);
    }
    
    else if (card.id === 'chest_minecart') {
      AudioSystem.play('cardPlay');
      createParticles(d.targetId, 'fire', 8);
    }
    
    else if (card.id === 'jump_crit') {
      AudioSystem.play('charge');
      createParticles(d.targetId, 'fire', 10);
    }
    
    else if (card.type === 'draw') {
      AudioSystem.play('cardPlay');
      createParticles(d.targetId, 'physical', 8);
    }
    
    // 显示卡牌使用动画（v32.91：带出牌者 id，用于绘制「出牌者 → 目标」方向连线）
    showCardUseEffect(d.targetId || d.playerId, card, d.playerId);
  }

  function handleChargeEvent(d) {
    AudioSystem.play('charge');
    createParticles(d.playerId, 'fire', 10);
  }

  function handleAttackBlockedEvent(d) {
    // 格挡音效：金属格挡撞击 + 重击闷响
    AudioSystem.play('block');
    AudioSystem.play('metalHit', 0.6);
    showFloatText(d.targetId, '🛡️ 格挡!', 'shield');
    createParticles(d.targetId, 'ice', 10);
  }

  function handleAttackDodgedEvent(d) {
    AudioSystem.play('teleport');
    showFloatText(d.targetId, '闪避!', 'shield');
    createParticles(d.targetId, 'physical', 8);
  }

  var _lastDrownedVoiceKey = '';
  function handleTurnChangeEvent(d) {
    AudioSystem.play('turnChange');
    // v33.64 溺尸王开场语音降到 10% 概率，且不再 force 绕过冷却（少量出现）
    try {
      var dkKey = (d && d.turn !== undefined ? d.turn : '') + '|' + (d && d.currentPlayerId ? d.currentPlayerId : '');
      if (dkKey && dkKey !== _lastDrownedVoiceKey) {
        _lastDrownedVoiceKey = dkKey;
        var dkAlive = (State.game.players || []).some(function (p) { return p && p.alive && (p.characterId === 'drowned_king' || p.characterId === 'drowned_king_wargod'); });
        if (dkAlive && Math.random() < 0.1 && AudioSystem.playVoice) {
          AudioSystem.playVoice('drowned_king', 'idle', { volume: 0.72 });
        }
      }
    } catch (e) {}
    showTurnTransition();
    cancelCardSelection();
    cancelSkillTargeting();
    startTurnTimer();
    removeAIThinkingIndicator();
    try { renderHpSidePanel(); } catch (e) {} // v1.0.3 左侧状态栏：回合切换高亮同步
    const flash = document.createElement('div');
    flash.className = 'turn-flash';
    $('board-container').appendChild(flash);
    setTimeout(() => flash.remove(), 500);
  }

  // AI思考中事件处理
  function handleAIThinkingEvent(d) {
    showAIThinkingIndicator(d.playerName, d.characterId);
  }

  function showAIThinkingIndicator(aiName, characterId) {
    let el = document.getElementById('ai-thinking-indicator');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ai-thinking-indicator';
      el.className = 'ai-thinking-indicator';
      $('board-container').appendChild(el);
    }
    // v32.38：显示AI角色的自定义头像
    var defs = (typeof window !== 'undefined' && window.CHARACTER_DEFINITIONS) || null;
    var img = defs && defs[characterId] && defs[characterId].image
      ? String(defs[characterId].image).replace(/^\/?public\/images\//, 'images/') : '';
    var faceHtml = img
      ? '<img class="ai-thinking-face" src="' + img + '" alt="">'
      : '<span class="ai-thinking-face ai-thinking-face-fallback">🤔</span>';
    el.innerHTML = faceHtml + '<span>' + (aiName || 'AI') + ' 思考中<span class="ai-thinking-dots">...</span></span>';
    el.style.display = 'flex';
    // 3秒后自动隐藏
    clearTimeout(el._hideTimeout);
    el._hideTimeout = setTimeout(() => {
      if (el) el.style.display = 'none';
    }, 3500);
  }

  function removeAIThinkingIndicator() {
    const el = document.getElementById('ai-thinking-indicator');
    if (el) {
      el.style.display = 'none';
      clearTimeout(el._hideTimeout);
    }
  }

  // ============ 特效系统 ============
  // 缓存board-container的rect（v29：特效层移到未缩放的container下，坐标基准从wrapper改为container，
  // 使飘字/粒子在任意缩放/平移下都与角色对齐）
  var _boardRectCache = null;
  // v32.90：把「棋盘格坐标」换算成 effects-layer 内的屏幕坐标。
  // 棋盘在 board-wrapper 上做 translate(pan)+scale(zoom)，而特效层不参与该变换，
  // 因此直接读目标格子的屏幕 rect（天然包含缩放、平移、pieces-layer 偏移）最稳妥。
  // 特效创建属于低频事件；board-container 的 rect 走已有缓存，不重复测量浮层。
  function fxCellCenter(x, y) {
    var bc = getBoardRect();
    var cell = document.querySelector('.board-cell[data-x="' + x + '"][data-y="' + y + '"]');
    if (cell) {
      var r = cell.getBoundingClientRect();
      return { x: r.left - bc.left + r.width / 2, y: r.top - bc.top + r.height / 2 };
    }
    var cs = State.cellSize || 50;
    // v34.31 回退坐标也按棋盘真实屏幕 rect 换算（含视角位移/缩放），避免落到左上角
    var gb = $('game-board');
    if (gb) {
      var gr = gb.getBoundingClientRect();
      var baseW = boardCols() * (cs + 1) - 1;
      var s = baseW > 0 ? gr.width / baseW : 1;
      return { x: gr.left - bc.left + (x * (cs + 1) + cs / 2) * s, y: gr.top - bc.top + (y * (cs + 1) + cs / 2) * s };
    }
    return { x: x * (cs + 1) + cs / 2, y: y * (cs + 1) + cs / 2 };
  }

  // 调试 / 测试钩子：验证格子坐标换算与当前缩放系数
  window.__fxLayout = {
    cellCenter: fxCellCenter,
    zoom: function () { return State.zoomLevel || 1; }
  };

  function getBoardRect() {
    if (!_boardRectCache) {
      var bc = $('board-container');
      _boardRectCache = bc ? bc.getBoundingClientRect() : {left:0, top:0, width:0, height:0};
    }
    return _boardRectCache;
  }
  function clearBoardRectCache() {
    _boardRectCache = null;
  }
  
  // ============ v32.74 战斗效果文本：跳字只留数字/异常状态，说明文字统一进右侧面板 ============
  var FX_STATUS_WORDS = ['燃烧', '灼烧', '点燃', '冰冻', '冻结', '眩晕', '击晕', '中毒', '麻痹', '减速', '沉默',
    '破甲', '缴械', '嘲讽', '流血', '易伤', '护盾', '格挡', '闪避', '导电', '击退', '爆炸', '汲取', '回复'];
  function sanitizeFloatText(text) {
    var raw = String(text == null ? '' : text);
    var parts = [];
    var nums = raw.match(/[-+＋－]\s*\d+/g);
    if (nums && nums.length) parts.push(nums.join(' '));
    FX_STATUS_WORDS.forEach(function (w) { if (raw.indexOf(w) >= 0 && parts.indexOf(w) === -1) parts.push(w); });
    return parts.join(' ').trim();
  }
  var _fxLog = [];
  var _fxDockHold = 0; // 玩家主动查看卡牌详情时，短时间内不让战斗日志抢占右侧面板
  function pushEffectText(text) {
    var t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!t) return;
    _fxLog.push(t);
    if (_fxLog.length > 10) _fxLog.shift();
    renderFxDock();
  }
  function renderFxDock() {
    if (Date.now() < _fxDockHold) return;
    var dock = $('card-info-dock');
    if (!dock) return;
    var body = dock.querySelector('.card-info-body');
    if (!body) {
      body = document.createElement('div');
      body.className = 'card-info-body';
      dock.appendChild(body);
    }
    body.innerHTML = '<div class="cib-header"><span class="cib-icon">✨</span><span class="cib-name">战斗效果</span></div>' +
      '<div class="cib-fxlog">' + _fxLog.slice(-6).map(function (t) {
        return '<div class="cib-fxline">' + esc(t) + '</div>';
      }).join('') + '</div>';
  }
  function resetFxLog() { _fxLog = []; }

  // v32.75 村民国王·王国：绿色扩散波纹（以施法者为中心，双环扩散）
  function spawnKingdomWave(playerId) {
    var br = $('board-container');
    if (!br) return;
    var kingEl = $('piece-' + playerId);
    var cx = br.clientWidth / 2, cy = br.clientHeight / 2;
    if (kingEl) {
      var kr = kingEl.getBoundingClientRect();
      var rect = br.getBoundingClientRect();
      cx = kr.left - rect.left + kr.width / 2;
      cy = kr.top - rect.top + kr.height / 2;
    }
    for (var wi = 0; wi < 2; wi++) {
      (function (idx) {
        var el = document.createElement('div');
        el.className = 'kingdom-wave';
        el.style.left = cx + 'px';
        el.style.top = cy + 'px';
        el.style.animationDelay = (idx * 0.22) + 's';
        br.appendChild(el);
        setTimeout(function () { el.remove(); }, 1600);
      })(wi);
    }
  }

  // ============ v32.89 DOM 对象池（跳字 / 粒子 / 光束 / 爆点） ============
  // 原先每个特效都 createElement + 一段时间后 remove()，AI 连招/多目标技能每秒可产生
  // 上百次 DOM 创建销毁与 GC。现在用完只隐藏、留在特效层里等待复用，不再反复建销节点。
  var FX_POOL_MAX = 120;                 // 每层最多保留的空闲节点
  var _fxPools = Object.create(null);    // layerId -> 空闲 el[]
  var _fxActiveCount = 0;               // 活跃（可见）特效节点数

  function fxLayerId(layer) {
    if (!layer) return 'effects-layer';
    if (layer.id === 'float-text-layer') return 'float-text-layer';
    if (layer.id === 'effects-layer') return 'effects-layer';
    return (layer === $('float-text-layer')) ? 'float-text-layer' : 'effects-layer';
  }

  function fxTake(layer) {
    layer = layer || $('effects-layer');
    if (!layer) return null;
    var key = fxLayerId(layer);
    var pool = _fxPools[key] || (_fxPools[key] = []);
    var el = pool.pop();
    if (!el) {
      el = document.createElement('div');
      layer.appendChild(el);
    } else if (el.parentNode !== layer) {
      layer.appendChild(el);
    }
    // v32.96：复用前先取消上一轮待触发的回收定时器，避免旧回调把新特效提前 park
    if (el._parkTimer) { clearTimeout(el._parkTimer); el._parkTimer = null; }
    el.style.cssText = '';             // 一次清掉上次的内联样式 / --dx / --dy / animation
    el.className = '';
    el.textContent = '';
    el.style.display = '';
    el.dataset.fxPool = '0';           // 0=使用中，1=池中
    _fxActiveCount++;
    return el;
  }

  // v32.96 统一回收调度：句柄挂在元素上，可被 fxClearPools / 复用时取消，杜绝残留定时器
  function parkLater(el, ms) {
    if (!el) return;
    if (el._parkTimer) clearTimeout(el._parkTimer);
    el._parkTimer = setTimeout(function () { el._parkTimer = null; fxPark(el); }, ms);
    _fxTimers.push(el);
    if (_fxTimers.length > 400) _fxTimers.splice(0, _fxTimers.length - 200);
  }
  var _fxTimers = []; // 所有带回收定时器的特效元素（用于整局清理）
  var _spriteTimers = []; // 雪碧图逐帧 setInterval 句柄（用于整局清理）

  // v32.96 整局特效清场：战斗结束/新局开始时调用，杜绝跳字/粒子/雪碧/字幕的残留定时器与 DOM
  function clearAllFxTimers() {
    // v33.31：把雷雨定时器并入统一清场，消除对 syncWeatherAmbient(null) 调用顺序的隐式依赖
    if (_stormLightningTimer) { clearInterval(_stormLightningTimer); _stormLightningTimer = null; }
    for (var i = 0; i < _fxTimers.length; i++) {
      var e = _fxTimers[i];
      if (e && e._parkTimer) { clearTimeout(e._parkTimer); e._parkTimer = null; }
    }
    _fxTimers.length = 0;
    for (var s = 0; s < _spriteTimers.length; s++) clearInterval(_spriteTimers[s]);
    _spriteTimers.length = 0;
    // 立即清空所有特效层，移除可能正在动画的残留节点（v33.91 纳入 sans-ult-layer 大招层）
    ['effects-layer', 'float-text-layer', 'sans-ult-layer'].forEach(function (id) {
      var layer = $(id);
      if (layer) {
        while (layer.firstChild) {
          var c = layer.firstChild;
          if (c._parkTimer) { clearTimeout(c._parkTimer); c._parkTimer = null; }
          layer.removeChild(c);
        }
      }
    });
    fxClearPools();
  }
  window.__clearAllFxTimers = clearAllFxTimers; // 测试钩子

  function fxPark(el) {
    if (!el) return;
    // v32.96 幂等：已归还（池中）的节点不再重复入池，防止同一 DOM 被复用给两个特效
    if (el.dataset && el.dataset.fxPool !== '0') return;
    if (el._parkTimer) { clearTimeout(el._parkTimer); el._parkTimer = null; }
    el.dataset.fxPool = '1';
    if (_fxActiveCount > 0) _fxActiveCount--;
    el.style.animation = 'none';
    el.style.display = 'none';
    el.className = '';
    var layer = el.parentNode;
    // 挂在棋子/其它父节点上的特效统一收回特效层，避免节点散落累积
    if (layer && layer.id !== 'effects-layer' && layer.id !== 'float-text-layer') {
      layer.removeChild(el);
      var host = $('effects-layer');
      if (host) host.appendChild(el);
      layer = host;
    }
    var key = fxLayerId(layer);
    var pool = _fxPools[key] || (_fxPools[key] = []);
    if (pool.length < FX_POOL_MAX) pool.push(el);
    else if (layer) layer.removeChild(el);   // 池满才真正移除
  }

  // 活跃节点超上限时回收最老的「正在使用」节点；池里 display:none 的空闲节点不参与计数
  function fxTrimLayer(layer, max) {
    if (!layer || _fxActiveCount < max) return;
    var kids = layer.children;
    for (var i = 0; i < kids.length && _fxActiveCount >= max; i++) {
      var c = kids[i];
      if (c.dataset && c.dataset.fxPool === '0') fxPark(c);
    }
  }

  // 可观测性：对象池空闲/活跃节点数（供性能回归测试断言复用确实发生）
  window.__fxPoolStats = function () {
    var free = 0, layers = {};
    for (var k in _fxPools) { free += _fxPools[k].length; layers[k] = _fxPools[k].length; }
    return { free: free, active: _fxActiveCount, layers: layers, cap: FX_POOL_MAX };
  };

  function fxClearPools() {
    // v32.96：先取消所有待触发的回收定时器，避免清池后旧回调把孤儿节点重新 push 回池
    for (var t = 0; t < _fxTimers.length; t++) {
      if (_fxTimers[t]._parkTimer) { clearTimeout(_fxTimers[t]._parkTimer); _fxTimers[t]._parkTimer = null; }
    }
    _fxTimers.length = 0;
    for (var k in _fxPools) {
      var arr = _fxPools[k];
      for (var i = 0; i < arr.length; i++) {
        if (arr[i]._parkTimer) { clearTimeout(arr[i]._parkTimer); arr[i]._parkTimer = null; }
        if (arr[i].parentNode) arr[i].parentNode.removeChild(arr[i]);
      }
    }
    _fxPools = Object.create(null);
    _fxActiveCount = 0;
    // v34.23 角色 3D 特效节点池与节流记录一并清场
    if (window.Role3DFX && window.Role3DFX.clear) window.Role3DFX.clear();
  }

  // ============ v33.39 统一战斗表现层清场 ============
  // New局 / 重连 / 返回大厅 / 结算都调用，清掉所有跨局残留的视觉状态，
  // 只动表现层（DOM / State 视觉字段 / 定时器），不碰 State.game 战斗数据。
  // 注意：onGameStart / onGameOver 里原有的 hideKillSubtitle / clearAllFxTimers 等内联调用保留，
  // 本函数幂等，重复调用安全（历史断言依赖那些内联字符串）。
  function resetBattlePresentation() {
    // 1) 特效定时器 + effects-layer / float-text-layer 节点 + 对象池
    //    必须走 clearAllFxTimers（它内部清 _parkTimer 再摘节点 + fxClearPools），
    //    不可对特效层直接 innerHTML=''，否则孤儿节点回收时会重新 push 回池。
    try { clearAllFxTimers(); } catch (e) { try { fxClearPools(); } catch (e2) {} }

    // 2) 挂在 #game-screen 顶层的死亡皮肤特效（clearAllFxTimers 只遍历 effects-layer / float-text-layer）
    try {
      var skinFxNodes = document.querySelectorAll('#game-screen > .kill-skin-fx');
      for (var si = 0; si < skinFxNodes.length; si++) {
        if (skinFxNodes[si].parentNode) skinFxNodes[si].parentNode.removeChild(skinFxNodes[si]);
      }
    } catch (e) {}

    // 3) 字幕 / 击杀 UI / 头顶浮层数据
    try { clearBattleSubtitles(); } catch (e) {}
    try { hideKillSubtitle(); } catch (e) {}
    try { hideCritSubtitle(); } catch (e) {}
    try { resetKillFeed(); } catch (e) {}
    try {
      var heads = $('kill-feed-heads');
      if (heads) heads.innerHTML = '';
    } catch (e) {}

    // 4) 死亡皮肤受害者快照（同名 id 跨局会误判"已接管"而跳过溶解）
    if (State._deathSkinVictims) State._deathSkinVictims = {};

    // 5) Sans MISS 闪避窗口（hideDodgePrompt 管不到独立 overlay）
    try { hideSansMissPrompt(); } catch (e) {}

    // 6) 相机：复位大招演出态与缩放平移（否则上一把大招推近/抖动带进新局）
    State._ultCamActive = false;
    State._camInteractUntil = 0;
    if (_camRevertTimer) { clearTimeout(_camRevertTimer); _camRevertTimer = null; }
    try {
      var cine = $('ult-cinematic');
      if (cine) { cine.classList.remove('active'); cine.classList.remove('ult-cine-flash'); }
    } catch (e) {}

    // 7) 其它跨局定时器 / 快照
    if (_boardSettleTimer) { clearTimeout(_boardSettleTimer); _boardSettleTimer = null; }
    if (_hlRefreshTimer) { clearTimeout(_hlRefreshTimer); _hlRefreshTimer = null; }
    if (_dockTimer) { clearTimeout(_dockTimer); _dockTimer = null; }
    try { setFxCharId(null); } catch (e) {}
    try { resetUltCooldownWatch(); } catch (e) {}
    try { syncWeatherAmbient(null); } catch (e) {}
    try { hideDodgePrompt(); } catch (e) {}
    try { if (window.FX && window.FX.clear) window.FX.clear(); } catch (e) {}
    // v33.53 危机合约 HUD（跨局残留清理）
    try {
      var ctHud = $('contract-hud');
      if (ctHud && ctHud.parentNode) ctHud.parentNode.removeChild(ctHud);
    } catch (e) {}
    if (State.game) State.game.pveContract = null;
    // v34.25 TNT 放置标记跨局清场（幂等）
    _tntHash = '';
    if (State.game) State.game.plantedTnts = [];
    try {
      document.querySelectorAll('.board-cell.tnt-planted-cell').forEach(function (el) {
        el.classList.remove('tnt-planted-cell');
        el.removeAttribute('data-tnt-turns');
      });
    } catch (e) {}
    // v1.0.3 左侧状态栏跨局清场（幂等）
    try {
      var hspPanel = $('hp-side-panel');
      if (hspPanel && hspPanel.parentNode) hspPanel.parentNode.removeChild(hspPanel);
    } catch (e) {}
  }
  window.__resetBattlePresentation = resetBattlePresentation;
  // v33.85 测试钩子：直接驱动夺刃 / 战神形态技能演出，供浏览器 e2e 验证 DOM 与脚本错误
  window.__v3385Fx = {
    bladeStolen: function (d) { playBladeStolenFx(d || {}); },
    steveWarGod: function (d) { playSteveWarGodFx(d || {}); },
    whirlwind: function (d) { playWargodWhirlwindFx(d || {}); },
    heavyChop: function (d) { playWargodHeavyChopFx(d || {}); },
    current: function (d) { playWargodCurrentFx(d || {}); },
    induction: function (d) { playWargodInductionFx(d || {}); }
  };

  function showFloatText(targetId, text, type) {
    if (!fxUnitInVision(targetId)) return; // v34.15 视野外单位不显示跳字
    // v32.74 说明文字进右侧面板，棋盘上只显示数字 / 异常状态
    var _rawFloat = String(text == null ? '' : text);
    var _coreFloat = sanitizeFloatText(_rawFloat);
    if (_coreFloat !== _rawFloat.replace(/\s+/g, ' ').trim()) pushEffectText(_rawFloat);
    if (!_coreFloat) return;
    text = _coreFloat;
    const piece = $(`piece-${targetId}`) || $(`summon-${targetId}`) || $(`building-${targetId}`);
    const panel = $(`panel-${targetId}`);
    
    let x, y;
    var rect = fxPieceRect(piece) || fxPieceRect(panel);
    if (!rect) return;
    const boardRect = getBoardRect();
    x = rect.left - boardRect.left + rect.width / 2;
    y = rect.top - boardRect.top;
    
    const el = fxTake($('float-text-layer'));
    el.className = `float-text ${type}`;
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    
    const layer = $('float-text-layer');
    // v32.89：池里隐藏的空闲节点不能按 childElementCount 删，改用活跃计数回收
    // v33.95 轻量化：同屏跳字上限 40→24，减少 DOM 节点与遮挡
    fxTrimLayer(layer, 24);
    // v32.96：fxTake 已把 el 挂到 layer，无需重复 appendChild（重复挂载会触发额外 reflow）
    parkLater(el, 1500);
  }

  // ============ v32.89 远距离休眠 ============
  // 离玩家超过阈值格子的纯装饰粒子同屏几乎看不见，暂停大部分生成（降到 1/3）；
  // 伤害跳字 / 光束 / 状态标记仍完整保留，战斗反馈不受影响。
  var FX_FAR_DIST = 9;
  function fxMyCell() {
    var g = State.game;
    if (!g || !g.players) return null;
    for (var i = 0; i < g.players.length; i++) {
      if (g.players[i].id === g.myId && g.players[i].position) return g.players[i].position;
    }
    return null;
  }
  function fxFarPenalty(x, y, targetId) {
    if (typeof x !== 'number' || typeof y !== 'number') {
      var g = State.game;
      if (!g || !g.players || !targetId) return 1;
      for (var i = 0; i < g.players.length; i++) {
        if (g.players[i].id === targetId && g.players[i].position) {
          x = g.players[i].position.x; y = g.players[i].position.y; break;
        }
      }
      if (typeof x !== 'number' || typeof y !== 'number') return 1; // 召唤物/建筑无法定位
    }
    var p = fxMyCell();
    if (!p) return 1;
    return (Math.abs(p.x - x) + Math.abs(p.y - y)) > FX_FAR_DIST ? 0.34 : 1;
  }

  // v33.00 素材库特效已全部删除：粒子走 Canvas 引擎（fx-engine.js），零图片、零逐帧 setInterval。
  // 保留以下空壳变量仅为 clearAllFxTimers 清理逻辑与旧测试兼容（不再有雪碧图/图片粒子）。

  // v33.00：雪碧图特效全部改为 Canvas 程序化粒子，删除素材库图片与逐帧 setInterval
  var SLASH_COLOR = {
    slash_classic: 'classic', slash_purple: 'purple',
    slash_blue: 'blue', slash_fire: 'fireSlash', blood_hit: 'blood'
  };
  function playSpriteFx(targetId, fxName, opts) {
    if (!window.FX) return;
    var piece = $(`piece-${targetId}`) || $(`summon-${targetId}`) || $(`building-${targetId}`);
    var rect = fxPieceRect(piece);
    if (!rect) return;
    opts = opts || {};
    var boardRect = getBoardRect();
    var cx = rect.left - boardRect.left + rect.width / 2;
    var cy = rect.top - boardRect.top + rect.height / 2;
    if (fxName === 'tornado') {
      var tOpts = { scaleMul: opts.scaleMul || 1, reverse: !!opts.flip };
      if (opts.cls && opts.cls.indexOf('tint-green') >= 0) tOpts.hex = 'heal';
      else if (opts.cls && opts.cls.indexOf('tint-wither') >= 0) tOpts.hex = 'wither';
      window.FX.tornado(cx, cy, tOpts);
    } else if (fxName === 'blood_hit') {
      window.FX.burst(cx, cy, 'blood', 14 * (opts.scaleMul || 1), { angle: opts.rotate ? opts.rotate * Math.PI / 180 : 0, spread: Math.PI * 0.8 });
    } else if (SLASH_COLOR[fxName]) {
      // v33.02 技能期间斩击刀光按角色主色
      window.FX.slash(cx, cy, _fxCharId ? 'char' : SLASH_COLOR[fxName], {
        rotate: opts.rotate || 0, radius: 42 * (opts.scaleMul || 1)
      });
    }
  }

  // v33.00 以棋盘格为中心的粒子特效（炎斩等范围技能用），Canvas 程序化绘制
  function playSpriteFxAtCell(x, y, fxName, opts) {
    if (!window.FX) return;
    var cellEl = document.querySelector('.board-cell[data-x="' + x + '"][data-y="' + y + '"]');
    if (!cellEl) return;
    var rect = cellEl.getBoundingClientRect();
    var boardRect = getBoardRect();
    var cx = rect.left - boardRect.left + rect.width / 2;
    var cy = rect.top - boardRect.top + rect.height / 2;
    opts = opts || {};
    if (fxName === 'tornado') {
      var tOpts = { scaleMul: opts.scaleMul || 1 };
      if (opts.cls && opts.cls.indexOf('tint-green') >= 0) tOpts.hex = 'heal';
      else if (opts.cls && opts.cls.indexOf('tint-wither') >= 0) tOpts.hex = 'wither';
      window.FX.tornado(cx, cy, tOpts);
    } else if (SLASH_COLOR[fxName]) {
      // v33.02 技能期间斩击刀光按角色主色
      window.FX.slash(cx, cy, _fxCharId ? 'char' : SLASH_COLOR[fxName], {
        rotate: opts.rotate || 0, radius: 42 * (opts.scaleMul || 1)
      });
    } else {
      window.FX.burst(cx, cy, _fxCharId ? 'char' : 'fire', 10 * (opts.scaleMul || 1));
    }
  }

  /* ===== v32.59 GOS 关卡怪物演出（苦力怕自爆 / BOSS 强力技能） ===== */
  function pveCellCenter(x, y) {
    var cellEl = document.querySelector('.board-cell[data-x="' + x + '"][data-y="' + y + '"]');
    if (!cellEl) return null;
    var rect = cellEl.getBoundingClientRect();
    var boardRect = getBoardRect();
    return { x: rect.left - boardRect.left + rect.width / 2, y: rect.top - boardRect.top + rect.height / 2, size: rect.width };
  }

  function pveBanner(title, sub, kind) {
    var el = document.createElement('div');
    el.className = 'pve-banner' + (kind ? ' ' + kind : '');
    el.innerHTML = '<div class="pve-banner-title">' + title + '</div>' +
      (sub ? '<div class="pve-banner-sub">' + sub + '</div>' : '');
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2000);
  }

  function pveExplodeFx(d) {
    d = d || {};
    var x = d.x, y = d.y;
    var c = pveCellCenter(x, y);
    if (c) {
      var wave = document.createElement('div');
      wave.className = 'pve-explosion-wave';
      wave.style.left = c.x + 'px';
      wave.style.top = c.y + 'px';
      wave.style.width = (c.size * 3.2) + 'px';
      wave.style.height = (c.size * 3.2) + 'px';
      document.body.appendChild(wave);
      setTimeout(function () { if (wave.parentNode) wave.parentNode.removeChild(wave); }, 900);
      createParticlesAtCell(x, y, 'fire', 16);
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (o, i) {
        setTimeout(function () { createParticlesAtCell(x + o[0], y + o[1], 'fire', 6); }, 70 * (i + 1));
      });
    }
    try { shakeBoard(); hitFlashScreen(); } catch (e) {}
    try { AudioSystem.play('explosion_sfx'); } catch (e) {}
    pveBanner('💥 苦力怕自爆', '范围内造成 ' + (d.damage || 40) + ' 点伤害', 'boom');
  }

  function pveFuseFx(playerId) {
    var piece = $('piece-' + playerId);
    if (!piece) return;
    piece.classList.add('pve-fuse');
    setTimeout(function () { piece.classList.remove('pve-fuse'); }, 1400);
    try { AudioSystem.play('click'); } catch (e) {}
  }

  // v33.09 BOSS 招式视觉主题：按 vfx 分发不同粒子色/光环/演出，不再所有技能共用一套环+条
  var BOSS_VFX_STYLE = {
    chain:      { p: 'wither',    r: 'void' },
    wither:     { p: 'wither',    r: 'void' },
    ink:        { p: 'wither',    r: 'void' },
    page:       { p: 'gold',      r: 'holy' },
    paper:      { p: 'gold',      r: 'holy' },
    drain:      { p: 'blood',     r: 'blood' },
    launch:     { p: 'physical',  r: 'physical' },
    wind:       { p: 'spark',     r: 'physical' },
    sonic:      { p: 'thunder',   r: 'thunder' },
    vortex:     { p: 'purple',    r: 'void' },
    echo:       { p: 'spark',     r: 'arcane' },
    shell:      { p: 'blue',      r: 'ice' },
    fireball:   { p: 'fire',      r: 'fire' },
    lava:       { p: 'fire',      r: 'fire' },
    dragonfire: { p: 'purple',    r: 'void' },
    coin:       { p: 'gold',      r: 'holy' },
    crown:      { p: 'gold',      r: 'holy' },
    gold:       { p: 'gold',      r: 'holy' },
    shield:     { p: 'heal',      r: 'holy' }
  };
  // 在目标格子上挂一个短生命周期的专属特效层（对象池复用）
  function pveBossFxOn(targetId, cls, ms, vars) {
    var c = pieceCenterInLayer(targetId);
    var layer = $('effects-layer');
    if (!c || !layer) return;
    var el = fxTake(layer);
    el.className = cls;
    el.style.left = c.x + 'px';
    el.style.top = c.y + 'px';
    Object.keys(vars || {}).forEach(function (k) { el.style.setProperty(k, vars[k]); });
    parkLater(el, ms || 1000);
  }
  // v33.09 机制专属演出：由 pve_boss_mechanic 事件驱动
  function pveBossMechanicFx(d) {
    d = d || {};
    var vfx = d.vfx || d.mechanic || '';
    var FX = window.FX;
    var tc = pieceCenterInLayer(d.casterId);
    var tt = pieceCenterInLayer(d.targetId);
    try {
      if (vfx === 'chain' || vfx === 'wither' || vfx === 'ink') {
        // 凋灵锁链 / 墨线：施法者→目标的持续牵引光束 + 目标身上缠绕环
        if (tc && tt && FX) FX.beam(tc.x, tc.y, tt.x, tt.y, 'wither');
        pveBossFxOn(d.targetId, 'boss-fx-chain', vfx === 'chain' ? 1800 : 1300);
      } else if (vfx === 'launch') {
        // 击飞：冲击光束 + 目标沿位移向量弹出 + 落点冲击环
        if (tc && tt && FX) FX.beam(tc.x, tc.y, tt.x, tt.y, 'physical');
        var df = d.from, dt = d.to;
        var vx = 0, vy = 0;
        if (df && dt) {
          var a = fxCellCenter(df.x, df.y), b = fxCellCenter(dt.x, dt.y);
          if (a && b) { vx = Math.round(b.x - a.x); vy = Math.round(b.y - a.y); }
        }
        pveBossFxOn(d.targetId, 'boss-fx-launch', 760, { '--kbdx': vx + 'px', '--kbdy': vy + 'px' });
        if (d.steps > 0 && dt && FX) {
          var lc = fxCellCenter(dt.x, dt.y);
          if (lc) FX.ring(lc.x, lc.y, 'physical');
        }
      } else if (vfx === 'vortex') {
        // 牵引：目标处漩涡 + 反向能量束 + 目标被拽向施法者
        if (tt && FX) FX.tornado(tt.x, tt.y, { hex: 'purple' });
        if (tc && tt && FX) FX.beam(tt.x, tt.y, tc.x, tc.y, 'purple');
        var pf = d.from, pt = d.to;
        var px = 0, py = 0;
        if (pf && pt) {
          var pa = fxCellCenter(pf.x, pf.y), pb = fxCellCenter(pt.x, pt.y);
          if (pa && pb) { px = Math.round(pb.x - pa.x); py = Math.round(pb.y - pa.y); }
        }
        pveBossFxOn(d.targetId, 'boss-fx-pull', 820, { '--kbdx': px + 'px', '--kbdy': py + 'px' });
      } else if (vfx === 'sonic') {
        if (tt && FX) FX.ring(tt.x, tt.y, 'thunder');
        pveBossFxOn(d.targetId, 'boss-fx-stun', 1100);
      } else if (vfx === 'coin' || vfx === 'crown' || vfx === 'shield') {
        // 护盾/敛财：施法者身上金色护壳
        if (tc && FX) FX.ring(tc.x, tc.y, 'gold');
        pveBossFxOn(d.casterId, 'boss-fx-shield', 1500);
      } else if (vfx === 'drain') {
        if (tc && tt && FX) FX.beam(tt.x, tt.y, tc.x, tc.y, 'blood');
        pveBossFxOn(d.casterId, 'boss-fx-drain', 1200);
      } else {
        // 印记 / 火球 / 熔岩 / 龙息 / 书页：目标脚下闪烁预警圈
        pveBossFxOn(d.targetId, 'boss-fx-mark', 1400);
      }
      if (vfx === 'launch' || vfx === 'sonic') { try { shakeBoard(); } catch (e) {} }
    } catch (e) {}
  }
  function pveMarkExplodeFx(d) {
    d = d || {};
    var c = fxCellCenter(d.x, d.y);
    var FX = window.FX;
    try { if (c && FX) { FX.ring(c.x, c.y, 'fire'); FX.burst(c.x, c.y, 'fire', 22); } } catch (e) {}
    pveBossFxOn(d.targetId, 'boss-fx-mark-boom', 700);
    try { shakeBoard(); } catch (e) {}
  }
  function pveCurseTickFx(d) {
    d = d || {};
    pveBossFxOn(d.targetId, 'boss-fx-curse-tick', 700);
  }

  function pveBossCastFx(d) {
    d = d || {};
    // v33.02 BOSS 也使用角色专属风格（若 d.playerId 对应角色已登记）
    try {
      var _bcaster = State.game && State.game.players ? State.game.players.find(function (p) { return p.id === d.playerId; }) : null;
      setFxCharId(_bcaster && _bcaster.characterId, 1400);
    } catch (e) {}
    var vfx = d.vfx || '';
    var style = BOSS_VFX_STYLE[vfx] || null;
    var type = style ? style.p : (d.kind === 'nova' ? 'fire' : (d.kind === 'smash' ? 'physical' : 'thunder'));
    // v32.78：首领招式按 skillId 配色，追加蓄力环 / 命中环 / 光束 / 元素粒子
    var kind = style ? style.r : skillVfxKind(d.skillId, d.kind === 'nova' ? 'fire' : null);
    try { spawnVfxRing(d.playerId, kind, 0); } catch (e) {}
    (d.targets || []).forEach(function (t, idx) {
      try { createParticles(t.id, type, 14); } catch (e) {}
      try {
        spawnVfxRing(t.id, kind, 0.08 + idx * 0.05);
        spawnVfxStreak(t.id, kind);
        var ct = pieceCenterInLayer(t.id);
        if (ct && window.FX) window.FX.burst(ct.x, ct.y, type, 10);
      } catch (e2) {}
    });
    // 机制型招式不叠加爆炸音与全屏抖动（交给 pveBossMechanicFx 做更贴合的演出）
    try { if (!vfx) { AudioSystem.play('explosion_sfx'); shakeBoard(); } else { AudioSystem.play('hit2'); } } catch (e) {}
    pveBanner((d.skillIcon || '💢') + ' ' + (d.skillName || '首领技能'), d.toast || '', 'boss');
  }

  function pveBossEnrageFx(d) {
    d = d || {};
    try { hitFlashScreen(); shakeBoard(); } catch (e) {}
    try { AudioSystem.play('victory'); } catch (e) {}
    pveBanner('🔥 ' + (d.name || '首领') + ' 狂暴', d.text || '', 'enrage');
  }

  function createParticlesAtCell(x, y, type, count) {
    if (!isCellInMyVision(Math.round(x), Math.round(y))) return; // v34.15 视野外不显示粒子
    var cellEl = document.querySelector('.board-cell[data-x="' + x + '"][data-y="' + y + '"]');
    if (!cellEl || !window.FX) return;
    count = Math.max(1, Math.round(count * fxFarPenalty(x, y, null))); // v32.89 远处休眠
    var rect = cellEl.getBoundingClientRect();
    var boardRect = getBoardRect();
    var cx = rect.left - boardRect.left + rect.width / 2;
    var cy = rect.top - boardRect.top + rect.height / 2;
    // v33.00 全部走 Canvas 粒子引擎（零图片素材、单帧绘制、无 DOM 节点/定时器）
    // v33.02 技能期间按角色主色染色
    if (_fxCharId) type = 'char';
    window.FX.burst(cx, cy, type, count);
  }

  // v32.49 炎斩月牙型火焰斩击特效：以施法者为中心朝方向扫出弧形火刃
  function createCrescentFlame(playerId, dirX, dirY) {
    var piece = $('piece-' + playerId);
    var layer = $('effects-layer');
    if (!piece || !layer) return;
    var rect = piece.getBoundingClientRect();
    var boardRect = getBoardRect();
    var cs = Math.max(30, rect.width);
    var size = cs * 2.6;
    // v1.0 方向修复：旧写法对 dirX 用了 || 1 兜底，纵向方向把 dirX=0 兜成 1，
    // 月牙会歪 45°，与扇形实际命中格不一致；统一走 fxSkillAngle 保留 0 值。
    var ang = fxSkillAngle(dirX, dirY) + 90; // 月牙弧顶朝向斩击方向
    var el = fxTake();
    el.className = 'crescent-flame-fx';
    el.style.width = size + 'px';
    el.style.height = size + 'px';
    el.style.left = (rect.left - boardRect.left + rect.width / 2 - size / 2) + 'px';
    el.style.top = (rect.top - boardRect.top + rect.height / 2 - size / 2) + 'px';
    el.style.setProperty('--crescent-rot', ang + 'deg');
    layer.appendChild(el);
    parkLater(el, 650);
  }

  function createParticles(targetId, type, count) {
    if (!fxUnitInVision(targetId)) return; // v34.15 视野外不显示粒子
    const rect = fxPieceRect($(`piece-${targetId}`) || $(`summon-${targetId}`) || $(`building-${targetId}`));
    if (!rect || !window.FX) return;
    count = Math.max(1, Math.round(count * fxFarPenalty(undefined, undefined, targetId))); // v32.89 远处休眠
    const boardRect = getBoardRect();
    const cx = rect.left - boardRect.left + rect.width / 2;
    const cy = rect.top - boardRect.top + rect.height / 2;
    // v33.00 全部走 Canvas 粒子引擎
    // v33.02 技能期间按角色主色染色
    if (_fxCharId) type = 'char';
    window.FX.burst(cx, cy, type, count);
  }

  function createAttackBeam(attackerId, targetId) {
    const aRect = fxPieceRect($(`piece-${attackerId}`));
    const tRect = fxPieceRect($(`piece-${targetId}`) || $(`summon-${targetId}`));
    if (!aRect || !tRect) return;

    const boardRect = getBoardRect();
    
    const x1 = aRect.left - boardRect.left + aRect.width / 2;
    const y1 = aRect.top - boardRect.top + aRect.height / 2;
    const x2 = tRect.left - boardRect.left + tRect.width / 2;
    const y2 = tRect.top - boardRect.top + tRect.height / 2;
    
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    
    const beam = fxTake();
    beam.className = 'attack-beam';
    beam.style.left = x1 + 'px';
    beam.style.top = y1 + 'px';
    beam.style.width = len + 'px';
    beam.style.setProperty('--fxang', angle + 'deg');
    
    $('effects-layer').appendChild(beam);
    parkLater(beam, 500);
  }

  // v34.06 水墨破阵：普攻攻击线改为淡墨笔锋（细、毛边、快消，贴合水墨质感）
  function createInkAttackBeam(attackerId, targetId) {
    var aRect = fxPieceRect($('piece-' + attackerId));
    var tRect = fxPieceRect($('piece-' + targetId) || $('summon-' + targetId));
    if (!aRect || !tRect) return;
    var boardRect = getBoardRect();
    var x1 = aRect.left - boardRect.left + aRect.width / 2;
    var y1 = aRect.top - boardRect.top + aRect.height / 2;
    var x2 = tRect.left - boardRect.left + tRect.width / 2;
    var y2 = tRect.top - boardRect.top + tRect.height / 2;
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy);
    var angle = Math.atan2(dy, dx) * 180 / Math.PI;
    var beam = document.createElement('div');
    beam.className = 'ink-attack-beam';
    beam.style.left = x1 + 'px'; beam.style.top = y1 + 'px';
    beam.style.width = len + 'px';
    beam.style.setProperty('--fxang', angle + 'deg');
    $('effects-layer').appendChild(beam);
    setTimeout(function () { if (beam.parentNode) beam.parentNode.removeChild(beam); }, 500);
  }

  // ============ 普攻刀光特效 ============
  // v33.31：心流（A营大招）普攻斩击——替代原 flow_attack.mp4 全屏视频。
  // 以「攻击者→目标」方向画三道冰蓝锐利斩击（FX Canvas 程序化刀光），命中点附加蓝色爆发。
  // 坐标基准统一走 getBoardRect()（未缩放 container）+ 目标 piece 屏幕 rect，保证任意缩放/平移下对齐。
  function playFlowAttackSlash(attackerId, targetId, isCritical) {
    if (!window.FX) return;
    var attacker = $('piece-' + attackerId);
    var target = $('piece-' + targetId) || $('summon-' + targetId);
    if (!target) return;
    var bc = getBoardRect();
    var tr = target.getBoundingClientRect();
    var cx = tr.left - bc.left + tr.width / 2;
    var cy = tr.top - bc.top + tr.height / 2;
    var dirX = 1, dirY = 0;
    if (attacker) {
      var ar = attacker.getBoundingClientRect();
      dirX = cx - (ar.left - bc.left + ar.width / 2);
      dirY = cy - (ar.top - bc.top + ar.height / 2);
    }
    // v1.0 方向修复：纵向斩击时 dirX=0 不能被 || 1 替换成横向分量
    var baseDeg = fxSkillAngle(dirX, dirY);
    var n = isCritical ? 4 : 3;
    for (var i = 0; i < n; i++) {
      var off = (i - (n - 1) / 2) * 24;
      window.FX.slash(cx + off * Math.cos((baseDeg + 90) * Math.PI / 180) * 0.3,
                      cy + off * Math.sin((baseDeg + 90) * Math.PI / 180) * 0.3,
                      i === (n - 1) ? 'spark' : 'ice',
                      { rotate: baseDeg + off, radius: (isCritical ? 56 : 46), width: isCritical ? 11 : 9 });
    }
    window.FX.burst(cx, cy, 'ice', isCritical ? 20 : 14, { speed: 150, spread: Math.PI * 2 });
  }

  function createSwordSlash(attackerId, targetId) {
    var aRect = fxPieceRect($('piece-' + attackerId));
    var tRect = fxPieceRect($('piece-' + targetId) || $('summon-' + targetId));
    if (!aRect || !tRect) return;

    var boardRect = getBoardRect();

    var x1 = aRect.left - boardRect.left + aRect.width / 2;
    var y1 = aRect.top - boardRect.top + aRect.height / 2;
    var x2 = tRect.left - boardRect.left + tRect.width / 2;
    var y2 = tRect.top - boardRect.top + tRect.height / 2;

    var dx = x2 - x1;
    var dy = y2 - y1;
    var angle = Math.atan2(dy, dx) * 180 / Math.PI;

    var slash = fxTake();
    slash.className = 'sword-slash';
    slash.style.left = (x1 - 30) + 'px';
    slash.style.top = (y1 - 30) + 'px';
    slash.style.setProperty('--fxang', angle + 'deg');

    $('effects-layer').appendChild(slash);
    parkLater(slash, 400);
  }

  // ============ 受击爆发特效 ============
  function createImpactBurst(targetId) {
    var rect = fxPieceRect($('piece-' + targetId) || $('summon-' + targetId));
    if (!rect) return;

    var boardRect = getBoardRect();
    var cx = rect.left - boardRect.left + rect.width / 2;
    var cy = rect.top - boardRect.top + rect.height / 2;

    var burst = fxTake();
    burst.className = 'impact-burst';
    burst.style.left = (cx - 20) + 'px';
    burst.style.top = (cy - 20) + 'px';

    $('effects-layer').appendChild(burst);
    parkLater(burst, 450);
  }

  // ============ 流血特效 ============
  function createBloodEffect(targetId) {
    var target = $('piece-' + targetId) || $('summon-' + targetId);
    var rect = fxPieceRect(target);
    if (!rect || !target) return;

    var boardRect = getBoardRect();
    var cx = rect.left - boardRect.left + rect.width / 2;
    var cy = rect.top - boardRect.top + rect.height / 2;

    // 流血粒子（2-3滴向下滴落）
    var count = 2 + Math.floor(Math.random() * 2);
    for (var i = 0; i < count; i++) {
      var drip = fxTake();
      drip.className = 'blood-drip';
      var offX = (Math.random() - 0.5) * rect.width * 0.6;
      var offY = -rect.height * 0.2 + Math.random() * rect.height * 0.4;
      drip.style.left = (cx + offX) + 'px';
      drip.style.top = (cy + offY) + 'px';
      drip.style.animationDelay = (Math.random() * 0.2) + 's';
      $('effects-layer').appendChild(drip);
      parkLater(drip, 1000);
    }

    // 流血脉冲覆盖
    var bleed = fxTake();
    bleed.className = 'bleeding-overlay';
    target.appendChild(bleed);
    parkLater(bleed, 1000);
  }

  // ============ 技能光束特效 ============
  function createSkillBeam(attackerId, targetId, style) {
    const attacker = $(`piece-${attackerId}`);
    const target = $(`piece-${targetId}`) || $(`summon-${targetId}`);
    if (!attacker || !target) return;
    
    const aRect = attacker.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    const boardRect = getBoardRect();
    
    const x1 = aRect.left - boardRect.left + aRect.width / 2;
    const y1 = aRect.top - boardRect.top + aRect.height / 2;
    const x2 = tRect.left - boardRect.left + tRect.width / 2;
    const y2 = tRect.top - boardRect.top + tRect.height / 2;
    
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    
    const beam = fxTake();
    beam.className = 'skill-beam ' + (style || 'damage');
    beam.style.left = x1 + 'px';
    beam.style.top = y1 + 'px';
    beam.style.width = len + 'px';
    beam.style.setProperty('--fxang', angle + 'deg');
    
    $('effects-layer').appendChild(beam);
    parkLater(beam, 700);
  }

  // ============ 技能AOE爆发 ============
  function createSkillAOE(playerId, size, style) {
    const piece = $(`piece-${playerId}`);
    if (!piece) return;
    
    const rect = piece.getBoundingClientRect();
    const boardRect = getBoardRect();
    const cx = rect.left - boardRect.left + rect.width / 2;
    const cy = rect.top - boardRect.top + rect.height / 2;
    
    var burst = fxTake();
    burst.className = 'skill-aoe-burst ' + (style || 'damage');
    burst.style.left = (cx - size / 2) + 'px';
    burst.style.top = (cy - size / 2) + 'px';
    burst.style.width = size + 'px';
    burst.style.height = size + 'px';
    
    $('effects-layer').appendChild(burst);
    parkLater(burst, 800);
  }

  // 在指定格子上显示AOE爆炸特效
  function createSkillAOEAtCell(x, y, size, style) {
    var boardRect = getBoardRect();
    var cellSize = State.cellSize || 50;
    var _fc = fxCellCenter(x, y);
    var cx = _fc.x;
    var cy = _fc.y;
    
    var burst = fxTake();
    burst.className = 'skill-aoe-burst ' + (style || 'damage');
    burst.style.left = (cx - size / 2) + 'px';
    burst.style.top = (cy - size / 2) + 'px';
    burst.style.width = size + 'px';
    burst.style.height = size + 'px';
    
    $('effects-layer').appendChild(burst);
    parkLater(burst, 800);
  }

  // ============ 技能图标弹出 ============
  function createSkillIconPopup(x, y, icon) {
    var boardRect = getBoardRect();
    var cellSize = State.cellSize || 50;
    var _fc = fxCellCenter(x, y);
    var cx = _fc.x;
    var cy = _fc.y;
    
    // v33.00 技能弹出图标改自绘 SVG（保留对象池回收，零图片素材）
    var el = fxTake();
    el.className = 'skill-icon-popup skill-glyph';
    el.innerHTML = skillGlyph(icon, '');
    el.style.left = (cx - 25) + 'px';
    el.style.top = (cy - 25) + 'px';

    $('effects-layer').appendChild(el);
    parkLater(el, 1000);
    // 叠加一圈 Canvas 粒子强化"技能释放"表现
    if (window.FX) window.FX.ring(cx, cy, _fxCharId ? 'char' : 'energy', { speed: 120 }); // v33.02 技能弹出环按角色色
  }

  function createSkillIconPopupById(targetId, icon) {
    var piece = $(`piece-${targetId}`) || $(`summon-${targetId}`);
    if (!piece) return;
    
    var rect = piece.getBoundingClientRect();
    var boardRect = getBoardRect();
    var cx = rect.left - boardRect.left + rect.width / 2;
    var cy = rect.top - boardRect.top + rect.height / 2;
    
    // v33.00 自绘 SVG 弹出图标 + Canvas 能量环
    var el = fxTake();
    el.className = 'skill-icon-popup skill-glyph';
    el.innerHTML = skillGlyph(icon, '');
    el.style.left = (cx - 25) + 'px';
    el.style.top = (cy - 25) + 'px';

    $('effects-layer').appendChild(el);
    parkLater(el, 1000);
    if (window.FX) window.FX.ring(cx, cy, _fxCharId ? 'char' : 'energy', { speed: 120 }); // v33.02 技能弹出环按角色色
  }

  // ============ 护盾特效 ============
  function createShieldEffect(x, y) {
    var boardRect = getBoardRect();
    var cellSize = State.cellSize || 50;
    var _fc = fxCellCenter(x, y);
    var cx = _fc.x;
    var cy = _fc.y;
    
    var el = fxTake();
    el.className = 'shield-effect';
    el.style.left = (cx - 30) + 'px';
    el.style.top = (cy - 30) + 'px';
    
    $('effects-layer').appendChild(el);
    parkLater(el, 1100);
  }

  function createShieldEffectById(targetId) {
    var piece = $(`piece-${targetId}`);
    if (!piece) return;
    
    var rect = piece.getBoundingClientRect();
    var boardRect = getBoardRect();
    var cx = rect.left - boardRect.left + rect.width / 2;
    var cy = rect.top - boardRect.top + rect.height / 2;
    
    var el = fxTake();
    el.className = 'shield-effect';
    el.style.left = (cx - 30) + 'px';
    el.style.top = (cy - 30) + 'px';
    
    $('effects-layer').appendChild(el);
    parkLater(el, 1100);
  }

  // ============ 传送特效 ============
  // ============ v32.83 李蝶二号分身：暗影 / 溅血 / 劲风 演出 ============
  // 暗影残影
  function createL2ShadowTrail(x, y, scale) {
    if (!$('effects-layer')) return;
    var el = fxTake();
    el.className = 'l2-shadow-trail';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    if (scale) el.style.transform = 'scale(' + scale + ')';
    $('effects-layer').appendChild(el);
    parkLater(el, 560);
  }
  // 劲风环
  function createL2WindRing(x, y) {
    if (!$('effects-layer')) return;
    var el = fxTake();
    el.className = 'l2-wind-ring';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    $('effects-layer').appendChild(el);
    parkLater(el, 540);
  }
  // 溅血
  function createL2BloodSplash(x, y, count) {
    if (!$('effects-layer')) return;
    var n = count || 3;
    for (var i = 0; i < n; i++) {
      (function(idx) {
        setTimeout(function() {
          var el = fxTake();
          el.className = 'l2-blood-splash';
          el.style.left = (x + (Math.random() * 16 - 8)) + 'px';
          el.style.top = (y + (Math.random() * 16 - 8)) + 'px';
          $('effects-layer').appendChild(el);
          parkLater(el, 600);
        }, idx * 55);
      })(i);
    }
  }
  // 暗影双生
  function createL2ShadowTwin(x, y) {
    if (!$('effects-layer')) return;
    var el = fxTake();
    el.className = 'l2-shadow-twin';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    $('effects-layer').appendChild(el);
    parkLater(el, 860);
  }
  // 刀锋剑气（沿方向飞行的刀光）
  function createL2BladeWave(x, y, dirX, dirY) {
    if (!$('effects-layer')) return;
    var el = fxTake();
    el.className = 'l2-blade-wave';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    var ang = fxSkillAngle(dirX, dirY); // v1.0 统一方向角度（(0,0) 才兜底朝右）
    // v32.86 修复：旋转角度走 CSS 变量 --l2ang。之前写内联 transform 会被
    // @keyframes l2BladeWave 的 scaleX 覆盖，导致剑气永远水平朝右不随方向旋转
    el.style.setProperty('--l2ang', ang + 'deg');
    $('effects-layer').appendChild(el);
    parkLater(el, 460);
  }
  // 宽3格命中带标记
  function createL2BladeMark(x, y) {
    var cellEl = document.querySelector('.board-cell[data-x="' + x + '"][data-y="' + y + '"]');
    if (!cellEl) return;
    var el = document.createElement('div');
    el.className = 'l2-blade-mark';
    cellEl.appendChild(el);
    setTimeout(function() { el.remove(); }, 600);
  }
  // v32.84 一闪·原地暗影虚影（挂在起点格，淡入→脉动→淡出约2.4s）
  function createL2ShadowPhantom(x, y) {
    var cellEl = document.querySelector('.board-cell[data-x="' + x + '"][data-y="' + y + '"]');
    if (!cellEl) return;
    cellEl.querySelectorAll('.l2-shadow-phantom').forEach(function(old) { old.remove(); });
    var el = document.createElement('div');
    el.className = 'l2-shadow-phantom';
    cellEl.appendChild(el);
    setTimeout(function() { el.remove(); }, 2450);
  }
  // 取棋盘格中心坐标（相对 effects-layer）
  function l2CellCenter(x, y) {
    var cellEl = document.querySelector('.board-cell[data-x="' + x + '"][data-y="' + y + '"]');
    if (!cellEl) return null;
    var rect = cellEl.getBoundingClientRect();
    var boardRect = getBoardRect();
    return { x: rect.left - boardRect.left + rect.width / 2, y: rect.top - boardRect.top + rect.height / 2 };
  }
  // v33.25 龙骨炮激光坐标兜底：服务端射线终点可能落在半格（如 7.5），
  // Math.round(7.5)=8 会越出 8x8 棋盘，l2CellCenter 返回 null 导致整条激光不显示。
  // 这里把坐标夹到实际棋盘范围，保证激光始终有落点。
  function l2CellCenterClamped(pos) {
    if (!pos) return null;
    var board = State.game && State.game.board;
    var maxX = (board && board[0] && board[0].length) ? board[0].length - 1 : 7;
    var maxY = (board && board.length) ? board.length - 1 : 7;
    var x = Math.max(0, Math.min(maxX, Math.round(pos.x)));
    var y = Math.max(0, Math.min(maxY, Math.round(pos.y)));
    return l2CellCenter(x, y);
  }
  // v34.15 精确格坐标：保留服务端下发的半格坐标（如 7.5），在相邻格中心间线性插值，
  // 不再靠 Math.round 取整到越界格导致激光/粒子偏移一格；结果夹到棋盘容器内。
  function l2CellCenterPrecise(pos) {
    if (!pos || typeof pos.x !== 'number' || typeof pos.y !== 'number') return null;
    var board = State.game && State.game.board;
    var maxX = (board && board[0] && board[0].length) ? board[0].length - 1 : 7;
    var maxY = (board && board.length) ? board.length - 1 : 7;
    var x = Math.max(0, Math.min(maxX, pos.x));
    var y = Math.max(0, Math.min(maxY, pos.y));
    var x0 = Math.floor(x), y0 = Math.floor(y);
    var x1 = Math.min(maxX, x0 + 1), y1 = Math.min(maxY, y0 + 1);
    var fx = x - x0, fy = y - y0;
    var c00 = l2CellCenter(x0, y0);
    if (!c00) return null;
    var c10 = fx ? l2CellCenter(x1, y0) : null;
    var c01 = fy ? l2CellCenter(x0, y1) : null;
    var topX = c10 ? c00.x + (c10.x - c00.x) * fx : c00.x;
    var topY = c10 ? c00.y + (c10.y - c00.y) * fx : c00.y;
    var botX = c01 ? c00.x + (c01.x - c00.x) * fx : topX;
    var botY = c01 ? c00.y + (c01.y - c00.y) * fx : topY;
    return fxClampBoardPoint({
      x: topX + (botX - topX) * fy,
      y: topY + (botY - topY) * fy
    });
  }
  // 取棋子中心坐标（相对 effects-layer）
  function l2PieceCenter(id) {
    var piece = $('piece-' + id);
    if (!piece) return null;
    var rect = piece.getBoundingClientRect();
    var boardRect = getBoardRect();
    if (getComputedStyle(piece).display === 'none') return null;
    return fxClampBoardPoint({ x: rect.left - boardRect.left + rect.width / 2, y: rect.top - boardRect.top + rect.height / 2 });
  }

  // ============ v34.08 极简线条+粒子统一演出 ============
  // 所有角色特效在极简模式下收敛到这一条路径：一条极简划痕线 + 一簇粒子，
  // 零新增 DOM 节点、零新增定时器，彻底消除多角色连招时的 DOM 堆积卡顿。
  function playMinimalFx(d) {
    if (!d || !d.event || !window.FX || !window.FX.minimal) return;
    if (!fxEventInVision(d)) return;
    var ev = d.event;
    // 事件类型 → 粒子颜色（复用 fx-engine 既有调色）
    var type = 'classic';
    if (/fire|flame|burn|meteor/.test(ev)) type = 'fire';
    else if (/ice|frost|snow|chill/.test(ev)) type = 'ice';
    else if (/thunder|lightning|bolt|thunder/.test(ev)) type = 'thunder';
    else if (/nature|heal|leaf|poison/.test(ev)) type = 'nature';
    else if (/wither|dark|void|black/.test(ev)) type = 'wither';
    else if (/blood|chara|blade/.test(ev)) type = 'blood';
    else if (/gold|holy|light/.test(ev)) type = 'gold';
    // v34.15 视野裁剪 + 精确落点：只保留视野内的端点，半格坐标线性插值，再夹进棋盘
    var hasCoords = fxEventVisPoints(d).length > 0;
    var a = null, b = null;
    if (d.from && fxPosInVision(d.from)) a = l2CellCenterPrecise(d.from);
    if (d.to && fxPosInVision(d.to)) b = l2CellCenterPrecise(d.to);
    if (!a && d.ownerId && fxUnitInVision(d.ownerId)) a = l2PieceCenter(d.ownerId);
    if (!b && d.targetId && fxUnitInVision(d.targetId)) b = l2PieceCenter(d.targetId);
    if (!a && d.playerId && fxUnitInVision(d.playerId)) a = l2PieceCenter(d.playerId);
    // v34.16：仅下发 x/y 的特效（光球/落点类）也要有落点，不能因缺 from/to 而丢失
    if (!a && !b && typeof d.x === 'number' && typeof d.y === 'number' && fxPosInVision({ x: d.x, y: d.y })) {
      a = l2CellCenterPrecise({ x: d.x, y: d.y });
    }
    a = fxClampBoardPoint(a); b = fxClampBoardPoint(b);
    if (!a && !b) {
      if (hasCoords) return; // 所有落点都在视野外 → 完全不显示
      var br = getBoardRect();
      a = fxClampBoardPoint({ x: br.width / 2, y: br.height / 2 });
      if (!a) return;
    }
    var cx = b ? b.x : a.x;
    var cy = b ? b.y : a.y;
    if (a && b && (a.x !== b.x || a.y !== b.y)) {
      window.FX.minimal({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, cx: b.x, cy: b.y, type: type });
    } else {
      window.FX.minimal({ cx: cx, cy: cy, type: type });
    }
  }
  window.playMinimalFx = playMinimalFx;

  // ============ v34.10 NULL 黑暗君主：黑色雾气（轻量粒子 + 单个池化 DOM） ============
  // 雾气节点走对象池，整局清场由 clearAllFxTimers → fxClearPools 统一处理，不留孤儿节点。
  function spawnNullMistAt(p, size, ms) {
    if (!p) return;
    var layer = $('effects-layer');
    if (!layer) return;
    var el = fxTake(layer);
    if (!el) return;
    el.className = 'null-mist-fx';
    el.style.left = (p.x - size / 2) + 'px';
    el.style.top = (p.y - size / 2) + 'px';
    el.style.width = size + 'px';
    el.style.height = size + 'px';
    parkLater(el, ms || 1000);
  }
  function spawnNullMistCell(x, y, size, ms) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (!isCellInMyVision(Math.round(x), Math.round(y))) return; // v34.15 视野外黑雾不显示
    spawnNullMistAt(l2CellCenterClamped({ x: x, y: y }), size || 160, ms);
    try { createParticlesAtCell(x, y, 'wither', 8); } catch (e) {}
  }
  function spawnNullMistOn(playerId, size, ms) {
    if (!playerId || !fxUnitInVision(playerId)) return;
    spawnNullMistAt(pieceCenterInLayer(playerId), size || 160, ms);
    try { createParticlesById(playerId, 'wither', 8); } catch (e) {}
  }
  window.spawnNullMistCell = spawnNullMistCell;
  window.spawnNullMistOn = spawnNullMistOn;

  // fx_event 轻量演出：湮灭层数变化 / 引爆 / 减CD / 位移 / 君临
  function playNullFx(d) {
    if (!d || !d.event || !fxEventInVision(d)) return;
    var ev = d.event;
    if (ev === 'null_smoke') {
      if (d.from) spawnNullMistCell(d.from.x, d.from.y, 140, 900);
      if (d.to) spawnNullMistCell(d.to.x, d.to.y, 170, 1100);
      if (d.playerId) spawnNullMistOn(d.playerId, 130, 900);
    } else if (ev === 'null_spread') {
      spawnNullMistCell(d.x, d.y, 240, 1000);
    } else if (ev === 'null_reign') {
      spawnNullMistOn(d.playerId, 260, 1500);
    } else if (ev === 'null_nihil_apply') {
      spawnNullMistOn(d.targetId, 110, 700);
      showSkillFloatText(d.targetId, '🌑湮灭×' + (d.stacks || 0), 'skill-damage');
    } else if (ev === 'null_nihil_burst') {
      spawnNullMistOn(d.targetId, 150, 800);
      if (d.damage > 0) showSkillFloatText(d.targetId, '💥' + d.damage + '真伤', 'skill-damage');
    } else if (ev === 'null_cd_reduce') {
      showSkillFloatText(d.playerId, '⏱️CD-1', 'skill-shield');
    }
  }
  window.playNullFx = playNullFx;

  // ============ v34.11 恐惧魔王：红紫特效（池化 DOM + 极简粒子） ============
  function spawnDreadOrbAt(p, size, cls, ms) {
    if (!p) return;
    var layer = $('effects-layer');
    if (!layer) return;
    var el = fxTake(layer);
    if (!el) return;
    el.className = cls || 'dread-orb-fx';
    el.style.left = (p.x - size / 2) + 'px';
    el.style.top = (p.y - size / 2) + 'px';
    el.style.width = size + 'px';
    el.style.height = size + 'px';
    parkLater(el, ms || 800);
  }
  function spawnDreadLaser(a, b, ms, delay) {
    a = fxClampBoardPoint(a); b = fxClampBoardPoint(b); // v34.15 落点夹进棋盘
    if (!a || !b) return;
    var layer = $('effects-layer');
    if (!layer) return;
    var dx = b.x - a.x, dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < 2) return;
    var el = fxTake(layer);
    if (!el) return;
    el.className = 'dread-laser-fx';
    el.style.left = a.x + 'px';
    el.style.top = a.y + 'px';
    el.style.width = len + 'px';
    el.style.setProperty('--fxang', Math.atan2(dy, dx) * 180 / Math.PI + 'deg');
    el.style.setProperty('--fxdelay', (delay || 0) + 'ms');
    parkLater(el, (ms || 520) + (delay || 0));
  }
  // v34.22 恐惧魔王【死亡弹反】专属演出（极简模式下也保留；全部走 fxTake/parkLater 对象池）
  // ① 弹反成功：暗影爆环 + 瞳孔印记 + 跳字；② 双发黑色穿透激光：两侧发射点暗焰 + 错峰黑激光 + 命中粒子
  function playDreadParryFx(d) {
    if (!d || !d.event) return false;
    var ev = d.event;
    if (ev !== 'dread_parry_success' && ev !== 'dread_laser') return false;
    if (!fxEventInVision(d)) return true;
    try {
      if (ev === 'dread_parry_success') {
        if (d.playerId && fxUnitInVision(d.playerId)) {
          var p = pieceCenterInLayer(d.playerId);
          if (p) {
            spawnDreadParryBurst(p);
            try { createParticles(d.playerId, 'wither', 10); } catch (e) {}
            showSkillFloatText(d.playerId, '🖤 死亡弹反!', 'skill-damage');
          }
        }
        try { AudioSystem.play('deflect'); } catch (e) {}
        return true;
      }
      // dread_laser：与 playDreadFx 相同的视野裁剪，保留双发错峰的黑色穿透激光
      var a = (d.from && fxPosInVision(d.from)) ? l2CellCenterClamped(d.from) : null;
      var b = (d.to && fxPosInVision(d.to)) ? l2CellCenterClamped(d.to) : null;
      if (!a && d.playerId && fxUnitInVision(d.playerId)) a = pieceCenterInLayer(d.playerId);
      if (!a && d.targetId && fxUnitInVision(d.targetId)) a = pieceCenterInLayer(d.targetId);
      if (!b && d.targetId && fxUnitInVision(d.targetId)) b = pieceCenterInLayer(d.targetId);
      a = fxClampBoardPoint(a); b = fxClampBoardPoint(b);
      if (a) spawnDreadOrbAt(a, 88, 'dread-parry-origin-fx', 420);
      if (a && b) {
        spawnDreadLaser(a, b, 620, d.shot === 1 ? 110 : 0);
        if (d.to && fxPosInVision(d.to)) createParticlesAtCell(d.to.x, d.to.y, 'wither', 8);
      }
      return true;
    } catch (e) { return false; }
  }
  function spawnDreadParryBurst(p) {
    var layer = $('effects-layer');
    if (!layer || !p) return;
    var ring = fxTake(layer);
    if (ring) {
      ring.className = 'dread-parry-ring-fx';
      ring.style.left = p.x + 'px';
      ring.style.top = p.y + 'px';
      parkLater(ring, 560);
    }
    var core = fxTake(layer);
    if (core) {
      core.className = 'dread-parry-burst-fx';
      core.style.left = p.x + 'px';
      core.style.top = p.y + 'px';
      parkLater(core, 640);
    }
  }
  window.playDreadParryFx = playDreadParryFx;

  function playDreadFx(d) {
    if (!d || !d.event || !fxEventInVision(d)) return;
    var ev = d.event;
    try {
      if (ev === 'dread_orb') {
        if (fxPosInVision({ x: d.x, y: d.y })) spawnDreadOrbAt(l2CellCenterClamped({ x: d.x, y: d.y }), 220, 'dread-orb-fx', 850);
        createParticlesAtCell(d.x, d.y, 'blood', 12);
      } else if (ev === 'dread_hand') {
        if (fxPosInVision({ x: d.x, y: d.y })) spawnDreadOrbAt(l2CellCenterClamped({ x: d.x, y: d.y }), 150, 'dread-hand-fx', 750);
        createParticlesAtCell(d.x, d.y, 'wither', 10);
      } else if (ev === 'dread_gaze') {
        if (fxUnitInVision(d.targetId)) spawnDreadOrbAt(pieceCenterInLayer(d.targetId), 180, 'dread-eye-fx', 1100);
        showSkillFloatText(d.targetId, '👁️恐惧凝视', 'skill-damage');
      } else if (ev === 'dread_fear_stack') {
        if (fxUnitInVision(d.targetId)) spawnDreadOrbAt(pieceCenterInLayer(d.targetId), 110, 'dread-eye-fx', 600);
        showSkillFloatText(d.targetId, '👁️恐惧×' + (d.stacks || 0), 'skill-damage');
      } else if (ev === 'dread_laser') {
        // v34.13 激光从两侧垂直地块发射，优先使用服务端下发的 from 坐标
        var a = l2CellCenterClamped(d.from) || pieceCenterInLayer(d.playerId);
        var b = l2CellCenterClamped(d.to);
        // v34.15 视野裁剪：发射点/终点若在视野外则裁剪到另一端，避免激光穿出暗区
        if (d.from && !fxPosInVision(d.from)) a = b ? b : null;
        if (d.to && !fxPosInVision(d.to)) b = a ? a : null;
        spawnDreadLaser(a, b, 520);
      } else if (ev === 'dread_hell_enter') {
        spawnDreadOrbAt(pieceCenterInLayer(d.targetId), 260, 'dread-eye-fx', 1400);
        showToast('👁️ 恐惧之眼：进入地狱空间单挑！', 'error');
      } else if (ev === 'dread_hell_end') {
        showToast('👁️ 地狱决斗结束，胜者返回主战场', 'info');
      } else if (ev === 'hell_attack') {
        createParticles(d.targetId, 'blood', 8);
      }
    } catch (e) {}
  }
  window.playDreadFx = playDreadFx;

  // ============ v34.18 时间行者：极简时空演出（视野外过滤） ============
  function playTimeTravelerFx(d) {
    if (!d || !d.event || !fxEventInVision(d)) return;
    var ev = d.event;
    try {
      if (ev === 'tt_time_jump') {
        createSkillAOE(d.playerId, 200, 'magic');
        showSkillFloatText(d.playerId, '⏳时间穿梭', 'skill-damage');
      } else if (ev === 'tt_portal_open') {
        if (fxPosInVision({ x: d.x, y: d.y })) {
          spawnDreadOrbAt(l2CellCenterClamped({ x: d.x, y: d.y }), 120, 'dread-eye-fx', 1100);
          createParticlesAtCell(d.x, d.y, 'ice', 10);
        }
        showSkillFloatText(d.playerId, '🌀传送门开启', 'skill-movement');
      } else if (ev === 'tt_portal_use') {
        if (d.to && fxPosInVision(d.to)) spawnDreadOrbAt(l2CellCenterClamped(d.to), 130, 'dread-eye-fx', 900);
        if (d.from && fxPosInVision(d.from)) createParticlesAtCell(d.from.x, d.from.y, 'ice', 8);
        showSkillFloatText(d.playerId, '🌀空间跃迁', 'skill-movement');
      } else if (ev === 'tt_rewind_heal') {
        createSkillAOE(d.playerId, 200, 'shield');
        showSkillFloatText(d.playerId, '💠时光倒流', 'skill-heal');
      } else if (ev === 'tt_chaos_timeline') {
        createSkillAOE(d.playerId, 280, 'ultimate');
        showSkillFloatText(d.playerId, '🕰️错乱时空', 'skill-ultimate');
        showToast('🕰️ 错乱时空：倒流至第 ' + (d.round || 0) + ' 回合，友军刷新大招并恢复30%生命', 'info');
      }
    } catch (e) {}
  }
  window.playTimeTravelerFx = playTimeTravelerFx;

  // ============ v33.17 传说之下联动·Sans 轻量演出事件 ============
  // v33.91 Sans 大招专用演出层：优先挂 #sans-ult-layer（粒子之上/飘字之下），
  // 无该层时回落 effects-layer，兼容老测试夹具。
  function sansUltLayer() {
    return $('sans-ult-layer') || $('effects-layer');
  }
  // 参考用户视频：中心蓝色能量球向四周放射多道冰蓝光束（Gaster Blaster），外加白色骨刺。
  function playSansFx(d) {
    if (!d || !d.event) return;
    var ev = d.event;
    if (ev === 'sans_blaster') {
      (function () {
        var a = l2CellCenterClamped(d.from);
        var b = l2CellCenterClamped(d.to);
        if (!a) { var oc = $('piece-' + d.ownerId); if (oc) a = l2PieceCenter(d.ownerId); }
        // 兜底：棋盘 DOM 尚未就绪时用棋盘矩形中心，避免激光整条消失
        if (!a || !b) {
          var br = getBoardRect();
          if (br) {
            if (!a) a = { x: br.width / 2, y: br.height / 2 };
            if (!b) b = { x: br.width / 2, y: br.height / 2 };
          }
        }
        if (!a || !b) return;
        // v33.20 两段式：先召唤/蓄能（骷髅张口 + 目标点蓝色能量漩涡），再射出粗蓝白激光
        clearSansBlasterRing(d.to);
        var fxLayer = sansUltLayer(); // v33.91 大招挂专用演出层，图层不再被粒子/飘字切碎
        var dx = b.x - a.x, dy = b.y - a.y;
        var len = Math.sqrt(dx * dx + dy * dy) || 1;
        var ang = Math.atan2(dy, dx) * 180 / Math.PI;
        if (fxLayer) {
          // ① 召唤：发射点手绘骷髅炮头，炮口朝目标
          var gb = document.createElement('div');
          gb.className = 'sans-gb-ghost gb-firing';
          gb.innerHTML = gbSkullHtml();
          gb.style.left = a.x + 'px'; gb.style.top = a.y + 'px';
          gb.style.setProperty('--fxang', ang + 'deg');
          fxLayer.appendChild(gb);
          setTimeout(function () { if (gb.parentNode) gb.parentNode.removeChild(gb); }, 560);
          // ② 蓄能：命中点蓝色能量漩涡
          var orb = document.createElement('div');
          orb.className = 'sans-energy-orb';
          orb.style.left = b.x + 'px'; orb.style.top = b.y + 'px';
          fxLayer.appendChild(orb);
          setTimeout(function () { if (orb.parentNode) orb.parentNode.removeChild(orb); }, 640);
          // ③ 发射：蓄能 170ms 后粗蓝白光柱 + 白色内芯
          setTimeout(function () {
            try {
              var beam = document.createElement('div');
              beam.className = 'sans-gb-beam' + (d.fromUlt ? ' ult' : '');
              beam.style.left = a.x + 'px'; beam.style.top = a.y + 'px';
              beam.style.width = Math.max(40, len + 30) + 'px';
              beam.style.setProperty('--fxang', ang + 'deg');
              fxLayer.appendChild(beam);
              var core = document.createElement('div');
              core.className = 'sans-gb-beam-core';
              core.style.left = a.x + 'px'; core.style.top = a.y + 'px';
              core.style.width = beam.style.width;
              core.style.setProperty('--fxang', ang + 'deg');
              fxLayer.appendChild(core);
              // v33.21 大招齐射：多重副光束（不同角度/宽度的蓝白光柱）+ 中心汇聚爆发
              var extra = [];
              if (d.fromUlt) {
                var subDefs = [
                  { off: -5, w: 0.9, cls: '' }, { off: 5, w: 0.86, cls: '' },
                  { off: -11, w: 0.62, cls: ' ultra' }, { off: 11, w: 0.62, cls: ' ultra' }
                ];
                subDefs.forEach(function (sd) {
                  var sb = document.createElement('div');
                  sb.className = 'sans-gb-beam sub' + sd.cls;
                  sb.style.left = a.x + 'px'; sb.style.top = a.y + 'px';
                  sb.style.width = Math.round(Math.max(40, len + 30) * sd.w) + 'px';
                  sb.style.setProperty('--fxang', (ang + sd.off) + 'deg');
                  fxLayer.appendChild(sb); extra.push(sb);
                });
                scheduleSansJudgeNova(b.x, b.y);
              }
              setTimeout(function () {
                if (beam.parentNode) beam.parentNode.removeChild(beam);
                if (core.parentNode) core.parentNode.removeChild(core);
                extra.forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); });
              }, 1150); // v33.23 激光先变大后变小（≈1.05s），覆盖5段×0.2s字幕
            } catch (e) {}
            // v33.25 已移除旧粒子小激光（window.FX.beam 连发）：只保留下方
            // 「先变大后变小」的粗蓝白光柱 sans-gb-beam + 白色内芯，避免两套激光叠加闪烁。
          }, 170);
        }
        // v33.23 每段伤害间隔 0.2 秒：逐段弹出伤害字幕（服务端 noFloat 关闭了通用去重跳字）
        try {
          var segs = d.segments || [];
          if (segs.length) {
            segs.forEach(function (seg) {
              var dmgs = seg.dmgs || [];
              dmgs.forEach(function (val, k) {
                setTimeout(function () {
                  try { showFloatText(seg.id, '-' + val, 'float-elem-lightning'); } catch (e) {}
                }, 170 + k * 200); // 与激光同步：170ms 蓄能后，每 0.2s 一段
              });
            });
          }
        } catch (e) {}
        // 龙骨炮 Dom 光环
        var el = document.createElement('div');
        el.className = 'sans-blaster-glow' + (d.fromUlt ? ' ult' : '');
        el.style.left = a.x + 'px'; el.style.top = a.y + 'px';
        if (fxLayer) { fxLayer.appendChild(el); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 700); }
        shakeBoard();
      })();
      try { AudioSystem.play('lightning'); } catch (e) {}
      return;
    }
    // v33.25 大招命中：目标周围召唤一圈白色骷髅炮台（炮口朝内），蓄力一个大回合后齐射
    if (ev === 'sans_blaster_summon') {
      (function () {
        var fxLayer = sansUltLayer(); // v33.91 审判炮阵挂专用演出层
        if (!fxLayer || !d.blasters || !d.blasters.length) return;
        // v33.23 审判龙骨炮：旋转圆状特效，围绕目标棋子（屏幕坐标），不再绑定地图格子
        var center = (d.targetId && l2PieceCenter(d.targetId))
          || (d.center && l2CellCenter(Math.round(d.center.x), Math.round(d.center.y)))
          || l2PieceCenter(d.ownerId);
        if (!center) return;
        var ring = document.createElement('div');
        ring.className = 'sans-blaster-ring sans-judge-orbit';
        ring.style.left = center.x + 'px'; ring.style.top = center.y + 'px';
        if (d.center) ring.dataset.center = Math.round(d.center.x) + ',' + Math.round(d.center.y);
        fxLayer.appendChild(ring);
        // 旋转圆盘：6 发主炮沿圆周均布、炮口朝内，整圈持续旋转
        var orbit = document.createElement('div');
        orbit.className = 'sans-orbit-disc';
        ring.appendChild(orbit);
        var R = 46; // 圆半径(px)，与目标棋子大小相称
        var n = d.blasters.length;
        for (var i = 0; i < n; i++) {
          var a = (Math.PI * 2 / n) * i;
          var px = Math.cos(a) * R, py = Math.sin(a) * R;
          // 炮口朝向圆心：容器已把「下」转为右，这里叠加朝内角度
          var inward = Math.atan2(-py, -px) * 180 / Math.PI;
          var gb = document.createElement('div');
          gb.className = 'sans-gb-ghost gb-ring-member gb-charging';
          gb.innerHTML = gbSkullHtml();
          gb.style.left = px + 'px'; gb.style.top = py + 'px';
          gb.style.setProperty('--fxang', inward + 'deg');
          gb.style.animationDelay = (i * 50) + 'ms';
          orbit.appendChild(gb);
          // 每发主炮内侧叠一枚更小的骷髅（圆状层次感）
          var sub = document.createElement('div');
          // v33.31：补 gb-sub 类名——CSS 的 gbSubOrbit 动画/--gb-scale 只匹配 .gb-sub，
          // 旧版只有 gb-orbit-sub 导致副骷髅按全尺寸显示、层次错乱。
          sub.className = 'sans-gb-ghost gb-ring-member gb-charging gb-orbit-sub gb-sub';
          sub.innerHTML = gbSkullHtml();
          sub.style.left = (px * 0.66) + 'px'; sub.style.top = (py * 0.66) + 'px';
          sub.style.setProperty('--fxang', inward + 'deg');
          sub.style.setProperty('--gb-scale', '0.58');
          sub.style.animationDelay = (i * 50 + 130) + 'ms';
          orbit.appendChild(sub);
        }
        // 中心审判之眼能量漩涡
        var orb = document.createElement('div');
        orb.className = 'sans-energy-orb charging sans-judge-core';
        orb.style.left = '0px'; orb.style.top = '0px';
        ring.appendChild(orb);
        // 旋转光环（淡蓝圆环轨迹）
        var halo = document.createElement('div');
        halo.className = 'sans-orbit-halo';
        ring.appendChild(halo);
        // 兜底清理：若下回合事件未到（如房间提前结束），5 秒后自行淡出
        setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 5000);
        showToast('💀 审判龙骨炮旋转降临——蓄力一轮后齐射！', 'error');
      })();
      try { AudioSystem.play('magic3'); } catch (e) {}
      return;
    }
    // v33.20 骨刺每回合推进：骨头滑行 + 拖尾
    if (ev === 'sans_bone_spike_move') {
      (function () {
        var fxLayer = $('effects-layer');
        if (!fxLayer || !d.from || !d.to) return;
        var a = l2CellCenter(Math.round(d.from.x), Math.round(d.from.y));
        var b = l2CellCenter(Math.round(d.to.x), Math.round(d.to.y));
        if (!a || !b) return;
        var dx = b.x - a.x, dy = b.y - a.y;
        var ang = Math.atan2(dy, dx) * 180 / Math.PI;
        var el = document.createElement('div');
        el.className = 'sans-spike-move';
        el.innerHTML = '<i class="spike-trail"></i><i class="spike-bone">🦴</i>';
        el.style.left = a.x + 'px'; el.style.top = a.y + 'px';
        el.style.setProperty('--spike-dx', dx + 'px');
        el.style.setProperty('--spike-dy', dy + 'px');
        el.style.setProperty('--fxang', ang + 'deg');
        fxLayer.appendChild(el);
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 520);
      })();
      return;
    }
    if (ev === 'sans_judgement') {
      (function () {
        try {
          var pc = l2PieceCenter(d.ownerId);
          if (pc && window.FX) {
            window.FX.ring(pc.x, pc.y, 'blue', { speed: 240 });
            window.FX.burst(pc.x, pc.y, 'ice', 18);
          }
          // v33.23 进入审判形态：Sans 周身淡蓝色能量包裹（一次性爆发 + 持续光环由 CSS .judgement-aura 承担）
          var fxLayer = sansUltLayer(); // v33.91 形态爆发挂专用演出层
          if (fxLayer && pc) {
            var wrap = document.createElement('div');
            wrap.className = 'sans-judge-wrap';
            wrap.style.left = pc.x + 'px'; wrap.style.top = pc.y + 'px';
            fxLayer.appendChild(wrap);
            setTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 1200);
          }
          showToast('👁️ 审判之眼开启——审判形态！', 'error');
          AudioSystem.play('magicCast');
        } catch (e) {}
      })();
      return;
    }
    if (ev === 'sans_judgement_end') { return; }
    if (ev === 'sans_bone_spike') {
      // v33.23 骨刺召唤：在地图上绘制可见骨刺锚点（知道骨刺位置），移动由 sans_bone_spike_move 播放
      (function () {
        try {
          var fxLayer = $('effects-layer');
          if (fxLayer && d.spikes && d.spikes.length) {
            d.spikes.forEach(function (sp) {
              var c = l2CellCenter(Math.round(sp.x), Math.round(sp.y));
              if (!c) return;
              var a = document.createElement('div');
              a.className = 'sans-spike-spawn';
              a.style.left = c.x + 'px'; a.style.top = c.y + 'px';
              fxLayer.appendChild(a);
              setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 480);
            });
          }
          AudioSystem.play('magic3');
        } catch (e) {}
      })();
      return;
    }
    if (ev === 'sans_kr') {
      (function () {
        var pc = l2PieceCenter(d.targetId);
        if (pc && window.FX) {
          window.FX.ring(pc.x, pc.y, 'purple', { speed: 200 });
          window.FX.burst(pc.x, pc.y, 'blood', 16);
        }
        showToast('💀 KR·骨之审判！', 'error');
      })();
      return;
    }
    if (ev === 'sans_miss_success') {
      (function () {
        var pc = l2PieceCenter(d.targetId);
        if (pc && window.FX) window.FX.ring(pc.x, pc.y, 'spark', { speed: 220 });
        showToast('💨 PERFECT MISS！', 'success');
      })();
      return;
    }
    if (ev === 'sans_miss_fail') { return; }
    if (ev === 'bone_mark') { return; } // 标记特效走棋子 DOM 渲染（见 renderPlayers）
  }

  // v33.33 Chara 真刀一段：按参考视频做「飞行剑气光波」。
  // 视觉构成（对应参考帧）：深红能量波弹 + 中心暗红核心 + 白色月牙前刃 + 红色像素粒子拖尾。
  // 坐标铁律：a/b 由 getBoundingClientRect 差值得到，已含棋盘 zoom；飞行距离 --cqa-travel
  // 是「屏幕空间长度」，CSS 只允许 scale(--fxm)，不得再乘 --fxz。
  function createCharaCrescentQi(a, b, crit, shadow) {
    var layer = $('effects-layer');
    if (!layer || !a || !b) return;
    var dx = b.x - a.x, dy = b.y - a.y;
    var dist = Math.hypot(dx, dy) || 40;
    var ang = Math.atan2(dy, dx) * 180 / Math.PI;
    var el = document.createElement('div');
    // v33.34 杀戮之影皮肤：黑色剑气 + 红色拖尾（CSS 用 .shadow 覆盖配色）
    el.className = 'chara-crescent-qi' + (crit ? ' crit' : '') + (shadow ? ' shadow' : '');
    el.style.left = a.x + 'px';
    el.style.top = a.y + 'px';
    el.style.setProperty('--cqa-crescent', ang + 'deg');
    el.style.setProperty('--cqa-travel', Math.round(dist) + 'px');
    // 波弹结构：拖尾 / 暗红核心 / 红色能量体 / 白色月牙刃 / 像素火花
    // 用 innerHTML 一次性注入静态结构（无逐帧字符串拼接），避免每帧 GC。
    el.innerHTML = '<i class="csw-trail"></i><i class="csw-core"></i>' +
      '<i class="csw-body"></i><i class="csw-blade"></i><i class="csw-sparks"></i>';
    layer.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 760);
  }

  // ============ v33.26 Chara：视频同款剑气/旋刀/随机斩击/屠杀红色背景 ============
  function playCharaFx(d) {
    if (!d || !d.event || d.event.indexOf('chara_') !== 0) return;
    var fxLayer = $('effects-layer');
    // v33.34 杀戮之影皮肤：装配后 Chara 技能特效切换为黑红专属版本
    var ks = casterSkinOf(d.ownerId) === 'skin-chara-killer-shadow';
    var beam = function (a, b, cls, delay) {
      if (!fxLayer || !a || !b) return;
      var dx = b.x - a.x, dy = b.y - a.y;
      var len = Math.hypot(dx, dy) || 20;
      var ang = Math.atan2(dy, dx) * 180 / Math.PI;
      var el = document.createElement('div');
      el.className = cls;
      el.style.left = a.x + 'px'; el.style.top = a.y + 'px';
      el.style.width = len + 'px';
      el.style.setProperty('--cqa', ang + 'deg');
      if (delay) el.style.animationDelay = delay + 'ms';
      fxLayer.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1500 + (delay || 0));
    };
    switch (d.event) {
      case 'chara_blade_qi': {
        var a = l2CellCenterClamped(d.from), b = l2CellCenterClamped(d.to);
        if (d.stage === 2) {
          // v33.33 二段：位移斩击——锐利直线「快速闪现」。伤害判定与 stage 逻辑完全不变，
          // 仅把演出改成：一条极细锐利白刃瞬间贯穿 + 位移终点 2 道残影，模拟视频里的斩击速度感。
          beam(a, b, 'chara-qi-beam stage2 chara-dash-flash' + (ks ? ' shadow' : ''), 0);
          if (d.path && d.path.length) {
            var pc = l2PieceCenter(d.ownerId);
            if (pc) {
              var e2 = l2CellCenterClamped(d.path[d.path.length - 1]);
              // 位移残影：沿路径每格留一道正在消散的细白刃（上限 5 道，封顶同屏节点数）
              var ghosts = Math.min(d.path.length, 5);
              for (var gi = 1; gi <= ghosts; gi++) {
                var gp = l2CellCenterClamped(d.path[gi - 1]);
                if (!gp) continue;
                beam(pc, gp, 'chara-dash-ghost' + (ks ? ' shadow' : ''), gi * 28);
              }
              beam(pc, e2, 'chara-dash-streak', 0);
            }
          }
        } else {
          // v33.33 一段：飞行剑气光波（暗红能量弹 + 白月牙刃 + 粒子拖尾）
          // v33.34 杀戮之影：黑刃红尾剑气
          createCharaCrescentQi(l2PieceCenter(d.ownerId) || a, b, false, ks);
        }
        showToast(d.stage === 2 ? '🗡️【真刀·二段】位移斩击！' : '🗡️【真刀·一段】剑气光波！', 'info');
        break;
      }
      case 'chara_split_qi':
        beam(l2CellCenterClamped(d.from), l2CellCenterClamped(d.to), 'chara-small-qi', d.delay || 0);
        break;
      case 'chara_spin_burst': {
        // v33.33 按参考视频重做：二技能一段 = 白色锐利直线交叉斩击（非原星形爆裂）。
        // 服务端需下发命中目标坐标（d.hitIds）；无目标时退化为以自身为中心的十字斩。
        var c = l2CellCenterClamped({ x: d.x, y: d.y });
        if (c && fxLayer) {
          var hits = (d.hitIds || []).map(function (id) { return l2PieceCenter(id); }).filter(Boolean);
          var segs = [];
          if (hits.length) {
            // 每个命中目标画 2~3 道交叉锐利直线（角度由目标索引微调，视觉随机但确定可控）
            hits.slice(0, 3).forEach(function (hp, hi) {
              var base = Math.atan2(hp.y - c.y, hp.x - c.x);
              [-0.38, 0.38].forEach(function (off, oi) {
                var L = 118;
                var ca = Math.cos(base + off), sa = Math.sin(base + off);
                segs.push({ x1: c.x - ca * L * 0.35, y1: c.y - sa * L * 0.35,
                            x2: c.x + ca * L, y2: c.y + sa * L,
                            delay: hi * 60 + oi * 45 });
              });
            });
          } else {
            // 空挥：以自身为中心 4 道十字斩
            [0, 45, 90, 135].forEach(function (deg, k) {
              var rad = deg * Math.PI / 180, L = 92;
              segs.push({ x1: c.x - Math.cos(rad) * L, y1: c.y - Math.sin(rad) * L,
                          x2: c.x + Math.cos(rad) * L, y2: c.y + Math.sin(rad) * L,
                          delay: k * 40 });
            });
          }
          // 复用 beam 的坐标口径：起点/终点都是屏幕空间像素，CSS 只 scale --fxm
          segs.forEach(function (s) {
            var sx = { x: s.x1, y: s.y1 }, ex = { x: s.x2, y: s.y2 };
            // v33.34 杀戮之影：一段炸出白红剑气
            beam(sx, ex, 'chara-spin-linear' + (ks ? ' shadow' : ''), s.delay);
          });
          // 杀戮之影：命中目标附带爆血
          if (ks && hits.length) {
            hits.slice(0, 3).forEach(function (hp) {
              var burst = document.createElement('div');
              burst.className = 'kill-bloodexp blood-slash-hit';
              burst.style.left = hp.x + 'px'; burst.style.top = hp.y + 'px';
              fxLayer.appendChild(burst);
              setTimeout(function () { if (burst.parentNode) burst.parentNode.removeChild(burst); }, 1000);
            });
          }
        }
        showToast('🌀【旋刀·一段】锐利剑风斩！', 'info');
        break;
      }
      case 'chara_spin_throw': {
        // v33.33 按参考视频重做：二技能二段 = 红白涂鸦旋转球撞击 + 直线拖尾。
        var sf = l2CellCenterClamped(d.from), st = l2CellCenterClamped(d.to);
        if (sf && st) {
          // v33.39：用服务端原始 angle/span 重建投掷线段——throwTo 越界被 clamp 后
          // 直接反推角度会偏斜（与 v33.36 大招同款 bug）。单格像素由相邻格中心差得出。
          var spinAng = (typeof d.angle === 'number')
            ? d.angle : Math.atan2(st.y - sf.y, st.x - sf.x);
          var cellPx0 = l2CellCenter(0, 0), cellPx1 = l2CellCenter(1, 0);
          var spinCellPx = (cellPx0 && cellPx1) ? (Math.abs(cellPx1.x - cellPx0.x) || 0) : 0;
          var spinLen = (typeof d.span === 'number' && spinCellPx > 0)
            ? d.span * spinCellPx : Math.hypot(st.x - sf.x, st.y - sf.y);
          st = { x: sf.x + Math.cos(spinAng) * spinLen, y: sf.y + Math.sin(spinAng) * spinLen };
          beam(sf, st, 'chara-spin-trail' + (ks ? ' shadow' : ''), 0);
          var orb = document.createElement('div');
          orb.className = 'chara-spin-orb' + (ks ? ' shadow' : '');
          orb.style.left = sf.x + 'px'; orb.style.top = sf.y + 'px';
          orb.style.width = Math.round(spinLen) + 'px';
          orb.style.setProperty('--cqa', (spinAng * 180 / Math.PI) + 'deg');
          fxLayer.appendChild(orb);
          setTimeout(function () { if (orb.parentNode) orb.parentNode.removeChild(orb); }, 900);
          // v33.34 杀戮之影：旋球命中爆血
          if (ks) {
            var ob = document.createElement('div');
            ob.className = 'kill-bloodexp blood-slash-hit';
            ob.style.left = st.x + 'px'; ob.style.top = st.y + 'px';
            fxLayer.appendChild(ob);
            setTimeout(function () { if (ob.parentNode) ob.parentNode.removeChild(ob); }, 1000);
          }
        }
        showToast('🌀【旋刀·二段】血刃旋球！', 'info');
        break;
      }
      case 'chara_combo': {
        var cc = l2CellCenterClamped({ x: d.x, y: d.y });
        if (cc && fxLayer) {
          for (var k = 0; k < 4; k++) {
            var s = document.createElement('div');
            s.className = 'chara-combo-slash';
            s.style.left = cc.x + 'px'; s.style.top = cc.y + 'px';
            s.style.setProperty('--cqa', (k * 90 + 20) + 'deg');
            s.style.animationDelay = (k * 70) + 'ms';
            fxLayer.appendChild(s);
            (function (el) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 900); })(s);
          }
        }
        break;
      }
      case 'chara_slash': {
        // 随机角度贯穿斩击：路径上所有目标由服务端结算，这里只做视频同款白色/红色刀光。
        // v33.32：角度仍随机，但中心必须锁在被禁锢目标。旧版只把 from/to 夹到棋盘内，
        // 两端越界后中点漂移 1~2 格，看起来像以随机点为中心；这里用服务端下发的真实坐标重建线段。
        var sa = l2CellCenterClamped(d.from), sb = l2CellCenterClamped(d.to);
        var ctr = (d.targetId && l2PieceCenter(d.targetId)) ||
                  (d.center ? l2CellCenter(Math.round(d.center.x), Math.round(d.center.y)) : null);
        if (ctr && sa && sb) {
          // v33.36：用服务端原始 angle/span 重建线段（含单格像素换算）。
          // 旧版拿 clamp 后的 from/to 反推角度：服务端线两端各超出棋盘2格，
          // 夹回棋盘后两端贴边，随机角度被扭曲成近似棋盘对角线 → 视觉偏移。
          var cellPx = 0;
          var cc0 = l2CellCenter(0, 0), cc1 = l2CellCenter(1, 0);
          if (cc0 && cc1) cellPx = Math.abs(cc1.x - cc0.x) || 0;
          var slashAng = (typeof d.angle === 'number')
            ? d.angle : Math.atan2(sb.y - sa.y, sb.x - sa.x);
          var slashLen = (typeof d.span === 'number' && cellPx > 0)
            ? d.span * cellPx : (Math.hypot(sb.x - sa.x, sb.y - sa.y) || 160);
          var halfX = Math.cos(slashAng) * slashLen / 2;
          var halfY = Math.sin(slashAng) * slashLen / 2;
          sa = { x: ctr.x - halfX, y: ctr.y - halfY };
          sb = { x: ctr.x + halfX, y: ctr.y + halfY };
        }
        // v33.33：大招斩击按参考视频做「红→黑→红」渐变粗斩带。d.seq 为该批内序号，
        // 用 seq 触发不同的渐变错峰，让 12 道斩击的红黑交替有节奏（颜色逻辑纯 CSS keyframes，
        // 无逐帧 JS 计算）。仍保留 white 变体的兼容（被动全图斩击走 color:'red'）。
        // v33.34 杀戮之影：黑红渐变 + 线段由细快速扩大再消失（.shadow 变体）
        var cssCls = 'chara-random-slash ' + (d.color === 'white' ? 'white' : 'redblack') +
          (d.source === 'spin1' ? ' spin1' : '') + (ks ? ' shadow' : '') +
          (d.source === 'midnight' || d.source === 'midnight_qi' ? ' midnight' : ''); // v33.49 香蕉猫午夜斩击月光色
        // 杀戮之影：斩击命中目标时爆血粒子（大招与旋刀红刀斩杀同理）
        if (ks && ctr && fxLayer) {
          var burst = document.createElement('div');
          burst.className = 'kill-bloodexp blood-slash-hit';
          burst.style.left = ctr.x + 'px'; burst.style.top = ctr.y + 'px';
          fxLayer.appendChild(burst);
          setTimeout(function () { if (burst.parentNode) burst.parentNode.removeChild(burst); }, 1000);
        }
        // v33.40：大招与二技能斩击统一 0.5s 完整演出（不可见→变粗→消失）。
        var slashLife = d.life || 500;
        var beamEl = (function (a, b, cls, delay, life) {
          if (!fxLayer || !a || !b) return null;
          var dx = b.x - a.x, dy = b.y - a.y;
          var len = Math.hypot(dx, dy) || 20;
          var ang = Math.atan2(dy, dx) * 180 / Math.PI;
          var el = document.createElement('div');
          el.className = cls;
          el.style.left = a.x + 'px'; el.style.top = a.y + 'px';
          el.style.width = len + 'px';
          el.style.setProperty('--cqa', ang + 'deg');
          if (typeof d.seq === 'number') el.style.setProperty('--seq', d.seq % 3);
          if (delay) el.style.animationDelay = delay + 'ms';
          if (life !== 600) el.style.animationDuration = (life / 1000) + 's';
          fxLayer.appendChild(el);
          // v33.69 大招提速：大招斩击 0.22s 演出，清理多留 260ms 覆盖错峰与淡出尾帧。
          // delay 是批次出现时间需保留。
          var cleanupMs = 480 + (delay || 0);
          // spin1 是普通二技能（0.5s 演出），保持原 760ms 收尾，不受大招提速影响。
          if (d.source === 'spin1') cleanupMs = 760 + (delay || 0);
          setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, cleanupMs);
          return el;
        })(sa, sb, cssCls, d.delay || 0, slashLife);
        void beamEl;
        // v33.35：二技能红刀斩击与大招每一道斩击都在出现时播放音效；
        // 大招按 seq 轮换三种斩击音，避免同名采样节流吞掉同批两道斩击。
        var slashSfx = d.source === 'genocide'
          ? ['slash1', 'slash2', 'slash3'][Math.abs(d.seq || 0) % 3]
          : (d.source === 'spin1' ? 'slashHeavy' : 'slash2');
        setTimeout(function () { try { AudioSystem.play(slashSfx); } catch (e) {} }, d.delay || 0);
        break;
      }
      case 'chara_mark_hit': {
        var pc2 = l2PieceCenter(d.targetId);
        if (pc2 && fxLayer) {
          var m = document.createElement('div');
          m.className = 'chara-mark-flash ' + (d.color === 'white' ? 'white' : 'red');
          m.style.left = pc2.x + 'px'; m.style.top = pc2.y + 'px';
          fxLayer.appendChild(m);
          setTimeout(function () { if (m.parentNode) m.parentNode.removeChild(m); }, 900);
        }
        break;
      }
      case 'chara_pull': {
        var pf = l2CellCenterClamped(d.from), pt = l2CellCenterClamped(d.to);
        beam(pf, pt, 'chara-pull-trail', 0);
        // v33.34：拉回动画——残影沿 from→to 位移，表现目标被牵引拽回施法者身前。
        // 坐标/位移均已含棋盘 zoom（屏幕空间），CSS 只 scale(--fxm)，禁止再乘 --fxz。
        if (pf && pt && fxLayer) {
          var dx = pt.x - pf.x, dy = pt.y - pf.y;
          var ghost = document.createElement('div');
          ghost.className = 'chara-pull-ghost';
          ghost.style.left = pf.x + 'px'; ghost.style.top = pf.y + 'px';
          ghost.style.setProperty('--cpm-dx', Math.round(dx) + 'px');
          ghost.style.setProperty('--cpm-dy', Math.round(dy) + 'px');
          fxLayer.appendChild(ghost);
          setTimeout(function () { if (ghost.parentNode) ghost.parentNode.removeChild(ghost); }, 720);
        }
        showToast('🩸【旋刀】目标被拉回身前！', 'error');
        break;
      }
      case 'chara_ult_charge': {
        var uc = l2CellCenterClamped({ x: d.x, y: d.y });
        if (uc && fxLayer) {
          var mark = document.createElement('div');
          mark.className = 'chara-ult-mark';
          mark.style.left = uc.x + 'px'; mark.style.top = uc.y + 'px';
          fxLayer.appendChild(mark);
          setTimeout(function () { if (mark.parentNode) mark.parentNode.removeChild(mark); }, 2600);
        }
        showToast('🩸【屠杀】已标记地块——蓄力一个大回合！', 'error');
        break;
      }
      case 'chara_ult_fire': {
        var overlay = document.createElement('div');
        overlay.className = 'chara-ult-overlay';
        (document.body || document.documentElement).appendChild(overlay);
        // v33.69 大招提速：红幕 4.5s→3s（与服务端 3000ms 演出锁一致，12道斩击已放完）
        setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 3000);
        showToast(d.hit ? '🩸 屠杀降临——12段斩击！' : '🩸 屠杀落空……', d.hit ? 'error' : 'info');
        break;
      }
    }
    // v33.35：斩击音已在 hit/slash 分支按每道斩击播放；二技能挥刀与大招落点另补音效。
    if (d.event === 'chara_spin_burst' || d.event === 'chara_spin_throw') {
      try { AudioSystem.play('slash1'); } catch (e) {}
    }
    if (d.event === 'chara_ult_fire') { try { AudioSystem.play('explosionBig'); } catch (e) {} }
  }

  // ============ v33.49 GOS会长香蕉猫：轻量演出事件处理 ============
  // 只播视觉特效，不触发全量重渲染（与 playCharaFx 同构）。
  function bcFxEl(cls, x, y, w, h, delay, life, extraCss) {
    var layer = $('effects-layer');
    if (!layer) return null;
    var el = document.createElement('div');
    el.className = cls;
    el.style.left = (x || 0) + 'px';
    el.style.top = (y || 0) + 'px';
    if (w) el.style.width = w + 'px';
    if (h) el.style.height = h + 'px';
    if (delay) el.style.animationDelay = delay + 'ms';
    if (life) el.style.animationDuration = (life / 1000) + 's';
    if (extraCss) {
      Object.keys(extraCss).forEach(function (k) { el.style.setProperty(k, extraCss[k]); });
    }
    layer.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, (life || 700) + (delay || 0) + 120);
    return el;
  }
  function playBananaCatFx(d) {
    if (!d || !d.event) return;
    var e = d.event;
    // 领域展开 / 消散
    if (e === 'bc_domain_cast' || e === 'bc_domain_end') {
      var c = l2CellCenter(d.x || 0, d.y || 0);
      if (c) {
        var radiusPx = (d.radius || 2) * (State.cellSize || 44) * 1.6;
        bcFxEl('bc-domain-ring' + (e === 'bc_domain_end' ? ' fading' : ''),
          c.x - radiusPx / 2, c.y - radiusPx / 2, radiusPx, radiusPx, 0, e === 'bc_domain_end' ? 500 : 900);
      }
      if (typeof showToast === 'function') {
        showToast(e === 'bc_domain_cast' ? '🌌 星辰领域展开！' : '🌌 星辰领域消散', 'info');
      }
      try { AudioSystem.play(e === 'bc_domain_cast' ? 'magicCast' : 'magic2'); } catch (err) {}
      return;
    }
    // 星爆
    if (e === 'bc_star_burst') {
      var pc = l2PieceCenter(d.targetId) || l2CellCenter(d.x || 0, d.y || 0);
      if (pc) {
        bcFxEl('bc-star-burst', pc.x - 60, pc.y - 60, 120, 120, 0, 720);
        for (var i = 0; i < 8; i++) {
          var a = (i / 8) * Math.PI * 2;
          bcFxEl('bc-star-spark', pc.x - 4, pc.y - 4, 8, 8, i * 30, 520,
            { '--bc-dx': Math.cos(a) * 70 + 'px', '--bc-dy': Math.sin(a) * 70 + 'px' });
        }
      }
      return;
    }
    // 寂夜叠层标记
    if (e === 'bc_silent_night') {
      var np = l2PieceCenter(d.targetId);
      if (np && typeof showFloatText === 'function') showFloatText(d.targetId, '🌙寂夜' + (d.stacks || 1), 'debuff');
      return;
    }
    // v33.50 星辰突刺：沿位移路径连闪 + 落点周围目标穿刺闪光
    if (e === 'bc_star_thrust') {
      var tf = l2CellCenter(d.from ? d.from.x : 0, d.from ? d.from.y : 0) || l2PieceCenter(d.ownerId);
      var tt = l2CellCenter(d.to ? d.to.x : 0, d.to ? d.to.y : 0) || l2PieceCenter(d.ownerId);
      if (tf && tt) {
        for (var h = 0; h < 6; h++) {
          var t = (h + 1) / 6;
          var fx = tf.x + (tt.x - tf.x) * t, fy = tf.y + (tt.y - tf.y) * t;
          bcFxEl('bc-thrust-flash', fx - 16, fy - 16, 32, 32, h * 45, 300);
        }
      }
      var stVictims = Array.isArray(d.victims) ? d.victims : (d.targetId ? [d.targetId] : []);
      stVictims.forEach(function (vid, vi) {
        var vc = l2PieceCenter(vid);
        if (!vc) return;
        for (var sk = 0; sk < 3; sk++) {
          bcFxEl('bc-thrust-flash', vc.x - 16, vc.y - 16, 32, 32, 260 + vi * 90 + sk * 55, 260);
        }
      });
      try { AudioSystem.play('whooshFast'); } catch (err) {}
      return;
    }
    // 午夜瞬移到背后
    if (e === 'bc_midnight_blink') {
      var mf = l2CellCenter(d.from ? d.from.x : 0, d.from ? d.from.y : 0);
      var mt = l2CellCenter(d.to ? d.to.x : 0, d.to ? d.to.y : 0);
      if (mf) bcFxEl('bc-blink-ghost', mf.x - 22, mf.y - 22, 44, 44, 0, 460);
      if (mt) bcFxEl('bc-blink-ghost', mt.x - 22, mt.y - 22, 44, 44, 90, 460);
      try { AudioSystem.play('teleport'); } catch (err) {}
      return;
    }
    // 月辉坠星蓄力
    if (e === 'bc_moonfall_cast') {
      var mc = l2PieceCenter(d.ownerId) || l2CellCenter(d.x || 0, d.y || 0);
      if (mc) bcFxEl('bc-moon-sigil', mc.x - 70, mc.y - 70, 140, 140, 0, 900);
      try { AudioSystem.play('magic3'); } catch (err) {}
      return;
    }
    // 陨石坠落
    if (e === 'bc_meteor') {
      var mp = l2PieceCenter(d.targetId) || l2CellCenter(d.x || 0, d.y || 0);
      if (mp) {
        bcFxEl('bc-meteor', mp.x - 22, mp.y - 200, 44, 44, d.delay || 0, 520);
        bcFxEl('bc-meteor-impact', mp.x - 45, mp.y - 45, 90, 90, (d.delay || 0) + 380, 460);
      }
      setTimeout(function () { try { AudioSystem.play('explosion_sfx'); } catch (err) {} }, d.delay || 0);
      return;
    }
    // A营联动闪避
    if (e === 'bc_aegis_dodge') {
      var ap = l2PieceCenter(d.targetId);
      if (ap && typeof showFloatText === 'function') showFloatText(d.targetId, '✨闪避', 'shield');
      return;
    }
  }

  // ============ v33.58 史蒂夫【战神之刃】：蓝色横扫 + 金色击晕粒子 ============
  // 坐标来自 pieceCenterInLayer（屏幕空间已含 zoom），长度缩放只走 --fxm。
  function playSteveWarGodFx(d) {
    if (!d || d.event !== 'war_god_blade') return;
    var layer = $('effects-layer');
    if (!layer) return;
    var caster = pieceCenterInLayer(d.ownerId);
    if (!caster) return;

    var sweep = fxTake(layer);
    if (sweep) {
      sweep.className = 'wg-blade-sweep';
      sweep.style.left = (caster.x - 72) + 'px';
      sweep.style.top = (caster.y - 72) + 'px';
      parkLater(sweep, 1000);
    }
    var core = fxTake(layer);
    if (core) {
      core.className = 'wg-blade-core';
      core.style.left = (caster.x - 22) + 'px';
      core.style.top = (caster.y - 22) + 'px';
      parkLater(core, 760);
    }
    // v33.85 战神之刃释放时大量金色粒子飞散（以施法者为中心环形爆发，分两波）
    for (var gi = 0; gi < 72; gi++) {
      var ga = (gi / 72) * Math.PI * 2 + (gi % 3) * 0.11;
      var gdist = 60 + (gi % 7) * 15 + Math.random() * 22;
      var gMote = fxTake(layer);
      if (!gMote) break;
      var wave = gi % 2;
      gMote.className = 'wg-gold-mote' + (wave ? ' wg-gold-mote-b' : '');
      gMote.style.left = (caster.x - 4) + 'px';
      gMote.style.top = (caster.y - 4) + 'px';
      gMote.style.animationDelay = (wave ? 150 : 0) + (gi % 9) * 13 + 'ms';
      gMote.style.setProperty('--wg-dx', Math.cos(ga) * gdist + 'px');
      gMote.style.setProperty('--wg-dy', Math.sin(ga) * gdist - 12 + 'px');
      parkLater(gMote, 1050 + (wave ? 150 : 0) + (gi % 9) * 13);
    }
    (Array.isArray(d.targets) ? d.targets : []).forEach(function (id, idx) {
      var tc = pieceCenterInLayer(id);
      if (!tc) return;
      var hit = fxTake(layer);
      if (hit) {
        hit.className = 'wg-blade-hit';
        hit.style.left = (tc.x - 26) + 'px';
        hit.style.top = (tc.y - 26) + 'px';
        hit.style.animationDelay = (idx * 45) + 'ms';
        parkLater(hit, 720 + idx * 45);
      }
      if (d.stunnedId === id) {
        for (var i = 0; i < 24; i++) {
          var a = (i / 24) * Math.PI * 2;
          var mote = fxTake(layer);
          if (!mote) break;
          mote.className = 'wg-stun-mote';
          mote.style.left = (tc.x - 3) + 'px';
          mote.style.top = (tc.y - 3) + 'px';
          mote.style.animationDelay = (i * 12) + 'ms';
          mote.style.setProperty('--wg-dx', Math.cos(a) * (34 + (i % 5) * 8) + 'px');
          mote.style.setProperty('--wg-dy', Math.sin(a) * (34 + (i % 5) * 8) - 18 + 'px');
          parkLater(mote, 900 + i * 12);
        }
        var star = fxTake(layer);
        if (star) {
          star.className = 'wg-stun-star';
          star.style.left = (tc.x - 18) + 'px';
          star.style.top = (tc.y - 42) + 'px';
          parkLater(star, 1100);
        }
      }
    });
    try { AudioSystem.play('slashHeavy'); } catch (e) {}
    try { vibrateDevice([65, 35, 130]); } catch (e) {}
  }

  // ============ v33.61 蛇刃Him：黑紫蛇刃链 / 风暴刀片 / 形态爆发 ============
  // 参考用户视频：紫黑像素刃一节节向前伸展，白色眼光与紫色碎火花伴随冲击。
  // 坐标全部取屏幕空间（pieceCenterInLayer / l2CellCenter，已含 zoom），CSS 只 scale(--fxm)。
  function playSnakeHimFx(d) {
    if (!d || !d.event) return;
    var e = d.event;
    var layer = $('effects-layer');
    if (!layer) return;
    function shEl(cls, x, y, w, h, delay, life, extra) {
      var el = fxTake(layer);
      if (!el) return null;
      el.className = cls;
      el.style.left = x + 'px'; el.style.top = y + 'px';
      if (w) el.style.width = w + 'px';
      if (h) el.style.height = h + 'px';
      if (delay) el.style.animationDelay = delay + 'ms';
      if (extra) Object.keys(extra).forEach(function (k) { el.style.setProperty(k, extra[k]); });
      parkLater(el, (life || 900) + (delay || 0));
      return el;
    }
    function shBurstAt(x, y, count, spread, cls) {
      for (var i = 0; i < count; i++) {
        var a = (i / count) * Math.PI * 2 + Math.random() * 0.35;
        var dist = spread * (0.45 + Math.random() * 0.75);
        shEl(cls || 'sh-spark', x - 3, y - 3, 6, 6, i * 14, 850, {
          '--sh-dx': (Math.cos(a) * dist).toFixed(1) + 'px',
          '--sh-dy': (Math.sin(a) * dist * 0.7 - 12).toFixed(1) + 'px'
        });
      }
    }
    // 蛇刃链：从起点向终点逐节伸展的紫黑刃（视频同款）
    function shChain(from, to, count, delayBase, bladeCls) {
      if (!from || !to) return;
      var dx = to.x - from.x, dy = to.y - from.y;
      var len = Math.sqrt(dx * dx + dy * dy);
      if (len < 8) return;
      var rot = Math.atan2(dy, dx) * 180 / Math.PI;
      var n = Math.min(16, Math.max(5, count || Math.round(len / 22)));
      for (var i = 0; i < n; i++) {
        var p = (i + 1) / n;
        var bx = from.x + dx * p, by = from.y + dy * p;
        shEl(bladeCls || 'sh-blade-seg', bx - 13, by - 7, 26, 14,
          (delayBase || 0) + i * 32, 950 + i * 32,
          { '--sh-rot': rot.toFixed(1) + 'deg', '--sh-i': String(i) });
      }
      shBurstAt(to.x, to.y, 10, 46);
    }

    if (e === 'snake_him_transform') {
      var tc = l2CellCenter(d.x || 0, d.y || 0) || l2PieceCenter(d.playerId);
      if (tc) {
        shEl('sh-transform-ring', tc.x - 70, tc.y - 70, 140, 140, 0, 1100);
        shEl('sh-transform-core', tc.x - 26, tc.y - 26, 52, 52, 0, 950);
        shBurstAt(tc.x, tc.y, 26, 72);
      }
      return;
    }
    if (e === 'snake_him_burst' || e === 'snake_him_burst_hit') {
      var bs = l2CellCenter(d.x || 0, d.y || 0);
      if (bs && e === 'snake_him_burst') {
        shEl('sh-burst-ring', bs.x - 60, bs.y - 60, 120, 120, 0, 900);
        shBurstAt(bs.x, bs.y, 22, 62);
      }
      (d.targets || []).forEach(function (t, idx) {
        var hit = pieceCenterInLayer(t.id);
        if (!hit) return;
        shEl('sh-burst-hit', hit.x - 24, hit.y - 24, 48, 48, idx * 45, 820);
        shBurstAt(hit.x, hit.y, 12, 52);
      });
      return;
    }
    if (e === 'snake_him_charge') {
      var cc = pieceCenterInLayer(d.playerId);
      if (cc) {
        shEl('sh-charge-ring', cc.x - 40, cc.y - 40, 80, 80, 0, 900);
        shBurstAt(cc.x, cc.y, 8 + Math.min(12, (d.energy || 0) * 3), 38, 'sh-energy');
      }
      return;
    }
    if (e === 'snake_him_bind' || e === 'snake_him_immune') {
      var bc = pieceCenterInLayer(d.playerId);
      if (bc) {
        shEl('sh-bind-ring', bc.x - 46, bc.y - 46, 92, 92, 0, 1200);
        shBurstAt(bc.x, bc.y, 14, 48);
      }
      return;
    }
    if (e === 'snake_him_bind_tick') {
      var bt = pieceCenterInLayer(d.playerId);
      if (bt) shEl('sh-bind-ring', bt.x - 46, bt.y - 46, 92, 92, 0, 900);
      return;
    }
    if (e === 'snake_him_sweep') {
      var sc = l2CellCenter(d.x || 0, d.y || 0) || pieceCenterInLayer(d.playerId);
      if (sc) {
        shEl('sh-sweep-arc', sc.x - 72, sc.y - 72, 144, 144, 0, 900);
        shBurstAt(sc.x, sc.y, 18, 60);
      }
      return;
    }
    if (e === 'snake_him_coil') {
      var coc = pieceCenterInLayer(d.playerId);
      if (coc) {
        for (var ci = 0; ci < 10; ci++) {
          var ca = (ci / 10) * Math.PI * 2;
          shEl('sh-blade-seg sh-orbit', coc.x + Math.cos(ca) * 46 - 13, coc.y + Math.sin(ca) * 40 - 7,
            26, 14, ci * 45, 1200, { '--sh-rot': (ca * 180 / Math.PI + 90).toFixed(1) + 'deg' });
        }
        shEl('sh-bind-ring', coc.x - 46, coc.y - 46, 92, 92, 0, 1100);
      }
      return;
    }
    if (e === 'snake_him_hook') {
      var hc = pieceCenterInLayer(d.playerId);
      if (hc) {
        (d.targetIds || (d.targets || []).map(function (t) { return t.id; })).forEach(function (id, idx) {
          var ht = pieceCenterInLayer(id);
          if (ht) shChain(hc, ht, 8, idx * 40);
        });
      }
      return;
    }
    if (e === 'snake_him_extend' || e === 'snake_him_storm') {
      var storm = e === 'snake_him_storm';
      var oc = pieceCenterInLayer(d.playerId);
      if (!oc) return;
      if (storm) {
        shEl('sh-storm-ring', oc.x - 130, oc.y - 130, 260, 260, 0, 1500);
        // v33.65 大招剑雨放大：剑刃 12×34 → 20×56（约1.6倍），列距/行距同步拉开，覆盖约3格
        for (var scol = 0; scol < 8; scol++) {
          for (var srow = 0; srow < 5; srow++) {
            var sx = oc.x - 119 + scol * 34 + (Math.random() * 14 - 7);
            var sy = oc.y - 138 + srow * 46 + (Math.random() * 12 - 6);
            shEl('sh-sword-rain', sx, sy, 20, 56, (scol * 7 + srow * 46) % 420, 1350, {
              '--sh-rot': (Math.random() * 22 - 11).toFixed(1) + 'deg',
              '--sh-drift': (Math.random() * 18 - 9).toFixed(1) + 'px'
            });
          }
        }
        shBurstAt(oc.x, oc.y, 34, 112);
      }
      (d.targetIds || (d.targets || []).map(function (t) { return t.id; })).forEach(function (id, idx) {
        var tt = pieceCenterInLayer(id);
        if (!tt) return;
        shChain(oc, tt, storm ? 12 : 16, idx * 90);
        shEl('sh-hit-core', tt.x - 28, tt.y - 28, 56, 56, (storm ? 220 : 320) + idx * 80, 900);
      });
      try { AudioSystem.play(storm ? 'explosionEpic' : 'slashHeavy'); } catch (err) {}
      try { vibrateDevice(storm ? [70, 40, 60, 40, 130] : [45, 30, 80]); } catch (err) {}
      return;
    }
  }

  // ============ v33.82 唤魔者不死图腾：画面中央金色「不死图腾」+ 绿色粒子 ============
  function playTotemAwakenFx(d) {
    if (!d || d.event !== 'totem_awaken') return;
    try {
      var overlay = document.createElement('div');
      overlay.className = 'totem-awaken-overlay';
      overlay.innerHTML = '<div class="totem-awaken-title">不死图腾</div><div class="totem-awaken-sub">' +
        (d.name ? String(d.name) : '唤魔者') + ' · 死而复生</div>';
      document.body.appendChild(overlay);
      setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 2400);
      // 绿色粒子：目标位置爆发 + 中央飘散
      if (d.playerId && typeof createParticlesById === 'function') {
        createParticlesById(d.playerId, 'nature', 26);
        setTimeout(function () { createParticlesById(d.playerId, 'nature', 18); }, 260);
      }
      try { AudioSystem.play('magic3'); } catch (e) {}
      try { vibrateDevice([40, 30, 80]); } catch (e) {}
    } catch (e) {}
  }

  // ============ v33.82 溺尸王战神之刃：变身中央大字 + 雷蓝粒子 + 换贴图 ============
  function playDrownedWarGodFx(d) {
    if (!d || d.event !== 'drowned_wargod_transform') return;
    try {
      if (d.active) {
        var overlay = document.createElement('div');
        overlay.className = 'totem-awaken-overlay drowned-wargod-overlay';
        overlay.innerHTML = '<div class="totem-awaken-title">战神之刃</div><div class="totem-awaken-sub">溺尸王 · 化身战神</div>';
        document.body.appendChild(overlay);
        setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 2400);
        if (d.playerId && typeof createParticlesById === 'function') {
          createParticlesById(d.playerId, 'lightning', 30);
        }
        try { AudioSystem.play('explosionEpic'); } catch (e) {}
        // 强制重绘棋子贴图（形态贴图切换）
        setTimeout(function () {
          if (typeof renderPlayers === 'function') renderPlayers();
          if (typeof renderSkillBar === 'function') renderSkillBar();
        }, 120);
      } else {
        // 形态结束：还原贴图
        setTimeout(function () {
          if (typeof renderPlayers === 'function') renderPlayers();
          if (typeof renderSkillBar === 'function') renderSkillBar();
        }, 120);
      }
    } catch (e) {}
  }

  // ============ v33.85 战神之刃被夺取：溺尸王夺刃金色大字 + 史蒂夫大招退化提示 ============
  function playBladeStolenFx(d) {
    if (!d || d.event !== 'blade_stolen') return;
    try {
      var overlay = document.createElement('div');
      overlay.className = 'blade-stolen-overlay';
      overlay.innerHTML = '<div class="blade-stolen-title">战神之刃被夺取</div>' +
        '<div class="blade-stolen-sub">' + (d.name ? String(d.name) : '溺尸王') + ' · 夺走战神之刃</div>' +
        '<div class="blade-stolen-note">史蒂夫的大招退化为【下界合金剑】</div>';
      document.body.appendChild(overlay);
      setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 2600);
      if (d.targetId && typeof createParticlesById === 'function') {
        createParticlesById(d.targetId, 'magic', 34);
        setTimeout(function () { createParticlesById(d.targetId, 'lightning', 20); }, 220);
      }
      if (d.ownerId && typeof createParticlesById === 'function') {
        createParticlesById(d.ownerId, 'nature', 16);
      }
      try { AudioSystem.play('explosionEpic'); } catch (e) {}
      try { vibrateDevice([70, 40, 130, 40, 90]); } catch (e) {}
      // 强制重绘技能栏（史蒂夫大招名由战神之刃→下界合金剑）+ 棋子贴图（溺尸王形态）
      setTimeout(function () {
        if (typeof renderPlayers === 'function') renderPlayers();
        if (typeof renderSkillBar === 'function') renderSkillBar();
      }, 140);
    } catch (e) {}
  }

  // ============ v33.85 溺尸王·战神之刃形态专属技能精致特效 ============
  function _wgFxCell(x, y) {
    try { return fxCellCenter(x, y); } catch (e) { return null; }
  }
  // 旋风斩：金色旋风环 + 位移路径金色刃光 + 落点爆裂 + 命中金粒
  function playWargodWhirlwindFx(d) {
    try {
      var to = d.to || (d.targets && d.targets[0]);
      if (to && to.x !== undefined) {
        var c = _wgFxCell(to.x, to.y);
        if (c) {
          bcFxEl('wg-ww-ring', c.x - 52, c.y - 52, 104, 104, 0, 720);
          bcFxEl('wg-ww-ring wg-ww-ring2', c.x - 38, c.y - 38, 76, 76, 90, 640);
          for (var i = 0; i < 12; i++) {
            var a = (i / 12) * Math.PI * 2;
            bcFxEl('wg-ww-blade', c.x - 5, c.y - 5, 10, 10, i * 24, 640,
              { '--wg-dx': Math.cos(a) * 66 + 'px', '--wg-dy': Math.sin(a) * 66 + 'px' });
          }
        }
        if (window.FX && typeof window.FX.burst === 'function') {
          var fc = _wgFxCell(to.x, to.y);
          if (fc) window.FX.burst(fc.x, fc.y, 'magic', 24, { speed: 230, sizeMul: 1.25, gravity: 40 });
        }
      }
      (d.hits || []).forEach(function (h) {
        setTimeout(function () {
          if (h.damage > 0) showSkillFloatText(h.id, '-' + h.damage + ' 🌀', 'damage');
          if (h.id && typeof createParticlesById === 'function') createParticlesById(h.id, 'magic', 10);
        }, 160);
      });
      if (d.playerId) showSkillFloatText(d.playerId, '🌀 旋风斩!', 'skill-movement');
    } catch (e) {}
  }
  // 重劈：金色巨刃从天劈下 + 落点冲击波 + 击晕金星
  function playWargodHeavyChopFx(d) {
    try {
      var tc = pieceCenterInLayer(d.targetId) || (d.x !== undefined ? _wgFxCell(d.x, d.y) : null);
      if (tc) {
        bcFxEl('wg-hc-beam', tc.x - 16, tc.y - 150, 32, 170, 0, 460);
        bcFxEl('wg-hc-impact', tc.x - 40, tc.y - 40, 80, 80, 90, 560);
        for (var i = 0; i < 9; i++) {
          var a = (i / 9) * Math.PI * 2;
          bcFxEl('wg-gold-mote', tc.x - 4, tc.y - 4, 8, 8, 100 + i * 16, 620,
            { '--wg-dx': Math.cos(a) * 58 + 'px', '--wg-dy': Math.sin(a) * 58 + 'px' });
        }
      }
      if (d.stunned) {
        setTimeout(function () { if (d.targetId) { showSkillFloatText(d.targetId, '💫击晕', 'control'); createParticlesById(d.targetId, 'magic', 12); } }, 200);
      }
      if (d.damage > 0) showSkillFloatText(d.targetId, '-' + d.damage + ' 🪓', 'damage');
      if (window.FX && typeof window.FX.burst === 'function' && d.x !== undefined) {
        var fc = _wgFxCell(d.x, d.y);
        if (fc) window.FX.burst(fc.x, fc.y, 'lightning', 14, { speed: 180, sizeMul: 1.1 });
      }
    } catch (e) {}
  }
  // 电磁：以自身为中心金色电磁环扩散 + 电弧连向每个导电目标 + 导电跳字
  function playWargodCurrentFx(d) {
    try {
      var oc = pieceCenterInLayer(d.playerId);
      if (oc) {
        bcFxEl('wg-cur-ring', oc.x - 30, oc.y - 30, 60, 60, 0, 760);
        bcFxEl('wg-cur-ring wg-cur-ring2', oc.x - 20, oc.y - 20, 40, 40, 120, 700);
        createParticlesById(d.playerId, 'lightning', 20);
      }
      (d.targets || []).forEach(function (t, i) {
        setTimeout(function () {
          var tc = pieceCenterInLayer(t.id) || (t.x !== undefined ? _wgFxCell(t.x, t.y) : null);
          if (tc) {
            bcFxEl('wg-cur-bolt', tc.x - 10, tc.y - 30, 20, 60, 0, 460);
          }
          showSkillFloatText(t.id, '⚡导电' + (t.layers || 2), 'debuff');
          if (t.id && typeof createParticlesById === 'function') createParticlesById(t.id, 'lightning', 12);
        }, 130 + i * 70);
      });
      if (d.playerId) showSkillFloatText(d.playerId, '⚡ 电磁!', 'skill-movement');
    } catch (e) {}
  }
  // 引电（大招）：撤回基础形态 + 向周围目标齐射三叉戟（金蓝光束）+ 落点爆炸 + 形态还原光柱
  function playWargodInductionFx(d) {
    try {
      var from = pieceCenterInLayer(d.playerId) || (d.from ? _wgFxCell(d.from.x, d.from.y) : null);
      if (from) {
        bcFxEl('wg-ind-pillar', from.x - 26, from.y - 120, 52, 150, 0, 620);
        createParticlesById(d.playerId, 'lightning', 26);
      }
      (d.hits || []).forEach(function (h, i) {
        setTimeout(function () {
          var tc = pieceCenterInLayer(h.id) || _wgFxCell(h.x, h.y);
          if (tc) {
            bcFxEl('wg-ind-trident', tc.x - 14, tc.y - 46, 28, 92, 0, 520);
            bcFxEl('wg-ind-blast', tc.x - 34, tc.y - 34, 68, 68, 120, 520);
            if (window.FX && typeof window.FX.burst === 'function') {
              window.FX.burst(tc.x, tc.y, 'lightning', 20, { speed: 220, sizeMul: 1.3, gravity: 50 });
            }
          }
          if (h.damage > 0) showSkillFloatText(h.id, '-' + h.damage + ' 🔱', 'damage');
          if (h.id && typeof createParticlesById === 'function') createParticlesById(h.id, 'lightning', 12);
        }, 120 + i * 110);
      });
      if (d.playerId) {
        setTimeout(function () { showSkillFloatText(d.playerId, '🔱 引电·齐射!', 'skill-movement'); }, 60);
        // 形态还原后强制重绘棋子贴图
        setTimeout(function () { if (typeof renderPlayers === 'function') renderPlayers(); }, 260);
      }
    } catch (e) {}
  }
  // ============ v34.35 死灵骑士（血红+黑） / Him（蓝色闪电+白色闪光）演出 ============
  function playNecroHimFx(ev, d) {
    try {
      d = d || {};
      var isNecro = ev.indexOf('nk_') === 0;
      var oc = d.playerId ? pieceCenterInLayer(d.playerId) : null;
      var cc = (typeof d.x === 'number' && typeof d.y === 'number') ? fxCellCenter(d.x, d.y) : null;
      var pt = cc || oc;
      var layer = $('effects-layer');
      if (pt && layer) {
        var box = bcFxEl(isNecro ? 'fx-necro-blade' : 'fx-him-bolt', 0, 0, 0, 0, 0, 700);
        if (box) {
          if (isNecro) {
            var slashes = ev === 'nk_passive' || ev === 'nk_soul_liberation' ? 3 : 2;
            var html = '';
            for (var i = 0; i < slashes; i++) {
              html += '<div class="fx-necro-slash" style="left:' + (pt.x - 65) + 'px;top:' + (pt.y - 9 + (i - 1) * 16) +
                'px;animation-delay:' + (i * 70) + 'ms;transform:rotate(' + (-25 + i * 25) + 'deg)"></div>';
            }
            box.innerHTML = html;
            setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 820);
            if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(pt.x, pt.y, 'blood', 16, { speed: 200, sizeMul: 1.1 });
          } else {
            var bolts = ev === 'him_lightning' || ev === 'him_thunder_fall' ? 4 : 2;
            var hb = '<div class="fx-him-flash" style="left:' + (pt.x - 60) + 'px;top:' + (pt.y - 60) + 'px"></div>';
            for (var j = 0; j < bolts; j++) {
              hb += '<div class="fx-him-arc" style="left:' + (pt.x - 40 + j * 24) + 'px;top:' + (pt.y - 60) +
                'px;animation-delay:' + (j * 55) + 'ms"></div>';
            }
            box.innerHTML = hb;
            setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 720);
            if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(pt.x, pt.y, 'thunder', 18, { speed: 220, sizeMul: 1.1 });
          }
        }
      }
      var labels = {
        nk_blade_place: '🗡️ 亡灵之刃', nk_blade_pickup: '🩸 拾刃斩!', nk_passive: '🩸 拾刃斩!',
        nk_blade_recall: '🩸 回魂引!', nk_phantom_charge: '👻 幽灵冲锋!', nk_soul_liberation: '💀 灵魂解放!',
        nk_liberation_dash: '🩸 灵魂冲刺!', him_lightning: '⚡ 闪电!', him_thunder_fall: '🌩️ 落雷!',
        him_legion: '💀 不死军团!', him_possess: '✨ 神之意志', him_revive: '✨ 神之复活!'
      };
      if (labels[ev] && d.playerId) showSkillFloatText(d.playerId, labels[ev], 'skill-movement');
    } catch (e) {}
  }
  // ============ v1.0.2 血眼Herobrine / 掠夺者之王 技能演出 ============
  function playObsidianPillagerFx(ev, d) {
    try {
      var oc = pieceCenterInLayer(d.playerId);
      var tc = (typeof d.x === 'number' && typeof d.y === 'number') ? (function () { try { return fxCellCenter(d.x, d.y); } catch (e) { return null; } })() : null;
      var tgtC = d.targetId ? pieceCenterInLayer(d.targetId) : null;
      if (ev === 'hb_spike') {
        // 沿方向逐格升起黑曜石刺（暗紫黑曜+血红眼芒）
        var cells = d.cells || [];
        cells.forEach(function (c, i) {
          var cc = null;
          try { cc = fxCellCenter(c.x, c.y); } catch (e) {}
          if (!cc) return;
          var sp = bcFxEl('fx-hb-spike', cc.x - 16, cc.y - 34, 32, 40, i * 60, 620);
          if (sp && d.dark) sp.classList.add('fx-hb-dark');
        });
        if (oc) {
          bcFxEl('fx-hb-eye', oc.x - 26, oc.y - 26, 52, 52, 0, 700);
          if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(oc.x, oc.y, d.dark ? 'wither' : 'purple', 16, { speed: 200, sizeMul: 1.05 });
        }
        if (d.playerId) showSkillFloatText(d.playerId, '⬛ 黑曜石刺!', 'skill-movement');
      } else if (ev === 'hb_pillar') {
        if (tc) {
          bcFxEl('fx-hb-pillar', tc.x - 22, tc.y - 62, 44, 76, 0, 700);
          bcFxEl('fx-hb-shock', tc.x - 46, tc.y - 46, 92, 92, 90, 620);
          if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(tc.x, tc.y, 'wither', 20, { speed: 240, sizeMul: 1.15, gravity: 60 });
        }
        if (d.playerId) showSkillFloatText(d.playerId, '🗿 黑曜石柱!', 'skill-movement');
      } else if (ev === 'hb_pierce') {
        var pc2 = tgtC || tc;
        if (oc && pc2) {
          // 锥形巨柱从施法者刺向目标
          var dx = pc2.x - oc.x, dy = pc2.y - oc.y;
          var len = Math.max(30, Math.sqrt(dx * dx + dy * dy));
          var ang = Math.atan2(dy, dx) * 180 / Math.PI;
          var cone = bcFxEl('fx-hb-cone', oc.x - 10, oc.y - 10, len + 24, 26, 0, 640,
            { '--fxang': ang + 'deg' });
          if (cone && d.dark) cone.classList.add('fx-hb-dark');
        }
        if (pc2) {
          bcFxEl('fx-hb-shock', pc2.x - 40, pc2.y - 40, 80, 80, 100, 560);
          if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(pc2.x, pc2.y, 'wither', 18, { speed: 220, sizeMul: 1.1 });
        }
        if (d.playerId) showSkillFloatText(d.playerId, '🔺 穿刺!', 'skill-movement');
        if (d.targetId) showFloatText(d.targetId, '🛡️护甲清空', 'shield');
      } else if (ev === 'hb_burst' || ev === 'hb_burst_start') {
        if (tc) {
          bcFxEl('fx-hb-burst', tc.x - 40, tc.y - 40, 80, 80, 0, 680);
          for (var bi = 0; bi < 6; bi++) {
            var ba = (bi / 6) * Math.PI * 2;
            bcFxEl('fx-hb-shard', tc.x - 5, tc.y - 5, 10, 10, bi * 40, 560,
              { '--hb-dx': Math.cos(ba) * 70 + 'px', '--hb-dy': Math.sin(ba) * 70 + 'px' });
          }
          if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(tc.x, tc.y, 'wither', 22, { speed: 260, sizeMul: 1.2 });
        }
        if (d.targetId) showFloatText(d.targetId, '-' + (d.damage || 15) + ' 真伤', 'damage');
        if (ev === 'hb_burst_start' && d.playerId) showSkillFloatText(d.playerId, '💥 曜石爆发!', 'skill-movement');
      } else if (ev === 'hb_empower_ready') {
        if (oc) bcFxEl('fx-hb-eye', oc.x - 22, oc.y - 22, 44, 44, 0, 620);
        if (d.playerId) showFloatText(d.playerId, '🧿血瞳强化', 'shield');
      } else if (ev === 'pk_axe_extend') {
        if (oc) {
          bcFxEl('fx-pk-axe-ring', oc.x - 52, oc.y - 52, 104, 104, 0, 660);
          bcFxEl('fx-pk-axe-ring fx-pk-axe-ring2', oc.x - 34, oc.y - 34, 68, 68, 90, 620);
          if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(oc.x, oc.y, 'blood', 18, { speed: 220, sizeMul: 1.1 });
        }
        if (d.playerId) showSkillFloatText(d.playerId, '🪓 斧延伸!', 'skill-movement');
        if (d.heal) showFloatText(d.playerId, '+' + d.heal, 'heal');
      } else if (ev === 'pk_silver_axe') {
        var sa2 = tgtC || tc;
        if (oc && sa2) {
          var sdx = sa2.x - oc.x, sdy = sa2.y - oc.y;
          var sang = Math.atan2(sdy, sdx) * 180 / Math.PI;
          bcFxEl('fx-pk-axe-fly', oc.x - 12, oc.y - 12, 24, 24, 0, 420,
            { '--fxang': sang + 'deg', '--pk-fly': Math.max(30, Math.sqrt(sdx * sdx + sdy * sdy)) + 'px' });
        }
        if (sa2) {
          bcFxEl('fx-hb-shock', sa2.x - 36, sa2.y - 36, 72, 72, 120, 520);
          if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(sa2.x, sa2.y, 'blood', 14, { speed: 200, sizeMul: 1 });
        }
        if (d.playerId) showSkillFloatText(d.playerId, '🥈 银斧!', 'skill-movement');
        if (d.slowed && d.targetId) showFloatText(d.targetId, '⛓️减速', 'shield');
      } else if (ev === 'pk_vex_synergy' || ev === 'pk_vex_teleport') {
        if (ev === 'pk_vex_teleport' && d.from && d.to) {
          var fc = null, tc2 = null;
          try { fc = fxCellCenter(d.from.x, d.from.y); } catch (e) {}
          try { tc2 = fxCellCenter(d.to.x, d.to.y); } catch (e) {}
          if (fc) bcFxEl('fx-pk-vex-pull', fc.x - 30, fc.y - 30, 60, 60, 0, 560);
          if (tc2) {
            bcFxEl('fx-pk-vex-pull', tc2.x - 30, tc2.y - 30, 60, 60, 140, 560);
            if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(tc2.x, tc2.y, 'purple', 14, { speed: 200, sizeMul: 1 });
          }
          if (d.targetId) showFloatText(d.targetId, '👻被传送!', 'shield');
        } else if (oc) {
          for (var vi = 0; vi < (d.vexes || 3); vi++) {
            bcFxEl('fx-pk-vex', oc.x - 18 + (vi - 1) * 30, oc.y - 40, 36, 36, vi * 90, 700);
          }
        }
        if (d.playerId) showSkillFloatText(d.playerId, '👻 恼鬼协同!', 'skill-movement');
      } else if (ev === 'pk_horse_charge') {
        // 幽灵马：从起点冲向落点的青白色马形光轨 + 路径冲击波
        var pathC = d.path || [];
        if (oc) bcFxEl('fx-pk-horse', oc.x - 34, oc.y - 30, 68, 60, 0, 620,
          { '--pk-dx': (((d.to && d.to.x ? d.to.x : 0) - (d.from && d.from.x ? d.from.x : 0)) * 40) + 'px',
            '--pk-dy': (((d.to && d.to.y ? d.to.y : 0) - (d.from && d.from.y ? d.from.y : 0)) * 40) + 'px' });
        pathC.forEach(function (c, i) {
          var cc = null;
          try { cc = fxCellCenter(c.x, c.y); } catch (e) {}
          if (cc) bcFxEl('fx-pk-gallop', cc.x - 24, cc.y - 24, 48, 48, 60 + i * 70, 480);
        });
        var landC = d.to ? (function () { try { return fxCellCenter(d.to.x, d.to.y); } catch (e) { return null; } })() : null;
        if (landC) bcFxEl('fx-hb-shock', landC.x - 44, landC.y - 44, 88, 88, 320, 560);
        if (window.FX && typeof window.FX.burst === 'function' && landC) window.FX.burst(landC.x, landC.y, 'purple', 20, { speed: 240, sizeMul: 1.15 });
        if (d.playerId) {
          showSkillFloatText(d.playerId, d.empowered ? '🐴👻 幽灵马冲锋!' : '🐴 幽灵马冲锋!', 'skill-movement');
          if (d.heal) showFloatText(d.playerId, '+' + d.heal, 'heal');
        }
      } else if (ev === 'pk_empower') {
        if (oc) {
          bcFxEl('fx-pk-empower', oc.x - 34, oc.y - 34, 68, 68, 0, 760);
          if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(oc.x, oc.y, d.empowered ? 'purple' : 'ice', 16, { speed: 200, sizeMul: 1.05 });
        }
        if (d.playerId) showFloatText(d.playerId, d.empowered ? '🐗强化形态' : '强化结束', d.empowered ? 'shield' : 'damage');
      }
    } catch (e) {}
  }
  // ============ v1.0.3 治愈系女神薇薇安 / 猪灵祭司圣光强化 演出 ============
  function playVivianHolyFx(ev, d) {
    try {
      var oc = (typeof d.playerId === 'number' || typeof d.playerId === 'string') ? pieceCenterInLayer(d.playerId) : null;
      var tc = (typeof d.x === 'number' && typeof d.y === 'number') ? (function () { try { return fxCellCenter(d.x, d.y); } catch (e) { return null; } })() : null;
      if (ev === 'vv_song') {
        // 治愈之歌：粉色音波涟漪从施法者扩散 + 治疗跳字
        var sc = oc || tc;
        if (sc) {
          bcFxEl('fx-vv-song', sc.x - 40, sc.y - 40, 80, 80, 0, 900);
          bcFxEl('fx-vv-song-ring', sc.x - 56, sc.y - 56, 112, 112, 120, 900);
          if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(sc.x, sc.y, 'heal', 14, { speed: 160, sizeMul: 1 });
        }
        if (d.playerId && !d.tick) showSkillFloatText(d.playerId, '🎵 治愈之歌!', 'skill-movement');
        if (d.heal > 0) showFloatText(d.playerId, '+' + d.heal, 'heal');
      } else if (ev === 'vv_blink') {
        // 神出鬼没：起点粉光收束、落点绽放，队友治疗跳字
        if (d.from && d.to) {
          var vbFrom = null, vbTo = null;
          try { vbFrom = fxCellCenter(d.from.x, d.from.y); } catch (e) {}
          try { vbTo = fxCellCenter(d.to.x, d.to.y); } catch (e) {}
          if (vbFrom) bcFxEl('fx-vv-blink-out', vbFrom.x - 28, vbFrom.y - 28, 56, 56, 0, 500);
          if (vbTo) {
            bcFxEl('fx-vv-blink-in', vbTo.x - 34, vbTo.y - 34, 68, 68, 60, 620);
            if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(vbTo.x, vbTo.y, 'heal', 16, { speed: 200, sizeMul: 1.05 });
          }
        }
        if (d.allyId && d.heal > 0) showFloatText(d.allyId, '+' + d.heal, 'heal');
        if (d.playerId) showSkillFloatText(d.playerId, '💫 神出鬼没!', 'skill-movement');
      } else if (ev === 'vv_tree') {
        // 方向树：金色星光长出
        if (tc) {
          bcFxEl('fx-vv-tree-grow', tc.x - 34, tc.y - 44, 68, 70, 0, 760);
          if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(tc.x, tc.y, 'nature', 16, { speed: 180, sizeMul: 1 });
        }
        if (d.playerId) showSkillFloatText(d.playerId, '🌳 方向树!', 'skill-movement');
      } else if (ev === 'vv_tree_heal') {
        // 方向树治疗：绿色治疗环
        if (tc) {
          bcFxEl('fx-vv-tree-heal', tc.x - 44, tc.y - 44, 88, 88, 0, 700);
        }
        if (d.heal > 0 && d.playerId) showFloatText(d.playerId, '+' + d.heal, 'heal');
      } else if (ev === 'vv_clone_spawn') {
        // 分身出现：白色星光闪耀
        if (tc) {
          bcFxEl('fx-vv-clone-spawn', tc.x - 30, tc.y - 30, 60, 60, 0, 640);
          if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(tc.x, tc.y, 'white', 12, { speed: 170, sizeMul: 0.95 });
        }
      } else if (ev === 'vv_clone_heal') {
        // 分身被击破 → 本体恢复：粉色治疗脉冲 + 跳字
        var hc = d.targetId ? pieceCenterInLayer(d.targetId) : null;
        if (hc) {
          bcFxEl('fx-vv-clone-heal', hc.x - 40, hc.y - 40, 80, 80, 0, 760);
          if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(hc.x, hc.y, 'heal', 18, { speed: 210, sizeMul: 1.1 });
          if (d.heal > 0) showFloatText(d.targetId, '+' + d.heal, 'heal');
        }
      } else if (ev === 'vv_mass_clones') {
        // 大招：全场星光绽放
        if (oc) {
          bcFxEl('fx-vv-ult', oc.x - 60, oc.y - 60, 120, 120, 0, 900);
          if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(oc.x, oc.y, 'white', 22, { speed: 240, sizeMul: 1.2 });
        }
        if (d.playerId) showSkillFloatText(d.playerId, '👥 这世界有那么多人!', 'skill-movement');
      } else if (ev === 'glorious_days_open') {
        // 猪灵祭司·光辉岁月开启：金色圣光洒落周围4格
        var gc = oc || tc;
        if (gc) {
          bcFxEl('fx-vv-glorious-open', gc.x - 52, gc.y - 52, 104, 104, 0, 860);
          bcFxEl('fx-vv-glorious-ring', gc.x - 72, gc.y - 72, 144, 144, 100, 860);
          if (window.FX && typeof window.FX.burst === 'function') window.FX.burst(gc.x, gc.y, 'heal', 20, { speed: 220, sizeMul: 1.15 });
        }
        if (d.heal > 0) showFloatText(d.playerId, '+' + d.heal, 'heal');
        if (d.playerId) showSkillFloatText(d.playerId, '🌞 光辉岁月!', 'skill-movement');
      } else if (ev === 'glorious_days_ally_heal') {
        if (oc) bcFxEl('fx-vv-glorious-open', oc.x - 44, oc.y - 44, 88, 88, 0, 700);
        if (d.heal > 0) showFloatText(d.playerId, '+' + d.heal, 'heal');
      }
    } catch (e) {}
  }
  // ============ v34.34 溺尸王（战神之刃）独立角色：横扫 / 赋电 / 超载 / 雷击演出 ============
  function playWargodStandaloneFx(ev, d) {
    try {
      var oc = pieceCenterInLayer(d.playerId);
      if (ev === 'wg_sweep') {
        if (oc) {
          bcFxEl('wg-ww-ring', oc.x - 62, oc.y - 62, 124, 124, 0, 720);
          bcFxEl('wg-ww-ring wg-ww-ring2', oc.x - 44, oc.y - 44, 88, 88, 90, 640);
          for (var i = 0; i < 12; i++) {
            var a = (i / 12) * Math.PI * 2;
            bcFxEl('wg-ww-blade', oc.x - 5, oc.y - 5, 10, 10, i * 20, 620,
              { '--wg-dx': Math.cos(a) * 76 + 'px', '--wg-dy': Math.sin(a) * 76 + 'px' });
          }
          if (window.FX && typeof window.FX.burst === 'function') {
            window.FX.burst(oc.x, oc.y, 'magic', 22, { speed: 240, sizeMul: 1.2, gravity: 40 });
          }
        }
        if (d.playerId) showSkillFloatText(d.playerId, '🌀 横扫!', 'skill-movement');
      } else if (ev === 'wg_empower') {
        if (oc) {
          bcFxEl('wg-cur-ring', oc.x - 30, oc.y - 30, 60, 60, 0, 760);
          createParticlesById(d.playerId, 'lightning', 18);
        }
        if (d.playerId) showSkillFloatText(d.playerId, '⚡ 赋电!', 'skill-movement');
      } else if (ev === 'wg_overload') {
        if (oc) {
          bcFxEl('wg-cur-ring', oc.x - 34, oc.y - 34, 68, 68, 0, 760);
          bcFxEl('wg-cur-ring wg-cur-ring2', oc.x - 22, oc.y - 22, 44, 44, 120, 700);
          createParticlesById(d.playerId, 'lightning', 24);
        }
        if (d.playerId) showSkillFloatText(d.playerId, '🔋 超载!', 'skill-movement');
      } else if (ev === 'wg_thunder_strike') {
        var tc = _wgFxCell(d.x, d.y);
        if (tc) {
          bcFxEl('wg-hc-beam', tc.x - 18, tc.y - 150, 36, 170, 0, 560);
          bcFxEl('wg-hc-impact', tc.x - 46, tc.y - 46, 92, 92, 110, 620);
          if (window.FX && typeof window.FX.burst === 'function') {
            window.FX.burst(tc.x, tc.y, 'lightning', 24, { speed: 220, sizeMul: 1.25, gravity: 50 });
          }
        }
        if (d.playerId) showSkillFloatText(d.playerId, '🌩️ 雷击!', 'skill-movement');
      } else if (ev === 'wg_empower_splash') {
        (d.hits || []).forEach(function (h, i) {
          setTimeout(function () {
            var hc = pieceCenterInLayer(h.id) || (h.x !== undefined ? _wgFxCell(h.x, h.y) : null);
            if (hc) bcFxEl('wg-cur-bolt', hc.x - 10, hc.y - 30, 20, 60, 0, 460);
            if (h.damage > 0) showSkillFloatText(h.id, '-' + h.damage + ' ⚡', 'float-elem-lightning');
            if (h.id && typeof createParticlesById === 'function') createParticlesById(h.id, 'lightning', 10);
          }, 80 + i * 60);
        });
      } else if (ev === 'wg_thunder_strike_tick') {
        var zc = _wgFxCell(d.x, d.y) || pieceCenterInLayer(d.targetId);
        if (zc) bcFxEl('wg-cur-bolt', zc.x - 10, zc.y - 30, 20, 60, 0, 460);
        if (d.damage > 0) showSkillFloatText(d.targetId, '-' + d.damage + ' ⚡', 'float-elem-lightning');
        createParticlesById(d.targetId, 'lightning', 12);
      }
    } catch (e) {}
  }

  // ============ v33.83 SSR 喷嚏炮：蓄力旋涡 / 吸收护盾 / 方向性巨炮光束 + 命中爆发 ============
  // 服务端 ssr_cannon_* 事件仅在 fx_event 通道下发，本函数只播视觉，不触发全量快照重渲染。
  function playSsrCannonFx(d) {
    if (!d || !d.event) return;
    var e = d.event;
    var ownerId = d.ownerId || d.playerId;

    // 蓄力：释放者身上绿色气流旋涡 + 中央提示
    if (e === 'ssr_cannon_charge') {
      var pc = l2PieceCenter(ownerId);
      if (pc) {
        bcFxEl('ssr-cannon-charge', pc.x - 48, pc.y - 48, 96, 96, 0, 1400);
        for (var ci = 0; ci < 8; ci++) {
          var ca = (ci / 8) * Math.PI * 2;
          bcFxEl('ssr-cannon-wind', pc.x - 6, pc.y - 6, 12, 12, ci * 60, 900,
            { '--ssr-dx': Math.cos(ca) * 40 + 'px', '--ssr-dy': Math.sin(ca) * 40 + 'px' });
        }
      }
      if (ownerId && typeof createParticlesById === 'function') createParticlesById(ownerId, 'nature', 18);
      showSsrCannonTitle('💨 喷嚏炮·蓄力', (d.absorbed ? '已吸收 ' + d.absorbed + ' 发' : '吸收远程攻击'), 'charge');
      try { AudioSystem.play('magicCast'); } catch (err) {}
      return;
    }

    // 吸收远程：释放者身上绿色护盾汇聚
    if (e === 'ssr_cannon_absorb') {
      var ac = l2PieceCenter(ownerId);
      if (ac) {
        bcFxEl('ssr-cannon-absorb', ac.x - 40, ac.y - 40, 80, 80, 0, 620);
      }
      if (ownerId && typeof createParticlesById === 'function') createParticlesById(ownerId, 'nature', 12);
      showSkillFloatText(ownerId, '🌬️ 吸收 +10点', 'skill-shield');
      try { AudioSystem.play('block'); } catch (err) {}
      return;
    }

    // 轰出：方向性巨炮光束 + 命中爆发 + 中央大字 + 击退粒子
    if (e === 'ssr_cannon_fire') {
      var sc = l2PieceCenter(ownerId);
      var dx = d.dirX || 0, dy = d.dirY || 0;
      if (sc) {
        // 命中终点：取最远 victim，否则沿方向延伸约 6 格
        var cellSize = (State && State.cellSize) || 44;
        var span = 6;
        if (Array.isArray(d.victims) && d.victims.length) {
          var lastV = d.victims[d.victims.length - 1];
          var lastC = (lastV && lastV.pos) ? l2CellCenter(lastV.pos.x, lastV.pos.y) : l2PieceCenter(lastV.id);
          if (lastC) span = Math.max(2, Math.round(Math.max(Math.abs(lastC.x - sc.x), Math.abs(lastC.y - sc.y)) / cellSize));
        }
        var endX = sc.x + dx * span * cellSize;
        var endY = sc.y + dy * span * cellSize;
        var beamLen = Math.sqrt((endX - sc.x) * (endX - sc.x) + (endY - sc.y) * (endY - sc.y));
        var beamAngle = Math.atan2(endY - sc.y, endX - sc.x) * 180 / Math.PI;
        // 粗光束 + 白色核心 + 前端爆头
        bcFxEl('ssr-cannon-beam', sc.x, sc.y - 18, beamLen, 36, 0, 520,
          { '--ssrang': beamAngle + 'deg' });
        bcFxEl('ssr-cannon-beam-core', sc.x, sc.y - 7, beamLen, 14, 0, 480,
          { '--ssrang': beamAngle + 'deg' });
        bcFxEl('ssr-cannon-muzzle', endX - 42, endY - 42, 84, 84, 60, 560);
        // 沿路径的绿色喷嚏液滴
        for (var pi = 1; pi <= 10; pi++) {
          var bp = pi / 10;
          bcFxEl('ssr-cannon-drop', sc.x + (endX - sc.x) * bp - 5, sc.y + (endY - sc.y) * bp - 5, 10, 10,
            pi * 22, 420);
        }
      }
      // 命中目标：绿色爆发 + 击退环 + 粒子
      (Array.isArray(d.victims) ? d.victims : []).forEach(function (v, idx) {
        var vc = l2PieceCenter(v.id);
        if (!vc) return;
        bcFxEl('ssr-cannon-hit', vc.x - 44, vc.y - 44, 88, 88, 120 + idx * 70, 600);
        if (typeof createParticlesById === 'function') createParticlesById(v.id, 'nature', 20);
      });
      if (ownerId && typeof createParticlesById === 'function') createParticlesById(ownerId, 'nature', 24);
      showSsrCannonTitle('🤧 喷嚏炮·轰出！', (d.absorbed ? '吸收 ' + d.absorbed + ' 发 · ' : '') + (d.damage || 20) + ' 点伤害', 'fire');
      try { AudioSystem.play('explosionEpic'); } catch (err) {}
      try { AudioSystem.play('whooshFast'); } catch (err) {}
      try { vibrateDevice([40, 30, 90]); } catch (err) {}
      return;
    }
  }

  // 喷嚏炮中央演出大字（复用 totem-awaken 的居中容器，配色走 nature 绿）
  function showSsrCannonTitle(title, sub, kind) {
    try {
      var overlay = document.createElement('div');
      overlay.className = 'totem-awaken-overlay ssr-cannon-overlay' + (kind === 'fire' ? ' ssr-cannon-fire' : '');
      var titleHtml = '<div class="totem-awaken-title">' + title + '</div>';
      if (sub) titleHtml += '<div class="totem-awaken-sub">' + sub + '</div>';
      overlay.innerHTML = titleHtml;
      document.body.appendChild(overlay);
      setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, kind === 'fire' ? 1700 : 1500);
    } catch (e) {}
  }

  // ============ v33.54 河豚乔 / 芥末：轻量演出事件处理 ============
  // 与 playBananaCatFx 同构：只播视觉，不触发全量快照重渲染。
  function playPufferMustardFx(d) {
    if (!d || !d.event) return;
    var e = d.event;
    // 弹跳：路径水花 + 落点涟漪
    if (e === 'puffer_bounce') {
      var bf = l2CellCenter(d.from ? d.from.x : 0, d.from ? d.from.y : 0) || l2PieceCenter(d.ownerId);
      var bt = l2CellCenter(d.to ? d.to.x : 0, d.to ? d.to.y : 0) || l2PieceCenter(d.targetId);
      if (bf && bt) {
        for (var bi = 1; bi <= 4; bi++) {
          var bp = bi / 4;
          bcFxEl('pm-splash', bf.x + (bt.x - bf.x) * bp - 12, bf.y + (bt.y - bf.y) * bp - 12, 24, 24, bi * 40, 320);
        }
      }
      var bc = l2PieceCenter(d.targetId);
      if (bc) bcFxEl('pm-water-ring', bc.x - 32, bc.y - 32, 64, 64, 100, 480);
      try { AudioSystem.play('whooshFast'); } catch (err) {}
      return;
    }
    // 浪涛：随机5格水花
    if (e === 'puffer_wave') {
      (Array.isArray(d.cells) ? d.cells : []).forEach(function (c, i) {
        var cc = l2CellCenter(c.x, c.y);
        if (!cc) return;
        bcFxEl('pm-water-ring', cc.x - 26, cc.y - 26, 52, 52, i * 55, 520);
        bcFxEl('pm-splash', cc.x - 12, cc.y - 12, 24, 24, i * 55, 380);
      });
      return;
    }
    // 毒刺展开 / 免伤触发
    if (e === 'puffer_spike_cast' || e === 'puffer_spike') {
      var sp = l2PieceCenter(d.ownerId || d.targetId) || l2CellCenter(d.x || 0, d.y || 0);
      if (sp) {
        bcFxEl('pm-spike-aura', sp.x - 38, sp.y - 38, 76, 76, 0, 620);
        for (var si = 0; si < 8; si++) {
          var sa = (si / 8) * Math.PI * 2;
          bcFxEl('pm-spike-needle', sp.x - 3, sp.y - 3, 6, 6, si * 25, 460,
            { '--pm-dx': Math.cos(sa) * 42 + 'px', '--pm-dy': Math.sin(sa) * 42 + 'px' });
        }
      }
      return;
    }
    // 巨大化展开 / 反伤
    if (e === 'puffer_giant_cast' || e === 'puffer_giant_reflect') {
      var gc = l2PieceCenter(d.ownerId) || l2CellCenter(d.x || 0, d.y || 0);
      if (gc) {
        bcFxEl('pm-giant-ring', gc.x - 90, gc.y - 90, 180, 180, 0, e === 'puffer_giant_cast' ? 1000 : 520);
        if (e === 'puffer_giant_reflect') bcFxEl('pm-reflect-ring', gc.x - 65, gc.y - 65, 130, 130, 60, 480);
      }
      if (e === 'puffer_giant_cast') { try { vibrateDevice([40, 30, 90]); } catch (err) {} }
      return;
    }
    // 傀儡之臂：伸缩光臂
    if (e === 'mustard_arm') {
      var af = l2CellCenter(d.from ? d.from.x : 0, d.from ? d.from.y : 0) || l2PieceCenter(d.ownerId);
      var at = l2CellCenter(d.to ? d.to.x : 0, d.to ? d.to.y : 0) || l2PieceCenter(d.targetId);
      if (af && at) {
        var adx = at.x - af.x, ady = at.y - af.y;
        var alen = Math.sqrt(adx * adx + ady * ady);
        bcFxEl('pm-arm-beam', af.x, af.y - 4, alen, 8, 0, 420,
          { '--pm-ang': Math.atan2(ady, adx) + 'rad' });
      }
      if (at) bcFxEl('pm-impact', at.x - 24, at.y - 24, 48, 48, 180, 380);
      return;
    }
    // 傀儡重砸 / 召唤 / 收回
    if (e === 'mustard_slam' || e === 'mustard_summon_cast' || e === 'mustard_recall') {
      var sc = e === 'mustard_slam'
        ? (l2CellCenter(d.to ? d.to.x : 0, d.to ? d.to.y : 0) || l2PieceCenter(d.puppetId))
        : (l2PieceCenter(d.ownerId) || l2CellCenter(d.x || 0, d.y || 0));
      if (sc) {
        bcFxEl('pm-puppet-ring', sc.x - 55, sc.y - 55, 110, 110, 0, 680);
        for (var ci = 0; ci < 6; ci++) {
          var ca = (ci / 6) * Math.PI * 2;
          bcFxEl('pm-puppet-spark', sc.x - 5, sc.y - 5, 10, 10, ci * 40, 460,
            { '--pm-dx': Math.cos(ca) * 52 + 'px', '--pm-dy': Math.sin(ca) * 52 + 'px' });
        }
      }
      if (e === 'mustard_slam') { try { vibrateDevice([25, 20, 45]); } catch (err) {} }
      return;
    }
    // 火傀儡·火焰突击：冲刺路径燃烧
    if (e === 'mustard_fire_rush') {
      var ff = l2CellCenter(d.from ? d.from.x : 0, d.from ? d.from.y : 0) || l2PieceCenter(d.summonId);
      if (ff) bcFxEl('pm-blink-ghost', ff.x - 22, ff.y - 22, 44, 44, 0, 420);
      (Array.isArray(d.cells) ? d.cells : []).forEach(function (c, i) {
        var fc = l2CellCenter(c.x, c.y);
        if (fc) bcFxEl('pm-fire-step', fc.x - 24, fc.y - 24, 48, 48, i * 55, 520);
      });
      try { AudioSystem.play('whooshFast'); } catch (err) {}
      return;
    }
    // v33.55 钢铁之心·召回：傀儡拉回身边 + 心形冲击环
    if (e === 'mustard_heart_recall') {
      var hrf = l2CellCenter(d.from ? d.from.x : 0, d.from ? d.from.y : 0) || l2PieceCenter(d.puppetId);
      var hrt = l2CellCenter(d.to ? d.to.x : 0, d.to ? d.to.y : 0) || l2PieceCenter(d.ownerId);
      if (hrf && hrt) {
        for (var hri = 1; hri <= 4; hri++) {
          var hrp = hri / 4;
          bcFxEl('pm-splash', hrf.x + (hrt.x - hrf.x) * hrp - 12, hrf.y + (hrt.y - hrf.y) * hrp - 12, 24, 24, hri * 35, 300);
        }
      }
      if (hrt) bcFxEl('pm-heart-ring', hrt.x - 55, hrt.y - 55, 110, 110, 0, 760);
      var hoc = l2PieceCenter(d.ownerId);
      if (hoc) bcFxEl('pm-puppet-ring', hoc.x - 60, hoc.y - 60, 120, 120, 90, 620);
      try { AudioSystem.play('magic3'); } catch (err) {}
      return;
    }
    // 钢铁之心 / 红宝石剑
    if (e === 'mustard_heart') {
      var hc = l2PieceCenter(d.ownerId);
      if (hc) bcFxEl('pm-heart-ring', hc.x - 42, hc.y - 42, 84, 84, 0, 720);
      return;
    }
    if (e === 'mustard_ruby_blade') {
      var rc = l2PieceCenter(d.targetId);
      if (rc) {
        bcFxEl('pm-ruby-slash', rc.x - 34, rc.y - 34, 68, 68, 0, 420);
        bcFxEl('pm-impact', rc.x - 20, rc.y - 20, 40, 40, 80, 340);
      }
      return;
    }
  }

  // ============ v32.84 李蝶二号分身：轻量演出事件处理 ============
  // v33.78 李蝶三号分身轻量演出（服务器走 broadcastFx）
  function playLidie3Fx(d) {
    if (!d || !d.event) return;
    switch (d.event) {
      case 'ld3_pulse_cast': {
        var c = (typeof l2CellCenter === 'function') ? l2CellCenter(d.x, d.y) : null;
        if (c && $('effects-layer')) {
          var ring = fxTake();
          ring.className = 'ld3-pulse-ring';
          ring.style.left = c.x + 'px';
          ring.style.top = c.y + 'px';
          $('effects-layer').appendChild(ring);
          parkLater(ring, 700);
        }
        try { AudioSystem.play('whoosh'); } catch (e) {}
        break;
      }
      case 'ld3_nuke_energy':
        if (d.x !== undefined && d.y !== undefined) {
          try { createSkillIconPopup(d.x, d.y, '⚡+' + (d.amount || 0)); } catch (e) {}
        }
        break;
    }
  }

  // v33.97 李蝶一号大招局内特效：由服务端在动画播完、伤害结算时通过 broadcastFx 下发。
  // 只播视觉，不触发全量重渲染（伤害跳字走 applyDamage 的 hp_float 通道）。
  function playLidie1UltFx(d) {
    if (!d || !d.event) return;
    if (d.event === 'ld1_flame_slash') {
      // 烈炎空明斩：横扫火焰爆发 + 每个命中目标火焰粒子
      if (d.playerId) createParticlesById(d.playerId, 'fire', 14);
      (d.hits || []).forEach(function (h) {
        if (!h || !h.id) return;
        createParticlesById(h.id, 'fire', 10);
        try { showSkillFloatText(h.id, '-' + (h.damage || 0), 'float-elem-fire'); } catch (e) {}
      });
    } else if (d.event === 'ld1_five_thunder') {
      // 极闪五雷杀：目标连续雷击粒子 + 终结伤害
      if (d.targetId) {
        createParticlesById(d.targetId, 'lightning', 16);
        setTimeout(function () { createParticlesById(d.targetId, 'lightning', 10); }, 140);
      }
    }
  }

  // 由 handleMessage 的 'fx_event' 分支调用（服务器走 broadcastFx，仅下发事件字段）。
  // 关键点：本函数只播视觉特效，绝不调用 scheduleUIRender / renderBoard 等全量重渲染，
  // 从而消除「释放技能后大量子事件触发完整快照重算/重渲染」造成的卡顿。
  function playLidie2Fx(d) {
    if (!d || !d.event) return;
    switch (d.event) {
      case 'lidie2_blink':
        // 一闪：原地暗影虚影 + 暗影残影 + 劲风环（起点与落点各一组）
        (function() {
          if (d.from) createL2ShadowPhantom(d.from.x, d.from.y);
          var c = l2CellCenter(d.from ? d.from.x : 0, d.from ? d.from.y : 0);
          if (c) { createL2ShadowTrail(c.x, c.y, 1.1); createL2WindRing(c.x, c.y); }
          var l = l2CellCenter(d.land ? d.land.x : 0, d.land ? d.land.y : 0);
          if (l) { createL2ShadowTrail(l.x, l.y, .9); createL2WindRing(l.x, l.y); }
          var pc = l2PieceCenter(d.playerId);
          if (pc) createL2ShadowTrail(pc.x, pc.y, 1.25);
        })();
        AudioSystem.play('teleport');
        shakeBoard();
        break;
      case 'lidie2_dash':
        // 突刺：沿路径留下暗影残影
        (function() {
          var path = d.path || [];
          path.forEach(function(p, i) {
            setTimeout(function() {
              var c = l2CellCenter(p.x, p.y);
              if (c) createL2ShadowTrail(c.x, c.y, .8);
            }, i * 45);
          });
        })();
        AudioSystem.play('whooshFast');
        break;
      case 'lidie2_slash':
        // 斩击命中：溅血 + 紫色斩击
        (function() {
          var c = l2PieceCenter(d.targetId);
          if (!c) return;
          createL2BloodSplash(c.x, c.y, 4);
          playSpriteFx(d.targetId, 'slash_purple');
          createParticlesById(d.targetId, 'blood', 8);
          showSkillFloatText(d.targetId, (d.index ? ('✕' + d.index + ' ') : '') + '-' + (d.damage || 0), 'float-elem-fire');
        })();
        break;
      case 'lidie2_blade_cast':
        // 刀锋：斩出剑气
        (function() {
          var c = l2CellCenter(d.x, d.y);
          if (c) { createL2ShadowTrail(c.x, c.y, 1.3); createL2BladeWave(c.x, c.y, d.dirX, d.dirY); }
          var pc = l2PieceCenter(d.playerId);
          if (pc) createL2ShadowTrail(pc.x, pc.y, 1.1);
        })();
        AudioSystem.play('whooshFast');
        break;
      case 'lidie2_blade_move':
        // 剑气飞行中
        (function() {
          var c = l2CellCenter(d.x, d.y);
          if (c) createL2BladeWave(c.x, c.y, d.dirX, d.dirY);
        })();
        break;
      case 'lidie2_blade_hit':
        // 剑气命中：溅血 + 宽3格命中带（仅在造成实际伤害时震屏，避免每段剑气都震——性能/观感优化）
        (function() {
          var c = l2CellCenter(d.x, d.y);
          if (c) createL2BloodSplash(c.x, c.y, 5);
          createL2BladeMark(d.x, d.y);
          playSpriteFx(d.targetId, 'slash_purple');
          showSkillFloatText(d.targetId, '🌪️-' + (d.damage || 0), 'float-elem-fire');
        })();
        if (d.damage > 0) shakeBoard();
        break;
      case 'lidie2_blade_gone':
        // 剑气消散：落点微光
        (function() {
          var c = l2CellCenter(d.x, d.y);
          if (c) createL2WindRing(c.x, c.y);
        })();
        break;
      case 'lidie2_shadow_strike':
        // 暗影突袭
        (function() {
          var c = l2PieceCenter(d.targetId);
          if (c) createL2ShadowTwin(c.x, c.y);
          createL2BloodSplash(c ? c.x : 0, c ? c.y : 0, 4);
          showSkillFloatText(d.targetId, '👥暗影-' + (d.damage || 0), 'float-elem-fire');
          playSpriteFx(d.targetId, 'slash_purple');
        })();
        AudioSystem.play('slashHeavy');
        break;
      case 'lidie2_execute':
        // 魂影双生·斩杀
        (function() {
          var c = l2PieceCenter(d.targetId);
          if (c) { createL2ShadowTwin(c.x, c.y); createL2BloodSplash(c.x, c.y, 8); }
          showSkillFloatText(d.targetId, '💀斩杀!', 'float-elem-fire');
        })();
        AudioSystem.play('explosionBig');
        shakeBoard('heavy');
        setTimeout(function() { shakeBoard(); }, 260);
        break;
      case 'lidie2_shadow_twin':
        // 魂影双生释放
        (function() {
          var pc = l2PieceCenter(d.playerId);
          if (pc) createL2ShadowTwin(pc.x, pc.y);
          showSkillFloatText(d.playerId, '👥魂影双生! 技能CD-1', 'float-elem-neutral');
        })();
        AudioSystem.play('magicCast');
        break;
      case 'lidie2_blade_aura':
        // v33.75：使用技能后普攻变为【3技能·刀锋】同款选方向剑气波（伤害9）
        (function() {
          var c = l2PieceCenter(d.targetId);
          if (c) { createL2BladeWave(c.x, c.y, 0, 1); createL2BloodSplash(c.x, c.y, 4); }
          playSpriteFx(d.targetId, 'slash_purple');
          createParticlesById(d.targetId, 'blood', 6);
          showSkillFloatText(d.targetId, '🌪️剑气-' + (d.damage || 7), 'float-elem-fire');
        })();
        break;
      case 'lidie2_cd_reduce':
        showSkillFloatText(d.playerId, '🌀技能CD-1', 'float-elem-neutral');
        break;
      case 'lidie2_blade_tick':
        // 刀锋剑气每回合结算后由 game_update（lidie2_blade_tick）同步血量/阵亡；此处仅作为占位（无额外特效）
        break;
    }
  }

  function createTeleportEffect(playerId) {
    var piece = $(`piece-${playerId}`);
    if (!piece) return;
    
    var rect = piece.getBoundingClientRect();
    var boardRect = getBoardRect();
    var cx = rect.left - boardRect.left + rect.width / 2;
    var cy = rect.top - boardRect.top + rect.height / 2;
    
    // 紫色粒子爆发
    var container = document.createElement('div');
    container.className = 'teleport-particles';
    container.style.left = (cx - 25) + 'px';
    container.style.top = (cy - 25) + 'px';
    
    for (var i = 0; i < 12; i++) {
      var spark = document.createElement('div');
      spark.className = 'teleport-spark';
      var angle = (Math.PI * 2 * i) / 12;
      var dist = 20 + Math.random() * 25;
      spark.style.setProperty('--tx', Math.cos(angle) * dist + 'px');
      spark.style.setProperty('--ty', Math.sin(angle) * dist + 'px');
      spark.style.left = '20px';
      spark.style.top = '20px';
      container.appendChild(spark);
    }
    
    $('effects-layer').appendChild(container);
    setTimeout(function() { container.remove(); }, 600);
  }

  // ============ 矿车冲刺轨迹 ============
  function createMinecartTrails(playerId) {
    var piece = $(`piece-${playerId}`);
    if (!piece) return;
    
    var rect = piece.getBoundingClientRect();
    var boardRect = getBoardRect();
    var cx = rect.left - boardRect.left + rect.width / 2;
    var cy = rect.top - boardRect.top + rect.height / 2;
    var cellSize = State.cellSize || 50;
    
    var directions = [
      { dx: 0, dy: -1 }, { dx: 0, dy: 1 },
      { dx: -1, dy: 0 }, { dx: 1, dy: 0 }
    ];
    
    directions.forEach(function(dir, idx) {
      var trail = document.createElement('div');
      trail.className = 'minecart-trail';
      trail.style.left = cx + 'px';
      trail.style.top = cy + 'px';
      trail.style.width = (3 * (cellSize + 1)) + 'px';
      trail.style.height = '2px';
      trail.style.transformOrigin = 'left center';
      
      var angle = Math.atan2(dir.dy, dir.dx) * 180 / Math.PI;
      trail.style.transform = 'rotate(' + angle + 'deg)';
      trail.style.animationDelay = (idx * 0.1) + 's';
      trail.style.background = 'linear-gradient(90deg, rgba(180,120,60,0.8), rgba(160,100,50,0.4), transparent)';
      
      $('effects-layer').appendChild(trail);
      setTimeout(function() { trail.remove(); }, 1000);
    });
  }

  // ============ Steve大招 - 紫色巨剑风暴特效 ============

  // 全屏紫色闪光
  function createUltimateScreenFlash() {
    var flash = document.createElement('div');
    flash.className = 'ultimate-screen-flash';
    document.body.appendChild(flash);
    setTimeout(function() { flash.remove(); }, 550);
  }

  // 在角色位置画旋转巨剑
  function createUltimateSwordSwirl(playerId) {
    var piece = $('piece-' + playerId);
    if (!piece) return;
    var rect = piece.getBoundingClientRect();
    var boardRect = getBoardRect();
    var cx = rect.left - boardRect.left + rect.width / 2;
    var cy = rect.top - boardRect.top + rect.height / 2;

    var swirl = document.createElement('div');
    swirl.className = 'ultimate-sword-swirl';
    swirl.style.left = cx + 'px';
    swirl.style.top = cy + 'px';

    var sword = document.createElement('div');
    sword.className = 'ultimate-sword-icon';
    sword.textContent = '🗡️';
    swirl.appendChild(sword);

    $('effects-layer').appendChild(swirl);
    setTimeout(function() { swirl.remove(); }, 900);
  }

  // 紫色环形粒子：12-16个粒子呈环状从中心向外扩散
  function createPurpleRingSwirl(playerId, blue) {
    var piece = $('piece-' + playerId);
    if (!piece) return;
    var rect = piece.getBoundingClientRect();
    var boardRect = getBoardRect();
    var cx = rect.left - boardRect.left + rect.width / 2;
    var cy = rect.top - boardRect.top + rect.height / 2;

    var container = document.createElement('div');
    container.className = blue ? 'ultimate-ring-particles sk-blue-tint' : 'ultimate-ring-particles';
    container.style.left = cx + 'px';
    container.style.top = cy + 'px';

    var count = 14;
    var radius = (rect.width || 40) * 1.2;
    for (var i = 0; i < count; i++) {
      var p = document.createElement('div');
      p.className = 'ultimate-ring-particle';
      var angle = (Math.PI * 2 / count) * i - Math.PI / 2;
      var tx = Math.cos(angle) * radius;
      var ty = Math.sin(angle) * radius;
      p.style.left = '0px';
      p.style.top = '0px';
      // CSS 变量设置轨迹
      p.style.setProperty('--trajectory', 'translate(' + tx.toFixed(1) + 'px, ' + ty.toFixed(1) + 'px)');
      p.style.animationDelay = (i * 0.03) + 's';
      container.appendChild(p);
    }

    $('effects-layer').appendChild(container);
    setTimeout(function() { container.remove(); }, 1100);
  }

  // 紫色能量冲击波 + 内核
  function createPurpleShockwave(playerId) {
    var piece = $('piece-' + playerId);
    if (!piece) return;
    var rect = piece.getBoundingClientRect();
    var boardRect = getBoardRect();
    var cx = rect.left - boardRect.left + rect.width / 2;
    var cy = rect.top - boardRect.top + rect.height / 2;

    // 外环冲击波
    var wave = document.createElement('div');
    wave.className = 'ultimate-shockwave';
    wave.style.left = cx + 'px';
    wave.style.top = cy + 'px';
    $('effects-layer').appendChild(wave);
    setTimeout(function() { wave.remove(); }, 950);

    // 内核闪烁
    var core = document.createElement('div');
    core.className = 'ultimate-core';
    core.style.left = cx + 'px';
    core.style.top = cy + 'px';
    core.style.background = 'radial-gradient(circle, #ffffff 0%, #ff80ff 30%, #c060ff 60%, #8020e0 100%)';
    core.style.borderRadius = '50%';
    core.style.boxShadow = '0 0 30px rgba(255,128,255,0.9), 0 0 60px rgba(180,80,255,0.6)';
    $('effects-layer').appendChild(core);
    setTimeout(function() { core.remove(); }, 750);
  }

  // 紫色光束到目标(Steve大招变体)
  function createPurpleUltimateBeam(attackerId, targetId, blue) {
    var attacker = $('piece-' + attackerId);
    var target = $('piece-' + targetId);
    if (!attacker || !target) return;

    var aRect = attacker.getBoundingClientRect();
    var tRect = target.getBoundingClientRect();
    var boardRect = getBoardRect();
    var x1 = aRect.left - boardRect.left + aRect.width / 2;
    var y1 = aRect.top - boardRect.top + aRect.height / 2;
    var x2 = tRect.left - boardRect.left + tRect.width / 2;
    var y2 = tRect.top - boardRect.top + tRect.height / 2;
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy);
    var angle = Math.atan2(dy, dx) * 180 / Math.PI;

    // 紫色光束本体
    var beam = document.createElement('div');
    beam.className = 'skill-beam ultimate-purple';
    beam.style.left = x1 + 'px';
    beam.style.top = y1 + 'px';
    beam.style.width = len + 'px';
    beam.style.setProperty('--fxang', angle + 'deg');
    $('effects-layer').appendChild(beam);
    setTimeout(function() { beam.remove(); }, 750);
  }

  // Steve大招组合特效 - 调用上面所有 + 综合攻击特效
  function createSteveUltimateFx(playerId, targets, blue) {
    // 1. 全屏紫色闪（v32.67 愤怒的史蒂夫皮肤 → 蓝色闪）
    createUltimateScreenFlash(blue);

    // 2. 中心震动 + 紫色冲击波
    createPurpleShockwave(playerId, blue);

    // 3. 紫色环形粒子(角色为中心)
    createPurpleRingSwirl(playerId, blue);

    // 4. 巨剑旋转(角色为中心)
    createUltimateSwordSwirl(playerId, blue);

    // 5. 强化震动(6步)
    shakeBoard();

    // 6. 延迟后对每个目标发射紫色光束
    setTimeout(function() {
      (targets || []).forEach(function(t, idx) {
        setTimeout(function() {
          createPurpleUltimateBeam(playerId, t.id, blue);
          // 紫色AOE冲击目标位置
          var targetPiece = $('piece-' + t.id);
          if (targetPiece) {
            var rect = targetPiece.getBoundingClientRect();
            var boardRect = getBoardRect();
            var cx = rect.left - boardRect.left + rect.width / 2;
            var cy = rect.top - boardRect.top + rect.height / 2;
            var burst = document.createElement('div');
            burst.className = 'skill-aoe-burst ' + (blue ? 'ultimate-blue' : 'ultimate-purple');
            var size = 90;
            burst.style.left = (cx - size / 2) + 'px';
            burst.style.top = (cy - size / 2) + 'px';
            burst.style.width = size + 'px';
            burst.style.height = size + 'px';
            $('effects-layer').appendChild(burst);
            setTimeout(function() { burst.remove(); }, 1050);
          }
        }, idx * 80);
      });
    }, 200);
  }


  function createParticlesById(targetId, type, count) {
    createParticles(targetId, type, count);
  }

  // ============ Alex大招 - 烟花火箭爆炸特效 ============

  // 获取棋子中心坐标(相对棋盘)
  function getFireworkCenter(id) {
    var piece = $('piece-' + id);
    if (!piece) return null;
    var rect = piece.getBoundingClientRect();
    var boardRect = getBoardRect();
    return {
      x: rect.left - boardRect.left + rect.width / 2,
      y: rect.top - boardRect.top + rect.height / 2
    };
  }

  // 暖色全屏闪光(爆炸瞬间)
  function createFireworkScreenFlash() {
    var flash = document.createElement('div');
    flash.className = 'firework-screen-flash';
    document.body.appendChild(flash);
    setTimeout(function() { flash.remove(); }, 550);
  }

  // 烟花粒子爆炸：以目标为中心，多彩火花呈放射状爆开
  function createFireworkBurst(targetId, big) {
    var c = getFireworkCenter(targetId);
    if (!c) return;

    // 爆炸核心闪光
    var core = document.createElement('div');
    core.className = 'firework-core';
    if (!big) { core.style.width = '40px'; core.style.height = '40px'; core.style.margin = '-20px 0 0 -20px'; }
    core.style.left = c.x + 'px';
    core.style.top = c.y + 'px';
    $('effects-layer').appendChild(core);
    setTimeout(function() { core.remove(); }, 700);

    // 暖色冲击波
    var wave = document.createElement('div');
    wave.className = 'firework-shockwave';
    if (!big) { wave.style.width = '110px'; wave.style.height = '110px'; wave.style.margin = '-55px 0 0 -55px'; }
    wave.style.left = c.x + 'px';
    wave.style.top = c.y + 'px';
    $('effects-layer').appendChild(wave);
    setTimeout(function() { wave.remove(); }, 950);

    // 放射状多彩火花(每次爆炸随机一套烟花配色)
    var palettes = [
      ['#ff5544', '#ffaa00', '#ffdd44', '#ffffff'],
      ['#ff66cc', '#ffaa33', '#ffee88', '#ff4488'],
      ['#66ddff', '#88ffcc', '#ffee66', '#ffffff'],
      ['#ffa040', '#ff6020', '#ffd060', '#fff0b0']
    ];
    var colors = palettes[Math.floor(Math.random() * palettes.length)];

    var container = document.createElement('div');
    container.className = 'firework-sparks';
    container.style.left = c.x + 'px';
    container.style.top = c.y + 'px';

    var count = big ? 30 : 14;
    for (var i = 0; i < count; i++) {
      var p = document.createElement('div');
      p.className = 'firework-spark';
      // 均匀角度 + 少量随机偏移，距离随机 => 真实烟花的不规则扩散
      var angle = (Math.PI * 2 / count) * i + (Math.random() - 0.5) * 0.5;
      var dist = (big ? 55 : 34) + Math.random() * (big ? 55 : 26);
      var tx = Math.cos(angle) * dist;
      var ty = Math.sin(angle) * dist;
      p.style.setProperty('--trajectory', 'translate(' + tx.toFixed(1) + 'px, ' + ty.toFixed(1) + 'px)');
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 0.06) + 's';
      var sz = (big ? 5 : 4) + Math.random() * 4;
      p.style.width = sz + 'px';
      p.style.height = sz + 'px';
      container.appendChild(p);
    }
    $('effects-layer').appendChild(container);
    setTimeout(function() { container.remove(); }, 1200);
  }

  // 火箭弹道：发光弹体从施法者飞向主目标
  function createRocketProjectile(attackerId, targetId, onArrive) {
    var from = getFireworkCenter(attackerId);
    var to = targetId ? getFireworkCenter(targetId) : null;
    if (!from || !to) { if (onArrive) onArrive(); return; }

    var dx = to.x - from.x;
    var dy = to.y - from.y;

    var rocket = document.createElement('div');
    rocket.className = 'firework-rocket';
    rocket.style.left = from.x + 'px';
    rocket.style.top = from.y + 'px';
    rocket.style.setProperty('--fly', 'translate(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px)');
    $('effects-layer').appendChild(rocket);
    setTimeout(function() { rocket.remove(); }, 420);
    if (onArrive) setTimeout(onArrive, 300);
  }

  // Alex大招组合特效：火箭飞行 -> 目标位置烟花爆炸
  function createAlexFireworkUltimateFx(playerId, targets) {
    targets = targets || [];
    if (targets.length === 0) return;

    // 主目标(伤害>=10)，其余为溅射目标
    var main = null;
    var splash = [];
    targets.forEach(function(t) {
      if (!main && t.damage >= 10) main = t;
      else splash.push(t);
    });
    if (!main) { main = targets[0]; splash = targets.slice(1); }

    // 1. 火箭从艾利克斯飞向主目标
    createRocketProjectile(playerId, main.id, function() {
      // 2. 命中瞬间：暖色全屏闪光
      createFireworkScreenFlash();

      // 3. 主目标大型烟花粒子爆炸
      createFireworkBurst(main.id, true);
      createSkillIconPopupById(main.id, '🎆');
      showSkillFloatText(main.id, '-' + main.damage, 'skill-firework');

      // 4. 溅射目标小型爆炸(错开100ms逐个炸开)
      splash.forEach(function(t, idx) {
        setTimeout(function() {
          createFireworkBurst(t.id, false);
          showSkillFloatText(t.id, '-' + t.damage, 'skill-damage');
        }, 120 + idx * 100);
      });

      // 5. 强震屏
      shakeBoard();
    });
  }

  // ============ 金契傀儡大招 - 时之钟：全屏时间流动 ============

  // 获取棋子中心坐标(相对棋盘)
  function getGolemCenter(id) {
    return getCenterById(id);
  }

  // 通用获取棋子中心坐标(相对棋盘)
  function getCenterById(id) {
    var piece = $('piece-' + id);
    if (!piece) return null;
    var rect = piece.getBoundingClientRect();
    var boardRect = getBoardRect();
    return {
      x: rect.left - boardRect.left + rect.width / 2,
      y: rect.top - boardRect.top + rect.height / 2
    };
  }

  // 全屏淡金色时间流覆盖
  function createTimeFlowOverlay() {
    var overlay = document.createElement('div');
    overlay.className = 'timeflow-overlay';
    document.body.appendChild(overlay);
    setTimeout(function() { overlay.remove(); }, 2600);
  }

  // 月光照耀：金色月亮在顶部放射光芒
  function createTimeMoon() {
    var moon = document.createElement('div');
    moon.className = 'timeflow-moon';
    document.body.appendChild(moon);
    setTimeout(function() { moon.remove(); }, 2400);
  }

  // 时间流粒子：横向流动的淡金色粒子(模拟水流)
  function createTimeFlowParticles() {
    var container = document.createElement('div');
    container.className = 'timeflow-particles';

    var count = 40;
    for (var i = 0; i < count; i++) {
      var p = document.createElement('div');
      p.className = 'timeflow-particle';
      // 随机起始Y位置(全屏高度)
      var startY = Math.random() * 100;
      p.style.setProperty('--start-y', startY + '%');
      // 流动方向：大部分左→右，少量右→左
      var dir = Math.random() < 0.75 ? 1 : -1;
      p.style.setProperty('--dir', dir > 0 ? '1' : '-1');
      // 波浪幅度
      var waveAmp = 15 + Math.random() * 35;
      p.style.setProperty('--wave-amp', waveAmp + 'px');
      // 流动距离
      var dist = 80 + Math.random() * 40;
      p.style.setProperty('--flow-dist', dist + '%');
      // 随机延迟和时长
      p.style.animationDelay = (Math.random() * 0.8) + 's';
      p.style.animationDuration = (1.4 + Math.random() * 0.8) + 's';
      // 随机大小
      var sz = 3 + Math.random() * 5;
      p.style.width = sz + 'px';
      p.style.height = sz + 'px';
      // 随机金色色调
      var hue = 38 + Math.random() * 15;
      var sat = 60 + Math.random() * 30;
      var light = 60 + Math.random() * 25;
      p.style.background = 'hsl(' + hue + ',' + sat + '%,' + light + '%)';
      p.style.boxShadow = '0 0 ' + (sz * 2) + 'px hsla(' + hue + ',' + sat + '%,' + light + '%,0.7)';
      container.appendChild(p);
    }
    document.body.appendChild(container);
    setTimeout(function() { container.remove(); }, 2500);
  }

  // 亮片闪烁：随机位置的金色星点
  function createGoldSparkles() {
    var container = document.createElement('div');
    container.className = 'timeflow-sparkles';

    var count = 20;
    for (var i = 0; i < count; i++) {
      var s = document.createElement('div');
      s.className = 'timeflow-sparkle';
      s.style.left = (Math.random() * 100) + '%';
      s.style.top = (Math.random() * 100) + '%';
      s.style.animationDelay = (Math.random() * 1.2) + 's';
      var sz = 3 + Math.random() * 4;
      s.style.width = sz + 'px';
      s.style.height = sz + 'px';
      container.appendChild(s);
    }
    document.body.appendChild(container);
    setTimeout(function() { container.remove(); }, 2400);
  }

  // 中心时钟：以施法者为中心旋转的金色时钟
  function createTimeClock(playerId) {
    var c = getGolemCenter(playerId);
    if (!c) return;
    var boardRect = getBoardRect();
    var boardContainer = $('board-container');
    var bcRect = boardContainer.getBoundingClientRect();
    // 转换为相对board-container的坐标
    var cx = c.x + (boardRect.left - bcRect.left);
    var cy = c.y + (boardRect.top - bcRect.top);

    var clock = document.createElement('div');
    clock.className = 'timeflow-clock';
    clock.style.left = cx + 'px';
    clock.style.top = cy + 'px';

    // 时钟指针
    var hand = document.createElement('div');
    hand.className = 'timeflow-clock-hand';
    clock.appendChild(hand);

    // 外圈装饰
    var ring = document.createElement('div');
    ring.className = 'timeflow-clock-ring';
    clock.appendChild(ring);

    // 添加到棋盘容器
    boardContainer.appendChild(clock);
    setTimeout(function() { clock.remove(); }, 2000);
  }

  // 金色涟漪：从施法者位置扩散的同心圆
  function createGoldRipples(playerId) {
    var c = getGolemCenter(playerId);
    if (!c) return;
    var boardRect = getBoardRect();
    var boardContainer = $('board-container');
    var bcRect = boardContainer.getBoundingClientRect();
    var cx = c.x + (boardRect.left - bcRect.left);
    var cy = c.y + (boardRect.top - bcRect.top);

    for (var i = 0; i < 3; i++) {
      setTimeout(function() {
        var ripple = document.createElement('div');
        ripple.className = 'timeflow-ripple';
        ripple.style.left = cx + 'px';
        ripple.style.top = cy + 'px';
        boardContainer.appendChild(ripple);
        setTimeout(function() { ripple.remove(); }, 1500);
      }, i * 300);
    }
  }

  // 金契傀儡大招组合特效
  function createGolemUltimateFx(playerId, targets) {
    targets = targets || [];

    // 1. 全屏淡金色时间流覆盖
    createTimeFlowOverlay();

    // 2. 月光照耀
    createTimeMoon();

    // 3. 时间流粒子(横向流动)
    createTimeFlowParticles();

    // 4. 亮片闪烁
    createGoldSparkles();

    // 5. 中心时钟旋转(施法者位置)
    createTimeClock(playerId);

    // 6. 金色涟漪扩散
    createGoldRipples(playerId);

    // 7. 延迟后对每个目标显示眩晕特效
    setTimeout(function() {
      (targets || []).forEach(function(t, idx) {
        setTimeout(function() {
          createSkillBeam(playerId, t.id, 'stun');
          createSkillIconPopupById(t.id, '⏰');
          createParticlesById(t.id, 'ice', 12);
          // 金色眩晕飘字
          showSkillFloatText(t.id, '⏰时停!', 'skill-golem-stun');
        }, idx * 100);
      });
    }, 600);

// 8. 轻震屏
    shakeBoard();
  }

  // ============ 猪灵祭司光环特效：施法者为中心浮现光环、友军受治愈气泡 ============
  function createPiglinHaloFx(playerId, targets) {
    targets = targets || [];

    // 1. 施法者位置出现金色光环
    var c = getCenterById(playerId);
    var boardRect = getBoardRect();
    var boardContainer = $('board-container');
    if (!c || !boardRect || !boardContainer) return;
    var bcRect = boardContainer.getBoundingClientRect();
    var cx = c.x + (boardRect.left - bcRect.left);
    var cy = c.y + (boardRect.top - bcRect.top);

    // 静态光环(向外扩散的圆环)
    for (var i = 0; i < 3; i++) {
      setTimeout(function() {
        var ring = document.createElement('div');
        ring.className = 'piglin-halo-ring';
        ring.style.left = cx + 'px';
        ring.style.top = cy + 'px';
        boardContainer.appendChild(ring);
        setTimeout(function() { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 1200);
      }, i * 150);
    }

    // 2. 围绕施法者圆形发散圣光粒子
    for (var i = 0; i < 18; i++) {
      var angle = (Math.PI * 2 * i) / 18;
      var distance = 60;
      var p = document.createElement('div');
      p.className = 'piglin-halo-sparkle';
      p.style.left = cx + 'px';
      p.style.top = cy + 'px';
      var dx = Math.cos(angle) * distance;
      var dy = Math.sin(angle) * distance;
      p.style.setProperty('--spark-x', dx + 'px');
      p.style.setProperty('--spark-y', dy + 'px');
      boardContainer.appendChild(p);
      (function(p) {
        setTimeout(function() { if (p.parentNode) p.parentNode.removeChild(p); }, 1300);
      })(p);
    }

    // 3. 对每个友军目标显示 +4 气泡
    targets.forEach(function(t, idx) {
      setTimeout(function() {
        var tc = getCenterById(t.id);
        if (!tc) return;
        var tcx = tc.x + (boardRect.left - bcRect.left);
        var tcy = tc.y + (boardRect.top - bcRect.top);
        // 上升气泡
        for (var k = 0; k < 5; k++) {
          var b = document.createElement('div');
          b.className = 'piglin-heal-bubble';
          b.style.left = (tcx + (Math.random() - 0.5) * 24) + 'px';
          b.style.top = (tcy + 10 + Math.random() * 10) + 'px';
          b.style.animationDelay = (k * 0.1) + 's';
          boardContainer.appendChild(b);
          (function(b) {
            setTimeout(function() { if (b.parentNode) b.parentNode.removeChild(b); }, 1400);
          })(b);
        }
        showSkillFloatText(t.id, '+4 💚', 'skill-heal-float');
      }, idx * 120);
    });

    // 4. 施法者也享受 +4
    var selfHeal = document.createElement('div');
    selfHeal.className = 'piglin-halo-center-pulse';
    selfHeal.style.left = cx + 'px';
    selfHeal.style.top = cy + 'px';
    boardContainer.appendChild(selfHeal);
    setTimeout(function() { if (selfHeal.parentNode) selfHeal.parentNode.removeChild(selfHeal); }, 1500);
  }

  // ============ 猪灵祭司光辉岁月大招特效：金色太阳光柱 + 神圣符号 ============
  function createPiglinGloriousFx(playerId, targets) {
    targets = targets || [];

    // 1. 全屏金色绽放闪光
    var screenFlash = document.createElement('div');
    screenFlash.className = 'piglin-glory-flash';
    var gameRoot = $('game-screen') || document.body;
    gameRoot.appendChild(screenFlash);
    setTimeout(function() { if (screenFlash.parentNode) screenFlash.parentNode.removeChild(screenFlash); }, 1500);

    // 2. 施法者位置出现大型太阳光柱
    var c = getCenterById(playerId);
    var boardRect = getBoardRect();
    var boardContainer = $('board-container');
    if (c && boardRect && boardContainer) {
      var bcRect = boardContainer.getBoundingClientRect();
      var cx = c.x + (boardRect.left - bcRect.left);
      var cy = c.y + (boardRect.top - bcRect.top);

      // 太阳符号
      var sun = document.createElement('div');
      sun.className = 'piglin-glory-sun';
      sun.style.left = cx + 'px';
      sun.style.top = cy + 'px';
      boardContainer.appendChild(sun);
      setTimeout(function() { if (sun.parentNode) sun.parentNode.removeChild(sun); }, 2200);

      // 金色光柱(向上)
      var beam = document.createElement('div');
      beam.className = 'piglin-glory-beam';
      beam.style.left = cx + 'px';
      beam.style.top = cy + 'px';
      boardContainer.appendChild(beam);
      setTimeout(function() { if (beam.parentNode) beam.parentNode.removeChild(beam); }, 2200);

      // 三层光环波浪
      for (var i = 0; i < 3; i++) {
        setTimeout(function() {
          var ring = document.createElement('div');
          ring.className = 'piglin-glory-ring';
          ring.style.left = cx + 'px';
          ring.style.top = cy + 'px';
          boardContainer.appendChild(ring);
          setTimeout(function() { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 1400);
        }, i * 180);
      }

      // 上扬的金色粒子
      for (var i = 0; i < 24; i++) {
        var angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2;
        var distance = 60 + Math.random() * 50;
        var p = document.createElement('div');
        p.className = 'piglin-glory-spark';
        p.style.left = cx + 'px';
        p.style.top = cy + 'px';
        var dx = Math.cos(angle) * distance;
        var dy = Math.sin(angle) * distance - 20;
        p.style.setProperty('--spark-x', dx + 'px');
        p.style.setProperty('--spark-y', dy + 'px');
        boardContainer.appendChild(p);
        (function(p) {
          setTimeout(function() { if (p.parentNode) p.parentNode.removeChild(p); }, 1800);
        })(p);
      }
    }

    // 3. 对每个目标显示金色光束 + 飘字
    targets.forEach(function(t, idx) {
      setTimeout(function() {
        createSkillBeam(playerId, t.id, 'ultimate');
        createSkillIconPopupById(t.id, '🌞');
        createParticlesById(t.id, 'ice', 16);
        if (t.damage && t.damage > 0) {
          showSkillFloatText(t.id, '-' + t.damage + ' 🌞', 'skill-ultimate-golden');
        }
      }, idx * 100);
    });

    shakeBoard();
  }

  // ============ 技能伤害跳字 ============
  function showSkillFloatText(targetId, text, cls) {
    if (!fxUnitInVision(targetId)) return; // v34.15 视野外单位不显示跳字
    // v32.74 说明文字进右侧面板，棋盘上只显示数字 / 异常状态
    var _rawSkillFloat = String(text == null ? '' : text);
    var _coreSkillFloat = sanitizeFloatText(_rawSkillFloat);
    if (_coreSkillFloat !== _rawSkillFloat.replace(/\s+/g, ' ').trim()) pushEffectText(_rawSkillFloat);
    if (!_coreSkillFloat) return;
    text = _coreSkillFloat;
    var piece = $(`piece-${targetId}`) || $(`summon-${targetId}`);
    var panel = $(`panel-${targetId}`);
    
    var x, y;
    if (piece) {
      var rect = piece.getBoundingClientRect();
      var boardRect = getBoardRect();
      x = rect.left - boardRect.left + rect.width / 2;
      y = rect.top - boardRect.top;
    } else if (panel) {
      var rect2 = panel.getBoundingClientRect();
      var boardRect2 = $('board-container').getBoundingClientRect();
      x = rect2.left - boardRect2.left + rect2.width / 2;
      y = rect2.top - boardRect2.top;
    } else {
      return;
    }
    
    var el = fxTake($('float-text-layer'));
    el.className = 'float-text ' + (cls || 'skill-damage');
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    
    var _ftLayer = $('float-text-layer');
    // v32.89：与 showFloatText 共用同一跳字层，用活跃计数回收而非 removeChild（v33.95 上限 40→24）
    fxTrimLayer(_ftLayer, 24);
    // v32.96：fxTake 已挂载，无需重复 appendChild
    markFloatShown(targetId);
    parkLater(el, 1700);
  }

  // ============ v32.32 元素跳字着色 + 来源标注 + 通用血量跳字 ============
  // 元素 → 跳字CSS类（火红/冰蓝/电磁黄/自然绿）
  var ELEMENT_FLOAT_CLS = {
    fire: 'float-elem-fire',
    ice: 'float-elem-ice',
    lightning: 'float-elem-lightning',
    nature: 'float-elem-nature'
  };
  function elementFloatCls(element) {
    return ELEMENT_FLOAT_CLS[element] || null;
  }

  // 跳字登记：任何专属跳字（showFloatText/showSkillFloatText）都会记录时间戳；
  // 通用hp_float仅在该目标近期没有其他跳字时兜底显示，避免重复弹字、也不影响多段同值伤害
  var _lastFloatTs = {};
  function markFloatShown(targetId) {
    _lastFloatTs[targetId] = Date.now();
  }

  // 蓝色粒子扩散冲击波（溺尸王三叉戟狂欢 / 冰术师大招共用；v32.33 支持缩放参数）
  function createBlueShockwave(x, y, scale) {
    scale = (scale === undefined ? 1 : scale);
    var boardContainer = $('board-container');
    if (!boardContainer) return;
    var cellSize = State.cellSize || 48;
    var _fc = fxCellCenter(x, y);
    var cx = _fc.x;
    var cy = _fc.y;
    var ring = document.createElement('div');
    ring.className = 'blue-shockwave';
    ring.style.left = (cx - 20) + 'px';
    ring.style.top = (cy - 20) + 'px';
    ring.style.setProperty('--shock-max', (4.2 * scale).toFixed(2)); // v32.33：扩散半径可缩放
    boardContainer.appendChild(ring);
    // 扩散蓝色粒子
    var pCount = Math.max(6, Math.round(18 * scale));
    for (var i = 0; i < pCount; i++) {
      var ang = (Math.PI * 2 * i) / pCount + Math.random() * 0.4;
      var dist = (40 + Math.random() * 46) * scale;
      var p = document.createElement('div');
      p.className = 'blue-shock-particle';
      p.style.left = cx + 'px';
      p.style.top = cy + 'px';
      p.style.setProperty('--bx', Math.cos(ang) * dist + 'px');
      p.style.setProperty('--by', Math.sin(ang) * dist + 'px');
      boardContainer.appendChild(p);
      (function(p) { setTimeout(function() { if (p.parentNode) p.parentNode.removeChild(p); }, 900); })(p);
    }
    setTimeout(function() { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 800);
  }

  // 通用血量跳字事件（服务端 applyDamage 统一下发）：延迟展示+兜底去重，未覆盖路径补显（含来源标注/元素着色）
  function handleHpFloatEvent(d) {
    if (!fxUnitInVision(d.targetId)) return; // v34.15 视野外目标不弹伤害跳字/溅血
    var srcLabel = d.sourceName ? ' ' + (d.sourceIcon || '') + d.sourceName : '';
    // v33.66 大量伤害溅血：放在跳字去重之前，让技能/普攻专属跳字路径也能喷血；
    // 用独立节流避免多段伤害（每次仅几点的连击）重复刷屏。
    var _bk = 'blood:' + d.targetId;
    if ((d.damage || 0) >= BLOOD_SPLASH_THRESHOLD &&
        Date.now() - (_lastFloatTs[_bk] || 0) > 180 &&
        typeof spawnBloodSplash === 'function') {
      _lastFloatTs[_bk] = Date.now();
      spawnBloodSplash(d.targetId, d.damage);
    }
    setTimeout(function() {
      // 目标近期已有专属跳字（普攻/技能/卡牌特效）：不重复弹
      if (Date.now() - (_lastFloatTs[d.targetId] || 0) < 800) return;
      if (d.shieldAbsorb > 0 && (d.damage || 0) <= 0) {
        showFloatText(d.targetId, '🛡️-' + d.shieldAbsorb, 'shield');
        return;
      }
      if ((d.damage || 0) > 0) {
        var cls = elementFloatCls(d.element) || 'float-elem-neutral'; // v32.33：无属性默认白色
        showFloatText(d.targetId, '-' + d.damage + srcLabel, cls);
        // v32.36 受击反馈：自己棋子受到伤害 → 轻震屏 + 屏幕边缘红闪
        if (State.game && d.targetId === State.game.myId) {
          shakeBoard();
          hitFlashScreen();
        }
      }
    }, 320);
  }

  // v32.34 弹射冰块：蓝色粒子爆发（发射/弹射点/消散共用特效）
  function createIceShardBurst(x, y) {
    var boardContainer = $('board-container');
    if (!boardContainer) return;
    var cellSize = State.cellSize || 48;
    var _fc = fxCellCenter(x, y);
    var cx = _fc.x;
    var cy = _fc.y;
    for (var i = 0; i < 10; i++) {
      var ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.5;
      var dist = 18 + Math.random() * 26;
      var p = document.createElement('div');
      p.className = 'ice-shard-particle';
      p.style.left = cx + 'px';
      p.style.top = cy + 'px';
      p.style.setProperty('--bx', Math.cos(ang) * dist + 'px');
      p.style.setProperty('--by', Math.sin(ang) * dist + 'px');
      boardContainer.appendChild(p);
      (function(p) { setTimeout(function() { if (p.parentNode) p.parentNode.removeChild(p); }, 700); })(p);
    }
  }

  // v32.34 弹射冰块回放：逐点蓝色粒子弹射 + 命中跳字
  function handleIceShardBounceEvent(d) {
    var path = d.path || [];
    path.forEach(function(pt, idx) {
      setTimeout(function() {
        createIceShardBurst(pt.x, pt.y);
        if (pt.targetId && pt.parried) { showSkillFloatText(pt.targetId, '🧊弹反!', 'heal'); return; }
        if (pt.domainBlocked) return;
        if (pt.targetId && pt.damage > 0) {
          createParticles(pt.targetId, 'ice', 10);
          playSpriteFx(pt.targetId, 'slash_blue');
          showSkillFloatText(pt.targetId, '-' + pt.damage, 'float-elem-ice');
        }
      }, idx * 160);
    });
    if (path.some(function(pt) { return pt.damage > 0; })) shakeBoard();
  }

  // AI卡牌大型弹出展示
  function showAICardPopup(playerId, targetId, card) {
    const boardContainer = $('board-container');
    if (!boardContainer) return;
    
    const rarityColors = {
      common: '#9d9d9d',
      rare: '#55ffff', 
      epic: '#aa00aa',
      legendary: '#ffaa00'
    };
    const rarityColor = rarityColors[card.rarity] || '#e8b830';
    
    // 创建大型卡牌弹出元素
    const popup = document.createElement('div');
    popup.className = 'ai-card-popup';
    popup.innerHTML = `
      <div class="ai-card-header">对手使用卡牌</div>
      <div class="ai-card-icon">${getCardIcon(card)}</div>
      <div class="ai-card-name" style="color:${rarityColor}">${card.name}</div>
      <div class="ai-card-rarity" style="color:${rarityColor}">[${rarityLabel(card.rarity)}]</div>
      <div class="ai-card-desc">${card.description || ''}</div>
    `;
    
    $('board-container').appendChild(popup);
    
    // 从AI到目标的连线动画
    if (targetId && targetId !== playerId) {
      createAICardBeam(playerId, targetId, rarityColor);
    }
    
    // 移除（v32.7：横幅化后缩短展示时长）
    setTimeout(() => {
      popup.classList.add('ai-card-popup-out');
      setTimeout(() => popup.remove(), 400);
    }, 1300);
  }

  function createAICardBeam(attackerId, targetId, color) {
    const attacker = $(`piece-${attackerId}`);
    const target = $(`piece-${targetId}`);
    if (!attacker || !target) return;
    
    const aRect = attacker.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    const boardRect = getBoardRect();
    
    const x1 = aRect.left - boardRect.left + aRect.width / 2;
    const y1 = aRect.top - boardRect.top + aRect.height / 2;
    const x2 = tRect.left - boardRect.left + tRect.width / 2;
    const y2 = tRect.top - boardRect.top + tRect.height / 2;
    
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    
    const beam = document.createElement('div');
    beam.className = 'ai-card-beam';
    beam.style.left = x1 + 'px';
    beam.style.top = y1 + 'px';
    beam.style.width = len + 'px';
    beam.style.setProperty('--fxang', angle + 'deg');
    beam.style.background = `linear-gradient(90deg, ${color}88, ${color}44, transparent)`;
    
    $('effects-layer').appendChild(beam);
    setTimeout(() => beam.remove(), 2000);
  }

  function showCardUseEffect(targetId, card, attackerId) {
    const piece = $(`piece-${targetId}`);
    if (!piece) return;
    
    const rect = piece.getBoundingClientRect();
    const boardRect = getBoardRect();
    
    const el = document.createElement('div');
    el.className = 'card-use-effect';
    el.textContent = getCardIcon(card.type);
    el.style.left = (rect.left - boardRect.left) + 'px';
    el.style.top = (rect.top - boardRect.top) + 'px';
    
    $('effects-layer').appendChild(el);
    setTimeout(() => el.remove(), 800);

    // v32.91：有明确出牌者且指向他人时，补一条带朝向的卡牌连线（与 AI 出牌一致）
    if (attackerId && String(attackerId) !== String(targetId)) {
      createAICardBeam(attackerId, targetId, '#ffd257');
    }
  }

  function shakeBoard(intensity) {
    // v33.30：大招演出期间禁止逐帧覆写 board-wrapper 的 transform——特效层是一次性屏幕坐标，
    // 棋盘抖动会让已创建的技能特效集体偏移。改为抖动遮罩层（fixed，不参与棋盘坐标系）。
    if (State._ultCamActive) {
      shakeUltCinematic(intensity);
      return;
    }
    var board = $('board-wrapper');
    if (!board) return;
    var z = State.zoomLevel || 1;
    var px = State.panX || 0;
    var py = State.panY || 0;
    // v32.27：震屏强度分级——heavy（暴击/大招/雷击）振幅更大、多两步
    var steps = intensity === 'heavy' ? [
      [9, 6], [-8, -5], [7, -7], [-6, 5], [5, 3], [-4, -3], [2, 2], [0, 0]
    ] : [
      [4, 3], [-4, -2], [3, -3], [-3, 2], [2, 1], [0, 0]
    ];
    var i = 0;
    function next() {
      if (i >= steps.length) return;
      var off = steps[i++];
      board.style.transform = 'translate(' + (px + off[0]) + 'px,' + (py + off[1]) + 'px) scale(' + z + ')';
      requestAnimationFrame(next);
    }
    requestAnimationFrame(next);
  }

  // ===== v32.36 表现优化：受击红闪 / 移动曲线 =====
  // 自己棋子受击：屏幕边缘红色泛光一闪（0.4s消退）
  function hitFlashScreen() {
    var cont = $('board-container');
    if (!cont) return;
    cont.classList.remove('hit-flash');
    // 强制重排以重启动画
    void cont.offsetWidth;
    cont.classList.add('hit-flash');
    setTimeout(function() { cont.classList.remove('hit-flash'); }, 450);
  }

  // ===== v32.38 镜头常驻系统 =====
  // 己方控制角色在移动/初始化时可居中（保持用户当前缩放）；用户缩放/拖拽后视角完全由用户掌控，不再自动还原
  var _camRevertTimer = null;

  // v32.82 手机版（触屏设备）不再自动移动视角：
  // 己方棋子移动后不回中、大招运镜不推近也不拉回——镜头完全交给玩家手动拖拽/缩放。
  // PC（pointer:fine）保持原有自动跟随行为。
  function isTouchViewport() {
    try {
      if (!window.matchMedia) return false;
      return window.matchMedia('(pointer: coarse)').matches;
    } catch (e) { return false; }
  }

  function getMyPieceEl() {
    if (!State.game || !State.game.myId) return null;
    return $('piece-' + State.game.myId);
  }

  // 将指定棋子居中（zoomTo 缺省保持当前缩放；animate=false 立即生效）
  function centerCameraOnPiece(pieceEl, zoomTo, animate) {
    var cont = $('board-container');
    var wrapper = $('board-wrapper');
    if (!pieceEl || !cont || !wrapper) return;
    var cs = State.cellSize || 40;
    var z = zoomTo || State.zoomLevel || 1;
    // v32.45b：棋子坐标是 pieces-layer 内的坐标，需加上 layer 相对 wrapper 的偏移
    var _pLayer = $('pieces-layer');
    var lx = _pLayer ? (parseFloat(_pLayer.style.left) || 0) : 0;
    var ly = _pLayer ? (parseFloat(_pLayer.style.top) || 0) : 0;
    var px = lx + (parseFloat(pieceEl.style.left) || 0);
    var py = ly + (parseFloat(pieceEl.style.top) || 0);
    var cw = cont.clientWidth, ch = cont.clientHeight;
    var boardW = (cs + 1) * boardCols() + 6; // +6 = 棋盘左右 border
    var boardH = (cs + 1) * boardRows() + 6;
    var maxPanX = Math.max(0, (boardW * z - cw) / 2);
    var maxPanY = Math.max(0, (boardH * z - ch) / 2);
    State.zoomLevel = z;
    // v32.45b：transform 原点在容器中心，screen = pan + C + (P−C)·z；
    // 要让棋子中心落在屏幕中心 → pan = (C − P)·z（旧公式 C−P·z 在 z≠1 时偏移）
    State.panX = Math.max(-maxPanX, Math.min(maxPanX, (cw / 2 - (px + cs / 2)) * z));
    State.panY = Math.max(-maxPanY, Math.min(maxPanY, (ch / 2 - (py + cs / 2)) * z));
    var tf = 'translate(' + State.panX + 'px,' + State.panY + 'px) scale(' + z + ')';
    if (animate === false) {
      wrapper.style.transition = '';
      wrapper.style.transform = tf;
    } else {
      wrapper.style.transition = 'transform 0.45s ease-out';
      wrapper.style.transform = tf;
      setTimeout(function() { wrapper.style.transition = ''; }, 500);
    }
    // v33.31：此路径直接改了 State.zoomLevel 并写 transform，绕过了 applyZoom()，
    // 旧版未同步 --fxz → 缩放/回中后特效尺寸与棋盘脱节。此处统一补齐缩放同步。
    syncFxScaleToZoom();
    // v34.23：镜头平滑过渡期间逐帧把已生成特效同步到地图层新视角
    scheduleFxCameraSync(animate === false ? 0 : 560);
  }

  // 用户操作了镜头（滚轮/双指/按钮/拖拽）：
  // v32.71 删除「3秒后自动缩放回1并回中」的还原定时器——缩放后视角保持用户位置。
  // 仅保留 3 秒抑制窗口，避免棋子移动渲染立刻抢镜头。
  function markCamInteract() {
    State._camInteractUntil = Date.now() + 3000;
    if (_camRevertTimer) { clearTimeout(_camRevertTimer); _camRevertTimer = null; }
  }

  // 棋子移动/初始化时调用：若用户未在操作镜头，则平滑居中（v32.71：保持用户当前缩放，不再强制回1）
  // v32.82：手机版（触屏）直接返回——视角不再自动移动，镜头始终保持玩家手动位置
  function recenterCameraIfIdle(zoomTo) {
    if (isTouchViewport()) return;
    if (Date.now() < (State._camInteractUntil || 0)) return;
    var el = getMyPieceEl();
    if (el) centerCameraOnPiece(el, zoomTo || State.zoomLevel || 1, true);
  }

  // v32.45 大招运镜（《废墟图书馆》式演出）：
  // 暗幕+上下黑边压入 → 镜头特写 → 定格重震屏 → 收幕
  // v33.30 关键修复：特效层(#effects-layer)是 board-wrapper 的兄弟节点，坐标是一次性屏幕快照。
  //   旧版「0.45s 动画推近 + 逐帧震屏 + 2s 回中」会持续动画化 board-wrapper 的 transform，
  //   导致演出期间创建的技能特效在创建后与棋盘错位。现将推近改为「暗幕遮住跳变后瞬间切镜」、
  //   震屏改为抖动遮罩层、并取消回中动画——棋盘 transform 全程稳定，特效零偏移。
  function cameraFocusUltimateCaster(playerId) {
    var el = $('piece-' + playerId);
    if (!el) return;
    // 运镜期间抑制闲置回中/用户还原定时器，避免互相抢镜头
    // v33.69 大招提速：运镜交互锁 3.2s→2.2s（与斩击批次提速同步）
    State._camInteractUntil = Date.now() + 2200;
    if (_camRevertTimer) { clearTimeout(_camRevertTimer); _camRevertTimer = null; }
    State._ultCamActive = true; // v33.30：演出期间 shakeBoard 改抖遮罩层，不动棋盘坐标基准

    var cine = $('ult-cinematic');
    var nameEl = $('ult-cine-name');
    if (cine) {
      var caster = State.game && State.game.players ? State.game.players.find(function(pp) { return pp.id === playerId; }) : null;
      // v32.74 下方文字显示大招具体名称（不再只写"大招"）
      var ultName = '';
      try {
        if (caster) {
          var cdef = window.CHARACTER_DEFINITIONS && window.CHARACTER_DEFINITIONS[caster.characterId];
          if (cdef && cdef.ultimate && cdef.ultimate.name) ultName = cdef.ultimate.name;
          else if (caster.character && caster.character.ultimate && caster.character.ultimate.name) ultName = caster.character.ultimate.name;
        }
      } catch (e) {}
      if (nameEl) nameEl.textContent = caster ? ((caster.name || '') + (ultName ? ' · ' + ultName : ' · 大招')) : '';
      cine.classList.add('active');
      // v33.30：暗幕加径向光晕脉冲，弥补取消动画推近后的演出感
      cine.classList.remove('ult-cine-flash');
      void cine.offsetWidth;
      cine.classList.add('ult-cine-flash');
    }

    var z0 = State.zoomLevel || 1;
    // v33.30 瞬间切镜：等暗幕压到最暗（170ms）再无动画写入 transform，跳变被暗幕遮住。
    // animate=false 不产生 0.45s transition；推近后不再回中，坐标基准全程稳定。
    if (!isTouchViewport()) {
      setTimeout(function() {
        centerCameraOnPiece(el, Math.max(1.25, z0 * 1.15), false);
        clearBoardRectCache();     // 立即作废旧棋盘 rect 缓存
        syncFxScaleToZoom();       // 同步 --fxz / FX 缩放，避免特效尺寸与棋盘脱节
      }, 120); // v33.69：暗幕压入 170ms→120ms
    }
    // 定格瞬间：重震屏（演出爆发点）——v33.30 改抖遮罩层，不碰棋盘 transform
    setTimeout(function() { try { shakeBoard('heavy'); } catch (e) {} }, 300); // v33.69：420ms→300ms
    // 镜头保持推近位置直到玩家手动缩放/拖动（不再自动回中）。
    // v33.69：暗幕 1.5s→1.1s 收起，但棋盘坐标基准必须稳定到全部斩击落完——
    // Chara 大招12道斩击按 200ms 批次下发、最后一道 delay≈2350ms（+0.22s演出）。
    // 相机解锁 4400ms→3000ms：覆盖服务端 3000ms 红幕演出锁，特效坐标不偏移。
    setTimeout(function() {
      if (cine) { cine.classList.remove('active'); cine.classList.remove('ult-cine-flash'); }
    }, 1100);
    setTimeout(function() {
      State._ultCamActive = false;
      State._camInteractUntil = 0;
    }, 3000);
  }

  // 移动曲线：dash=先慢后快蓄力冲刺（cubic ease-in）；smooth=先快后慢（ease-out，默认CSS行为）
  function setMoveCurve(pieceId, curve) {
    var el = typeof pieceId === 'string' ? $(pieceId) : pieceId;
    if (!el) return;
    if (curve === 'dash') {
      el.style.transition = 'left 0.4s cubic-bezier(0.75, 0, 1, 1), top 0.4s cubic-bezier(0.75, 0, 1, 1)';
    } else {
      el.style.transition = 'left 0.32s cubic-bezier(0.22, 0.9, 0.36, 1), top 0.32s cubic-bezier(0.22, 0.9, 0.36, 1)';
    }
    setTimeout(function() { el.style.transition = ''; }, 500);
  }

  // ============ 日志（增量追加） ============
  var _lastLogCount = 0;
  function updateLog() {
    const content = $('log-content');
    if (!content) return;
    
    const logs = State.game.log.slice(-30);
    
    // 如果日志条数减少或日志被重置，全量重建
    if (logs.length < _lastLogCount || logs.length === 0) {
      if (content.children.length) content.innerHTML = '';
      _lastLogCount = 0;
    }
    
    // 仅追加新条目
    let added = 0;
    for (let i = _lastLogCount; i < logs.length; i++) {
      const entry = logs[i];
      const el = document.createElement('div');
      el.className = 'log-entry';
      if (entry.message) {
        el.textContent = entry.message;
      } else if (entry.action === 'use_card') {
        el.innerHTML = `<span style="color:#e8b830;">[${entry.turn}]</span> ${entry.player} → ${entry.target}: <span style="color:#3acbe8;">${entry.cardName}</span> - ${entry.cardEffect}`;
      }
      content.appendChild(el);
      added++;
    }
    
    // 保持最多30条，移除超出的旧条目
    let removed = 0;
    while (content.children.length > 30) {
      content.removeChild(content.firstChild);
      removed++;
    }
    
    _lastLogCount = logs.length;
    // v32.89：scrollTop / scrollHeight 读写会强制同步布局，只在内容真的变化时做
    if (added || removed) content.scrollTop = content.scrollHeight;
  }

  // v32.38 创造进化：合成模式开关
  window.toggleMergeMode = function() {
    AudioSystem.play('click');
    if (!State.game || State.game.mode !== 'genesis') return;
    State.mergeMode = !State.mergeMode;
    State.mergeSel = [];
    var btn = $('merge-mode-btn');
    if (btn) btn.classList.toggle('active', State.mergeMode);
    if (State.mergeMode) setHint('🧪 合成模式：点选两张同阶同名卡（普通→稀有→史诗→传说，威力×2/阶）');
    else setHint('选择你的行动');
    renderHand();
  };

  window.toggleLog = function() {
    AudioSystem.play('click');
    const log = $('battle-log');
    log.style.display = log.style.display === 'none' ? 'flex' : 'none';
  };

  // ============ 缩放控制 ============
  window.zoomBoard = function(factor) {
    markCamInteract(); // v32.38
    State.zoomLevel = Math.max(0.5, Math.min(2.5, State.zoomLevel * factor));
    constrainPan();
    applyZoom();
  };

  window.resetZoom = function() {
    // v32.38：重置=缩放回1并让己方角色居中
    var _el = getMyPieceEl();
    if (_el) { centerCameraOnPiece(_el, 1, true); return; }
    State.zoomLevel = 1;
    State.panX = 0;
    State.panY = 0;
    applyZoom();
  };

  window.toggleZoomControls = function() {
    AudioSystem.play('click');
    const ctrl = $('zoom-controls');
    ctrl.style.display = ctrl.style.display === 'none' ? 'flex' : 'none';
  };

  // ============ v32.53 战斗设置弹窗：收纳日志/聊天/缩放/键位/技能确认/音乐 ============
  window.toggleBattleSettings = function () {
    AudioSystem.play('click');
    const pop = $('battle-settings-popup');
    if (!pop) return;
    const show = pop.style.display === 'none' || !pop.style.display;
    pop.style.display = show ? 'flex' : 'none';
    if (show) syncBattleSettingsIcons();
  };
  window.closeBattleSettings = function () {
    const pop = $('battle-settings-popup');
    if (pop) pop.style.display = 'none';
  };
  // 弹窗内按键的状态图标（音乐开关/技能确认开关随状态变化）
  function syncBattleSettingsIcons() {
    var musicOn = true;
    try { musicOn = AudioSystem.isBgmEnabled(); } catch (e) {}
    var mi = $('settings-music-icon');
    if (mi) mi.textContent = musicOn ? '🎵' : '🔇';
    var ci = $('settings-confirm-icon');
    if (ci) ci.textContent = isSkillConfirmEnabled() ? '🛡️' : '⚡';
    // v34.07 自动索敌开关/优先级状态
    var ati = $('settings-auto-target-icon');
    if (ati) ati.textContent = isAutoTargetEnabled() ? '🎯' : '🎯';
    var atiItem = $('settings-auto-target-item');
    if (atiItem) atiItem.classList.toggle('settings-on', isAutoTargetEnabled());
    var amn = $('settings-auto-mode-name');
    if (amn) {
      var m = AUTO_TARGET_MODES.find(function (x) { return x.id === autoTargetMode(); });
      amn.textContent = m ? m.name : '距离最近';
    }
    // v34.08 极简特效开关状态
    var mfx = $('settings-minimal-fx-icon');
    if (mfx) mfx.textContent = isMinimalFxEnabled() ? '✨' : '🎬';
    var mfxItem = $('settings-minimal-fx-item');
    if (mfxItem) mfxItem.classList.toggle('settings-on', isMinimalFxEnabled());
    updateBgmTrackLabel();
  }
  window.syncBattleSettingsIcons = syncBattleSettingsIcons;

  // v34.07 自动索敌：开关 + 优先级循环切换
  window.toggleAutoTarget = function () {
    var next = !isAutoTargetEnabled();
    try { localStorage.setItem(AUTO_TARGET_KEY, next ? '1' : '0'); } catch (e) {}
    safeSfx('click');
    syncBattleSettingsIcons();
    showToast(next ? '🎯 自动索敌已开启：锁定类技能/普攻点击即释放' : '自动索敌已关闭', 'info');
  };
  window.cycleAutoTargetMode = function () {
    var cur = autoTargetMode();
    var idx = AUTO_TARGET_MODES.findIndex(function (x) { return x.id === cur; });
    var nextMode = AUTO_TARGET_MODES[(idx + 1) % AUTO_TARGET_MODES.length];
    try { localStorage.setItem(AUTO_TARGET_MODE_KEY, nextMode.id); } catch (e) {}
    safeSfx('click');
    syncBattleSettingsIcons();
    showToast('🧭 索敌优先级：' + nextMode.name, 'info');
  };

  // v33.30 大招演出震屏：抖动 fixed 遮罩层而非棋盘，保证技能特效坐标基准稳定。
  function shakeUltCinematic(intensity) {
    var cine = $('ult-cinematic');
    if (!cine) return;
    cine.classList.remove('cine-shake-heavy', 'cine-shake');
    void cine.offsetWidth;
    cine.classList.add(intensity === 'heavy' ? 'cine-shake-heavy' : 'cine-shake');
    setTimeout(function() {
      cine.classList.remove('cine-shake-heavy', 'cine-shake');
    }, 620);
  }

  // ============ v34.23 特效层始终与地图层对齐 ============
  // #board-wrapper 承载视角平移/缩放，#effects-layer / #float-text-layer /
  // #sans-ult-layer / #fx-canvas 是它的兄弟层，坐标按创建时的屏幕快照定位。
  // 视角变化时按 wrapper 当前实际 transform 矩阵，把已生成特效同步到新视角，
  // 使特效始终锚定在地图格与角色上，不随视角移动而错位。
  // v34.31 首次同步以当前棋盘矩阵为基线，避免把开局已有的平移/位移误当成增量，
  // 导致已生成普攻特效被整体推向屏幕左上角
  var _fxCamState = null;
  var _fxCamSyncRaf = 0;
  function readBoardCameraMatrix() {
    var w = $('board-wrapper');
    if (!w) return { z: 1, tx: 0, ty: 0 };
    var tf = (window.getComputedStyle ? getComputedStyle(w).transform : '') || '';
    if (!tf || tf === 'none') return { z: 1, tx: 0, ty: 0 };
    var m = tf.match(/matrix\(([^)]+)\)/);
    if (m) {
      var n = m[1].split(',').map(Number);
      return { z: n[0] || 1, tx: n[4] || 0, ty: n[5] || 0 };
    }
    var m3 = tf.match(/matrix3d\(([^)]+)\)/);
    if (m3) {
      var v = m3[1].split(',').map(Number);
      return { z: v[0] || 1, tx: v[12] || 0, ty: v[13] || 0 };
    }
    return { z: 1, tx: 0, ty: 0 };
  }
  function syncFxLayersToCamera() {
    var cur = readBoardCameraMatrix();
    if (!_fxCamState) { _fxCamState = cur; return; }
    var prev = _fxCamState;
    var ratio = cur.z / (prev.z || 1);
    var shiftX = cur.tx - ratio * (prev.tx || 0);
    var shiftY = cur.ty - ratio * (prev.ty || 0);
    if (Math.abs(ratio - 1) < 0.0005 && Math.abs(shiftX) < 0.25 && Math.abs(shiftY) < 0.25) {
      _fxCamState = cur;
      return;
    }
    // 取 wrapper 的真实 transform-origin（相对 board-container），与棋盘完全同原点
    var bc = $('board-container');
    var bw = $('board-wrapper');
    var ox = bc ? bc.clientWidth / 2 : 0;
    var oy = bc ? bc.clientHeight / 2 : 0;
    if (bw && window.getComputedStyle) {
      var to = getComputedStyle(bw).transformOrigin.split(' ');
      var tox = parseFloat(to[0]), toy = parseFloat(to[1]);
      if (isFinite(tox) && isFinite(toy)) {
        ox = (bw.offsetLeft || 0) + tox;
        oy = (bw.offsetTop || 0) + toy;
      }
    }
    // 新屏幕坐标 = O + (旧坐标 - O) * ratio + shift
    var screenLenCls = /attack-beam|skill-beam|ai-card-beam|sans-gb-beam|chara-qi-beam|dread-laser-fx/;
    ['effects-layer', 'float-text-layer', 'sans-ult-layer'].forEach(function (id) {
      var layer = $(id);
      if (!layer) return;
      for (var i = 0; i < layer.children.length; i++) {
        var el = layer.children[i];
        if (!el || !el.style) continue;
        var left = el.style.left, top = el.style.top;
        if (left && left !== 'auto') {
          var l = parseFloat(left);
          if (isFinite(l)) el.style.left = (ox + (l - ox) * ratio + shiftX).toFixed(1) + 'px';
        }
        if (top && top !== 'auto') {
          var t = parseFloat(top);
          if (isFinite(t)) el.style.top = (oy + (t - oy) * ratio + shiftY).toFixed(1) + 'px';
        }
        if (Math.abs(ratio - 1) > 0.001 && screenLenCls.test(el.className || '')) {
          var w = el.style.width;
          if (w && w.indexOf('%') < 0) {
            var wv = parseFloat(w);
            if (isFinite(wv)) el.style.width = (wv * ratio).toFixed(1) + 'px';
          }
        }
      }
    });
    if (window.FX && window.FX.syncCamera) window.FX.syncCamera(ratio, shiftX, shiftY, ox, oy);
    _fxCamState = cur;
  }
  // 镜头带 transition 平滑过渡时，逐帧读取 wrapper 实际矩阵并同步特效层
  function scheduleFxCameraSync(ms) {
    if (_fxCamSyncRaf) return;
    var end = Date.now() + (ms || 600);
    (function step() {
      _fxCamSyncRaf = 0;
      syncFxLayersToCamera();
      if (Date.now() < end) {
        _fxCamSyncRaf = (window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); })(step);
      }
    })();
  }
  window.syncFxLayersToCamera = syncFxLayersToCamera;
  window.applyZoom = applyZoom;

  // v33.30 大招瞬间切镜后同步特效缩放系数（centerCameraOnPiece 不经过 applyZoom，需单独同步）
  function syncFxScaleToZoom() {
    var fz = String(State.zoomLevel || 1);
    if (fz === _lastFxZoom) return;
    _lastFxZoom = fz;
    var bc = $('board-container');
    if (bc) bc.style.setProperty('--fxz', fz);
    document.documentElement.style.setProperty('--fxz', fz);
    if (window.FX && window.FX.setScale) window.FX.setScale(State.zoomLevel || 1);
    syncFxLayersToCamera();
  }

  var _lastFxZoom = '';
  function applyZoom() {
    // v34.30 卡牌信息/大招锚定屏幕最右：叠加棋盘水平安全位移，避免窄屏压到右栏
    var _shiftX = parseFloat(document.documentElement.style.getPropertyValue('--board-shift-x')) || 0;
    $('board-wrapper').style.transform = `translate(${(State.panX || 0) + _shiftX}px, ${State.panY}px) scale(${State.zoomLevel})`;
    // v32.90：特效尺寸跟随棋盘缩放。CSS 用独立 scale 属性（与 transform 动画叠加、
    // 以元素中心/transform-origin 缩放），故这里只需下发系数，无需改任何特效坐标。
    var fz = String(State.zoomLevel || 1);
    if (fz !== _lastFxZoom) {
      _lastFxZoom = fz;
      var bc = $('board-container');
      if (bc) bc.style.setProperty('--fxz', fz);
      // v33.06 击杀/暴击浮层已提升到 game-screen，不再继承 board-container 的 --fxz，
      // 同步写到根元素以保持其 scale 继续跟随棋盘缩放。
      document.documentElement.style.setProperty('--fxz', fz);
      // v33.00 Canvas 粒子同步缩放倍率
      if (window.FX && window.FX.setScale) window.FX.setScale(State.zoomLevel || 1);
    }
    syncFxLayersToCamera();
  }

  // v32.50 性能：镜头写入合帧。mousemove/touchmove/wheel 频率可高达每秒上百次，
  // 每次直接写 transform + 读 clientWidth（强制布局）会造成拖动/缩放卡顿。
  // 统一走 rAF，一帧最多写一次；尺寸类读取用缓存。
  var _camRafPending = false;
  function scheduleCameraWrite() {
    if (_camRafPending) return;
    _camRafPending = true;
    (window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); })(function () {
      _camRafPending = false;
      applyZoom();
    });
  }

  // 限制平移范围，确保棋盘不会完全拖出可视区域
  var _camBoundsCache = { w: 0, h: 0, cw: 0, ch: 0 };
  function constrainPan() {
    const container = $('board-container');
    // clientWidth 会触发同步布局：仅在容器尺寸变化时才读取
    if (container.clientWidth !== _camBoundsCache.cw || container.clientHeight !== _camBoundsCache.ch) {
      _camBoundsCache.cw = container.clientWidth;
      _camBoundsCache.ch = container.clientHeight;
    }
    const containerW = _camBoundsCache.cw;
    const containerH = _camBoundsCache.ch;
    // S5：按实际棋盘尺寸计算（村庄20x7不再是8x8）
    const boardW = (State.cellSize + 1) * boardCols() * State.zoomLevel;
    const boardH = (State.cellSize + 1) * boardRows() * State.zoomLevel;
    
    // 允许拖出最多一半棋盘，确保至少有部分棋盘可见
    const maxPanX = Math.max(0, boardW * 0.5);
    const maxPanY = Math.max(0, boardH * 0.5);
    
    State.panX = Math.max(-maxPanX, Math.min(maxPanX, State.panX));
    State.panY = Math.max(-maxPanY, Math.min(maxPanY, State.panY));
  }

  // ============ 拖拽平移棋盘视野 ============
  const boardContainer = $('board-container');
  let isPanning = false;
  let panStartX = 0;
  let panStartY = 0;
  let panStartPanX = 0;
  let panStartPanY = 0;
  let hasMovedSinceDown = false;
  
  boardContainer.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('.board-piece') || e.target.closest('.card') || 
        e.target.closest('#zoom-controls') || e.target.closest('.zoom-btn') ||
        e.target.closest('.player-panel')) return;
    
    isPanning = true;
    hasMovedSinceDown = false;
    panStartX = e.clientX;
    panStartY = e.clientY;
    panStartPanX = State.panX;
    panStartPanY = State.panY;
    boardContainer.style.cursor = 'grabbing';
    $('board-wrapper').classList.add('dragging');
    e.preventDefault();
  });
  
  window.addEventListener('mousemove', (e) => {
    if (!isPanning) return;
    const dx = e.clientX - panStartX;
    const dy = e.clientY - panStartY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) { hasMovedSinceDown = true; markCamInteract(); }
    State.panX = panStartPanX + dx;
    State.panY = panStartPanY + dy;
    constrainPan();
    scheduleCameraWrite();
  });
  
  window.addEventListener('mouseup', () => {
    if (isPanning) {
      isPanning = false;
      boardContainer.style.cursor = '';
      $('board-wrapper').classList.remove('dragging');
    }
  });

  // 双击重置视图
  boardContainer.addEventListener('dblclick', (e) => {
    if (e.target.closest('.board-piece') || e.target.closest('.card') ||
        e.target.closest('#zoom-controls') || e.target.closest('.zoom-btn')) return;
    var _el2 = getMyPieceEl();
    if (_el2) { centerCameraOnPiece(_el2, 1, true); return; }
    State.zoomLevel = 1;
    State.panX = 0;
    State.panY = 0;
    applyZoom();
  });

  // 触摸拖拽（单指平移）
  let touchPanStart = null;
  let touchPanStartPan = null;
  let pinchDist = 0;
  
  boardContainer.addEventListener('touchstart', (e) => {
    // v32.70 手机端修复：每次新触摸都清零「拖拽过」标记（双指缩放同样清零）。
    // 旧实现只在 mousedown 且目标不是棋子时清零，触屏合成 mousedown 常因目标是棋子而提前 return，
    // 一旦标记被置 true 就永久残留 → 之后所有点击（含吞噬选目标）全部失效。
    hasMovedSinceDown = false;
    if (e.touches.length === 1) {
      if (e.target.closest('.board-piece') || e.target.closest('.card') ||
          e.target.closest('#zoom-controls') || e.target.closest('.zoom-btn') ||
          e.target.closest('.player-panel')) return;
      touchPanStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      touchPanStartPan = { x: State.panX, y: State.panY };
    }
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchDist = Math.sqrt(dx * dx + dy * dy);
      touchPanStart = null;
    }
  }, { passive: true });
  
  boardContainer.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      markCamInteract(); // v32.38
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const factor = dist / pinchDist;
      State.zoomLevel = Math.max(0.5, Math.min(2.5, State.zoomLevel * factor));
      pinchDist = dist;
      constrainPan();
      scheduleCameraWrite();
    } else if (e.touches.length === 1 && touchPanStart) {
      markCamInteract(); // v32.38
      const dx = e.touches[0].clientX - touchPanStart.x;
      const dy = e.touches[0].clientY - touchPanStart.y;
      // v32.70：触屏拖动超过阈值时标记，避免松手后误触发格子点击
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) hasMovedSinceDown = true;
      State.panX = touchPanStartPan.x + dx;
      State.panY = touchPanStartPan.y + dy;
      constrainPan();
      scheduleCameraWrite();
    }
  }, { passive: false });
  
  boardContainer.addEventListener('touchend', () => {
    touchPanStart = null;
    touchPanStartPan = null;
  });

  // 滚轮缩放 - 以鼠标位置为中心
  boardContainer.addEventListener('wheel', (e) => {
    e.preventDefault();
    markCamInteract(); // v32.38
    
    const containerRect = boardContainer.getBoundingClientRect();
    const mouseX = e.clientX - containerRect.left - containerRect.width / 2;
    const mouseY = e.clientY - containerRect.top - containerRect.height / 2;
    
    const oldZoom = State.zoomLevel;
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const newZoom = Math.max(0.5, Math.min(2.5, oldZoom * factor));
    
    // 以鼠标位置为中心缩放：调整平移偏移
    const zoomRatio = newZoom / oldZoom;
    State.panX = mouseX - zoomRatio * (mouseX - State.panX);
    State.panY = mouseY - zoomRatio * (mouseY - State.panY);
    State.zoomLevel = newZoom;
    
    constrainPan();
    scheduleCameraWrite();
  }, { passive: false });

  // ============ 屏幕旋转/大小变化 - 移动端适配 ============
  // v32.45 横竖屏状态：body.portrait-mode 类由 JS 驱动（比纯 CSS orientation 查询在部分 WebView 更可靠）
  function updateOrientationState() {
    try {
      var portrait = window.innerHeight > window.innerWidth;
      document.body.classList.toggle('portrait-mode', portrait);
      // v33.47 竖屏也能玩：提示条 3 秒后淡出，不再长时间占屏；转回横屏时复原以便下次提示
      var hint = $('rotate-hint');
      if (hint) {
        if (portrait) {
          hint.classList.remove('hint-faded');
          clearTimeout(window._rotateHintTimer);
          window._rotateHintTimer = setTimeout(function () { hint.classList.add('hint-faded'); }, 3000);
        } else {
          hint.classList.remove('hint-faded');
          clearTimeout(window._rotateHintTimer);
        }
      }
    } catch (e) {}
  }
  updateOrientationState();

  let resizeTimer = null;
  // v32.71：记录上次视口尺寸，只有真实变化（旋转/分屏）才重置镜头；
  // visualViewport 的虚假 resize（缩放中、软键盘等）不再触发视角自动回位。
  let _lastVpW = window.innerWidth, _lastVpH = window.innerHeight;
  function handleResize() {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function() {
      updateOrientationState();
      var w = window.innerWidth, h = window.innerHeight;
      var sizeChanged = (w !== _lastVpW || h !== _lastVpH);
      _lastVpW = w; _lastVpH = h;
      if (!sizeChanged) return; // 视口没变就不动镜头
      // v32.89 视口变化后浮层/容器尺寸缓存失效，右栏底部重新对齐底栏高度
      invalidateBoardLayout();
      syncUltSlotSafeArea();
      if (State.game && State.game.board && State._gameActive) {
        renderBoard();
        // 旋转/尺寸变化后视口已变：旧 pan 偏移失效是"角色位置错乱"根因。
        // 重置缩放并强制镜头立即无动画回到自己角色中心。
        State.zoomLevel = 1;
        State.panX = 0;
        State.panY = 0;
        State._camInit = false;      // 下一次 renderPieces 会立即无动画居中
        State._camInteractUntil = 0; // 清除用户操作镜头的抑制窗口
        applyZoom();
        var el = getMyPieceEl();
        if (el) { centerCameraOnPiece(el, 1, false); }
        constrainPan();
      }
    }, 250);
  }
  window.addEventListener('resize', handleResize);
  if (window.visualViewport && visualViewport.addEventListener) {
    visualViewport.addEventListener('resize', handleResize);
  }
  window.addEventListener('orientationchange', function() {
    // 旋转后浏览器/WebView 完成布局的时机不固定：分两次兜底
    setTimeout(handleResize, 350);
    setTimeout(handleResize, 900);
  });

  // ============ 玩家死亡（真人模式） ============
  function onPlayerDead(data) {
    stopTurnTimer();
    AudioSystem.play('defeat');
    // v32.83 PVE：还有存活队友 → 显示接管界面
    if (data && data.canTakeover && data.candidates && data.candidates.length) {
      showTakeoverOverlay(data);
      return;
    }
    $('dead-killer-name').textContent = `被 ${data.killerName} 击败`;
    showScreen('dead-overlay');
  }

  // v32.83 PVE：显示「接管队友」选择界面
  function showTakeoverOverlay(data) {
    const killerEl = $('takeover-killer-name');
    if (killerEl) killerEl.textContent = `被 ${data.killerName} 击败`;
    const box = $('takeover-candidates');
    if (!box) { showScreen('dead-overlay'); return; }
    box.innerHTML = '';
    (data.candidates || []).forEach(c => {
      const btn = document.createElement('button');
      btn.className = 'takeover-item';
      const hpPct = c.maxHp > 0 ? Math.max(0, Math.min(100, Math.round(c.hp / c.maxHp * 100))) : 0;
      btn.innerHTML = `
        <span class="tk-icon">${c.characterIcon || '🙂'}</span>
        <span class="tk-info">
          <span class="tk-name">${c.name}</span>
          <span class="tk-hp">${c.hp}/${c.maxHp} HP
            <span class="tk-bar"><i style="width:${hpPct}%"></i></span>
          </span>
        </span>
      `;
      btn.onclick = () => requestTakeover(c.id);
      box.appendChild(btn);
    });
    showScreen('takeover-overlay');
  }

  // ============ v32.88 PVE 队友托管开关 ============
  // 开启（默认）：队友回合交给 AI 自动行动
  // 关闭：轮到队友回合时服务端把控制权转给你（controllerId 指向该队友），由你亲自操作
  var _allyAutoPending = false;

  function updateAllyAutoBtn() {
    var btn = $('btn-ally-auto');
    var txt = $('ally-auto-text');
    if (!btn) return;
    var g = State.game;
    if (!g || g.pveAllyAuto === null || g.pveAllyAuto === undefined) {
      btn.style.display = 'none';
      return;
    }
    // 队伍里只有自己（无队友）时不显示
    var mates = (g.players || []).filter(function (p) { return p.team === 0; });
    if (mates.length < 2) { btn.style.display = 'none'; return; }
    btn.style.display = '';
    var auto = g.pveAllyAuto !== false;
    btn.classList.remove('mc-btn-gray');
    btn.classList.add(auto ? 'mc-btn-gray' : 'mc-btn-red');
    if (txt) txt.textContent = auto ? '🤖 托管' : '🎮 手动';
    btn.title = auto
      ? '队友托管中：队友回合由 AI 自动行动（点击改为自己操作）'
      : '队友手动控制中：队友回合由你亲自操作（点击改回 AI 托管）';
  }
  window.__updateAllyAutoBtn = updateAllyAutoBtn;   // 调试/测试钩子

  window.toggleAllyAuto = function () {    var g = State.game;
    if (!g || g.pveAllyAuto === null || g.pveAllyAuto === undefined) return;
    if (_allyAutoPending) return;
    _allyAutoPending = true;
    var next = g.pveAllyAuto === false;   // 取反
    AudioSystem.play('click');
    send('pve_set_ally_auto', { auto: next });
    // 记住偏好：下次出战沿用（PVE 存档 allyAuto）
    try {
      if (window.PVE && typeof window.PVE.state === 'function' && typeof window.PVE.save === 'function') {
        var ps = window.PVE.state();
        if (ps) { ps.allyAuto = next; window.PVE.save(); }
      }
    } catch (e) {}
    showToast(next ? '🤖 已开启队友托管' : '🎮 已关闭队友托管，队友回合由你操作', 'info');
    setTimeout(function () { _allyAutoPending = false; }, 600);
  };

  // v32.83 PVE：请求接管指定队友
  function requestTakeover(playerId) {    if (State._takeoverPending) return;
    State._takeoverPending = true;
    AudioSystem.play('click');
    send('pve_takeover', { playerId: playerId });
    // 服务端 3 秒未响应则解锁，允许重试
    setTimeout(() => { State._takeoverPending = false; }, 3000);
  }

  // v32.83 PVE：接管成功 → 回到战斗界面
  function onPveTakeoverDone(data) {
    State._takeoverPending = false;
    if (State.game) {
      State.game.myId = data.playerId;
      State.game.myHand = [];
    }
    showScreen('game-screen');
    showToast('🔄 已接管队友：' + data.playerName, 'success');
    AudioSystem.play('victory');
  }

  window.exitAfterDeath = function() {
    AudioSystem.play('click');
    stopTurnTimer();
    State._gameActive = false;
    State.visionRevealed = {}; // v34.21 离局清空火/电磁点亮的视野
    State.game = {
      board: null, players: [], myId: null, myHand: [],
      turn: 1, currentPlayerId: null,
      actionUsed: { move: false, attack: false, card: false, charge: false },
      log: []
    };
    State.actionMode = null;
    State.selectedCard = null;
    State.selectedCardUid = null;
    // v33.88 对战退出回到 PVP 模式中心，不再跳回顶层模式选择
    showScreen('playmode-select');
  };

  // v32.5：阵亡后观战——关闭死亡覆盖层回到棋盘，继续接收对局更新（无法行动，服务端已屏蔽）
  window.spectateAfterDeath = function() {
    AudioSystem.play('click');
    showScreen('game-screen');
  };

  // ============ BOSS挑战-风暴猎人：前端特效与事件处理 ============
  function pieceCenterPx(x, y) {
    const cs = State.cellSize || 40;
    return { x: x * (cs + 1) + cs / 2, y: y * (cs + 1) + cs / 2 };
  }

  // 紫色发光风暴射线（动态段电弧连接BOSS与目标）
  function showStormBeam(fromPos, toPos, duration) {
    const layer = $('pieces-layer');
    if (!layer) return;
    const a = pieceCenterPx(fromPos.x, fromPos.y);
    const b = pieceCenterPx(toPos.x, toPos.y);
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const ang = Math.atan2(dy, dx) * 180 / Math.PI;
    const dur = duration || 2000;
    const beam = document.createElement('div');
    beam.className = 'storm-beam';
    beam.style.cssText = `left:${a.x}px;top:${a.y}px;width:${len}px;height:4px;transform-origin:0 50%;transform:rotate(${ang}deg);`;
    layer.appendChild(beam);
    for (let i = 0; i < 3; i++) {
      const seg = document.createElement('div');
      seg.className = 'storm-beam-seg';
      seg.style.cssText = `left:${a.x}px;top:${a.y}px;width:${len}px;height:8px;transform-origin:0 50%;transform:rotate(${ang}deg);animation-delay:${i * 0.18}s;`;
      layer.appendChild(seg);
      setTimeout(() => seg.remove(), dur + 800);
    }
    setTimeout(() => beam.remove(), dur + 800);
  }

  // 爆炸冲击波特效
  function showExplosionFx(pos, cls) {
    const layer = $('pieces-layer');
    if (!layer) return;
    const c = pieceCenterPx(pos.x, pos.y);
    const el = document.createElement('div');
    el.className = 'boss-explosion ' + (cls || '');
    el.style.cssText = `left:${c.x}px;top:${c.y}px;`;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  function handleBossStormSkullEvent(d) {
    try { AudioSystem.play('explosion'); } catch (e) { try { AudioSystem.play('hurt'); } catch (e2) {} }
    (d.targets || []).forEach(t => {
      showExplosionFx({ x: t.x, y: t.y }, t.splash ? 'boss-explosion-splash' : '');
      showFloatText(t.id, t.splash ? '-5 溅射' : '-10 凋零爆炸!', t.splash ? 'damage' : 'magic');
    });
    if (d.bossPos) showExplosionFx(d.bossPos, 'boss-explosion-source');
  }

  function handleBossFlightEvent(d) {
    if (d.from && d.to) showStormBeam(d.from, d.to, 800);
    showFloatText(d.bossId, '🌀 风暴飞行!', 'shield');
  }

  function handleBossStormRayEvent(d) {
    try { AudioSystem.play('cannonBeam'); } catch (e) {}
    (d.targets || []).forEach(t => {
      if (d.bossPos) showStormBeam(d.bossPos, { x: t.x, y: t.y }, 2200);
      showExplosionFx({ x: t.x, y: t.y }, 'boss-explosion-splash');
      showFloatText(t.id, '-15 被牵引3回合!', 'magic');
    });
  }

  function handleBossPhaseChangeEvent(d) {
    // v32.3：执行之龙阶段转换文案（二阶段=终焉形态，紫色环绕粒子）
    const isDragon = State.game && State.game.bossType === 'dragon';
    // 全屏阶段转换大字 + 震屏
    const overlay = document.createElement('div');
    overlay.className = 'boss-phase-overlay';
    overlay.innerHTML = isDragon
      ? '<div class="boss-phase-big">终焉形态</div><div class="boss-phase-sub">冲击波 · 无名之地 · 400血 / 攻17 / 防15</div>'
      : (d.phase === 2
        ? '<div class="boss-phase-big">第二阶段</div><div class="boss-phase-sub">凋灵共生体 · 300血 / 攻12 / 防7</div>'
        : '<div class="boss-phase-big">最终阶段</div><div class="boss-phase-sub">风暴射线 · 400血 / 攻15 / 防17 · 它开始吞噬世界</div>');
    document.body.appendChild(overlay);
    setTimeout(() => overlay.remove(), 3200);
    const wrapper = $('board-wrapper');
    if (wrapper) {
      wrapper.classList.add('boss-shake');
      setTimeout(() => wrapper.classList.remove('boss-shake'), 1200);
    }
    try { AudioSystem.play(isDragon ? 'impactBig' : 'explosionEpic'); } catch (e) {}
    // 执行之龙二阶段：紫色环绕粒子特效
    if (isDragon) updateDragonAura();
  }

  // v33.71 十三章 13-8 岛主觉醒：二阶段突脸 + 鬼叫 + 剧情杀演出
  function handleIslandPhase2Event(d) {
    d = d || {};
    var image = d.image || 'images/boss_grinn_lord_p2.jpg';
    // 1) 全屏红色大脸突脸（Jump Scare）
    showJumpScare(image, { duration: 1500, scream: true, label: '岛主觉醒 · 二阶段' });
    // 2) 岛主棋子贴图立刻换图（服务端已改 character.image，这里主动刷新棋盘）
    try { scheduleUIRender(); } catch (e) {}
    // 3) 全军剧情杀提示
    var victims = d.victims || [];
    if (victims.length) {
      setTimeout(function () {
        showToast('👑 岛主觉醒——全军血量减半，陷入流血！', 'error');
      }, 900);
    }
    // 4) 震屏 + 史诗音效
    var wrapper = $('board-wrapper');
    if (wrapper) {
      wrapper.classList.add('island-phase2-shake');
      setTimeout(function () { wrapper.classList.remove('island-phase2-shake'); }, 1400);
    }
    try { AudioSystem.play('explosionEpic'); } catch (e) {}
  }

  // v33.71 登录后健康提示：本游戏含恐怖元素，特定疾病患者请勿游玩（每个会话仅一次）
  // v34.26：启动画面（开屏 splash + 加载画面）是否完全结束
  function startupScreensFinished() {
    var check = function (el, hiddenCls) {
      if (!el) return true;
      if (el.classList.contains(hiddenCls)) return true;
      if (!getComputedStyle(el)) return true;
      var st = getComputedStyle(el);
      return st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity || '1') <= 0.01;
    };
    return check(document.getElementById('splash-overlay'), 'force-hidden') &&
      check(document.getElementById('loading-screen'), 'hidden');
  }
  function showHealthWarningOnce() {
    // 测试/自动化环境跳过（__gosSkipStory 供 e2e 注入；navigator.webdriver 覆盖自动化浏览器）
    if (window.__gosSkipStory || (navigator && navigator.webdriver)) return;
    var KEY = 's7_health_warning_shown';
    try {
      if (window.sessionStorage && sessionStorage.getItem(KEY) === '1') return;
    } catch (e) {}
    // v34.26：安全风险/健康提示必须在启动画面完全结束后才弹出，避免被 splash/loading 遮挡
    if (!startupScreensFinished()) {
      var tries = 0;
      var timer = setInterval(function () {
        if (startupScreensFinished() || ++tries > 150) {
          clearInterval(timer);
          if (startupScreensFinished()) showHealthWarningOverlay();
        }
      }, 100);
      return;
    }
    showHealthWarningOverlay();
  }
  function showHealthWarningOverlay() {
    var KEY = 's7_health_warning_shown';
    try {
      if (window.sessionStorage && sessionStorage.getItem(KEY) === '1') return;
    } catch (e) {}
    // 弹窗层
    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay-v2 health-warning-overlay';
    overlay.innerHTML =
      '<div class="modal-box-v2 health-warning-box">' +
        '<div class="health-warning-icon">⚠️</div>' +
        '<div class="health-warning-title">健康提示</div>' +
        '<div class="health-warning-text">本游戏含有少量恐怖元素，心脏病、高血压、光敏性癫痫等患者请勿游玩。</div>' +
        '<button class="health-warning-btn" type="button">我已了解，继续游戏</button>' +
      '</div>';
    (document.body || document.documentElement).appendChild(overlay);
    var dismiss = function () {
      try { if (window.sessionStorage) sessionStorage.setItem(KEY, '1'); } catch (e) {}
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };
    overlay.querySelector('.health-warning-btn').addEventListener('click', dismiss);
  }
  window.__startupScreensFinished = startupScreensFinished;
  window.__showHealthWarningOnce = showHealthWarningOnce;

  // v33.71 通用 Jump Scare 突脸层：图片瞬间贴脸放大 + 红闪 + 抖动（CG 与二阶段共用）
  window.showJumpScare = function (image, opts) {
    opts = opts || {};
    var duration = opts.duration || 1400;
    var root = document.createElement('div');
    root.className = 'gos-jumpscare';
    var inner = '<div class="gos-jumpscare-face" style="background-image:url(' + image + ')"></div>' +
      '<div class="gos-jumpscare-flash"></div>' +
      '<div class="gos-jumpscare-noise"></div>';
    if (opts.label) inner += '<div class="gos-jumpscare-label">' + opts.label + '</div>';
    root.innerHTML = inner;
    document.body.appendChild(root);
    // 鬼叫音效（超大声）——优先采样，音量高于普通音效
    if (opts.scream !== false) {
      try { AudioSystem.play('ghostScream', 2.4); } catch (e) {}
    }
    // 突脸抖动：整块棋盘同步剧烈震动
    var wrapper = $('board-wrapper');
    if (wrapper) wrapper.classList.add('gos-jumpscare-shake');
    var t1 = setTimeout(function () {
      root.classList.add('hold');
    }, 220);
    var t2 = setTimeout(function () {
      root.classList.add('out');
      if (wrapper) wrapper.classList.remove('gos-jumpscare-shake');
    }, duration);
    var t3 = setTimeout(function () {
      if (root.parentNode) root.parentNode.removeChild(root);
    }, duration + 420);
    // 允许点击提前跳过（避免卡住）
    root.addEventListener('click', function () {
      clearTimeout(t1); clearTimeout(t2); clearTimeout(t3);
      root.classList.add('out');
      if (wrapper) wrapper.classList.remove('gos-jumpscare-shake');
      setTimeout(function () { if (root.parentNode) root.parentNode.removeChild(root); }, 300);
    });
    return root;
  };

  // v32.3：执行之龙二阶段紫色环绕粒子（给BOSS棋子挂dragon-aura类，CSS动画环绕）
  function updateDragonAura() {
    if (!State.game || (State.game.mode !== 'boss' && !State.game.pveBossChallenge)) return;
    const boss = (State.game.players || []).find(p => p.isBoss);
    const piece = boss ? $('piece-' + boss.id) : null;
    if (!piece) return;
    const wantAura = State.game.bossType === 'dragon' && (State.game.bossPhase || 1) >= 2;
    piece.classList.toggle('dragon-aura-p2', wantAura);
  }

  function handleSymbioteSummonedEvent(d) {
    (d.positions || []).forEach(pos => showExplosionFx(pos, 'boss-explosion-splash'));
    showToast('👻 凋灵风暴召唤了凋零共生体！', 'error');
  }

  function handleTileAbsorbedEvent(d) {
    renderAbsorbedTiles();
    if (d.tile) showExplosionFx({ x: d.tile.x, y: d.tile.y }, 'boss-explosion-absorb');
    showToast('🌌 凋灵风暴吞噬了一块地图！', 'error');
  }

  // v32.2：凋灵风暴吞噬地图后的成长（回血70 / +7攻 / +3防 / +5%减伤）
  function handleBossAbsorbBuffEvent(d) {
    // 同步BOSS的数值（maxHp 变化会影响血条，故直接写入前端状态）
    if (State.game && State.game.players) {
      const boss = State.game.players.find(p => p.id === d.bossId);
      if (boss) {
        if (typeof d.hp === 'number') boss.hp = d.hp;
        if (typeof d.maxHp === 'number') boss.maxHp = d.maxHp;
        if (typeof d.attack === 'number') boss.attack = d.attack;
        if (typeof d.armor === 'number') boss.armor = d.armor;
        if (typeof d.damageReduction === 'number') boss.damageReduction = d.damageReduction;
      }
    }
    updateBossHpBar();
    if (typeof showFloatText === 'function') showFloatText(d.bossId, '+' + (d.heal || 70), 'heal');
    const dr = Math.round((d.damageReduction || 0) * 100);
    showToast('🌌 风暴吞噬世界之力！回血' + (d.heal || 70) + '，攻击' + d.attack + '，护甲' + d.armor + '，减伤' + dr + '%', 'error');
  }

  function handleStormArmorCheatEvent(d) {
    const overlay = document.createElement('div');
    overlay.className = 'boss-phase-overlay';
    overlay.innerHTML = '<div class="boss-phase-big">风暴铠甲，合体！！</div><div class="boss-phase-sub">凋灵风暴降临战场</div>';
    document.body.appendChild(overlay);
    setTimeout(() => overlay.remove(), 3200);
    const wrapper = $('board-wrapper');
    if (wrapper) {
      wrapper.classList.add('boss-shake');
      setTimeout(() => wrapper.classList.remove('boss-shake'), 1200);
    }
  }

  // ============ v32：BOSS顶部中央血条（v32.3：支持执行之龙，位置避开头像/按键） ============
  var _bossBarHash = '';
  function updateBossHpBar() {
    const g = State.game;
    const bar = $('boss-hp-bar');
    const isBossMode = !!(g && (g.mode === 'boss' || g.pveBossChallenge));
    const boss = isBossMode ? (g.players || []).find(p => p.isBoss) : null;
    if (!boss || !boss.alive) {
      if (bar) bar.remove();
      _bossBarHash = '';
      var oldDom = $('domain-overlay');
      if (oldDom) oldDom.remove();
      return;
    }
    const isDragon = (g.bossType || 'storm') === 'dragon';
    const phase = g.bossPhase || 1;
    const hash = boss.id + '|' + boss.hp + '/' + boss.maxHp + '|' + phase + '|' + (isDragon ? 'd' : 's');
    if (bar && hash === _bossBarHash) return;
    _bossBarHash = hash;

    if (!bar) {
      const el = document.createElement('div');
      el.id = 'boss-hp-bar';
      // v32.3：插入到玩家头像栏(players-bar)之后随文档流排列——固定定位会遮住头像/底部按键
      const playersBar = $('players-bar');
      const gameScreen = $('game-screen');
      if (playersBar && playersBar.parentNode) {
        playersBar.parentNode.insertBefore(el, playersBar.nextSibling);
      } else if (gameScreen) {
        gameScreen.insertBefore(el, gameScreen.firstChild);
      } else {
        document.body.appendChild(el);
      }
    }
    const target = $('boss-hp-bar');
    // v33.90 漫画风差异化主题：凋灵风暴=紫风、执行之龙=龙鳞，均配独立渐变/纹样/徽记
    target.className = isDragon ? 'dragon-theme manga-boss-dragon' : 'storm-theme manga-boss-storm';
    target.setAttribute('data-boss', isDragon ? 'execution_dragon' : 'wither_storm');
    // 阶段变化驱动「暴怒」态描边光晕（张力表现）
    target.classList.toggle('enraged', phase >= (isDragon ? 2 : 3));
    const pct = Math.max(0, Math.min(100, Math.round(boss.hp / boss.maxHp * 100)));
    let phaseName;
    if (isDragon) {
      phaseName = phase >= 2 ? '终焉形态' : '第一形态';
    } else {
      phaseName = phase >= 3 ? '最终阶段' : (phase === 2 ? '第二阶段' : '第一阶段');
    }
    target.innerHTML =
      '<div class="boss-hp-name">' + (isDragon ? '🐉 执行之龙' : '🌪️ 凋灵风暴') + ' <span class="boss-hp-phase">P' + phase + ' · ' + phaseName + '</span></div>' +
      '<div class="boss-hp-track"><div class="boss-hp-fill" style="width:' + pct + '%"></div></div>' +
      '<div class="boss-hp-num">' + boss.hp + ' / ' + boss.maxHp + '</div>';
  }

  function removeBossHpBar() {
    const bar = $('boss-hp-bar');
    if (bar) bar.remove();
    _bossBarHash = '';
  }

  // 被吞噬地块渲染（hash幂等）
  var _absorbedHash = '';
  function renderAbsorbedTiles() {
    const tiles = (State.game && State.game.absorbedTiles) || [];
    const hash = tiles.map(t => t.x + ',' + t.y).join(';');
    if (hash === _absorbedHash) return;
    _absorbedHash = hash;
    document.querySelectorAll('.board-cell.absorbed').forEach(el => el.classList.remove('absorbed'));
    tiles.forEach(t => {
      const cellEl = document.querySelector(`.board-cell[data-x="${t.x}"][data-y="${t.y}"]`);
      if (cellEl) cellEl.classList.add('absorbed');
    });
  }

  // ============ v32.3 终末之诗：无名之地领域遮罩 + 龙息区域渲染 ============
  function showDomainOverlay() {
    var ov = $('domain-overlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'domain-overlay';
      ov.innerHTML = '<div class="domain-label">🌌 无名之地 · 法则庇护</div>';
      document.body.appendChild(ov);
    }
    ov.style.display = 'block';
  }
  function removeDomainOverlay() {
    var ov = $('domain-overlay');
    if (ov) ov.remove();
  }

  var _breathZoneHash = '';
  var _frostZoneHash = '';
  // v33.78 李蝶三号分身：黑洞能量体 / 反物质核弹 场地实体渲染
  var _ld3FieldHash = '';
  function renderLd3Fields() {
    var fields = (State.game && State.game.ld3Fields) || [];
    var hash = fields.map(function (f) {
      return f.id + ':' + f.kind + ':' + f.x + ',' + f.y + ':' + f.turnsLeft + ':' + (f.energy || 0);
    }).join(';');
    if (hash === _ld3FieldHash) return;
    _ld3FieldHash = hash;
    document.querySelectorAll('.board-cell.ld3-blackhole, .board-cell.ld3-nuke').forEach(function (el) {
      el.classList.remove('ld3-blackhole', 'ld3-nuke');
      el.removeAttribute('data-ld3-turns');
      el.removeAttribute('data-ld3-energy');
    });
    fields.forEach(function (f) {
      var cellEl = document.querySelector('.board-cell[data-x="' + f.x + '"][data-y="' + f.y + '"]');
      if (!cellEl) return;
      cellEl.classList.add(f.kind === 'blackhole' ? 'ld3-blackhole' : 'ld3-nuke');
      cellEl.setAttribute('data-ld3-turns', f.turnsLeft);
      if (f.kind === 'nuke') cellEl.setAttribute('data-ld3-energy', f.energy || 0);
    });
  }

  function renderFrostZones() {
    const zones = (State.game && State.game.frostZones) || [];
    const hash = zones.map(z => z.x + ',' + z.y + ',' + z.turnsLeft).join(';');
    if (hash === _frostZoneHash) return;
    _frostZoneHash = hash;
    document.querySelectorAll('.board-cell.frost-zone').forEach(el => el.classList.remove('frost-zone'));
    zones.forEach(z => {
      // 落点及其周围2格都渲染落霜冰箭领域
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.abs(dx) + Math.abs(dy) > 2) continue;
          const cellEl = document.querySelector(`.board-cell[data-x="${z.x + dx}"][data-y="${z.y + dy}"]`);
          if (cellEl) cellEl.classList.add('frost-zone');
        }
      }
    });
  }

  function renderBreathZones() {
    const zones = (State.game && State.game.breathZones) || [];
    const hash = zones.map(z => z.x + ',' + z.y + ',' + z.turnsLeft).join(';');
    if (hash === _breathZoneHash) return;
    _breathZoneHash = hash;
    document.querySelectorAll('.board-cell.breath-zone').forEach(el => el.classList.remove('breath-zone'));
    zones.forEach(z => {
      // 落点及其周围2格都渲染龙息灼烧效果
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.abs(dx) + Math.abs(dy) > 2) continue;
          const cellEl = document.querySelector(`.board-cell[data-x="${z.x + dx}"][data-y="${z.y + dy}"]`);
          if (cellEl) cellEl.classList.add('breath-zone');
        }
      }
    });
  }

  // v32.60 末影龙：紫色龙息领域（落点及周围1格）
  var _enderBreathZoneHash = '';
  function renderEnderBreathZones() {
    const zones = (State.game && State.game.enderBreathZones) || [];
    const hash = zones.map(z => z.x + ',' + z.y + ',' + z.turnsLeft).join(';');
    if (hash === _enderBreathZoneHash) return;
    _enderBreathZoneHash = hash;
    document.querySelectorAll('.board-cell.ender-breath-zone').forEach(el => el.classList.remove('ender-breath-zone'));
    zones.forEach(z => {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (Math.abs(dx) + Math.abs(dy) > 1) continue;
          const cellEl = document.querySelector(`.board-cell[data-x="${z.x + dx}"][data-y="${z.y + dy}"]`);
          if (cellEl) cellEl.classList.add('ender-breath-zone');
        }
      }
    });
  }

  // v34.18 时间行者：传送门地块标记（视野外由格子暗化统一处理）
  var _ttPortalsHash = '';
  function renderPortals() {
    var portals = (State.game && State.game.portals) || [];
    var hash = portals.map(function (p) { return p.x + ',' + p.y + ',' + p.pairId + ',' + p.turnsLeft; }).join(';');
    if (hash === _ttPortalsHash) return;
    _ttPortalsHash = hash;
    document.querySelectorAll('.board-cell.tt-portal-cell').forEach(function (el) {
      el.classList.remove('tt-portal-cell');
      el.removeAttribute('data-tt-portal-turns');
    });
    portals.forEach(function (p) {
      var cellEl = document.querySelector('.board-cell[data-x="' + p.x + '"][data-y="' + p.y + '"]');
      if (!cellEl) return;
      cellEl.classList.add('tt-portal-cell');
      cellEl.setAttribute('data-tt-portal-turns', p.turnsLeft || 0);
    });
  }
  window.renderPortals = renderPortals;

  // v34.25 已放置 TNT 的地块标记（视野外由格子暗化统一处理）
  var _tntHash = '';
  function renderPlantedTnts() {
    var tnts = (State.game && State.game.plantedTnts) || [];
    var hash = tnts.map(function (t) { return t.x + ',' + t.y + ',' + t.turnsLeft; }).join(';');
    if (hash === _tntHash) return;
    _tntHash = hash;
    document.querySelectorAll('.board-cell.tnt-planted-cell').forEach(function (el) {
      el.classList.remove('tnt-planted-cell');
      el.removeAttribute('data-tnt-turns');
    });
    tnts.forEach(function (t) {
      var cell = document.querySelector('.board-cell[data-x="' + t.x + '"][data-y="' + t.y + '"]');
      if (!cell) return;
      cell.classList.add('tnt-planted-cell');
      cell.setAttribute('data-tnt-turns', t.turnsLeft || 1);
    });
  }
  window.renderPlantedTnts = renderPlantedTnts;

  function spawnTntExplosionFx(x, y, radius) {
    if (!fxPosInVision({ x: x, y: y })) return;
    var p = l2CellCenterPrecise({ x: x, y: y });
    var layer = $('effects-layer');
    if (!layer || !p) return;
    var ring = fxTake(layer);
    if (ring) {
      ring.className = 'tnt-explode-fx';
      ring.style.left = p.x + 'px';
      ring.style.top = p.y + 'px';
      ring.style.setProperty('--tnt-r', String(radius || 3));
      parkLater(ring, 720);
    }
    try { createParticlesAtCell(x, y, 'fire', 16); } catch (e) {}
  }
  window.spawnTntExplosionFx = spawnTntExplosionFx;

  // ============ 聊天栏（v31：含作弊码风暴铠甲合体） ============
  // v32.44：聊天改为弹出面板，右上角💬开关
  // v32.51：面板内新增消息列表，AI 对手会在这里说垃圾话
  function appendChatMessage(data) {
    data = data || {};
    var text = String(data.text || '').trim();
    if (!text) return;
    var isMine = data.playerId && State.game && data.playerId === State.game.myId;
    var isAI = !!data.isAI || (data.playerId && State.game && (State.game.players || [])
      .some(function (p) { return p.id === data.playerId && p.isAI; }));
    var box = $('chat-messages');
    if (box) {
      var row = document.createElement('div');
      row.className = 'chat-msg' + (isMine ? ' mine' : '') + (isAI ? ' ai' : '');
      var name = document.createElement('span');
      name.className = 'chat-msg-name';
      name.textContent = (isMine ? '我' : (data.name || '对手')) + '：';
      var body = document.createElement('span');
      body.textContent = text;
      row.appendChild(name);
      row.appendChild(body);
      box.appendChild(row);
      // 只保留最近 24 条，防止长对局无限增长
      while (box.children.length > 24) box.removeChild(box.firstChild);
      box.scrollTop = box.scrollHeight;
    }
    // v34.12 玩家聊天与系统提示统一走局内半透明纯文字字幕层（不再弹方框 toast）
    pushBattleSubtitle('💬 ' + (isMine ? '我' : (data.name || (isAI ? '对手' : '队友'))) + '：' + text,
      isMine ? 'chat-mine' : 'chat', 4200);
    // AI 说话：音效 + 设置键闪烁提示
    if (isAI) {
      safeSfx('error');
      // 面板关闭时闪一下设置按钮，提示"对面在说话"（v32.53 💬 已收进 ⚙️ 弹窗）
      var chatBtn = $('chat-toggle-btn') || $('battle-settings-btn');
      if (chatBtn) {
        chatBtn.classList.remove('chat-ring');
        void chatBtn.offsetWidth; // 重置动画
        chatBtn.classList.add('chat-ring');
        setTimeout(function () { chatBtn.classList.remove('chat-ring'); }, 1600);
      }
    }
  }
  window.appendChatMessage = appendChatMessage;

  window.toggleChat = function() {
    const bar = $('chat-bar');
    if (!bar) return;
    bar.classList.toggle('open');
    if (bar.classList.contains('open')) {
      const inp = $('chat-input');
      if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) {} }
    }
  };
  window.sendChatMessage = function() {
    const input = $('chat-input');
    if (!input) return;
    const text = (input.value || '').trim();
    if (!text) return;
    if (!State.ws || State.ws.readyState !== WebSocket.OPEN) {
      showToast('网络未连接', 'error');
      return;
    }
    send('chat', { text: text });
    // v32.51 自己的消息立刻进列表面板（服务端会再广播一份，靠 playerId 去重不影响）
    appendChatMessage({ playerId: State.game && State.game.myId, name: State.playerName, text: text });
    input.value = '';
    try { input.focus({ preventScroll: true }); } catch (e) {}
  };
  document.addEventListener('DOMContentLoaded', function() {
    const chatInput = document.getElementById('chat-input');
    if (chatInput) {
      chatInput.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') { e.preventDefault(); window.sendChatMessage(); }
      });
    }
  });

  // BOSS黑屏大字演出
  function showBossEndingOverlay(text, cb) {
    const overlay = $('boss-ending-overlay');
    const textEl = $('boss-ending-text');
    if (!overlay || !textEl) { if (cb) cb(); return; }
    textEl.textContent = text;
    overlay.style.display = 'flex';
    try { AudioSystem.play(isWinText(text) ? 'victory' : 'defeat'); } catch (e) {}
    setTimeout(function() {
      overlay.style.display = 'none';
      if (cb) cb();
    }, 3200);
  }
  function isWinText(t) { return t.indexOf('腐化') !== -1; }

  // BOSS紫黑结算界面（v32.3：风暴猎人/终末之诗文案区分）
  function showBossSettlement(data, isWin, myResult) {
    const isDragon = (State.game && State.game.bossType === 'dragon');
    const victoryScreenEl = $('victory-screen');
    if (victoryScreenEl) victoryScreenEl.classList.add('boss-theme');
    $('victory-title').textContent = isWin ? (isDragon ? '终末之诗·胜利' : '风暴猎人·胜利') : '挑战失败';
    $('victory-title').style.color = isWin ? '#c77dff' : '#8a8a8a';

    const statsEl = $('victory-stats');
    statsEl.innerHTML = '';
    const flavorRow = document.createElement('div');
    flavorRow.className = 'stat-row';
    flavorRow.innerHTML = isWin
      ? `<span class="stat-label" style="color:#c77dff;font-weight:bold">${isDragon ? '🐉 执行之龙被击败了——终末之诗就此落幕' : '🌪️ 凋灵风暴被击败了——但腐化无处不在'}</span><span class="stat-value"></span>`
      : `<span class="stat-label" style="color:#c77dff;font-weight:bold">${isDragon ? '🌌 执行之龙依然盘踞终末……变得更强再来' : '🌌 凋灵风暴依然肆虐……变得更强再来'}</span><span class="stat-value"></span>`;
    statsEl.appendChild(flavorRow);

    data.results.forEach(r => {
      const row = document.createElement('div');
      row.className = 'stat-row';
      row.innerHTML = `
        <span class="stat-label name-${feRelation(r.id, r.team)}">${r.isBoss ? '🌪️ BOSS·凋灵风暴' : (r.name + (r.isWinner ? ' 👑' : ''))}${r.isAI && !r.isBoss ? ' 🤖' : ''}</span>
        <span class="stat-value">伤害:${r.damageDealt} 击杀:${r.kills}</span>
      `;
      statsEl.appendChild(row);
    });

    const gemsEl = $('victory-gems');
    if (myResult && myResult.gems > 0) {
      gemsEl.innerHTML = `💎 +${myResult.gems} 绿宝石`;
      gemsEl.style.color = '#55ff55';
      State.gems += myResult.gems;
      updatePlayerInfo();
      saveLocalPlayerData();
      if (!isWin) setTimeout(() => AudioSystem.play('coin'), 600);
    }
    showScreen('victory-screen');
  }

  // ============ 游戏结束 ============
  // ============ v32.3 战绩排名：每个模式单独统计获胜数（localStorage持久化） ============
  var WIN_STATS_KEY = 'mc_win_stats';
  function loadWinStats() {
    try {
      var s = JSON.parse(localStorage.getItem(WIN_STATS_KEY) || 'null');
      return (s && typeof s === 'object') ? s : {};
    } catch (e) { return {}; }
  }
  function saveWinStats(stats) {
    try { localStorage.setItem(WIN_STATS_KEY, JSON.stringify(stats)); } catch (e) {}
  }
  function recordGameResult(modeKey, isWin) {
    if (!modeKey) return;
    var stats = loadWinStats();
    if (!stats[modeKey]) stats[modeKey] = { wins: 0, games: 0 };
    stats[modeKey].games += 1;
    if (isWin) stats[modeKey].wins += 1;
    saveWinStats(stats);
    renderWinStats();
  }
  // 主菜单战绩面板
  window.showWinStats = function() {
    AudioSystem.play('click');
    renderWinStats();
    var ov = $('win-stats-overlay');
    if (ov) ov.style.display = 'flex';
  };
  window.closeWinStats = function() {
    var ov = $('win-stats-overlay');
    if (ov) ov.style.display = 'none';
  };
  function renderWinStats() {
    var listEl = $('win-stats-list');
    if (!listEl) return;
    var stats = loadWinStats();
    var modes = [
      { key: '1v1', name: '⚔️ 1v1 对战' },
      { key: '2v2', name: '🤝 2v2 配合' },
      { key: 'ffa', name: '🔥 4人乱斗' },
      { key: 'boss', name: '🌪️ 风暴猎人' },
      { key: 'end', name: '🐉 终末之诗' },
      { key: 'village', name: '🏰 保卫村庄' },
      { key: 'evolution', name: '🧬 终极进化' }
    ];
    listEl.innerHTML = '';
    modes.forEach(function(m) {
      var s = stats[m.key] || { wins: 0, games: 0 };
      var rate = s.games > 0 ? Math.round(s.wins / s.games * 100) : 0;
      var row = document.createElement('div');
      row.className = 'win-stat-row' + (s.wins > 0 ? ' has-win' : '');
      row.innerHTML =
        '<span class="win-stat-name">' + m.name + '</span>' +
        '<span class="win-stat-value"><b class="win-stat-wins">' + s.wins + '</b> 胜' +
        ' <i class="win-stat-games">/ ' + s.games + '局 · ' + rate + '%</i></span>';
      listEl.appendChild(row);
    });
  }

  // v32.98 每日任务：战斗结算统一上报（PVE/PVP 两条轨）
  // mode: 'pve' | 'pvp'；isWin: 是否胜利；kills: 本人击杀数
  function reportDailyBattle(mode, isWin, kills) {
    try {
      var DQ = window.DailyQuest;
      if (!DQ || typeof DQ.report !== 'function') return;
      DQ.report(mode + '_battle', 1);
      if (isWin) DQ.report(mode + '_win', 1);
      if (kills > 0) DQ.report(mode + '_kill', kills);
    } catch (e) {}
  }

  function onGameOver(data) {
    // v34.06 水墨破阵：清场前捕获本局我方皮肤，供胜利结算画面判定
    var _inkWin = false;
    try {
      var _meSnap = (State.game && State.game.players || []).find(function (p) { return p.id === State.game.myId; });
      _inkWin = !!(myInkSkinEquipped(State.game && State.game.players) && _meSnap);
    } catch (e) {}
    State._gameActive = false;
    stopTurnTimer();
    hideDodgePrompt();
    // v32.96 清理特效/字幕残留进程：雷雨定时器、击杀字幕、跳字/粒子/雪碧的全部定时器与 DOM
    try { hideKillSubtitle(); } catch (e) {}
    try { resetKillFeed(); } catch (e) {}   // 击杀 UI 本局总击杀数归零（新局/清场边界）
    try { hideCritSubtitle(); } catch (e) {} // v32.98 暴击字幕
    try { syncWeatherAmbient(null); } catch (e) {} // 清除 _stormLightningTimer
    try { clearAllFxTimers(); } catch (e) {}
    // v33.39：统一清场（死亡皮肤节点/受害者快照/相机演出态/MISS 窗口等内联清理未覆盖的部分）
    try { resetBattlePresentation(); } catch (e) {}
    try { AudioSystem.stopBgm(0.7); } catch (e) {}
    const myResult = data.results.find(r => r.id === State.game.myId);
    const isWin = myResult && myResult.isWinner;
    const isAIMode = data.isAIMode;

    // v32.57 GOS 关卡：战斗走 PVP 棋盘，结算交给 GOS（不弹 PVP 胜利面板、不记 PVP 战绩）
    if (data.mode === 'pve') {
      State._pveBattleActive = false;
      removeBossHpBar();
      var pveInfo = data.pve || {};
      var stats = (data.results || []).filter(function (r) { return !r.isAI; });
      var line = stats[0] || myResult || { damageDealt: 0, kills: 0 };
      // v32.98 每日任务：上报 PVE 战斗/胜利/击杀进度
      reportDailyBattle('pve', !!isWin, line.kills || 0);
      setTimeout(function () {
        try {
          if (window.PVE && typeof window.PVE.onBattleEnd === 'function') {
            window.PVE.onBattleEnd(!!isWin, {
              stageId: pveInfo.stageId || State._pveStageId || '',
              stageName: pveInfo.stageName || '',
              damage: line.damageDealt || 0,
              kills: line.kills || 0,
              // v33.53 危机合约：服务端波次/条目数随结算回传，前端据此发奖励与成就章
              contract: pveInfo.contract || null,
              isContract: !!pveInfo.contract
            });
          }
        } catch (e) { console.error('[PVE结算异常]', e); }
        // v34.06 水墨破阵：PVE 获胜同样叠加水墨特殊结算画面
        if (_inkWin && isWin) { try { showInkVictorySettlement(); } catch (e2) {} }
      }, 700);
      return;
    }

    // v32.3：战绩统计——每个模式单独计算（终末之诗在服务端复用boss链路，按bossType区分）
    var statsModeKey = data.mode === 'boss'
      ? ((State.game && State.game.bossType === 'dragon') ? 'end' : 'boss')
      : data.mode;
    if (myResult && !myResult.isAI) {
      recordGameResult(statsModeKey, isWin);
    }
    // v32.98 每日任务：上报 PVP 战斗/胜利/击杀进度（含 AI / BOSS 对战）
    reportDailyBattle('pvp', !!isWin, (myResult && myResult.kills) || 0);
    // v33.45 排位结算修复：以服务端下发的 queueType 为准，AI 补位的排位局同样计分
    // （旧版 !isAIMode 会把「房主立即开始，AI 补齐」的排位局误判为不计分）
    var settledQueueType = data.queueType || State.pvpQueueType || 'casual';
    if (settledQueueType === 'ranked' && myResult && !myResult.isAI) {
      try { settleRank(!!isWin, myResult.kills || 0); } catch (e) { console.error('[排位结算异常]', e); }
    }

    // BOSS挑战：黑屏大字演出 → 紫黑结算（风暴猎人/终末之诗文案区分）
    if (data.mode === 'boss') {
      const isDragon = (State.game && State.game.bossType === 'dragon');
      showBossEndingOverlay(
        isDragon
          ? (isWin ? '终末之诗，就此落幕' : '你成为了终末的一部分')
          : (isWin ? '你以为你所杀死，腐化无处不在' : '你还不够强'),
        function() {
          showBossSettlement(data, isWin, myResult);
        });
      return;
    }

    // v30.5: 对手断线提示
    if (data.opponentDisconnected) {
      showToast((data.leftPlayerName || '对手') + ' 已断线，本局结束', 'info');
    }

    // 标题
    if (isAIMode && !isWin) {
      $('victory-title').textContent = '被AI击败!';
      $('victory-title').style.color = '#cc4444';
    } else {
      $('victory-title').textContent = isWin ? '胜利!' : '失败...';
      $('victory-title').style.color = isWin ? '#e8b830' : '#888';
    }
    
    // 再来一局按钮始终可见（AI模式失败现在也有奖励）
    const victoryScreen2 = $('victory-screen');
    const quickRestartBtn2 = victoryScreen2 ? victoryScreen2.querySelector('.mc-btn-blue') : null;
    if (quickRestartBtn2) {
      quickRestartBtn2.style.display = '';
    }
    
    // 显示统计
    const statsEl = $('victory-stats');
    statsEl.innerHTML = '';
    
    // V25 保卫村庄：攻守阵营胜负说明
    if (data.winnerId === 'attackers' || data.winnerId === 'defenders') {
      const flavorRow = document.createElement('div');
      flavorRow.className = 'stat-row';
      const flavor = data.winnerId === 'attackers'
        ? '🏰 进攻方胜利！村庄核心已被摧毁'
        : '🛡️ 防守方胜利！村庄核心安然无恙';
      flavorRow.innerHTML = `<span class="stat-label" style="color:#e8b830;font-weight:bold">${flavor}</span><span class="stat-value"></span>`;
      statsEl.appendChild(flavorRow);
    }
    
    data.results.forEach(r => {
      const row = document.createElement('div');
      row.className = 'stat-row';
      row.innerHTML = `
        <span class="stat-label name-${feRelation(r.id, r.team)}">${r.name} ${r.isWinner ? '👑' : ''}${r.isAI ? ' 🤖' : ''}</span>
        <span class="stat-value">伤害:${r.damageDealt} 击杀:${r.kills}</span>
      `;
      statsEl.appendChild(row);
    });
    
    // 显示奖励
    const gemsEl = $('victory-gems');
    if (isAIMode) {
      // AI模式: 胜利5宝石，失败2宝石
      if (myResult && myResult.gems > 0) {
        gemsEl.innerHTML = `💎 +${myResult.gems} 绿宝石`;
        gemsEl.style.color = '#55ff55';
        State.gems += myResult.gems;
        updatePlayerInfo();
        saveLocalPlayerData(); // v30.8
        if (isWin) {
          AudioSystem.play('victory');
        } else {
          AudioSystem.play('coin');
        }
      } else {
        gemsEl.innerHTML = 'AI模式无奖励';
        gemsEl.style.color = '#888';
        AudioSystem.play('defeat');
      }
    } else if (myResult && myResult.gems > 0) {
      // 真人模式: 不论输赢都有10绿宝石
      gemsEl.innerHTML = `💎 +${myResult.gems} 绿宝石`;
      gemsEl.style.color = '#55ff55';
      State.gems += myResult.gems;
      updatePlayerInfo();
      saveLocalPlayerData(); // v30.8
      if (isWin) {
        AudioSystem.play('victory');
      } else {
        AudioSystem.play('defeat');
        // 失败也播放小奖励音效（短暂延迟）
        setTimeout(() => AudioSystem.play('coin'), 600);
      }
    }
    
    showScreen('victory-screen');
    // v34.06 水墨破阵：获胜时叠加水墨特殊结算画面（随机江湖台词），覆盖普通结算但不影响奖励与统计
    if (_inkWin && isWin) {
      setTimeout(function () { try { showInkVictorySettlement(); } catch (e) {} }, 260);
    }
  }

  // ===== v32.48 PC 快捷键：1/2/3小技能 R大招 W移动 Q普攻 E蓄力 =====
  // v32.50 safeSfx / isSkillConfirmEnabled 已提到文件顶部定义（回调里必须随时可用）

  // v33.34 键盘长按状态机：Chara 双段技能数字键「点按=一段 / 长按=二段」，
  // 与手机端 attachSkillLongPress 的 600ms 阈值对齐。按 code 独立计时，避免多键串扰。
  var _skillKeyHold = Object.create(null);
  function isCharaDualSkill(id) { return id === 'chara_true_blade' || id === 'chara_spin_blade'; }
  function clearSkillKeyHold(code) {
    var h = _skillKeyHold[code];
    if (!h) return null;
    if (h.timer) clearTimeout(h.timer);
    delete _skillKeyHold[code];
    return h;
  }
  function clearAllSkillKeyHold() { Object.keys(_skillKeyHold).forEach(clearSkillKeyHold); }

  document.addEventListener('keydown', function (e) {
    if (e.repeat) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    // 输入框/聊天中不触发
    var tag = (e.target && e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || (e.target && e.target.isContentEditable)) return;
    if (window.Keybinds && Keybinds.isActive()) return; // 键位编辑模式
    if (!State._gameActive || !State.game || !State.game.board) return;

    // v32.50 闪避键最先处理、且不受"是否我的回合"限制——
    // 此前 S 被"currentPlayerId !== myId 就 return"拦住，导致回合外受击询问时快捷键完全无效
    if (e.code === 'KeyS') {
      e.preventDefault();
      safeSfx('click');
      // v33.34：MISS 窗口激活时 S 键走 Sans 闪避（此前只走普通闪避卡，导致 PC 端无法闪避）
      if (respondSansMiss()) return;
      triggerDodgeKey();
      return;
    }

    // v32.50 Esc = 取消技能目标选择（点目标即释放后，「取消」按钮的键盘等价入口）
    if (e.code === 'Escape') {
      if (State.actionMode === 'skill_target' || State.actionMode === 'skill_target_piece') {
        safeSfx('click');
        window.cancelSkill();
      }
      return;
    }

    // v33.34：MISS 窗口在对方回合出现，数字键 2（sans MISS 二技能）须绕开下面的回合拦截。
    // useSkill('sans_miss') 本身已带回合豁免（见 useSkill），这里提前放行避免被通用 return 挡掉。
    if (code === 'Digit2' && window.__sansMiss && window.__sansMiss.active) {
      var sansP = (State.game.players || []).find(function (p) { return p.id === State.game.myId; });
      var sansMissAb = sansP && sansP.characterAbilities && sansP.characterAbilities.find(function (a) { return a.id === 'sans_miss'; });
      if (sansMissAb) {
        e.preventDefault();
        safeSfx('click');
        if (respondSansMiss()) return;
      }
    }

    if (typeof cloneControlId !== 'undefined' && cloneControlId) return; // 分身操控模式不响应
    if (State.game.currentPlayerId !== State.game.myId) return;

    var myPlayer = State.game.players.find(function (p) { return p.id === State.game.myId; });
    if (!myPlayer || !myPlayer.alive) return;

    var code = e.code;
    // 移动/普攻/蓄力
    if (code === 'KeyW') { safeSfx('click'); setActionMode('move'); return; }
    if (code === 'KeyQ') { safeSfx('click'); setActionMode('attack'); return; }
    if (code === 'KeyE') { safeSfx('click'); doCharge(); return; }
    // 技能 1/2/3 与大招 R
    var abilities = myPlayer.characterAbilities || [];
    var ultimate = myPlayer.characterUltimate;

    // v32.95 阎魔刀：固定快捷键 1/2/3=斩/挑/刺，R/T/Y/U/I=虚无/五月/幻影/次元/次元极
    // 阎魔刀完全替换原技能组且无大招，R 键让位给虚无刀界，因此该分支必须早于通用 R 大招逻辑
    var isYamato = abilities.some(function (a) { return a.id === 'yamato_slash'; });
    if (isYamato) {
      var ymap = {
        Digit1: 'yamato_slash', Digit2: 'yamato_lift', Digit3: 'yamato_thrust',
        KeyR: 'void_blade', KeyT: 'samidare', KeyY: 'phantom_blade',
        KeyU: 'dimensional_slash', KeyI: 'dimensional_slash_max'
      };
      if (ymap[code]) {
        e.preventDefault();
        safeSfx('click');
        useSkill(ymap[code]);
      }
      return;
    }

    if (code === 'KeyR') {
      if (ultimate) { safeSfx('click'); useSkill(ultimate.id); }
      return;
    }
    var m = /^Digit([1-3])$/.exec(code);
    if (m) {
      var idx = +m[1] - 1;
      if (abilities[idx]) {
        var abId = abilities[idx].id;
        // v33.34 Chara 双段技能：点按=一段、长按=二段（键盘长按此前完全失效）
        if (isCharaDualSkill(abId)) {
          if (!_skillKeyHold[code]) {
            var hold = { skillId: abId, fired: false, timer: null };
            hold.timer = setTimeout(function () {
              hold.fired = true;
              delete _skillKeyHold[code];
              safeSfx('click');
              vibrateDevice(18); // v33.45 长按切二段给一小段震感
              useSkill(abId, 2); // 长按 → 二段
            }, 600);
            _skillKeyHold[code] = hold;
          }
          return;
        }
        safeSfx('click'); useSkill(abId);
      }
    }
  });

  // v33.34 keyup：短按释放一段；长按已触发则抑制。窗口失焦/页面隐藏时统一清理，避免悬挂计时器。
  document.addEventListener('keyup', function (e) {
    var code = e.code;
    if (!/^Digit[1-3]$/.test(code)) return;
    var hold = clearSkillKeyHold(code);
    if (hold && !hold.fired) { safeSfx('click'); useSkill(hold.skillId, 1); } // 短按 → 一段
  });
  window.addEventListener('blur', clearAllSkillKeyHold);
  document.addEventListener('visibilitychange', function () { if (document.hidden) clearAllSkillKeyHold(); });

  // v32：测试/诊断钩子（只读访问前端状态）
  window.__getState = function() { return State; };
  window.renderHand = renderHand; // v34.25 测试/调试入口
  window.__handleNetMessage = function (msg) { try { return handleMessage(msg); } catch (e) { return String(e); } }; // v33.45 皮肤/排位结算测试钩子
  // v32.50 测试钩子：点棋子/点地块/施放技能的内部入口（headless 验证真实交互链路）
  window.__onPieceClick = function (pid) { try { return onPieceClick(pid); } catch (e) { return String(e); } };
  window.__onCellClick = function (x, y) { try { return onCellClick(x, y); } catch (e) { return String(e); } };
  window.__useSkill = function (id) { try { return useSkill(id); } catch (e) { return String(e); } };
  window.__onGameOverForTest = function(data) { try { return onGameOver(data); } catch (e) { return String(e); } };
  // v32.57 测试钩子：读取当前对局快照（PVE 关卡战斗验证用，只读）
  window.__game = State;
  // v32.58 测试钩子：目标选择判定（纯数据，不依赖 DOM，便于自动化回归）
  window.__targetChk = {
    attack: checkAttackTarget,
    skill: checkSkillPieceTarget,
    summon: checkSummonTarget
  };
  window.__pveBattleInfo = function () {
    const g = State.game || {};
    const scr = document.getElementById('game-screen');
    return {
      mode: g.mode || null,
      roomId: g.roomId || 0,
      myId: g.myId || null,
      myHand: (g.myHand || []).length,
      turn: g.turn || 0,
      screenActive: !!(scr && scr.classList.contains('active')),
      players: (g.players || []).map(p => ({
        id: p.id, team: p.team, characterId: p.characterId, name: p.name,
        hp: p.hp, maxHp: p.maxHp, attack: p.attack, attackRange: p.attackRange,
        handCount: p.handCount, alive: p.alive, position: p.position
      }))
    };
  };

  window.returnToMenu = function() {
    AudioSystem.play('click');
    stopTurnTimer();
    State._gameActive = false;
    // v33.46：对局结束/中途退出时显式请求服务端关房，手机后台节流下也不残留上局房间与定时器
    try { send('close_room', { roomId: (State.game && State.game.roomId) || null }); } catch (e) {}
    // v33.39：返回大厅也统一清场，避免残留特效/相机态在下次进局时复现
    try { resetBattlePresentation(); } catch (e) {}
    removeBossHpBar();
    removeDomainOverlay();
    _breathZoneHash = '';
    _frostZoneHash = '';
    _enderBreathZoneHash = '';
    cloneControlId = null;
    State.cloneSkillMode = null;
    const zcBar = $('clone-control-bar');
    if (zcBar) zcBar.remove();
    State.visionRevealed = {}; // v34.21 离局清空火/电磁点亮的视野
    State.game = {
      board: null, players: [], myId: null, myHand: [],
      turn: 1, currentPlayerId: null,
      actionUsed: { move: false, attack: false, card: false, charge: false },
      log: []
    };
    State.actionMode = null;
    State.selectedCard = null;
    State.selectedCardUid = null;
    // v32.57：从 GOS 关卡中途退出 → 回到 GOS 星门，而不是主菜单
    if (State.selectedMode === 'pve') {
      State.selectedMode = null;
      State._pveBattleActive = false;
      try {
        if (window.PVE && typeof window.PVE.leaveBattle === 'function') { window.PVE.leaveBattle(); return; }
      } catch (e) {}
    }
    // v33.88 非 PVE 对局退出回 PVP 中心
    showScreen('playmode-select');
  };

  window.quickRestart = function() {
    AudioSystem.play('click');
    if (State.isAIGame && State.selectedMode && State.selectedCharacter) {
      if (!State.ws || State.ws.readyState !== WebSocket.OPEN) {
        showToast('网络未连接，请稍候重试...', 'error');
        return;
      }
      showGameLoading('正在召唤AI对手...');
      send('create_ai_game', {
        mode: State.selectedMode === 'end' ? 'boss' : State.selectedMode,
        bossType: State.selectedMode === 'end' ? 'dragon' : undefined,
        character: State.selectedCharacter,
        mapId: State.selectedMap || 'random',
        side: State.villageSide || 'attack',
        evolutionMode: State.selectedMode === 'evolution' ? (State.evolutionMode || '1v1') : undefined, // v32.19
        brawlMode: State.selectedMode === 'brawl' ? (State.brawlMode || '1v1') : undefined, // v33.79
        brawlMapId: State.selectedMode === 'brawl' && State.brawlMode === '5v5' ? (State.brawlMapId || 'brawl_ocean_temple') : undefined, // v34.32
        aiCharacters: (State.selectedMode === 'boss' || State.selectedMode === 'end') ? (State.bossAITeam || []) : undefined
      });
    } else {
      showScreen('mode-select');
    }
  };

  // ============ 商店 ============
  function renderShop(data) {
    // 使用服务端的gems数据（购买后服务端会扣减）
    if (typeof data.gems === 'number') {
      State.gems = data.gems;
    }
    updatePlayerInfo();
    
    const grid = $('shop-grid');
    grid.innerHTML = '';
    
    const rarityColors = {
      common: '#666', rare: '#3a6ac0', epic: '#8a3ac0', legendary: '#e8b830'
    };
    
    data.characters.forEach(char => {
      const item = document.createElement('div');
      item.className = 'shop-item' + (char.owned ? ' owned' : '');

      // v32.67 头像改用角色贴图（无贴图回退 emoji）
      const defs = (typeof window !== 'undefined' && window.CHARACTER_DEFINITIONS) || {};
      const cd = defs[char.id] || {};
      const avatarImg = cd.image || char.image || null;
      const icon = avatarImg
        ? `<div class="shop-avatar piece-img" style="background-image:url('${avatarImg}');background-size:cover;background-position:center 18%;background-repeat:no-repeat"></div>`
        : `<div class="shop-avatar">${getCharacterIcon(char.id)}</div>`;
      const canBuy = !char.owned && char.rarity !== 'legendary' && State.gems >= char.price;
      // v33.50：传说角色不可花绿宝石购买，但可在每日任务页用战令勋章兑换
      const medalItem = !char.owned && char.rarity === 'legendary' && window.DailyQuest && window.DailyQuest.SHOP
        ? window.DailyQuest.SHOP.find(function (it) { return it.kind === 'character' && it.id === char.id; })
        : null;
      // v33.97：传说角色额外支持点券直购（李蝶一号 60 点券）
      const pointPrice = !char.owned && char.rarity === 'legendary' && window.PointsSystem && window.PointsSystem.pvpCharPointPrice
        ? window.PointsSystem.pvpCharPointPrice(char.id) : null;

      let actionBtns = '';
      if (!char.owned && char.rarity !== 'legendary') {
        actionBtns = `<button class="buy-btn" ${canBuy ? '' : 'disabled'} onclick="buyCharacter('${char.id}')">购买</button>`;
      } else if (char.owned) {
        actionBtns = `<button class="buy-btn" onclick="openCharInfo('${char.id}')">详情 / 皮肤</button>`;
      } else {
        if (medalItem) actionBtns += `<button class="buy-btn medal-buy" onclick="DailyQuestUI.open('pvp')">🏅 ${medalItem.cost} 勋章兑换</button>`;
        if (pointPrice) actionBtns += `<button class="buy-btn" onclick="PointsUI.doBuyPvpChar('${char.id}')">💎 ${pointPrice} 点券</button>`;
        if (!medalItem && !pointPrice) actionBtns = '<div class="shop-unpurchasable">暂不可获取</div>';
      }

      item.innerHTML = `
        ${icon}
        <div class="shop-name">${char.name}</div>
        <div class="rarity-badge rarity-${char.rarity}">${rarityName(char.rarity)}</div>
        ${classBadgeHtml(cd.class)}
        ${char.hp ? `<div class="shop-stats">HP:${char.hp} ATK:${char.attack || char.atk} 距离:${char.attackRange || char.range}</div>` : ''}
        ${char.description ? `<div class="shop-desc">${char.description}</div>` : ''}
        <div class="shop-price ${char.rarity === 'legendary' ? 'unpurchasable' : ''}">
          ${char.owned ? '已拥有 ✅' : (char.rarity === 'legendary' ? '传说 · 特殊获取' : `💎 ${char.price}`)}
        </div>
        ${actionBtns}
      `;

      grid.appendChild(item);
    });
  }
  window.renderShop = renderShop;

  // ============ v32.67 角色详情弹窗：角色信息 + 该角色全部皮肤（购买/装配） ============
  window.openCharInfo = function(charId) {
    AudioSystem.play('click');
    // 拉最新皮肤数据后打开弹窗
    State._charInfoPending = charId;
    send('get_skin_shop', {});
    // shop_data 请求顺带刷新角色数据（皮肤回包单独处理）
  };

  function renderCharInfoModal(charId, skins) {
    const defs = (typeof window !== 'undefined' && window.CHARACTER_DEFINITIONS) || {};
    const cd = defs[charId];
    if (!cd) return;
    const isOwned = (State.ownedCharacters || []).includes(charId);
    const equippedSkinId = (State.equippedSkins || {})[charId] || null;
    // v33.34：通用击杀特效皮肤（无 charId）在所有角色详情页都显示
    const charSkins = (skins || []).filter(s => s.charId === charId || !s.charId);

    let html = `
      <div class="charinfo-hero">
        ${cd.image ? `<div class="charinfo-img piece-img" style="background-image:url('${cd.image}');background-size:cover;background-position:center 18%;background-repeat:no-repeat"></div>` : `<div class="charinfo-img">${cd.icon}</div>`}
        <div class="charinfo-head">
          <div class="charinfo-name">${cd.name} <span class="rarity-badge rarity-${cd.rarity}">${rarityName(cd.rarity)}</span>${classBadgeHtml(cd.class, 'charinfo-class-tag')}</div>
          <div class="charinfo-stats">HP:${cd.maxHp || cd.hp} 攻:${cd.attack} 甲:${cd.armor} 距离:${cd.attackRange}</div>
          <div class="charinfo-desc">${cd.description || ''}</div>
          ${isOwned ? '' : '<div class="charinfo-lock">🔒 未拥有——在角色商店购买后可装配皮肤</div>'}
        </div>
      </div>`;

    // 技能速览
    html += '<div class="charinfo-sec">⚔️ 技能</div>';
    (cd.abilities || []).forEach(a => {
      html += `<div class="charinfo-skill">${a.icon || '🔹'} <b>${a.name}</b>（CD${a.cd}）：${a.description}</div>`;
    });
    if (cd.ultimate) html += `<div class="charinfo-skill ult">${cd.ultimate.icon || '🌟'} <b>大招·${cd.ultimate.name}</b>（CD${cd.ultimate.cd}）：${cd.ultimate.description}</div>`;

    // 皮肤栏
    html += '<div class="charinfo-sec">🎨 皮肤</div><div class="charinfo-skins">';
    if (!charSkins.length) {
      html += '<div class="charinfo-noskin">该角色暂无皮肤</div>';
    }
    charSkins.forEach(skin => {
      const equipped = equippedSkinId === skin.id || (!skin.charId && State.equippedSkin === skin.id);
      let btn;
      if (equipped) btn = `<button class="skin-buy-btn" onclick="unequipSkin('${skin.id}');openCharInfo('${charId}')">卸下</button>`;
      else if (skin.owned) btn = `<button class="skin-buy-btn" onclick="equipSkin('${skin.id}');openCharInfo('${charId}')">装配</button>`;
      else if (skin.charUnlocked === false) btn = `<button class="skin-buy-btn" disabled>🔒 需先拥有角色</button>`;
      else btn = `<button class="skin-buy-btn" onclick="buySkin('${skin.id}');openCharInfo('${charId}')">💎${skin.price} 购买</button>`;
      html += `<div class="charinfo-skin-item ${skin.owned ? 'owned' : ''}">
        ${skin.image ? `<div class="skin-preview-img piece-img" style="background-image:url('${skin.image}');background-size:cover;background-position:center 18%;background-repeat:no-repeat"></div>` : `<div class="skin-preview-icon">${skin.icon}</div>`}
        <div class="charinfo-skin-meta"><div class="charinfo-skin-name">${skin.name} <span class="rarity-badge rarity-${skin.rarity}">${rarityName(skin.rarity)}</span></div>
        ${skin.fx ? `<div class="skin-fx-tag">✨ ${skin.fx}</div>` : ''}</div>
        ${btn}
      </div>`;
    });
    html += '</div>';

    showCharInfoModal(html);
  }
  window.renderCharInfoModal = renderCharInfoModal;

  function showCharInfoModal(html) {
    let overlay = document.getElementById('charinfo-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'charinfo-overlay';
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `<div class="modal-box charinfo-box"><button class="modal-close" onclick="document.getElementById('charinfo-overlay').remove()">✕</button><div id="charinfo-body"></div></div>`;
      document.body.appendChild(overlay);
      overlay.addEventListener('click', function(e) { if (e.target === overlay) overlay.remove(); });
    }
    document.getElementById('charinfo-body').innerHTML = html;
  }

  function getCharacterIcon(id) {
    const icons = {
      'steve': '⚔️', 'alex': '🏹', 'villager': '🧑‍🌾', 'snow_golem': '⛄',
      'iron_golem': '🤖', 'skeleton': '💀', 'witch': '🧙', 'blaze': '🔥',
      'enderman': '👤', 'creeper': '🟩', 'piglin': '🐷', 'guardian': '🐡',
      'golem_golden': '🗿', 'ender_dragon': '🐉', 'wither': '☠️',
      'evoker': '🔮', 'piglin_priest': '🐗', 'blood_abyss': '🩸', 'a_camp': '🗡️',
      'mr_colder': '🛡️', 'villager_king': '👑'
    };
    return icons[id] || '🎮';
  }

  window.buyCharacter = function(id) {
    AudioSystem.play('click');
    send('buy_character', { characterId: id });
  };

  // ============ 皮肤商店（v32.67 按角色分组：拥有角色→可购皮肤→装配上场） ============
  function renderSkinShop(data) {
    if (typeof data.gems === 'number') {
      State.gems = data.gems;
    }
    // v33.45：商店数据是最新的权威存档，顺带修正本地拥有/装备表，避免切换后重复购买
    if (Array.isArray(data.ownedSkins)) State.ownedSkins = data.ownedSkins.slice();
    if (data.equippedSkins && typeof data.equippedSkins === 'object') State.equippedSkins = data.equippedSkins;
    if (typeof data.equippedSkin !== 'undefined') {
      State.equippedSkin = data.equippedSkin;
      State.equippedSkinIcon = data.equippedSkin ? getSkinIcon(data.equippedSkin) : '🧙';
    }
    updatePlayerInfo();
    // v33.88 PVP / PVE 皮肤商店共用数据，但写入各自独立 DOM，避免入口互相串屏
    const skinMode = State.skinShopMode === 'pve' ? 'pve' : 'pvp';
    const gemEl = $(skinMode === 'pve' ? 'pve-skin-shop-gems-count' : 'skin-shop-gems-count');
    const grid = $(skinMode === 'pve' ? 'pve-skin-shop-grid' : 'skin-shop-grid');
    if (gemEl) gemEl.textContent = State.gems;
    if (!grid) return;
    grid.innerHTML = '';

    // 按角色分组（charId=null 的通用皮肤归到「通用」组，排最后）
    const groups = [];
    const groupMap = {};
    data.skins.forEach(skin => {
      const key = skin.charId || '__generic__';
      if (!groupMap[key]) {
        groupMap[key] = { charId: skin.charId, skins: [] };
        groups.push(groupMap[key]);
      }
      groupMap[key].skins.push(skin);
    });
    // 有角色名的组排前面，通用垫底
    groups.sort((a, b) => (a.charId ? 0 : 1) - (b.charId ? 0 : 1));

    groups.forEach(group => {
      const defs = (typeof window !== 'undefined' && window.CHARACTER_DEFINITIONS) || {};
      const cd = group.charId ? defs[group.charId] : null;

      // 角色分组头：贴图头像 + 角色名
      const head = document.createElement('div');
      head.className = 'skin-group-head';
      const headAvatar = cd && cd.image
        ? `<div class="skin-group-avatar piece-img" style="background-image:url('${cd.image}');background-size:cover;background-position:center 18%;background-repeat:no-repeat"></div>`
        : `<div class="skin-group-avatar">${(cd && cd.icon) || '🎨'}</div>`;
      head.innerHTML = `${headAvatar}<div class="skin-group-info"><div class="skin-group-name">${cd ? cd.name : '通用皮肤'}</div><div class="skin-group-sub">${cd ? (cd.class || '') + ' · 皮肤上场即用该角色贴图' : '不绑定角色'}</div></div>`;
      grid.appendChild(head);

      group.skins.forEach(skin => {
        const item = document.createElement('div');
        item.className = 'skin-shop-item';
        if (skin.owned) item.classList.add('owned');
        if (skin.equipped) item.classList.add('selected');

        const canBuy = !skin.owned && State.gems >= skin.price && skin.charUnlocked !== false;

        let actionHtml = '';
        if (skin.equipped) {
          actionHtml = `<button class="skin-buy-btn" onclick="unequipSkin('${skin.id}')">卸下</button>`;
        } else if (skin.owned) {
          actionHtml = `<button class="skin-buy-btn" onclick="equipSkin('${skin.id}')">装配</button>`;
        } else if (skin.charUnlocked === false) {
          actionHtml = `<button class="skin-buy-btn" disabled>🔒 需解锁角色</button>`;
        } else {
          actionHtml = `<button class="skin-buy-btn" ${canBuy ? '' : 'disabled'} onclick="buySkin('${skin.id}')">购买</button>`;
        }

        const previewHtml = skin.image
          ? `<div class="skin-preview-img piece-img" style="background-image:url('${skin.image}');background-size:cover;background-position:center 18%;background-repeat:no-repeat"></div>`
          : `<div class="skin-preview-icon">${skin.icon}</div>`;
        const fxHtml = skin.fx ? `<div class="skin-fx-tag">✨ ${skin.fx}</div>` : '';

        item.innerHTML = `
          ${previewHtml}
          <div class="skin-name">${skin.name}</div>
          <div class="rarity-badge rarity-${skin.rarity}">${rarityName(skin.rarity)}</div>
          ${fxHtml}
          <div class="skin-price">
            ${skin.owned ? '已拥有 ✅' : skin.charUnlocked === false ? '🔒 先解锁对应角色' : `💎 ${skin.price}`}
          </div>
          ${actionHtml}
        `;

        grid.appendChild(item);
      });
    });

    // v34.12 更新预览：装备皮肤后显示皮肤贴图（而非 emoji 图标），卸下后恢复默认
    const equipped = data.skins.find(s => s.equipped);
    const previewEl = $(skinMode === 'pve' ? 'pve-piece-preview' : 'piece-preview');
    const nameEl = $(skinMode === 'pve' ? 'pve-skin-name-display' : 'skin-name-display');
    if (equipped) {
      if (previewEl) {
        if (equipped.image) {
          previewEl.classList.add('piece-img');
          previewEl.style.backgroundImage = "url('" + equipped.image + "')";
          previewEl.style.backgroundSize = 'cover';
          previewEl.style.backgroundPosition = 'center 18%';
          previewEl.style.backgroundRepeat = 'no-repeat';
          previewEl.textContent = '';
          previewEl.title = equipped.name;
        } else {
          previewEl.classList.remove('piece-img');
          previewEl.style.backgroundImage = '';
          previewEl.textContent = equipped.icon || '🧙';
          previewEl.title = '';
        }
      }
      if (nameEl) nameEl.textContent = equipped.name;
    } else {
      if (previewEl) {
        previewEl.classList.remove('piece-img');
        previewEl.style.backgroundImage = '';
        previewEl.textContent = '🧙';
        previewEl.title = '';
      }
      if (nameEl) nameEl.textContent = '默认皮肤';
    }
    // v34.06 水墨破阵：皮肤商店背景动画——列表含该皮肤时循环播放水墨动态背景
    try {
      const inkSkin = data.skins.find(s => s.id === INK_SKIN_ID);
      const screenEl = $(skinMode === 'pve' ? 'pve-skin-shop-screen' : 'skin-shop-screen');
      if (inkSkin && screenEl && !screenEl.querySelector('.ink-shop-bg')) {
        var bg = document.createElement('video');
        bg.className = 'ink-shop-bg';
        bg.src = INK_VIDEO.shopBg;
        bg.muted = true; bg.loop = true; bg.autoplay = true;
        bg.playsInline = true; bg.setAttribute('playsinline', ''); bg.preload = 'auto';
        screenEl.insertBefore(bg, screenEl.firstChild);
        var p = bg.play(); if (p && p.catch) p.catch(function () {});
      }
    } catch (e) {}
  }
  window.renderSkinShop = renderSkinShop;

  window.buySkin = function(id) {
    AudioSystem.play('click');
    send('buy_skin', { skinId: id });
  };

  window.equipSkin = function(id) {
    AudioSystem.play('click');
    send('equip_skin', { skinId: id });
  };

  // v33.45 取消穿戴：保留拥有权，只清除装备槽
  window.unequipSkin = function(id) {
    AudioSystem.play('click');
    send('equip_skin', { skinId: id, unequip: true });
  };

  // ============ 加载画面管理 ============
  const LoadingScreen = {
    _timer: null,
    _rafId: null,        // v33.31：保存 rAF 句柄，stop 时取消，避免重连泄漏
    _tickGen: 0,         // v33.31：代际令牌，阻止旧链在 stop 后继续注册
    _lastWidth: null,    // v33.31：DOM 写入去重
    _lastNum: null,
    _running: false,
    _progress: 0,
    _targetProgress: 0,
    _statusMessages: [
      '正在启动游戏...',
      '加载游戏资源...',
      '初始化游戏世界...',
      '生成地形方块...',
      '召唤史蒂夫...',
      '装备下界合金剑...',
      '投掷末影珍珠...',
      '准备就绪！'
    ],

    show() {
      const el = document.getElementById('loading-screen');
      if (el) {
        el.classList.remove('hidden');
        this.reset();
        this.start();
      }
    },

    hide() {
      const el = document.getElementById('loading-screen');
      // 先冲到100%
      this._targetProgress = 100;
      // _tick 循环会自动追赶 100%，延迟隐藏
      setTimeout(() => {
        // 强制进度到100%
        this._progress = 100;
        const fill = document.getElementById('loading-xp-fill');
        if (fill) fill.style.width = '100%';
        const num = document.getElementById('loading-xp-number');
        if (num) num.textContent = '30';

        setTimeout(() => {
          if (el) el.classList.add('hidden');
          // v33.88 加载完成后停在顶层模式选择，由玩家直接选择 PVP 或 PVE
          this.stop(); // v33.31：无论节点是否存在都兜底停止，避免定时器/rAF 残留
        }, 200);
      }, 400);
    },

    reset() {
      this._progress = 0;
      this._targetProgress = 15 + Math.random() * 15;
      const fill = document.getElementById('loading-xp-fill');
      if (fill) fill.style.width = '0%';
      const num = document.getElementById('loading-xp-number');
      if (num) num.textContent = '0';
      const status = document.getElementById('loading-status-text');
      if (status) status.textContent = this._statusMessages[0];
    },

    // v33.31 重连泄漏修复：start 前先 stop，避免每次重连遗留旧 interval 与 rAF 链。
    start() {
      this.stop();
      const gen = ++this._tickGen;
      this._running = true;
      // 每次 start 新建闭包并捕获本次 gen：旧链即使侥幸执行也会因令牌不符而停，
      // 配合 stop() 里的 cancelAnimationFrame 构成双重保险。
      this._boundTick = () => this._tick(gen);
      this._boundTick();
      // 每1-3秒推进一次进度
      this._timer = setInterval(() => {
        if (this._progress < 90) {
          this._targetProgress = Math.min(this._progress + (8 + Math.random() * 22), 90);
        }
        // 更新状态文字
        const msgIndex = Math.min(
          Math.floor((this._progress / 100) * this._statusMessages.length),
          this._statusMessages.length - 1
        );
        const status = document.getElementById('loading-status-text');
        if (status) status.textContent = this._statusMessages[msgIndex];
      }, 1000 + Math.random() * 2000);
    },

    stop() {
      this._running = false;
      this._tickGen++; // 让任何在途旧链的令牌失效
      if (this._timer) {
        clearInterval(this._timer);
        this._timer = null;
      }
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    },

    _tick(gen) {
      if (!this._running || gen !== this._tickGen) return;  // 旧链令牌失效，直接停
      // 平滑追赶目标进度
      if (this._progress < this._targetProgress) {
        this._progress += (this._targetProgress - this._progress) * 0.08;
        if (this._targetProgress - this._progress < 0.3) {
          this._progress = this._targetProgress;
        }
      }
      // v33.31 DOM 写入去重：值没变就不写（进度条按整数百分比刷新足够）
      const widthStr = Math.round(this._progress * 10) / 10 + '%';
      if (widthStr !== this._lastWidth) {
        const fill = document.getElementById('loading-xp-fill');
        if (fill) fill.style.width = widthStr;
        this._lastWidth = widthStr;
      }
      const xpNum = Math.min(Math.floor((this._progress / 100) * 30), 30);
      if (xpNum !== this._lastNum) {
        const num = document.getElementById('loading-xp-number');
        if (num) num.textContent = xpNum;
        this._lastNum = xpNum;
      }

      if (this._running && gen === this._tickGen &&
          (this._progress < 100 || !document.getElementById('loading-screen')?.classList.contains('hidden'))) {
        this._rafId = requestAnimationFrame(this._boundTick);
      }
    },

    // 强制跳转完成（连接已建立）
    complete() {
      this._targetProgress = 100;
      setTimeout(() => this.hide(), 200);
    }
  };

  // ============ v32.98 每日任务 UI ============
  // 数据层在 js/daily.js（window.DailyQuest）；PVE 奖励由 PVE.applyDailyReward 落地，
  // PVP 任务条/勋章由 DailyQuest.claim 累加，角色/皮肤经服务端 daily_redeem 发放。
  window.DailyQuestUI = (function () {
    var tab = 'pve';
    var MAT_NAME = { iron1: '1阶铁锭', iron2: '2阶铁锭', gold: '金锭', diamond: '钻石', tpl1: '锻造模板', tpl2: '下界合金模板' };
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function rewardText(r) {
      if (!r) return '';
      var parts = [];
      if (r.emeralds) parts.push('💚' + r.emeralds);
      if (r.exp) parts.push('✨经验' + r.exp);
      if (r.bar) parts.push('📊任务条' + r.bar);
      if (r.mats) Object.keys(r.mats).forEach(function (m) { if (r.mats[m]) parts.push((MAT_NAME[m] || m) + '×' + r.mats[m]); });
      return parts.join('　');
    }
    function renderWallet() {
      var el = $('daily-wallet');
      if (!el) return;
      try { window.DailyQuest.ensureToday(); } catch (e) {}
      var sum = window.DailyQuest.getSummary();
      el.innerHTML = '<span class="dw-item">📊 任务条 <b>' + sum.barProgress + '</b>/100</span>' +
        '<span class="dw-item dw-medal">🏅 战令勋章 <b>' + sum.medals + '</b></span>';
    }
    function renderList() {
      var el = $('daily-body');
      if (!el) return;
      // v1.0.3 新年活动页签：由 NewYearEventUI 独立渲染
      if (tab === 'ny' && window.NewYearEventUI) {
        el.innerHTML = window.NewYearEventUI.renderBody();
        return;
      }
      var quests = window.DailyQuest.getView(tab);
      var html = '<div class="daily-quests">';
      quests.forEach(function (q) {
        var pct = Math.min(100, Math.round(q.progress / q.target * 100));
        var btn = q.claimed
          ? '<button class="daily-claim done" disabled>已领取</button>'
          : (q.ready
            ? '<button class="daily-claim ready" onclick="DailyQuestUI.claim(\'' + q.id + '\')">领取</button>'
            : '<button class="daily-claim" disabled>' + q.progress + '/' + q.target + '</button>');
        html += '<div class="daily-quest' + (q.ready ? ' ready' : '') + (q.claimed ? ' claimed' : '') + '">' +
          '<div class="dq-icon">' + q.icon + '</div>' +
          '<div class="dq-main">' +
          '<div class="dq-line1"><span class="dq-name">' + esc(q.name) + '</span><span class="dq-desc">' + esc(q.desc) + '</span></div>' +
          '<div class="dq-bar"><i style="width:' + pct + '%"></i></div>' +
          '<div class="dq-reward">🎁 ' + esc(rewardText(q.reward)) + '</div>' +
          '</div>' + btn + '</div>';
      });
      html += '</div>';
      if (tab === 'pvp') html += renderShop();
      el.innerHTML = html;
    }
    function renderShop() {
      var sum = window.DailyQuest.getSummary();
      var html = '<div class="daily-shop-title">🏅 战令兑换商店 <span>（可用勋章 ' + sum.medals + '）</span></div><div class="daily-shop">';
      window.DailyQuest.SHOP.forEach(function (it) {
        var key = window.DailyQuest.redeemKey(it.kind, it.id);
        var owned = (sum.redeemed || []).indexOf(key) >= 0;
        var afford = sum.medals >= it.cost;
        html += '<div class="shop-item' + (owned ? ' owned' : '') + '">' +
          '<div class="si-icon">' + it.icon + '</div>' +
          '<div class="si-name">' + esc(it.name) + '</div>' +
          '<div class="si-kind">' + (it.legendary ? '传说·' : '') + (it.kind === 'skin' ? '皮肤' : '角色') + '</div>' +
          (owned
            ? '<button class="si-btn" disabled>已兑换</button>'
            : '<button class="si-btn' + (afford ? ' can' : '') + '"' + (afford ? ' onclick="DailyQuestUI.redeem(\'' + it.kind + '\',\'' + it.id + '\')"' : ' disabled') + '>🏅' + it.cost + '</button>') +
          '</div>';
      });
      html += '</div>';
      return html;
    }
    function refresh() { renderWallet(); renderList(); }
    return {
      open: function (which) {
        if (which === 'pve' || which === 'pvp' || which === 'ny') tab = which;
        var m = $('daily-modal');
        if (!m) return;
        m.style.display = 'flex';
        this.switchTab(tab);
      },
      close: function () { var m = $('daily-modal'); if (m) m.style.display = 'none'; },
      switchTab: function (t) {
        tab = t;
        var p = $('daily-tab-pve'), v = $('daily-tab-pvp'), ny = $('daily-tab-ny');
        if (p) p.className = 'daily-tab' + (t === 'pve' ? ' sel' : '');
        if (v) v.className = 'daily-tab' + (t === 'pvp' ? ' sel' : '');
        // v1.0.3 新年活动页签
        if (ny) ny.className = 'daily-tab' + (t === 'ny' ? ' sel' : '');
        refresh();
      },
      refresh: refresh,
      claim: function (id) {
        var r = window.DailyQuest.claim(id);
        if (!r.ok) { showToast(r.reason || '领取失败', 'error'); return; }
        if (r.mode === 'pve' && window.PVE && window.PVE.applyDailyReward) {
          window.PVE.applyDailyReward(r.reward);
          showToast('✅ 已领取：' + rewardText(r.reward), 'success');
        } else {
          var extra = r.medalsGained > 0 ? '　🏅勋章+' + r.medalsGained : '';
          showToast('✅ 任务条 +' + r.barGained + extra, 'success');
        }
        AudioSystem.play('coin');
        refresh();
      },
      redeem: function (kind, id) {
        var r = window.DailyQuest.redeem(kind, id);
        if (!r.ok) { showToast(r.reason || '兑换失败', 'error'); return; }
        // 勋章已在本地扣除并登记；通知服务端发放角色/皮肤
        try { window.send('daily_redeem', { kind: kind, id: id }); } catch (e) {}
        refresh();
      }
    };
  })();

  function init() {
    // v33.00 初始化程序化粒子引擎（单一 Canvas）
    try {
      if (window.FX) {
        window.FX.init(); window.FX.resize();
        // v34.08 启动时同步极简特效偏好到引擎
        if (window.FX.setMinimal) window.FX.setMinimal(isMinimalFxEnabled());
      }
    } catch (e) {}
    window.addEventListener('resize', function () { try { if (window.FX) window.FX.resize(); } catch (e) {} });
    connectWS();

    // 首次点击初始化音频 + 恢复音乐偏好并开播菜单曲（绕过浏览器自动播放限制）
    document.addEventListener('click', () => {
      AudioSystem.init();
      AudioSystem.resume();
      initMusicPref();
      bgmForScreen('main-menu');
    }, { once: true });

    // v33.10 进局前预热：菜单空闲 1.2 秒后分片加载，避免点「出战」才卡
    setTimeout(function () {
      try { if (window.BattlePreload) window.BattlePreload.warm('idle'); } catch (e) {}
    }, 1200);
  }

  // 启动
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

/* ==================== v33.51 游戏内自动更新 ====================
 * 更新源：GitHub Releases（54188LiDie/mc-card-battle）
 * 平台：APK 用 UpdateBridge 下载安装；PC 用 DesktopUpdate IPC；网页跳发布页。
 * 启动时自动检查（每天一次），也可点主菜单版本号手动检查。
 */
(function () {
  var UPDATE_REPO = '54188LiDie/mc-card-battle';
  var RELEASE_API = 'https://api.github.com/repos/' + UPDATE_REPO + '/releases/latest';
  var RELEASE_PAGE = 'https://github.com/' + UPDATE_REPO + '/releases/latest';
  var CHECK_KEY = 'mc_update_last_check';
  // v1.0.1 修复：更新检查也走镜像回退（gh-proxy 实测可用，ghfast 波动时自动跳过），最后兜底 GitHub 直连
  var RELEASE_API_URLS = ['https://gh-proxy.com/', 'https://ghfast.top/', null].map(function (m) {
    return (m || '') + RELEASE_API;
  });
  // v33.55+ 下载加速：国内镜像优先，失败自动回退，最后兜底 GitHub 直连
  var DL_MIRRORS = ['https://gh-proxy.com/', 'https://ghfast.top/', null];
  var state = { latest: null, asset: null, version: '', platform: '', urls: [], urlIndex: 0 };
  // v34.33 增量热更新：资源清单与补丁文件都放在仓库里，经国内镜像优先、直连兜底读取
  var HOT_RAW = 'https://raw.githubusercontent.com/' + UPDATE_REPO + '/main/';
  var HOT_MANIFEST_URLS = DL_MIRRORS.map(function (m) { return (m || '') + HOT_RAW + 'hotupdate/manifest.json'; });
  var HOT_FILE_BASES = DL_MIRRORS.map(function (m) { return (m || '') + HOT_RAW + 'mobile-app/www/'; });
  // v1.0 双安装包：player=启动有更新即强制更新（不可跳过）；author=不启动强制更新；网页/PC 维持原逻辑
  var BUILD_MODE = (window.UpdateBridge && typeof window.UpdateBridge.getBuildMode === 'function')
    ? String(window.UpdateBridge.getBuildMode() || 'player')
    : String(window.__BUILD_MODE__ || 'web');
  var FORCE_UPDATE = BUILD_MODE === 'player';
  window.__BUILD_MODE__ = BUILD_MODE;
  window.__FORCE_UPDATE__ = FORCE_UPDATE;
  function isAuthorEdition() { return BUILD_MODE === 'author'; }

  function hotSupported() {
    var p = detectPlatform();
    if (p === 'apk') return !!(window.UpdateBridge && typeof window.UpdateBridge.compare === 'function');
    if (p === 'pc') return !!(window.DesktopUpdate && typeof window.DesktopUpdate.hotCompare === 'function');
    return false;
  }
  function fmtSize(bytes) {
    var b = Number(bytes) || 0;
    if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
    return Math.max(1, Math.round(b / 1024)) + ' KB';
  }
  function setDiff(text) {
    var el = document.getElementById('update-diff');
    if (el) { el.textContent = text || ''; el.style.display = text ? 'block' : 'none'; }
  }
  // 原生操作统一封装成 Promise；APK 走 JavascriptInterface 回调，PC 走 IPC。任何失败都 resolve(null)，由调用方回退整包更新
  function hotNative(op, arg) {
    return new Promise(function (resolve) {
      var p = detectPlatform();
      var timer = null;
      var done = function (v) { if (timer) clearTimeout(timer); resolve(v); };
      try {
        if (op === 'rev' || op === 'applied') {
          if (p === 'apk') {
            done(op === 'rev' ? (parseInt(window.UpdateBridge.getNativeRev(), 10) || 0) : (window.UpdateBridge.getAppliedVersion() || ''));
          } else {
            window.DesktopUpdate[op === 'rev' ? 'hotNativeRev' : 'hotAppliedVersion']().then(function (r) {
              done(op === 'rev' ? (parseInt(r, 10) || 0) : String(r || ''));
            }, function () { done(op === 'rev' ? 0 : ''); });
          }
          return;
        }
        timer = setTimeout(function () {
          window.__hotFetch = null; window.__hotCompare = null; window.__hotDone = null;
          done(null);
        }, 90000);
        if (p === 'apk') {
          if (op === 'fetch') {
            window.__hotFetch = function (t) { done(t); };
            window.UpdateBridge.fetchText(JSON.stringify(arg));
          } else if (op === 'compare') {
            window.__hotCompare = function (r) { done(r); };
            window.UpdateBridge.compare(JSON.stringify(arg));
          } else if (op === 'download') {
            window.__hotDone = function (ok, msg) { done({ ok: !!ok, msg: msg || '' }); };
            window.UpdateBridge.download(JSON.stringify(arg.need), JSON.stringify(arg.bases), JSON.stringify(arg.meta));
          } else if (op === 'reload') {
            window.UpdateBridge.reloadApp();
          }
        } else if (op === 'fetch') {
          window.DesktopUpdate.hotFetchText(arg).then(function (t) { done(t); }, function () { done(null); });
        } else if (op === 'compare') {
          window.DesktopUpdate.hotCompare(arg).then(function (r) { done(r); }, function () { done(null); });
        } else if (op === 'download') {
          window.DesktopUpdate.hotDownload(arg.need, arg.bases, arg.meta).then(function () { done({ ok: true }); }, function (e) { done({ ok: false, msg: String((e && e.message) || e) }); });
        } else if (op === 'reload') {
          window.DesktopUpdate.hotReload();
        }
      } catch (e) { done(null); }
    });
  }
  window.__hotProgress = function (done, total, pct) {
    setProgress(Math.max(0, Math.min(100, pct | 0)));
    if (hotTimer) { clearTimeout(hotTimer); hotTimer = setTimeout(hotStalled, 45000); }
  };
  var hotTimer = null;
  function hotStalled() {
    if (!state.hot || !state.hotBusy) return;
    hotFailed('下载长时间无进度');
  }
  function hotFailed(reason) {
    if (hotTimer) { clearTimeout(hotTimer); hotTimer = null; }
    if (!state.hot) return;
    window.__hotDone = null;
    var h = state.hot;
    state.hot = null;
    setProgress(null);
    setDiff('');
    presentFullUpdate(h.latest, h.ver, h.rel, '增量更新失败（' + reason + '），已切换为完整安装包');
  }
  function hotReload() {
    setInfo('正在重新加载…');
    try { hotNative('reload'); } catch (e) {}
    setTimeout(function () { try { location.reload(); } catch (e) {} }, 1500);
  }
  // 资源对比：拉取清单 → 原生层逐项比对 sha1 → 只把新增/变更文件交给用户确认下载
  function tryHotUpdate(latest, ver, rel) {
    hotNative('fetch', HOT_MANIFEST_URLS).then(function (text) {
      var man = null;
      try { man = JSON.parse(text); } catch (e) {}
      if (!man || !man.files || typeof man.files !== 'object') return presentFullUpdate(latest, ver, rel, '清单不可用');
      // 清单版本必须与发布的 Release 一致（仓库领先或落后于发布版时都按整包处理）
      // 按数值比较（34.33 与 34.33.0 视为同一版本）
      if (verNum(man.version) !== verNum(latest)) return presentFullUpdate(latest, ver, rel, '清单版本与发布版不一致');
      hotNative('rev').then(function (rev) {
        if ((parseInt(man.native, 10) || 0) > (rev || 0)) return presentFullUpdate(latest, ver, rel, '本次更新涉及安装包本体');
        var files = Object.keys(man.files).map(function (k) { return [k, man.files[k][0], man.files[k][1]]; });
        hotNative('compare', files).then(function (r) {
          if (!r || !r.need) return presentFullUpdate(latest, ver, rel, '资源对比失败');
          var need = r.need.map(function (f) { return Array.isArray(f) ? { rel: f[0], hash: f[1], size: f[2] } : f; });
          var total = 0;
          need.forEach(function (f) { total += Number(f.size) || 0; });
          state.hot = { latest: latest, ver: ver, rel: rel, need: need, skip: r.skip || 0, total: total, deleted: man.deleted || [], native: parseInt(man.native, 10) || 0 };
          state.asset = null;
          state.hotBusy = false;
          setProgress(null);
          setInfo('新版本 v' + latest + ' 已发布（当前 v' + ver + '）');
          setNotes((rel.body || '').slice(0, 400) || '修复若干问题，提升稳定性。');
          setDiff('资源对比完成：需下载 ' + need.length + ' 个新增/变更文件（约 ' + fmtSize(total) + '），' + (r.skip || 0) + ' 个未变化的文件已跳过');
          var btn = document.getElementById('update-download-btn');
          if (btn) {
            var span = btn.querySelector('.btn-text');
            if (span) span.textContent = need.length ? '增量更新（' + fmtSize(total) + '）' : '完成更新';
            btn.onclick = null;
          }
          showUpdateOverlay(true);
          // 发现更新即自动开始下载（无需再点按钮）
          startHotDownload();
        });
      });
    });
  }
  function startHotDownload() {
    var h = state.hot;
    if (!h) return;
    state.hotBusy = true;
    setProgress(0);
    setInfo('正在下载 ' + h.need.length + ' 个新增/变更文件…');
    if (hotTimer) clearTimeout(hotTimer);
    hotTimer = setTimeout(hotStalled, 45000);
    hotNative('download', { need: h.need, bases: HOT_FILE_BASES, meta: { version: h.latest, native: h.native, deleted: h.deleted } }).then(function (r) {
      if (hotTimer) { clearTimeout(hotTimer); hotTimer = null; }
      state.hotBusy = false;
      if (!r || !r.ok) return hotFailed((r && r.msg) || '下载失败');
      state.hot = null;
      setProgress(100);
      setInfo('更新完成，重启游戏后生效');
      var btn = document.getElementById('update-download-btn');
      if (btn) {
        var span = btn.querySelector('.btn-text');
        if (span) span.textContent = '立即重启';
        btn.onclick = hotReload;
      }
    });
  }

  // 把 GitHub Release 资产地址转成镜像候选列表（ghfast.top 实测 126~290KB/s，原生直连仅 8~23KB/s）
  // 注意：这类镜像要求把【完整原始 URL】作为路径，格式 ghfast.top/https://github.com/...，不能只拼 owner/repo
  function buildDownloadUrls(original) {
    var list = [];
    for (var i = 0; i < DL_MIRRORS.length; i++) {
      list.push(DL_MIRRORS[i] ? DL_MIRRORS[i] + original : original);
    }
    return list;
  }

  function detectPlatform() {
    if (window.UpdateBridge && typeof window.UpdateBridge.getAppVersion === 'function') return 'apk';
    if (window.DesktopUpdate && typeof window.DesktopUpdate.getVersion === 'function') return 'pc';
    return 'web';
  }

  function verNum(v) {
    var m = String(v || '').replace(/^v/i, '').match(/(\d+(?:\.\d+)*)/);
    if (!m) return 0;
    var parts = m[1].split('.').map(function (x) { return parseInt(x, 10) || 0; });
    return parts[0] * 10000 + (parts[1] || 0) * 100 + (parts[2] || 0);
  }

  function currentVersion(cb) {
    var p = detectPlatform();
    // v34.33：已生效的增量补丁版本高于安装包版本时，以补丁版本为准（避免重复提示同一版本）
    if (p === 'apk') {
      try {
        var v0 = window.UpdateBridge.getAppVersion() || '0';
        var hv = hotSupported() ? (window.UpdateBridge.getAppliedVersion() || '') : '';
        cb(verNum(hv) > verNum(v0) ? hv : v0);
      } catch (e) { cb('0'); }
    } else if (p === 'pc') {
      try {
        Promise.all([window.DesktopUpdate.getVersion(), hotSupported() ? window.DesktopUpdate.hotAppliedVersion() : Promise.resolve('')]).then(function (r) {
          var v = r[0] || '0', hv = String(r[1] || '');
          cb(verNum(hv) > verNum(v) ? hv : v);
        }).catch(function () { cb('0'); });
      } catch (e) { cb('0'); }
    } else {
      var el = document.getElementById('app-version-label');
      cb(el ? (el.textContent.match(/v?\d+[\d.]*/) || ['0'])[0] : '0');
    }
  }

  function pickAsset(release, platform) {
    var assets = (release && release.assets) || [];
    var ext = platform === 'apk' ? '.apk' : '.exe';
    var candidates = [];
    for (var i = 0; i < assets.length; i++) {
      if (String(assets[i].name || '').toLowerCase().endsWith(ext)) candidates.push(assets[i]);
    }
    if (platform === 'apk' && candidates.length > 1) {
      var wantAuthor = isAuthorEdition();
      var prefer = candidates.find(function (a) {
        var n = String(a.name || '').toLowerCase();
        return wantAuthor ? /author|作者/.test(n) : !/author|作者/.test(n);
      });
      return prefer || candidates[0];
    }
    return candidates[0] || null;
  }

  function setInfo(text) {
    var el = document.getElementById('update-info');
    if (el) el.textContent = text;
  }
  function setNotes(text) {
    var el = document.getElementById('update-notes');
    if (el) el.textContent = text || '';
  }
  function setProgress(pct) {
    var el = document.getElementById('update-progress');
    if (!el) return;
    if (pct == null) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.textContent = '下载中：' + pct + '%';
  }

  window.closeUpdateOverlay = function () {
    // 玩家安装包发现更新后不可关闭、不可跳过
    if (FORCE_UPDATE) return;
    var o = document.getElementById('update-overlay');
    if (o) o.style.display = 'none';
  };
  function showForceRetry(msg) {
    setDiff('');
    setProgress(null);
    setInfo(msg || '检查更新失败，请连接网络后重试。玩家安装包必须完成更新才能进入游戏。');
    setNotes('');
    var btn = document.getElementById('update-download-btn');
    if (btn) {
      var span = btn.querySelector('.btn-text');
      if (span) span.textContent = '重新检查';
      btn.onclick = function () { window.checkForUpdate(true); };
    }
    showUpdateOverlay(true);
  }

  window.checkForUpdate = function (manual) {
    state.platform = detectPlatform();
    // 作者工具版：不启动强制更新（仅保留手动检查，且可关闭）
    if (isAuthorEdition() && !manual) return;
    // 网页版无安装包，直接跳发布页
    if (state.platform === 'web') {
      if (manual) {
        try { window.open(RELEASE_PAGE, '_blank'); }
        catch (e) { location.href = RELEASE_PAGE; }
      }
      return;
    }
    // 玩家版每次启动都检查；其余平台启动检查限每天一次，手动检查忽略
    if (!manual && !FORCE_UPDATE) {
      var last = 0;
      try { last = parseInt(localStorage.getItem(CHECK_KEY) || '0', 10) || 0; } catch (e) {}
      if (Date.now() - last < 24 * 3600 * 1000) return;
    }
    try { localStorage.setItem(CHECK_KEY, String(Date.now())); } catch (e) {}
    setInfo('正在检查更新…');
    setNotes('');
    setProgress(null);
    var ver = '0';
    currentVersion(function (v) {
      ver = v;
      var ctl = new AbortController();
      var timer = setTimeout(function () { ctl.abort(); }, 30000);
      function fetchRelease(i) {
        if (i >= RELEASE_API_URLS.length) throw new Error('所有更新检查源均不可用');
        return fetch(RELEASE_API_URLS[i], { signal: ctl.signal })
          .then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
          })
          .catch(function (e) {
            if (e && e.name === 'AbortError') throw e;
            return fetchRelease(i + 1);
          });
      }
      fetchRelease(0)
        .then(function (rel) {
          clearTimeout(timer);
          if (!rel || !rel.tag_name) throw new Error('发布信息为空');
          var latest = String(rel.tag_name || '').replace(/^v/i, '');
          if (!latest || verNum(latest) <= verNum(ver)) {
            if (manual) { setInfo('当前已是最新版本（v' + ver + '）'); showUpdateOverlay(false); }
            return;
          }
          // v34.33 增量热更新：APK / PC 先对比本地资源，只下载新增/变更文件；不支持或失败时回退整包
          if (hotSupported()) {
            state.hot = null;
            setProgress(null);
            setDiff('');
            setNotes('');
            setInfo('发现新版本 v' + latest + '，正在对比本地资源…');
            showUpdateOverlay(true);
            tryHotUpdate(latest, ver, rel);
            return;
          }
          presentFullUpdate(latest, ver, rel);
        })
        .catch(function () {
          clearTimeout(timer);
          if (FORCE_UPDATE) { showForceRetry(); return; }
          if (manual) { setInfo('检查更新失败，请检查网络后重试'); showUpdateOverlay(false); }
        });
    });
  };

  function presentFullUpdate(latest, ver, rel, reason) {
    state.hot = null;
    state.hotBusy = false;
    state.latest = latest;
    state.asset = pickAsset(rel, state.platform);
    state.urls = state.asset ? buildDownloadUrls(state.asset.browser_download_url) : [];
    state.urlIndex = 0;
    setProgress(null);
    setDiff('');
    var size = state.asset && state.asset.size ? '（' + fmtSize(state.asset.size) + '）' : '';
    setInfo((reason ? reason + '。' : '') + '新版本 v' + latest + ' 已发布（当前 v' + ver + '）' + size);
    setNotes((rel.body || '').slice(0, 400) || '修复若干问题，提升稳定性。');
    var btn = document.getElementById('update-download-btn');
    if (btn) {
      var span = btn.querySelector('.btn-text');
      if (span) span.textContent = state.asset ? '立即更新' : '前往下载';
      btn.onclick = null;
    }
    showUpdateOverlay(true);
    // 发现更新即自动开始下载整包；没有可下载的安装包（如网页版）时保留「前往下载」按钮
    if (state.asset) {
      startDownloadAttempt();
      if (reason) setInfo(reason + '。正在自动下载完整安装包 v' + latest + '…');
    } else if (FORCE_UPDATE) {
      showForceRetry('新版本 v' + latest + ' 已发布，但当前没有匹配的玩家安装包，请稍后重试。');
    }
  }

  function showUpdateOverlay(hasAsset) {
    var o = document.getElementById('update-overlay');
    if (!o) return;
    o.style.display = 'flex';
    var cancel = document.getElementById('update-cancel-btn');
    if (cancel) cancel.style.display = FORCE_UPDATE ? 'none' : '';
    var btn = document.getElementById('update-download-btn');
    if (btn) btn.style.display = '';
    try { document.body.classList.toggle('force-update-mode', FORCE_UPDATE); } catch (e) {}
  }

  // 进度回调：APK 由 Java 反射调用，PC 由 preload 转发（原代码缺 __pcDownloadProgress，PC 进度条其实不刷新，一并补上）
  var dlWatch = { lastPct: -1, lastTick: 0, timer: null };
  function onDlProgress(pct) {
    if (dlWatch.lastPct !== pct) { dlWatch.lastPct = pct; dlWatch.lastTick = Date.now(); }
  }
  window.__apkDownloadProgress = function (pct) { setProgress(pct); onDlProgress(pct); };
  window.__pcDownloadProgress = function (pct) { setProgress(pct); onDlProgress(pct); };

  // 慢源看门狗：10 秒整数进度无推进 → 判定当前源卡住，自动切下一个（避免直连源下几十分钟）
  function stopWatchdog() { if (dlWatch.timer) { clearInterval(dlWatch.timer); dlWatch.timer = null; } }
  function startWatchdog() {
    stopWatchdog();
    dlWatch.lastPct = -1; dlWatch.lastTick = Date.now();
    dlWatch.timer = setInterval(function () {
      if (Date.now() - dlWatch.lastTick > 10000 && dlWatch.lastPct < 100) tryNextSource('下载源响应过慢');
    }, 3000);
  }
  // 下载源自动回退：镜像失败/卡住 → 切下一个，最后兜底 GitHub 直连
  function tryNextSource(reason) {
    stopWatchdog();
    if (state.urlIndex < state.urls.length - 1) {
      state.urlIndex++;
      setInfo('下载源' + state.urlIndex + '较慢/失败，切换备用源…');
      startDownloadAttempt();
    } else {
      setProgress(null);
      setInfo('下载失败：' + (reason || '所有下载源均不可用'));
    }
  }
  function startDownloadAttempt() {
    var url = state.urls[state.urlIndex] || state.asset.browser_download_url;
    setProgress(0);
    setInfo('正在下载 v' + state.latest + '… (' + (state.urlIndex + 1) + '/' + state.urls.length + ')');
    startWatchdog();
    if (state.platform === 'apk') {
      try { window.UpdateBridge.downloadApk(url); }
      catch (e) { tryNextSource(e.message); }
    } else if (state.platform === 'pc') {
      window.DesktopUpdate.download(url, state.asset.name)
        .then(function (r) {
          stopWatchdog();
          setProgress(100);
          setInfo('下载完成，点击下面的按钮安装');
          var btn = document.getElementById('update-download-btn');
          if (btn) {
            var span = btn.querySelector('.btn-text');
            if (span) span.textContent = '安装更新';
            btn.onclick = function () { window.DesktopUpdate.openInstaller(r.path); };
          }
        })
        .catch(function (e) { tryNextSource(e.message || e); });
    }
  }

  window.__apkDownloadDone = function (ok, message) {
    stopWatchdog();
    if (ok) {
      setProgress(100);
      setInfo('下载完成，即将安装…');
      try { window.UpdateBridge.installApk(); } catch (e) { setInfo('安装失败：' + e.message); }
    } else {
      tryNextSource(message);
    }
  };

  window.startUpdateDownload = function () {
    if (state.hot) { startHotDownload(); return; }
    if (!state.latest || !state.asset) {
      try { window.open(RELEASE_PAGE, '_blank'); } catch (e) { location.href = RELEASE_PAGE; }
      return;
    }
    if (!state.urls.length) state.urls = buildDownloadUrls(state.asset.browser_download_url);
    state.urlIndex = 0;
    startDownloadAttempt();
  };

  // 启动 3 秒后自动检查（不打断加载）；主菜单版本号可手动检查
  setTimeout(function () {
    try { window.checkForUpdate(false); } catch (e) {}
  }, 3000);
})();
