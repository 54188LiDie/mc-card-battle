/**
 * Minecraft风格卡牌对战游戏 - 音频系统
 * 使用 Web Audio API 生成所有游戏音效，无需外部音频文件
 */
const AudioSystem = (function() {
  let ctx = null;
  let masterGain = null;
  let sfxGain = null;       // v33.61 音效专用总线：语音播放时自动压低，避免技能音效盖住台词
  let enabled = true;
  let _preloaded = false;
  const SFX_DUCK_LEVEL = 0.34; // 语音期间音效压低到34%
  const VOICE_GAP_MS = 2800;   // v33.64 全局语音冷却：任意两条台词至少间隔 2.8 秒

  function init() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.35;
      masterGain.connect(ctx.destination);
      sfxGain = ctx.createGain();
      sfxGain.gain.value = 1;
      sfxGain.connect(masterGain);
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
    // v33.71 十三章 Jump Scare 鬼叫（岛主开战/觉醒突脸，超大声）
    ghostScream: 'sounds/ghost_scream.wav',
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
    story:       { synth: 'story' },        // 剧情 CG
    // v33.58 李蝶大聪明原创曲目（汽水音乐分享链接转化）
    the_end:     'music/bgm_the_end.mp3',      // 《The End》 - 李蝶大聪明
    shenjiao:    'music/bgm_shenjiao.mp3',     // 《神教》 - 李蝶大聪明
    fen:         'music/bgm_fen.mp3',          // 《焚》 - 李蝶大聪明
    blood_cross: 'music/bgm_blood_cross.mp3',  // 《血色十字架》 - 李蝶大聪明
    // v33.60 豆包原创曲目（局内）
    dawn_forward: 'music/bgm_dawn_forward.mp3' // 《破晓向前》 - 李蝶/豆包AI生成
  };

  // v33.63 BGM 轮播：默认场景曲不再单曲循环，播完后依次切到李蝶原创曲目
  const BGM_NEW_TRACKS = ['the_end', 'shenjiao', 'fen', 'blood_cross', 'dawn_forward'];
  const BGM_BASE_TRACKS = { menu: 1, battle: 1, boss: 1, ranked: 1, pve_battle: 1, pve_hub: 1, dungeon: 1, silver_city: 1 };

  // ============ v33.58 角色语音 ============
  // lidie2 / lidie4 的语音直接取自用户提供的视频原声；其余角色为 AI 合成，贴合各自背景故事。
  // TV-壹、香蕉猫、sans、chara 按用户要求暂不制作。
  const VOICE_LIB = {
    steve: { s1: ['voice/steve_s1.mp3','voice/steve_s1b.mp3'], ult: ['voice/steve_ult.mp3','voice/steve_ultb.mp3'], s2: ['voice/steve_s2.mp3','voice/steve_s2b.mp3'], s3: ['voice/steve_s3.mp3','voice/steve_s3b.mp3'], card: 'voice/steve_card.mp3', attack: 'voice/steve_attack.mp3', move: 'voice/steve_move.mp3' },
    golem_golden: { s1: ['voice/golem_golden_s1.mp3','voice/golem_golden_s1b.mp3'], ult: ['voice/golem_golden_ult.mp3','voice/golem_golden_ultb.mp3'], s2: ['voice/golem_golden_s2.mp3','voice/golem_golden_s2b.mp3'], s3: ['voice/golem_golden_s3.mp3','voice/golem_golden_s3b.mp3'], card: 'voice/golem_golden_card.mp3', attack: 'voice/golem_golden_attack.mp3', move: 'voice/golem_golden_move.mp3' },
    alex: { s1: ['voice/alex_s1.mp3','voice/alex_s1b.mp3'], ult: ['voice/alex_ult.mp3','voice/alex_ultb.mp3'], s2: ['voice/alex_s2.mp3','voice/alex_s2b.mp3'], s3: ['voice/alex_s3.mp3','voice/alex_s3b.mp3'], card: 'voice/alex_card.mp3', attack: 'voice/alex_attack.mp3', move: 'voice/alex_move.mp3' },
    evoker: { s1: ['voice/evoker_s1.mp3','voice/evoker_s1b.mp3'], ult: ['voice/evoker_ult.mp3','voice/evoker_ultb.mp3'], s2: ['voice/evoker_s2.mp3','voice/evoker_s2b.mp3'], s3: ['voice/evoker_s3.mp3','voice/evoker_s3b.mp3'], card: 'voice/evoker_card.mp3', attack: 'voice/evoker_attack.mp3', move: 'voice/evoker_move.mp3' },
    piglin_priest: { s1: ['voice/piglin_priest_s1.mp3','voice/piglin_priest_s1b.mp3'], ult: ['voice/piglin_priest_ult.mp3','voice/piglin_priest_ultb.mp3'], s2: ['voice/piglin_priest_s2.mp3','voice/piglin_priest_s2b.mp3'], s3: ['voice/piglin_priest_s3.mp3','voice/piglin_priest_s3b.mp3'], card: 'voice/piglin_priest_card.mp3', attack: 'voice/piglin_priest_attack.mp3', move: 'voice/piglin_priest_move.mp3' },
    blood_abyss: { s1: ['voice/blood_abyss_s1.mp3','voice/blood_abyss_s1b.mp3'], ult: ['voice/blood_abyss_ult.mp3','voice/blood_abyss_ultb.mp3'], s2: ['voice/blood_abyss_s2.mp3','voice/blood_abyss_s2b.mp3'], s3: ['voice/blood_abyss_s3.mp3','voice/blood_abyss_s3b.mp3'], card: 'voice/blood_abyss_card.mp3', attack: 'voice/blood_abyss_attack.mp3', move: 'voice/blood_abyss_move.mp3' },
    a_camp: { s1: ['voice/a_camp_s1.mp3','voice/a_camp_s1b.mp3'], ult: ['voice/a_camp_ult.mp3','voice/a_camp_ultb.mp3'], s2: ['voice/a_camp_s2.mp3','voice/a_camp_s2b.mp3'], s3: ['voice/a_camp_s3.mp3','voice/a_camp_s3b.mp3'], card: 'voice/a_camp_card.mp3', attack: 'voice/a_camp_attack.mp3', move: 'voice/a_camp_move.mp3' },
    wither: { s1: ['voice/wither_s1.mp3','voice/wither_s1b.mp3'], ult: ['voice/wither_ult.mp3','voice/wither_ultb.mp3'], s2: ['voice/wither_s2.mp3','voice/wither_s2b.mp3'], s3: ['voice/wither_s3.mp3','voice/wither_s3b.mp3'], card: 'voice/wither_card.mp3', attack: 'voice/wither_attack.mp3', move: 'voice/wither_move.mp3' },
    entity303: { s1: ['voice/entity303_s1.mp3','voice/entity303_s1b.mp3'], ult: ['voice/entity303_ult.mp3','voice/entity303_ultb.mp3'], s2: ['voice/entity303_s2.mp3','voice/entity303_s2b.mp3'], s3: ['voice/entity303_s3.mp3','voice/entity303_s3b.mp3'], card: 'voice/entity303_card.mp3', attack: 'voice/entity303_attack.mp3', move: 'voice/entity303_move.mp3' },
    // v33.63 用户视频原声：蝶二 4 句（含大招斩杀）、蝶四 4 句（含击杀语音）
    lidie4:             { s1: ['voice/lidie4_s1.mp3', 'voice/lidie4_s1b.mp3'], s2: 'voice/lidie4_s2.mp3', s3: 'voice/lidie4_s3.mp3', ult: 'voice/lidie4_ult.mp3', kill: 'voice/lidie4_kill.mp3' },
    lidie2:             { s1: ['voice/lidie2_s1.mp3', 'voice/lidie2_s1b.mp3'], s2: ['voice/lidie2_s2.mp3', 'voice/lidie2_s2b.mp3'], s3: 'voice/lidie2_s3.mp3', ult: 'voice/lidie2_ult.mp3' },
    twilight_lich: { s1: ['voice/twilight_lich_s1.mp3','voice/twilight_lich_s1b.mp3'], ult: ['voice/twilight_lich_ult.mp3','voice/twilight_lich_ultb.mp3'], s2: ['voice/twilight_lich_s2.mp3','voice/twilight_lich_s2b.mp3'], s3: ['voice/twilight_lich_s3.mp3','voice/twilight_lich_s3b.mp3'], card: 'voice/twilight_lich_card.mp3', attack: 'voice/twilight_lich_attack.mp3', move: 'voice/twilight_lich_move.mp3' },
    illusionist: { s1: ['voice/illusionist_s1.mp3','voice/illusionist_s1b.mp3'], ult: ['voice/illusionist_ult.mp3','voice/illusionist_ultb.mp3'], s2: ['voice/illusionist_s2.mp3','voice/illusionist_s2b.mp3'], s3: ['voice/illusionist_s3.mp3','voice/illusionist_s3b.mp3'], card: 'voice/illusionist_card.mp3', attack: 'voice/illusionist_attack.mp3', move: 'voice/illusionist_move.mp3' },
    sha: { s1: ['voice/sha_s1.mp3','voice/sha_s1b.mp3'], ult: ['voice/sha_ult.mp3','voice/sha_ultb.mp3'], s2: ['voice/sha_s2.mp3','voice/sha_s2b.mp3'], s3: ['voice/sha_s3.mp3','voice/sha_s3b.mp3'], card: 'voice/sha_card.mp3', attack: 'voice/sha_attack.mp3', move: 'voice/sha_move.mp3' },
    baizhou: { s1: ['voice/baizhou_s1.mp3','voice/baizhou_s1b.mp3'], ult: ['voice/baizhou_ult.mp3','voice/baizhou_ultb.mp3'], s2: ['voice/baizhou_s2.mp3','voice/baizhou_s2b.mp3'], s3: ['voice/baizhou_s3.mp3','voice/baizhou_s3b.mp3'], card: 'voice/baizhou_card.mp3', attack: 'voice/baizhou_attack.mp3', move: 'voice/baizhou_move.mp3' },
    drowned_king: { s1: ['voice/drowned_king_s1.mp3','voice/drowned_king_s1b.mp3'], ult: ['voice/drowned_king_ult.mp3','voice/drowned_king_ultb.mp3'], s2: ['voice/drowned_king_s2.mp3','voice/drowned_king_s2b.mp3'], s3: ['voice/drowned_king_s3.mp3','voice/drowned_king_s3b.mp3'], card: 'voice/drowned_king_card.mp3', attack: 'voice/drowned_king_attack.mp3', move: 'voice/drowned_king_move.mp3' },
    // v34.34 溺尸王（战神之刃）独立角色：沿用此前提供的溺尸王语音资源
    drowned_king_wargod: { s1: ['voice/drowned_king_s1.mp3','voice/drowned_king_s1b.mp3'], ult: ['voice/drowned_king_ult.mp3','voice/drowned_king_ultb.mp3'], s2: ['voice/drowned_king_s2.mp3','voice/drowned_king_s2b.mp3'], s3: ['voice/drowned_king_s3.mp3','voice/drowned_king_s3b.mp3'], card: 'voice/drowned_king_card.mp3', attack: 'voice/drowned_king_attack.mp3', move: 'voice/drowned_king_move.mp3' },
    // v34.35 死灵骑士 / Him（动画人生）：沿用暗色与雷电角色既有语音文件
    necro_knight: { s1: ['voice/blood_abyss_s1.mp3','voice/blood_abyss_s1b.mp3'], ult: ['voice/blood_abyss_ult.mp3','voice/blood_abyss_ultb.mp3'], s2: ['voice/blood_abyss_s2.mp3','voice/blood_abyss_s2b.mp3'], s3: ['voice/blood_abyss_s3.mp3','voice/blood_abyss_s3b.mp3'], card: 'voice/blood_abyss_card.mp3', attack: 'voice/blood_abyss_attack.mp3', move: 'voice/blood_abyss_move.mp3' },
    him_anim: { s1: ['voice/entity303_s1.mp3','voice/entity303_s1b.mp3'], ult: ['voice/entity303_ult.mp3','voice/entity303_ultb.mp3'], s2: ['voice/entity303_s2.mp3','voice/entity303_s2b.mp3'], s3: ['voice/entity303_s3.mp3','voice/entity303_s3b.mp3'], card: 'voice/entity303_card.mp3', attack: 'voice/entity303_attack.mp3', move: 'voice/entity303_move.mp3' },
    // v1.0.2 血眼Herobrine（复用暗黑系语音）/ 掠夺者之王（复用村长/掠夺者系语音），不新增语音资源
    herobrine_blood: { s1: ['voice/blood_abyss_s1.mp3','voice/blood_abyss_s1b.mp3'], ult: ['voice/blood_abyss_ult.mp3','voice/blood_abyss_ultb.mp3'], s2: ['voice/blood_abyss_s2.mp3','voice/blood_abyss_s2b.mp3'], s3: ['voice/blood_abyss_s3.mp3','voice/blood_abyss_s3b.mp3'], card: 'voice/blood_abyss_card.mp3', attack: 'voice/blood_abyss_attack.mp3', move: 'voice/blood_abyss_move.mp3' },
    pillager_king: { s1: ['voice/villager_king_s1.mp3','voice/villager_king_s1b.mp3'], ult: ['voice/villager_king_ult.mp3','voice/villager_king_ultb.mp3'], s2: ['voice/villager_king_s2.mp3','voice/villager_king_s2b.mp3'], s3: ['voice/villager_king_s3.mp3','voice/villager_king_s3b.mp3'], card: 'voice/villager_king_card.mp3', attack: 'voice/villager_king_attack.mp3', move: 'voice/villager_king_move.mp3' },
    ice_mage: { s1: ['voice/ice_mage_s1.mp3','voice/ice_mage_s1b.mp3'], ult: ['voice/ice_mage_ult.mp3','voice/ice_mage_ultb.mp3'], s2: ['voice/ice_mage_s2.mp3','voice/ice_mage_s2b.mp3'], s3: ['voice/ice_mage_s3.mp3','voice/ice_mage_s3b.mp3'], card: 'voice/ice_mage_card.mp3', attack: 'voice/ice_mage_attack.mp3', move: 'voice/ice_mage_move.mp3' },
    druid: { s1: ['voice/druid_s1.mp3','voice/druid_s1b.mp3'], ult: ['voice/druid_ult.mp3','voice/druid_ultb.mp3'], s2: ['voice/druid_s2.mp3','voice/druid_s2b.mp3'], s3: ['voice/druid_s3.mp3','voice/druid_s3b.mp3'], card: 'voice/druid_card.mp3', attack: 'voice/druid_attack.mp3', move: 'voice/druid_move.mp3' },
    wanderer: { s1: ['voice/wanderer_s1.mp3','voice/wanderer_s1b.mp3'], ult: ['voice/wanderer_ult.mp3','voice/wanderer_ultb.mp3'], s2: ['voice/wanderer_s2.mp3','voice/wanderer_s2b.mp3'], s3: ['voice/wanderer_s3.mp3','voice/wanderer_s3b.mp3'], card: 'voice/wanderer_card.mp3', attack: 'voice/wanderer_attack.mp3', move: 'voice/wanderer_move.mp3' },
    creeper: { s1: ['voice/creeper_s1.mp3','voice/creeper_s1b.mp3'], ult: ['voice/creeper_ult.mp3','voice/creeper_ultb.mp3'], s2: ['voice/creeper_s2.mp3','voice/creeper_s2b.mp3'], s3: ['voice/creeper_s3.mp3','voice/creeper_s3b.mp3'], card: 'voice/creeper_card.mp3', attack: 'voice/creeper_attack.mp3', move: 'voice/creeper_move.mp3' },
    zui_ye: { s1: ['voice/zui_ye_s1.mp3','voice/zui_ye_s1b.mp3'], ult: ['voice/zui_ye_ult.mp3','voice/zui_ye_ultb.mp3'], s2: ['voice/zui_ye_s2.mp3','voice/zui_ye_s2b.mp3'], s3: ['voice/zui_ye_s3.mp3','voice/zui_ye_s3b.mp3'], card: 'voice/zui_ye_card.mp3', attack: 'voice/zui_ye_attack.mp3', move: 'voice/zui_ye_move.mp3' },
    ender_dragon: { s1: ['voice/ender_dragon_s1.mp3','voice/ender_dragon_s1b.mp3'], ult: ['voice/ender_dragon_ult.mp3','voice/ender_dragon_ultb.mp3'], s2: ['voice/ender_dragon_s2.mp3','voice/ender_dragon_s2b.mp3'], s3: ['voice/ender_dragon_s3.mp3','voice/ender_dragon_s3b.mp3'], card: 'voice/ender_dragon_card.mp3', attack: 'voice/ender_dragon_attack.mp3', move: 'voice/ender_dragon_move.mp3' },
    mr_colder: { s1: ['voice/mr_colder_s1.mp3','voice/mr_colder_s1b.mp3'], ult: ['voice/mr_colder_ult.mp3','voice/mr_colder_ultb.mp3'], s2: ['voice/mr_colder_s2.mp3','voice/mr_colder_s2b.mp3'], s3: ['voice/mr_colder_s3.mp3','voice/mr_colder_s3b.mp3'], card: 'voice/mr_colder_card.mp3', attack: 'voice/mr_colder_attack.mp3', move: 'voice/mr_colder_move.mp3' },
    villager_king: { s1: ['voice/villager_king_s1.mp3','voice/villager_king_s1b.mp3'], ult: ['voice/villager_king_ult.mp3','voice/villager_king_ultb.mp3'], s2: ['voice/villager_king_s2.mp3','voice/villager_king_s2b.mp3'], s3: ['voice/villager_king_s3.mp3','voice/villager_king_s3b.mp3'], card: 'voice/villager_king_card.mp3', attack: 'voice/villager_king_attack.mp3', move: 'voice/villager_king_move.mp3' },
    puffer_joe: { s1: ['voice/puffer_joe_s1.mp3','voice/puffer_joe_s1b.mp3'], ult: ['voice/puffer_joe_ult.mp3','voice/puffer_joe_ultb.mp3'], s2: ['voice/puffer_joe_s2.mp3','voice/puffer_joe_s2b.mp3'], s3: ['voice/puffer_joe_s3.mp3','voice/puffer_joe_s3b.mp3'], card: 'voice/puffer_joe_card.mp3', attack: 'voice/puffer_joe_attack.mp3', move: 'voice/puffer_joe_move.mp3' },
    mustard: { s1: ['voice/mustard_s1.mp3','voice/mustard_s1b.mp3'], ult: ['voice/mustard_ult.mp3','voice/mustard_ultb.mp3'], s2: ['voice/mustard_s2.mp3','voice/mustard_s2b.mp3'], s3: ['voice/mustard_s3.mp3','voice/mustard_s3b.mp3'], card: 'voice/mustard_card.mp3', attack: 'voice/mustard_attack.mp3', move: 'voice/mustard_move.mp3' },
    wither_storm_boss: { s1: ['voice/wither_storm_boss_s1.mp3','voice/wither_storm_boss_s1b.mp3'], ult: ['voice/wither_storm_boss_ult.mp3','voice/wither_storm_boss_ultb.mp3'], s2: ['voice/wither_storm_boss_s2.mp3','voice/wither_storm_boss_s2b.mp3'], s3: ['voice/wither_storm_boss_s3.mp3','voice/wither_storm_boss_s3b.mp3'], card: 'voice/wither_storm_boss_card.mp3', attack: 'voice/wither_storm_boss_attack.mp3', move: 'voice/wither_storm_boss_move.mp3' },
    execution_dragon: { s1: ['voice/execution_dragon_s1.mp3','voice/execution_dragon_s1b.mp3'], ult: ['voice/execution_dragon_ult.mp3','voice/execution_dragon_ultb.mp3'], s2: ['voice/execution_dragon_s2.mp3','voice/execution_dragon_s2b.mp3'], s3: ['voice/execution_dragon_s3.mp3','voice/execution_dragon_s3b.mp3'], card: 'voice/execution_dragon_card.mp3', attack: 'voice/execution_dragon_attack.mp3', move: 'voice/execution_dragon_move.mp3' },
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
  let _bgmVol = 0.38;       // 音乐音量（v33.60 下调，低于角色语音，避免盖住台词）
  let _bgmSrc = null;       // 当前循环源
  let _bgmName = null;      // 当前曲名
  let _bgmRequested = null; // 正在请求的曲名（防同曲重复启动）
  let _bgmPlaylist = null;  // v33.63 当前轮播歌单
  let _bgmPlaylistIndex = 0;
  const _voiceBuffers = {};   // path -> AudioBuffer
  const _voiceLoading = {};   // path -> Promise
  let _voiceSrc = null;       // 当前语音源（同一时刻只播一条）
  let _lastVoiceAt = {};      // 同一句台词节流
  let _lastAnyVoiceAt = 0;    // v33.64 全局语音冷却：任意角色台词之间至少间隔，避免频繁开口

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
    _bgmPlaylist = null; _bgmPlaylistIndex = 0;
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

  // v33.63 轮播内部播放：playlist 存在时单曲不循环，播完自动切下一首
  function _startBgmTrack(name, playlist, opts, reqToken) {
    loadMusic(name).then(function(buf) {
      if (!buf || reqToken !== _bgmRequested) return; // 期间已切换别的曲子
      var old = _bgmSrc;
      _bgmSrc = null; _bgmName = null;
      if (old && musicGain && opts.fade > 0 && ctx) {
        var t0 = ctx.currentTime;
        musicGain.gain.cancelScheduledValues(t0);
        musicGain.gain.setValueAtTime(Math.max(0.0001, musicGain.gain.value), t0);
        musicGain.gain.linearRampToValueAtTime(0.0001, t0 + opts.fade);
        setTimeout(function() { try { old.stop(); } catch (e) {} }, opts.fade * 1000 + 60);
      } else if (old) {
        try { old.stop(); } catch (e) {}
      }
      var src = ctx.createBufferSource();
      src.buffer = buf; src.loop = !playlist;
      src.connect(musicGain);
      var now = ctx.currentTime;
      musicGain.gain.cancelScheduledValues(now);
      musicGain.gain.setValueAtTime(0.0001, now);
      musicGain.gain.linearRampToValueAtTime(bgmEnabled ? _bgmVol : 0, now + Math.max(0.05, opts.fade));
      if (playlist) {
        src.onended = function() {
          if (_bgmSrc !== src) return; // 已被新歌单/切屏接管
          _bgmPlaylistIndex = (_bgmPlaylistIndex + 1) % playlist.length;
          var next = playlist[_bgmPlaylistIndex];
          _bgmRequested = next;
          _startBgmTrack(next, playlist, { fade: 0.6 }, next);
        };
      }
      try { src.start(); } catch (e) {}
      _bgmSrc = src; _bgmName = name; _bgmRequested = name;
    });
  }

  // 播放背景音乐；默认场景曲播完后轮播李蝶原创曲，同曲不重启
  function playBgm(name, opts) {
    if (!enabled) return;
    if (!ctx) init();
    resume();
    _ensureMusicGain();
    if (!ctx) return;
    opts = opts || {};
    if (opts.volume !== undefined) _bgmVol = opts.volume;
    var playlist = opts.noPlaylist ? null : (BGM_BASE_TRACKS[name] ? [name].concat(BGM_NEW_TRACKS) : null);
    // 同一歌单正在轮播时，重复切屏不从头重启
    if (playlist && _bgmPlaylist && playlist[0] === _bgmPlaylist[0] && playlist.indexOf(_bgmName) >= 0) {
      if (musicGain) musicGain.gain.value = bgmEnabled ? _bgmVol : 0;
      return;
    }
    if (_bgmRequested === name || _bgmName === name) {
      if (musicGain) musicGain.gain.value = bgmEnabled ? _bgmVol : 0;
      return;
    }
    _bgmPlaylist = playlist;
    _bgmPlaylistIndex = 0;
    _bgmRequested = name;
    _startBgmTrack(name, playlist, { fade: opts.fade === undefined ? 1.4 : opts.fade }, name);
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

  // 加载角色语音（同一路径并发请求合并，解码后缓存）
  function loadVoice(path) {
    if (_voiceBuffers[path]) return Promise.resolve(_voiceBuffers[path]);
    if (_voiceLoading[path]) return _voiceLoading[path];
    if (!ctx) init();
    if (!ctx) return Promise.resolve(null);
    _voiceLoading[path] = fetch(path)
      .then(function(res) { return res.arrayBuffer(); })
      .then(function(buf) { return ctx.decodeAudioData(buf); })
      .then(function(decoded) { _voiceBuffers[path] = decoded; _voiceLoading[path] = null; return decoded; })
      .catch(function() { _voiceLoading[path] = null; return null; });
    return _voiceLoading[path];
  }

  // 播放角色语音。kind: idle / s1 / s2 / s3 / ult / card / attack / move / kill。
  // v33.60：技能槽为多句数组时随机选一句，尽量避免与上一句相同；语音音量高于 BGM。
  // 语音不覆盖 BGM 音量控制：走 masterGain，并受音效总开关约束。
  var _lastVoicePath = {};    // 每个角色每个技能槽上次播放的路径（避免连续重复）
  var _voiceDuckTimer = null; // v33.61 语音结束后恢复音效音量的定时器
  // v33.61 语音播放期间把音效总线压低，结束再渐入，保证台词不被技能音效盖住
  function duckSfxForVoice(seconds) {
    if (!ctx || !sfxGain) return;
    var now = ctx.currentTime;
    sfxGain.gain.cancelScheduledValues(now);
    sfxGain.gain.setValueAtTime(sfxGain.gain.value, now);
    sfxGain.gain.linearRampToValueAtTime(SFX_DUCK_LEVEL, now + 0.05);
    if (_voiceDuckTimer) clearTimeout(_voiceDuckTimer);
    _voiceDuckTimer = setTimeout(function () {
      if (!ctx || !sfxGain) return;
      var t = ctx.currentTime;
      sfxGain.gain.cancelScheduledValues(t);
      sfxGain.gain.setValueAtTime(sfxGain.gain.value, t);
      sfxGain.gain.linearRampToValueAtTime(1, t + 0.18);
      _voiceDuckTimer = null;
    }, Math.max(180, (seconds || 1.2) * 1000 + 120));
  }
  function playVoice(charId, kind, opts) {
    var lib = VOICE_LIB[charId];
    if (!lib || !enabled) return false;
    var key = kind || 's1';
    // v33.63 击杀语音只有明确登记的角色才播，不回退到一技能台词
    if (key === 'kill' && !lib.kill) return false;
    var entry = lib[key] || lib.s1 || lib.idle;
    if (!entry) return false;
    var path;
    if (Array.isArray(entry)) {
      if (entry.length === 1) path = entry[0];
      else {
        var last = _lastVoicePath[charId + '|' + key];
        var pick = entry[Math.floor(Math.random() * entry.length)];
        if (entry.length > 1 && pick === last) pick = entry[(entry.indexOf(pick) + 1) % entry.length];
        path = pick;
      }
    } else path = entry;
    _lastVoicePath[charId + '|' + key] = path;
    opts = opts || {};
    var now = Date.now();
    // v33.64 同句节流 900ms → 4s，并执行全局冷却：少量出现，不连续开口
    if (!opts.force && now - (_lastVoiceAt[path] || 0) < (opts.throttle || 4000)) return false;
    if (!opts.force && now - _lastAnyVoiceAt < VOICE_GAP_MS) return false;
    if (!ctx) init();
    if (!ctx) return false;
    resume();
    _lastVoiceAt[path] = now;
    _lastAnyVoiceAt = now;
    loadVoice(path).then(function(buf) {
      if (!buf || !ctx) return;
      try { if (_voiceSrc) _voiceSrc.stop(); } catch (e) {}
      var src = ctx.createBufferSource();
      var gain = ctx.createGain();
      src.buffer = buf;
      // v33.61 语音音量提高到 1.45（高于 BGM 0.38，也高于被压低后的技能音效）
      gain.gain.value = opts.volume === undefined ? 1.45 : opts.volume;
      src.connect(gain); gain.connect(masterGain);
      duckSfxForVoice(buf.duration || 1.2); // v33.61 台词期间压低音效，结束后恢复
      src.onended = function() { if (_voiceSrc === src) _voiceSrc = null; };
      try { src.start(); } catch (e) { return; }
      _voiceSrc = src;
    });
    return true;
  }

  function stopVoice() {
    if (!_voiceSrc) return;
    try { _voiceSrc.stop(); } catch (e) {}
    _voiceSrc = null;
    // 提前打断语音时立即恢复音效，避免长时间处于压低状态
    if (_voiceDuckTimer) { clearTimeout(_voiceDuckTimer); _voiceDuckTimer = null; }
    if (ctx && sfxGain) {
      var t = ctx.currentTime;
      sfxGain.gain.cancelScheduledValues(t);
      sfxGain.gain.setValueAtTime(sfxGain.gain.value, t);
      sfxGain.gain.linearRampToValueAtTime(1, t + 0.12);
    }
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
    gain.connect(sfxGain || masterGain); // v33.61 语音播放时统一压低音效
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
    gain.connect(sfxGain || masterGain); // v33.61 语音期间闪避技能音效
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
    gain.connect(sfxGain || masterGain); // v33.61 语音期间闪避技能音效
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
    // v33.58 角色语音
    playVoice, stopVoice,
    // 只读诊断（测试/排障用）
    getBgmState: function() {
      return { name: _bgmName, requested: _bgmRequested, enabled: bgmEnabled, volume: _bgmVol, playlist: _bgmPlaylist ? _bgmPlaylist.slice() : null, playlistIndex: _bgmPlaylistIndex, buffered: Object.keys(_bgmBuffers), lib: Object.keys(BGM_LIB), synth: Object.keys(SYNTH_TRACKS) };
    },
    getVoiceCatalog: function() {
      var out = {};
      Object.keys(VOICE_LIB).forEach(function(k) { out[k] = Object.keys(VOICE_LIB[k]); });
      return out;
    },
    // v33.61 混音诊断：测试用例断言语音/技能音效音量关系
    getMixState: function() {
      return { voiceGain: 1.45, sfxDuck: SFX_DUCK_LEVEL, sfxGain: sfxGain ? sfxGain.gain.value : null,
               voiceGap: VOICE_GAP_MS, voiceThrottle: 4000 };
    }
  };
})();
