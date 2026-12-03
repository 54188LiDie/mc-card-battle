/**
 * Minecraft风格卡牌对战游戏 - 音频系统
 * 使用 Web Audio API 生成所有游戏音效，无需外部音频文件
 */
const AudioSystem = (function() {
  let ctx = null;
  let masterGain = null;
  let enabled = true;
  let _preloaded = false;

  function init() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.35;
      masterGain.connect(ctx.destination);
      // 后台预加载全部采样音效（不阻塞首次交互）
      if (!_preloaded) { _preloaded = true; setTimeout(function() { try { preload(); } catch (e) {} }, 60); }
    } catch (e) {
      console.warn('Audio not supported:', e);
      enabled = false;
    }
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') {
      ctx.resume();
    }
  }

  // ============ 外部采样音效（MP3，Mixkit 免费音效·可商用） ============
  const samples = {};        // name -> AudioBuffer
  const _sampleLoading = {}; // 防重复加载
  const _lastSampleTime = {}; // 节流防叠音

  // 采样音效库：name -> 文件路径
  const SAMPLE_LIB = {
    // 普攻·挥砍（随机三选一，避免重复感）
    slash1: 'sounds/slash1.mp3',
    slash2: 'sounds/slash2.mp3',
    slash3: 'sounds/slash3.mp3',
    slashHeavy: 'sounds/slash_heavy.mp3',
    // 普攻·射击
    arrowShot: 'sounds/arrow_shot.mp3',
    arrowHit: 'sounds/arrow_hit.mp3',
    // 命中·打击感（随机三选一）
    hit1: 'sounds/hit1.mp3',
    hit2: 'sounds/hit2.mp3',
    hit3: 'sounds/hit3.mp3',
    // 护盾弹开 / 格挡 / 金属撞击
    deflect: 'sounds/deflect.mp3',   // 武器被护盾弹开
    clang: 'sounds/clang.mp3',       // 金属撞击/弹反
    block: 'sounds/block.mp3',       // 格挡
    metalHit: 'sounds/metal_hit.mp3',// 盾击/重锤
    // 爆炸
    explosionSfx: 'sounds/explosion_sfx.mp3',  // TNT
    explosionBig: 'sounds/explosion_big.mp3',  // 大爆炸
    explosionEpic: 'sounds/explosion_epic.mp3',// 史诗爆炸（大招）
    // 天机屠龙炮
    cannonShot: 'sounds/cannon_shot.mp3',      // 发射
    cannonBeam: 'sounds/cannon_beam.mp3',      // 蓄能光束
    cannonImpact: 'sounds/cannon_impact.mp3',  // 命中轰击
    // 技能·法术
    magic1: 'sounds/magic1.mp3',
    magic2: 'sounds/magic2.mp3',
    magic3: 'sounds/magic3.mp3',
    magicCast: 'sounds/magic_cast.mp3',
    // 位移 / 冲击
    whooshFast: 'sounds/whoosh_fast.mp3',
    impactBig: 'sounds/impact_big.mp3',
    // v33.41 TV-壹：拳头击打（普攻/拳法技能）
    punch: 'sounds/punch.wav',
    // v32.99 击杀/大招音效（取自参考视频原声）
    ultCooldown: 'sounds/ult_cooldown.mp3',  // 大招完成冷却
    kill1to4: 'sounds/kill_1to4.mp3',        // 一到四杀
    kill5: 'sounds/kill_5.mp3',              // 五杀
    // 既有
    hurt: 'sounds/hurt.mp3',
    swordStab: 'sounds/sword_stab.mp3',
    spikeTrap: 'sounds/spike_trap.mp3'
  };

  // 懒加载外部音频文件（首次播放时触发，decode 后缓存）
  function ensureSample(name, url) {
    if (samples[name] || _sampleLoading[name]) return;
    if (!ctx) init();
    if (!ctx) return;
    _sampleLoading[name] = true;
    fetch(url)
      .then(function(res) { return res.arrayBuffer(); })
      .then(function(buf) { return ctx.decodeAudioData(buf); })
      .then(function(decoded) { samples[name] = decoded; })
      .catch(function() { _sampleLoading[name] = false; });
  }

  // 预加载全部采样（后台静默进行）
  function preload() {
    if (!ctx) init();
    if (!ctx) return;
    Object.keys(SAMPLE_LIB).forEach(function(k) { ensureSample(k, SAMPLE_LIB[k]); });
  }

  // ============ 背景音乐（BGM，Mixkit 免费音乐·可商用） ============
  const BGM_LIB = {
    menu:   'music/bgm_menu.mp3',   // 菜单/选择界面
    battle: 'music/bgm_battle.mp3', // 对局·热血
    boss:   'music/bgm_boss.mp3',   // BOSS战·史诗
    ch8_result: 'music/bgm_ch8_result.mp3', // v33.08 第二幕村民王国通关结算音乐（用户视频原声）
    // v33.46 程序化 BGM：值为 {synth:曲目名}，由 Web Audio 离线渲染成循环 buffer，零包体
    pve_hub:     { synth: 'pve_hub' },      // GOS 群星璀璨大厅
    pve_battle:  { synth: 'pve_battle' },   // PVE 常规关卡
    silver_city: { synth: 'silver_city' },  // 第三幕·白银之城
    dungeon:     { synth: 'dungeon' },      // 地牢潜行
    ranked:      { synth: 'ranked' },       // PVP 排位赛
    victory:     { synth: 'victory' },      // 胜利结算
    defeat:      { synth: 'defeat' },       // 失败结算
    story:       { synth: 'story' }         // 剧情 CG
  };

  // ============ v33.46 程序化背景音乐合成器 ============
  // 每首曲子 = 和弦铺底 + 琶音旋律 + 贝斯 + 鼓点，离线渲染成一段完整循环，
  // 之后复用 MP3 的 playBgm 循环/淡入淡出与并发合并逻辑，不额外起常驻定时器。
  // bpm 速度 / root 主音MIDI / scale 音阶 / prog 每小节根音偏移 / mel 16步音阶度数(-1休止)
  // bass 每半小节根音偏移 / drums 16步(1底鼓 2军鼓 3踩镲) / bars 循环小节数
  const SYNTH_TRACKS = {
    pve_hub: {
      bpm: 92, root: 60, scale: [0,2,4,7,9], prog: [0,-3,-5,-7],
      mel: [0,-1,2,4,-1,2,1,-1, 0,2,4,-1,3,2,1,-1], bass: [0,0,-3,-3,-5,-5,-7,-7],
      drums: [1,0,0,0, 3,0,2,0, 1,0,0,0, 3,0,2,0], wave: 'triangle',
      padGain: 0.085, melGain: 0.13, bassGain: 0.15, drumGain: 0.10
    },
    pve_battle: {
      bpm: 124, root: 57, scale: [0,2,3,5,7,8,10], prog: [0,-2,-4,-5],
      mel: [0,2,4,2, 5,4,2,-1, 0,2,4,6, 5,4,2,0], bass: [0,0,-2,-2,-4,-4,-5,-5],
      drums: [1,0,3,0, 2,0,3,0, 1,0,3,0, 2,3,3,0], wave: 'sawtooth',
      padGain: 0.065, melGain: 0.11, bassGain: 0.17, drumGain: 0.16
    },
    silver_city: {
      bpm: 104, root: 57, scale: [0,2,3,5,7,8,10], prog: [0,-5,-3,-7],
      mel: [0,-1,2,3, 4,-1,3,2, 0,2,4,-1, 6,4,2,-1], bass: [0,0,-5,-5,-3,-3,-7,-7],
      drums: [1,0,0,0, 2,0,3,0, 1,0,0,0, 2,0,3,0], wave: 'triangle',
      padGain: 0.10, melGain: 0.12, bassGain: 0.15, drumGain: 0.12
    },
    dungeon: {
      bpm: 78, root: 50, scale: [0,2,3,5,7,8,10], prog: [0,-1,-3,-5],
      mel: [0,-1,-1,2, -1,-1,3,-1, 0,-1,2,-1, 1,-1,-1,-1], bass: [0,0,0,-1,-3,-3,-5,-5],
      drums: [1,0,0,0, 0,0,3,0, 1,0,0,0, 0,0,3,0], wave: 'sine',
      padGain: 0.12, melGain: 0.10, bassGain: 0.19, drumGain: 0.08
    },
    ranked: {
      bpm: 138, root: 55, scale: [0,2,3,5,7,8,10], prog: [0,-5,-2,-7],
      mel: [0,3,5,3, 7,5,3,-1, 0,3,5,7, 8,7,5,3], bass: [0,0,-5,-5,-2,-2,-7,-7],
      drums: [1,0,3,0, 2,0,3,1, 1,0,3,0, 2,3,2,3], wave: 'square',
      padGain: 0.045, melGain: 0.09, bassGain: 0.18, drumGain: 0.18
    },
    victory: {
      bpm: 116, root: 60, scale: [0,2,4,5,7,9,11], prog: [0,5,7,0],
      mel: [0,2,4,5, 7,5,4,2, 4,5,7,9, 7,5,4,-1], bass: [0,0,5,5,7,7,0,0],
      drums: [1,0,3,0, 2,0,3,0, 1,0,3,0, 2,0,3,3], wave: 'triangle',
      padGain: 0.10, melGain: 0.14, bassGain: 0.15, drumGain: 0.13
    },
    defeat: {
      bpm: 68, root: 53, scale: [0,2,3,5,7,8,10], prog: [0,-3,-5,-7],
      mel: [0,-1,-1,-1, 2,-1,1,-1, 0,-1,-1,-1, -1,-1,-1,-1], bass: [0,0,-3,-3,-5,-5,-7,-7],
      drums: [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0], wave: 'sine',
      padGain: 0.13, melGain: 0.09, bassGain: 0.17, drumGain: 0.06
    },
    story: {
      bpm: 80, root: 60, scale: [0,2,4,5,7,9,11], prog: [0,-3,-5,-7],
      mel: [0,-1,2,-1, 4,-1,2,-1, 0,2,4,-1, 5,4,2,-1], bass: [0,0,-3,-3,-5,-5,-7,-7],
      drums: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0], wave: 'sine',
      padGain: 0.14, melGain: 0.11, bassGain: 0.13, drumGain: 0
    }
  };
  const _synthBgmCache = {};

  function _midiFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function _synthTone(off, dest, freq, at, len, gain, wave, attack) {
    if (gain <= 0 || len <= 0) return;
    var osc = off.createOscillator(), env = off.createGain();
    osc.type = wave || 'sine';
    osc.frequency.setValueAtTime(freq, at);
    var a = attack === undefined ? 0.015 : attack;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + a);
    env.gain.exponentialRampToValueAtTime(0.0001, at + len);
    osc.connect(env); env.connect(dest);
    osc.start(at); osc.stop(at + len + 0.03);
  }

  function renderSynthBgm(name) {
    if (_synthBgmCache[name]) return Promise.resolve(_synthBgmCache[name]);
    var spec = SYNTH_TRACKS[name];
    var OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!spec || !OfflineCtx) return Promise.resolve(null);
    try {
      var sr = 44100;
      var beat = 60 / spec.bpm, step = beat / 4;
      var bars = spec.bars || 4, totalSteps = bars * 16;
      var dur = totalSteps * step;
      var off = new OfflineCtx(2, Math.max(1, Math.ceil(dur * sr)), sr);
      var master = off.createGain(); master.gain.value = 0.9; master.connect(off.destination);
      // 噪声源（军鼓/踩镲共用）
      var noise = off.createBuffer(1, Math.ceil(sr * 0.25), sr);
      var nd = noise.getChannelData(0);
      for (var ni = 0; ni < nd.length; ni++) nd[ni] = Math.random() * 2 - 1;

      for (var bar = 0; bar < bars; bar++) {
        var chordRoot = spec.root + spec.prog[bar % spec.prog.length];
        // 和弦铺底：根音 + 三度 + 五度，整小节
        [0, 3, 7].forEach(function (iv, ix) {
          _synthTone(off, master, _midiFreq(chordRoot + iv), bar * 4 * beat,
            beat * 3.85, spec.padGain * (ix === 0 ? 1 : 0.7), 'sine', 0.35);
        });
        for (var st = 0; st < 16; st++) {
          var at = (bar * 16 + st) * step;
          // 主旋律：音阶度数 → MIDI
          var deg = spec.mel[st];
          if (deg >= 0 && spec.scale.length) {
            var oct = Math.floor(deg / spec.scale.length);
            var semi = spec.scale[deg % spec.scale.length] + oct * 12;
            _synthTone(off, master, _midiFreq(chordRoot + 12 + semi), at,
              step * 1.7, spec.melGain, spec.wave);
          }
          // 贝斯：每半小节一次
          if (st % 4 === 0) {
            var bo = spec.bass[(bar * 2 + st / 4) % spec.bass.length];
            _synthTone(off, master, _midiFreq(chordRoot + bo - 12), at,
              beat * 0.9, spec.bassGain, 'triangle', 0.01);
          }
          // 鼓组
          var dr = spec.drums[st];
          if (dr === 1) {
            var ko = off.createOscillator(), ke = off.createGain();
            ko.frequency.setValueAtTime(150, at);
            ko.frequency.exponentialRampToValueAtTime(45, at + 0.12);
            ke.gain.setValueAtTime(spec.drumGain, at);
            ke.gain.exponentialRampToValueAtTime(0.0001, at + 0.17);
            ko.connect(ke); ke.connect(master); ko.start(at); ko.stop(at + 0.2);
          } else if (dr === 2 || dr === 3) {
            var ns = off.createBufferSource(), nf = off.createBiquadFilter(), ne = off.createGain();
            ns.buffer = noise;
            nf.type = dr === 2 ? 'bandpass' : 'highpass';
            nf.frequency.value = dr === 2 ? 1800 : 6500;
            var nl = dr === 2 ? 0.13 : 0.045;
            ne.gain.setValueAtTime(spec.drumGain * (dr === 2 ? 0.75 : 0.4), at);
            ne.gain.exponentialRampToValueAtTime(0.0001, at + nl);
            ns.connect(nf); nf.connect(ne); ne.connect(master); ns.start(at); ns.stop(at + nl + 0.02);
          }
        }
      }
      return off.startRendering().then(function (buf) {
        _synthBgmCache[name] = buf;
        return buf;
      }).catch(function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }

  const _bgmBuffers = {};   // name -> AudioBuffer
  const _bgmLoading = {};   // name -> [resolve...]
  let musicGain = null;     // 音乐专用音量节点（独立于音效总音量）
  let bgmEnabled = true;    // 音乐开关（与音效开关分离）
  let _bgmVol = 0.45;       // 音乐音量（低于音效，避免盖住打击感）
  let _bgmSrc = null;       // 当前循环源
  let _bgmName = null;      // 当前曲名
  let _bgmRequested = null; // 正在请求的曲名（防同曲重复启动）

  function _ensureMusicGain() {
    if (musicGain || !ctx) return;
    musicGain = ctx.createGain();
    musicGain.gain.value = bgmEnabled ? _bgmVol : 0;
    musicGain.connect(masterGain);
  }

  // 加载并解码一首 BGM（并发请求合并到同一个 Promise）
  function loadMusic(name) {
    return new Promise(function(resolve) {
      if (_bgmBuffers[name]) return resolve(_bgmBuffers[name]);
      if (!ctx) init();
      if (!ctx) return resolve(null);
      var libItem = BGM_LIB[name];
      if (libItem === undefined) return resolve(null);
      if (_bgmLoading[name]) { _bgmLoading[name].push(resolve); return; }
      _bgmLoading[name] = [resolve];
      // v33.46：程序化曲目走离线渲染，不再 fetch 文件
      if (libItem && typeof libItem === 'object' && libItem.synth) {
        renderSynthBgm(libItem.synth).then(function (buf) {
          if (buf) _bgmBuffers[name] = buf;
          var cbs = _bgmLoading[name] || []; _bgmLoading[name] = null;
          cbs.forEach(function (cb) { try { cb(buf || null); } catch (e) {} });
        });
        return;
      }
      fetch(libItem)
        .then(function(res) { return res.arrayBuffer(); })
        .then(function(buf) { return ctx.decodeAudioData(buf); })
        .then(function(decoded) {
          _bgmBuffers[name] = decoded;
          var cbs = _bgmLoading[name] || []; _bgmLoading[name] = null;
          cbs.forEach(function(cb) { try { cb(decoded); } catch (e) {} });
        })
        .catch(function() {
          var cbs = _bgmLoading[name] || []; _bgmLoading[name] = null;
          cbs.forEach(function(cb) { try { cb(null); } catch (e) {} });
        });
    });
  }

  function _stopBgmInternal(fade) {
    if (!_bgmSrc) { _bgmRequested = null; return; }
    var src = _bgmSrc; _bgmSrc = null; _bgmName = null; _bgmRequested = null;
    if (musicGain && fade > 0 && ctx) {
      var now = ctx.currentTime;
      musicGain.gain.cancelScheduledValues(now);
      musicGain.gain.setValueAtTime(Math.max(0.0001, musicGain.gain.value), now);
      musicGain.gain.linearRampToValueAtTime(0.0001, now + fade);
      setTimeout(function() { try { src.stop(); } catch (e) {} }, fade * 1000 + 60);
    } else {
      try { src.stop(); } catch (e) {}
    }
  }

  // 播放背景音乐（循环）；同曲不重启，可传入 volume 调整
  function playBgm(name, opts) {
    if (!enabled) return;
    if (!ctx) init();
    resume();
    _ensureMusicGain();
    if (!ctx) return;
    opts = opts || {};
    if (opts.volume !== undefined) _bgmVol = opts.volume;
    if (_bgmRequested === name || _bgmName === name) {
      if (musicGain) musicGain.gain.value = bgmEnabled ? _bgmVol : 0;
      return;
    }
    _bgmRequested = name;
    loadMusic(name).then(function(buf) {
      if (!buf || _bgmRequested !== name) return; // 期间已切换别的曲子
      _stopBgmInternal(0.7);
      _bgmRequested = name;
      var src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      src.connect(musicGain);
      var fade = opts.fade === undefined ? 1.4 : opts.fade;
      var now = ctx.currentTime;
      musicGain.gain.cancelScheduledValues(now);
      musicGain.gain.setValueAtTime(0.0001, now);
      musicGain.gain.linearRampToValueAtTime(bgmEnabled ? _bgmVol : 0, now + Math.max(0.05, fade));
      try { src.start(); } catch (e) {}
      _bgmSrc = src; _bgmName = name;
    });
  }

  function stopBgm(fade) {
    _stopBgmInternal(fade === undefined ? 0.9 : fade);
  }

  function toggleBgm() {
    bgmEnabled = !bgmEnabled;
    _ensureMusicGain();
    if (musicGain) musicGain.gain.value = bgmEnabled ? _bgmVol : 0;
    return bgmEnabled;
  }

  function isBgmEnabled() { return bgmEnabled; }

  function setBgmVolume(v) {
    _bgmVol = v;
    if (musicGain && bgmEnabled) musicGain.gain.value = v;
  }

  // 播放已解码的采样（180ms 节流，避免多重受伤音效叠成爆音）
  function playSample(name, volume) {
    if (!samples[name]) return;
    var now = Date.now();
    if (_lastSampleTime[name] && now - _lastSampleTime[name] < 180) return;
    _lastSampleTime[name] = now;
    var src = ctx.createBufferSource();
    src.buffer = samples[name];
    var gain = ctx.createGain();
    gain.gain.value = volume === undefined ? 0.8 : volume;
    src.connect(gain);
    gain.connect(masterGain);
    src.start();
  }

  // 随机播放一组采样中的一个（增加普攻/命中的变化，避免听觉重复）
  function playAny(names, volume) {
    if (!names || !names.length) return;
    play(names[Math.floor(Math.random() * names.length)], volume);
  }

  // 生成简单音调
  function tone(freq, duration, type = 'square', volume = 0.3, delay = 0) {
    if (!enabled || !ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  // 生成噪声
  function noise(duration, volume = 0.2, filterFreq = 1000) {
    if (!enabled || !ctx) return;
    const now = ctx.currentTime;
    const bufferSize = ctx.sampleRate * duration;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    source.start(now);
    source.stop(now + duration);
  }

  // 音效集合
  const sounds = {
    // 按钮点击
    click: () => tone(800, 0.05, 'square', 0.15),
    
    // 移动
    move: () => {
      tone(400, 0.08, 'sine', 0.2);
      tone(600, 0.06, 'sine', 0.15, 0.04);
    },
    
    // 普攻
    attack: () => {
      // 刀光挥砍高频 swoosh
      tone(1800, 0.04, 'sine', 0.12);
      tone(2400, 0.03, 'sine', 0.08, 0.02);
      // 斩击噪声
      noise(0.12, 0.25, 2500);
      tone(200, 0.1, 'sawtooth', 0.2);
      tone(150, 0.15, 'sawtooth', 0.15, 0.05);
    },
    
    // 暴击
    crit: () => {
      tone(1200, 0.05, 'square', 0.3);
      tone(800, 0.1, 'square', 0.25, 0.05);
      noise(0.15, 0.3, 3000);
      tone(400, 0.2, 'sawtooth', 0.2, 0.05);
    },
    
    // 卡牌使用
    cardPlay: () => {
      tone(600, 0.1, 'sine', 0.2);
      tone(900, 0.1, 'sine', 0.2, 0.05);
      tone(1200, 0.15, 'sine', 0.15, 0.1);
    },
    
    // 火球
    fireball: () => {
      noise(0.2, 0.25, 800);
      tone(300, 0.15, 'sawtooth', 0.2);
      tone(200, 0.2, 'sawtooth', 0.15, 0.1);
    },
    
    // 闪电
    lightning: () => {
      tone(2000, 0.02, 'square', 0.3);
      tone(1000, 0.05, 'square', 0.25, 0.02);
      noise(0.15, 0.3, 5000);
    },
    
    // 治疗
    heal: () => {
      tone(523, 0.1, 'sine', 0.2);
      tone(659, 0.1, 'sine', 0.2, 0.08);
      tone(784, 0.15, 'sine', 0.2, 0.16);
    },
    
    // 护盾
    shield: () => {
      tone(400, 0.15, 'sine', 0.2);
      tone(500, 0.15, 'sine', 0.2, 0.05);
    },
    
    // 蓄力
    charge: () => {
      tone(200, 0.3, 'sawtooth', 0.15);
      tone(300, 0.3, 'sawtooth', 0.15, 0.1);
      tone(400, 0.3, 'sawtooth', 0.15, 0.2);
    },
    
    // 受伤
    hurt: () => {
      tone(120, 0.12, 'sawtooth', 0.22);
      tone(80, 0.08, 'square', 0.15, 0.02);
      noise(0.1, 0.15, 400);
    },
    
    // 死亡
    death: () => {
      tone(300, 0.15, 'sawtooth', 0.25);
      tone(200, 0.2, 'sawtooth', 0.2, 0.1);
      tone(100, 0.3, 'sawtooth', 0.15, 0.25);
      noise(0.3, 0.2, 500);
    },
    
    // 回合切换
    turnChange: () => {
      tone(523, 0.1, 'square', 0.2);
      tone(659, 0.1, 'square', 0.2, 0.08);
      tone(784, 0.2, 'square', 0.2, 0.16);
    },
    
    // 胜利
    victory: () => {
      const notes = [523, 659, 784, 1047];
      notes.forEach((n, i) => tone(n, 0.2, 'square', 0.2, i * 0.12));
      tone(1047, 0.4, 'square', 0.15, 0.5);
    },
    
    // 失败
    defeat: () => {
      tone(400, 0.2, 'sawtooth', 0.2);
      tone(300, 0.2, 'sawtooth', 0.2, 0.15);
      tone(200, 0.4, 'sawtooth', 0.2, 0.3);
    },
    
    // 匹配成功
    matchFound: () => {
      tone(600, 0.1, 'sine', 0.2);
      tone(800, 0.1, 'sine', 0.2, 0.08);
      tone(1000, 0.15, 'sine', 0.2, 0.16);
    },
    
    // 购买
    purchase: () => {
      tone(523, 0.1, 'square', 0.2);
      tone(784, 0.1, 'square', 0.2, 0.08);
      tone(1047, 0.15, 'square', 0.2, 0.16);
    },

    // 金币（奖励结算）
    coin: () => {
      tone(988, 0.06, 'square', 0.22);
      tone(1319, 0.12, 'square', 0.2, 0.06);
      tone(1568, 0.16, 'square', 0.16, 0.14);
    },
    
    // 冰冻
    freeze: () => {
      tone(1000, 0.1, 'sine', 0.15);
      tone(800, 0.15, 'sine', 0.15, 0.05);
      noise(0.1, 0.1, 3000);
    },
    
    // 中毒
    poison: () => {
      tone(300, 0.1, 'sawtooth', 0.15);
      tone(250, 0.15, 'sawtooth', 0.15, 0.08);
    },
    
    // 传送
    teleport: () => {
      for (let i = 0; i < 5; i++) {
        tone(400 + i * 200, 0.05, 'sine', 0.15, i * 0.03);
      }
      noise(0.2, 0.15, 4000);
    },
    
    // TNT爆炸
    explosion: () => {
      noise(0.3, 0.4, 1000);
      tone(100, 0.3, 'sawtooth', 0.25);
      tone(60, 0.4, 'sawtooth', 0.2, 0.1);
    },
    
    // 门板技能
    doorShield: () => {
      tone(300, 0.15, 'square', 0.3);
      tone(200, 0.2, 'sawtooth', 0.2, 0.05);
      noise(0.1, 0.25, 1500);
    },
    
    // 末影珍珠传送
    enderPearl: () => {
      for (let i = 0; i < 6; i++) {
        tone(600 + i * 300, 0.04, 'sine', 0.15, i * 0.03);
      }
      noise(0.15, 0.15, 4000);
    },
    
    // 矿车冲刺
    minecart: () => {
      tone(200, 0.15, 'sawtooth', 0.2);
      tone(300, 0.1, 'square', 0.15, 0.05);
      noise(0.2, 0.2, 2000);
    },
    
    // 下界合金剑(大招) - 紫色巨剑风暴：重低音轰鸣+金属碰撞
    netheriteSword: () => {
      // 重低音轰鸣(开头爆发)
      tone(80, 0.4, 'sawtooth', 0.4);
      tone(120, 0.3, 'sine', 0.35, 0.02);
      // 巨剑挥砍(高频金属声)
      tone(800, 0.08, 'square', 0.35, 0.05);
      tone(1200, 0.06, 'sawtooth', 0.3, 0.08);
      tone(1600, 0.05, 'sawtooth', 0.25, 0.12);
      // 后续轰鸣(扩散)
      tone(200, 0.25, 'sawtooth', 0.2, 0.15);
      tone(400, 0.2, 'sine', 0.25, 0.2);
      // 噪声爆发
      noise(0.35, 0.25, 1500);
      noise(0.2, 0.15, 4000, 0.1);
    },
    
    // 飞刀
    flyingKnife: () => {
      tone(1500, 0.03, 'sine', 0.2);
      tone(1200, 0.02, 'sine', 0.15, 0.02);
      tone(800, 0.05, 'sawtooth', 0.2, 0.04);
    },
    
    // 践踏
    stomp: () => {
      noise(0.15, 0.3, 500);
      tone(80, 0.2, 'sawtooth', 0.3);
      tone(100, 0.15, 'sawtooth', 0.2, 0.1);
    },
    
    // 时之钟(大招) - 时间流动 + 月光感 + 金色回响
    clockOfTime: () => {
      // 钟声三次回响（C-E-G和弦，渐强）
      for (let i = 0; i < 3; i++) {
        tone(523, 0.15, 'sine', 0.12, i * 0.2);
        tone(659, 0.15, 'sine', 0.12, i * 0.2 + 0.08);
        tone(784, 0.15, 'sine', 0.12, i * 0.2 + 0.16);
      }
      // 流动感：高频细碎叮当声（类似时间碎片）
      for (let i = 0; i < 12; i++) {
        tone(1200 + Math.random() * 800, 0.04, 'sine', 0.05, 0.1 + i * 0.06);
      }
      // 月光低频嗡鸣
      tone(110, 0.6, 'sine', 0.15, 0.2);
      tone(165, 0.5, 'sine', 0.1, 0.3);
      // 时停冲击：低频闷响
      tone(200, 0.3, 'sawtooth', 0.15, 0.6);
      tone(80, 0.4, 'sine', 0.2, 0.7);
      noise(0.2, 0.12, 2000);
    },
    
    // 赐盾
    grantShield: () => {
      tone(400, 0.15, 'sine', 0.2);
      tone(600, 0.1, 'sine', 0.2, 0.08);
      noise(0.1, 0.1, 3000);
    },
    
    // 技能命中通用
    skillHit: () => {
      tone(400, 0.08, 'sawtooth', 0.2);
      tone(200, 0.12, 'sawtooth', 0.15, 0.04);
      noise(0.08, 0.2, 2000);
    },
    
    // 眩晕
    stun: () => {
      tone(800, 0.05, 'square', 0.15);
      tone(600, 0.08, 'square', 0.15, 0.03);
      tone(400, 0.1, 'sawtooth', 0.1, 0.08);
    },
    
    // 艾利克斯技能音效
    trident: () => {
      noise(0.1, 0.2, 2500);
      tone(600, 0.1, 'sawtooth', 0.2);
      tone(400, 0.15, 'sawtooth', 0.15, 0.05);
    },
    scatterShot: () => {
      for (let i = 0; i < 5; i++) {
        tone(800 + i * 100, 0.04, 'sine', 0.12, i * 0.02);
      }
      noise(0.15, 0.2, 3000);
    },
    shieldBash: () => {
      tone(300, 0.15, 'sine', 0.2);
      tone(500, 0.1, 'sine', 0.2, 0.08);
      tone(700, 0.1, 'sine', 0.2, 0.16);
    },
    fireworkRocket: () => {
      // 发射呼啸(音调上升)
      tone(300, 0.2, 'sine', 0.18);
      tone(600, 0.18, 'sine', 0.18, 0.08);
      tone(900, 0.14, 'sine', 0.15, 0.16);
      // 爆炸轰鸣(低频 + 噪声爆发)
      tone(90, 0.4, 'sine', 0.3, 0.3);
      tone(55, 0.5, 'sine', 0.25, 0.35);
      noise(0.35, 0.35, 1500);
      // 火花噼啪
      for (let i = 0; i < 5; i++) {
        tone(1200 + Math.random() * 800, 0.04, 'square', 0.07, 0.4 + i * 0.05);
      }
    },

    // 猪灵祭司技能音效
    lightArrow: () => {
      // 圣光箭：高频光束声 + 神圣和弦
      tone(660, 0.08, 'sine', 0.22);
      tone(990, 0.1, 'sine', 0.18, 0.05);
      tone(1320, 0.12, 'sine', 0.2, 0.1);
      tone(1760, 0.06, 'sine', 0.18, 0.18);
      // 命中冲击
      tone(120, 0.18, 'sine', 0.22, 0.22);
      noise(0.12, 0.18, 4500);
    },
    halo: () => {
      // 光环：和缓的钟声 + 圣光叮当
      const harmonics = [523, 659, 784, 1047]; // C5-E5-G5-C6
      harmonics.forEach((f, i) => {
        tone(f, 0.5, 'sine', 0.12, i * 0.08);
      });
      // 持续低频嗡鸣
      tone(220, 0.6, 'sine', 0.1, 0.1);
      // 高频水滴
      for (let i = 0; i < 6; i++) {
        tone(1500 + Math.random() * 400, 0.04, 'sine', 0.08, 0.4 + i * 0.1);
      }
    },
    flashDash: () => {
      // 闪现：嗡鸣 → 玻璃碎裂感
      tone(800, 0.05, 'sine', 0.2);
      tone(1600, 0.04, 'sine', 0.18, 0.03);
      noise(0.1, 0.3, 6000);
      tone(200, 0.1, 'sawtooth', 0.2, 0.08);
    },
    gloriousDays: () => {
      // 光辉岁月：4阶段 - 呼唤 → 钟鸣 → 圣光爆发 → 余韵
      // 1. 呼唤(中频)
      tone(440, 0.18, 'sine', 0.2);
      tone(550, 0.18, 'sine', 0.2, 0.04);
      // 2. 钟鸣(低频大钟)
      tone(110, 0.6, 'sine', 0.35, 0.2);
      tone(165, 0.4, 'sine', 0.3, 0.22);
      tone(220, 0.5, 'sine', 0.3, 0.25);
      // 3. 圣光爆发(高频 + 噪声)
      for (let i = 0; i < 6; i++) {
        tone(1200 + i * 240, 0.1, 'sine', 0.18, 0.4 + i * 0.04);
      }
      noise(0.4, 0.3, 3000);
      // 4. 余韵(持续泛音)
      for (let i = 0; i < 8; i++) {
        tone(800 + Math.random() * 1200, 0.08, 'sine', 0.08, 0.5 + i * 0.08);
      }
    },
    
    // 唤魔者技能音效
    buff: () => {
      tone(400, 0.1, 'sine', 0.2);
      tone(600, 0.15, 'sine', 0.25, 0.1);
      tone(900, 0.2, 'sine', 0.2, 0.2);
      noise(0.1, 0.2, 2500);
    },
    totem: () => {
      for (let i = 0; i < 4; i++) {
        tone(300 + i * 150, 0.15, 'sine', 0.2, i * 0.08);
      }
      tone(1200, 0.4, 'sine', 0.25, 0.35);
      noise(0.15, 0.3, 2000);
    },

    // 血魔法技能音效（BloodAbyss）
    parryFx: () => {
      // 金属格挡：高频清脆撞击 + 金属余响
      tone(2200, 0.08, 'square', 0.18);
      tone(3100, 0.06, 'square', 0.12, 0.03);
      tone(1400, 0.3, 'triangle', 0.1, 0.08);
      noise(0.12, 0.25, 4000);
    },
    bloodStrike: () => {
      // 血袭突进：低频冲刺 + 撕裂
      tone(180, 0.15, 'sawtooth', 0.2);
      tone(90, 0.2, 'sawtooth', 0.25, 0.05);
      noise(0.18, 0.3, 800);
    },
    demonEye: () => {
      // 魔眼：诡异下滑音
      tone(900, 0.4, 'sine', 0.15);
      tone(450, 0.5, 'triangle', 0.15, 0.15);
      noise(0.1, 0.1, 1500);
    },
    bloodAssault: () => {
      // 血袭突刺大招：爆发冲刺
      tone(150, 0.3, 'sawtooth', 0.3);
      tone(75, 0.5, 'sawtooth', 0.3, 0.1);
      noise(0.4, 0.35, 600);
      tone(500, 0.1, 'square', 0.15, 0.3);
    },

    // v32.99 大招完成冷却：清脆双击「叮叮」提示
    ultCooldown: () => {
      tone(2100, 0.12, 'sine', 0.28);
      tone(3100, 0.1, 'sine', 0.2, 0.02);
      tone(5100, 0.22, 'sine', 0.22, 0.28);
      tone(6800, 0.16, 'sine', 0.14, 0.3);
    },
    // v32.99 一到四杀：短促明亮上扬提示
    kill1to4: () => {
      tone(5600, 0.06, 'square', 0.2);
      tone(7000, 0.08, 'square', 0.16, 0.04);
      tone(2400, 0.1, 'sine', 0.15, 0.1);
    },
    // v32.99 五杀：长串史诗连击音
    kill5: () => {
      const seq = [2200, 760, 3000, 3600, 2666, 5000, 3600, 6400, 4700, 6766, 3600, 4766];
      seq.forEach((f, i) => tone(f, 0.12, i % 3 === 0 ? 'square' : 'sine', 0.16, i * 0.08));
      noise(0.3, 0.2, 3000, 0.1);
    }
  };

  // 采样未就绪时的合成兜底映射（保证首次交互也有声音）
  const SYNTH_FALLBACK = {
    slash1: 'attack', slash2: 'attack', slash3: 'attack', slashHeavy: 'crit',
    arrowShot: 'flyingKnife', arrowHit: 'skillHit',
    hit1: 'skillHit', hit2: 'skillHit', hit3: 'skillHit',
    deflect: 'parryFx', clang: 'parryFx', block: 'shield', metalHit: 'shieldBash',
    explosionSfx: 'explosion', explosionBig: 'explosion', explosionEpic: 'explosion',
    cannonShot: 'fireworkRocket', cannonBeam: 'fireworkRocket', cannonImpact: 'explosion',
    magic1: 'buff', magic2: 'grantShield', magic3: 'buff', magicCast: 'skillHit',
    whooshFast: 'enderPearl', impactBig: 'netheriteSword',
    // v32.99 采样未就绪时用同名合成兜底
    ultCooldown: 'ultCooldown', kill1to4: 'kill1to4', kill5: 'kill5'
  };

  // v33.01 击杀音效加大：采样音量系数（masterGain=0.35 下 1.35 约为普通音效 0.8 的 1.7 倍）
  var KILL_SFX_GAIN = 1.35;
  function play(name, volume) {
    if (!enabled) return;
    if (!ctx) init();
    resume();
    // 击杀音效无显式音量时用更大增益，避免被受击音遮盖
    if (volume === undefined && (name === 'kill5' || name === 'kill1to4')) volume = KILL_SFX_GAIN;
    // 1) 采样库优先（未解码完成时用合成音兜底）
    if (SAMPLE_LIB[name]) {
      ensureSample(name, SAMPLE_LIB[name]);
      if (samples[name]) { playSample(name, volume); return; }
      var fb = SYNTH_FALLBACK[name];
      if (fb && sounds[fb]) sounds[fb]();
      return;
    }
    // 2) 其他已解码采样（如 hurt/swordStab/spikeTrap）
    if (samples[name]) { playSample(name, volume); return; }
    // 3) 合成音效
    if (sounds[name]) {
      sounds[name]();
    }
  }

  function toggle() {
    enabled = !enabled;
    if (enabled && !ctx) init();
    if (masterGain) masterGain.gain.value = enabled ? 0.35 : 0;
    return enabled;
  }

  function isEnabled() {
    return enabled;
  }

  return {
    init, play, playAny, preload, toggle, isEnabled, resume,
    // 背景音乐
    playBgm, stopBgm, toggleBgm, isBgmEnabled, setBgmVolume,
    // 只读诊断（测试/排障用）
    getBgmState: function() {
      return { name: _bgmName, requested: _bgmRequested, enabled: bgmEnabled, volume: _bgmVol, buffered: Object.keys(_bgmBuffers), lib: Object.keys(BGM_LIB), synth: Object.keys(SYNTH_TRACKS) };
    }
  };
})();
