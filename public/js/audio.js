/**
 * Minecraft风格卡牌对战游戏 - 音频系统
 * 使用 Web Audio API 生成所有游戏音效，无需外部音频文件
 */
const AudioSystem = (function() {
  let ctx = null;
  let masterGain = null;
  let enabled = true;

  function init() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.3;
      masterGain.connect(ctx.destination);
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
      noise(0.1, 0.3, 2000);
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
      tone(150, 0.1, 'sawtooth', 0.2);
      noise(0.08, 0.15, 500);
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
    
    // 下界合金剑(大招)
    netheriteSword: () => {
      tone(200, 0.2, 'sawtooth', 0.3);
      tone(400, 0.15, 'sawtooth', 0.25, 0.05);
      tone(600, 0.1, 'square', 0.3, 0.1);
      tone(800, 0.1, 'square', 0.2, 0.15);
      noise(0.3, 0.3, 3000);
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
    
    // 时之钟(大招)
    clockOfTime: () => {
      for (let i = 0; i < 3; i++) {
        tone(523, 0.15, 'sine', 0.15, i * 0.2);
        tone(659, 0.15, 'sine', 0.15, i * 0.2 + 0.08);
        tone(784, 0.15, 'sine', 0.15, i * 0.2 + 0.16);
      }
      tone(200, 0.3, 'sawtooth', 0.15, 0.6);
      noise(0.2, 0.2, 2000);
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
      noise(0.2, 0.3, 2000);
      tone(400, 0.1, 'sawtooth', 0.25);
      tone(600, 0.1, 'sawtooth', 0.2, 0.05);
      tone(800, 0.15, 'sawtooth', 0.2, 0.1);
      tone(300, 0.3, 'sawtooth', 0.2, 0.15);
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
    }
  };

  function play(name) {
    if (!enabled) return;
    if (!ctx) init();
    resume();
    if (sounds[name]) {
      sounds[name]();
    }
  }

  function toggle() {
    enabled = !enabled;
    if (enabled && !ctx) init();
    if (masterGain) masterGain.gain.value = enabled ? 0.3 : 0;
    return enabled;
  }

  function isEnabled() {
    return enabled;
  }

  return { init, play, toggle, isEnabled, resume };
})();
