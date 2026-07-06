// app.js - 我的世界-破晓 小程序入口
App({
  globalData: {
    // 服务器配置 - 开发时用局域网IP，上线后改为wss域名
    serverHost: 'ws://192.168.30.201:3456',
    // serverHost: 'wss://your-domain.com/ws',

    // 玩家信息
    playerId: null,
    playerName: '玩家',
    gems: 100,
    ownedCharacters: ['steve', 'golem_golden'],
    ownedSkins: ['skin-default'],
    equippedSkin: 'skin-default',
    equippedSkinIcon: '⚔️',

    // 游戏状态
    selectedMode: null,
    selectedCharacter: null,
    isAIGame: false,

    // WebSocket
    ws: null,
    wsConnected: false,
    msgQueue: [],

    // 事件回调
    eventHandlers: {},

    // 音频
    audioEnabled: true
  },

  onLaunch() {
    // 获取本地存储的玩家名
    const name = wx.getStorageSync('playerName');
    if (name) this.globalData.playerName = name;

    const gems = wx.getStorageSync('gems');
    if (gems) this.globalData.gems = gems;

    // 连接WebSocket
    this.connectWS();
  },

  onShow() {
    if (!this.globalData.wsConnected) {
      this.connectWS();
    }
  },

  // ============ WebSocket 管理 ============
  connectWS() {
    const that = this;
    if (this.globalData.ws) {
      try { this.globalData.ws.close(); } catch(e) {}
    }

    console.log('Connecting to', this.globalData.serverHost);

    const ws = wx.connectSocket({
      url: this.globalData.serverHost,
      success() {
        console.log('WS connectSocket called');
      },
      fail(err) {
        console.error('WS connect failed:', err);
        setTimeout(() => that.connectWS(), 3000);
      }
    });

    wx.onSocketOpen(() => {
      console.log('WebSocket connected');
      that.globalData.wsConnected = true;
      that.emit('ws_connected');

      // 发送排队消息
      if (that.globalData.msgQueue.length > 0) {
        that.globalData.msgQueue.forEach(msg => that.sendMsg(msg));
        that.globalData.msgQueue = [];
      }
    });

    wx.onSocketMessage((res) => {
      try {
        const msg = JSON.parse(res.data);
        that.handleMessage(msg);
      } catch (e) {
        console.error('Parse message error:', e);
      }
    });

    wx.onSocketClose(() => {
      console.log('WebSocket closed');
      that.globalData.wsConnected = false;
      that.emit('ws_disconnected');
      setTimeout(() => that.connectWS(), 3000);
    });

    wx.onSocketError((err) => {
      console.error('WebSocket error:', err);
      that.globalData.wsConnected = false;
    });

    this.globalData.ws = ws;
  },

  sendMsg(msg) {
    if (this.globalData.wsConnected) {
      wx.sendSocketMessage({
        data: JSON.stringify(msg),
        fail() {
          this.globalData.msgQueue.push(msg);
        }
      });
    } else {
      this.globalData.msgQueue.push(msg);
    }
  },

  // ============ 消息处理 ============
  handleMessage(msg) {
    const { type, data } = msg;
    console.log('Recv:', type, data);

    switch (type) {
      case 'welcome':
        this.globalData.playerId = data.playerId;
        this.globalData.playerName = data.name || this.globalData.playerName;
        this.globalData.gems = data.gems || this.globalData.gems;
        this.globalData.ownedCharacters = data.ownedCharacters || ['steve'];
        this.globalData.ownedSkins = data.ownedSkins || ['skin-default'];
        this.globalData.equippedSkin = data.equippedSkin || 'skin-default';
        this.emit('welcome', data);
        break;

      case 'name_set':
        this.globalData.playerName = data.name;
        wx.setStorageSync('playerName', data.name);
        this.emit('name_set', data);
        break;

      case 'matchmaking_started':
        this.emit('matchmaking_started', data);
        break;

      case 'matchmaking_status':
        this.emit('matchmaking_status', data);
        break;

      case 'matchmaking_cancelled':
        this.emit('matchmaking_cancelled', data);
        break;

      case 'match_found':
        this.emit('match_found', data);
        break;

      case 'game_start':
        this.emit('game_start', data);
        break;

      case 'game_update':
        this.emit('game_update', data);
        break;

      case 'game_over':
        this.emit('game_over', data);
        break;

      case 'player_dead':
        this.emit('player_dead', data);
        break;

      case 'rejoin_success':
        this.emit('rejoin_success', data);
        break;

      case 'rejoin_failed':
        this.emit('rejoin_failed', data);
        break;

      case 'error':
        this.emit('error', data);
        wx.showToast({ title: data.message || '未知错误', icon: 'none', duration: 2000 });
        break;

      case 'shop_data':
        this.emit('shop_data', data);
        break;

      case 'purchase_success':
        this.globalData.gems = data.gems;
        this.emit('purchase_success', data);
        break;

      case 'character_selected':
        this.emit('character_selected', data);
        break;

      case 'skin_shop_data':
        this.emit('skin_shop_data', data);
        break;

      case 'skin_purchase_success':
        this.globalData.gems = data.gems;
        this.emit('skin_purchase_success', data);
        break;

      case 'skin_equipped':
        this.globalData.equippedSkin = data.skinId;
        this.emit('skin_equipped', data);
        break;

      case 'chat':
        this.emit('chat', data);
        break;

      case 'ai_thinking':
        this.emit('ai_thinking', data);
        break;

      default:
        this.emit(type, data);
    }
  },

  // ============ 事件系统 ============
  on(event, callback) {
    if (!this.globalData.eventHandlers[event]) {
      this.globalData.eventHandlers[event] = [];
    }
    this.globalData.eventHandlers[event].push(callback);
  },

  off(event, callback) {
    const handlers = this.globalData.eventHandlers[event];
    if (handlers) {
      const idx = handlers.indexOf(callback);
      if (idx >= 0) handlers.splice(idx, 1);
    }
  },

  emit(event, data) {
    const handlers = this.globalData.eventHandlers[event];
    if (handlers) {
      handlers.forEach(cb => {
        try { cb(data); } catch (e) { console.error('Handler error:', e); }
      });
    }
  },

  // ============ 音频系统 ============
  playSound(name) {
    if (!this.globalData.audioEnabled) return;
    // 微信小程序音频 - 使用震动反馈替代部分音效
    const vibrateMap = {
      click: 'type:light',
      attack: 'type:medium',
      crit: 'type:heavy',
      death: 'type:heavy',
      victory: 'type:medium',
      defeat: 'type:light'
    };
    if (vibrateMap[name]) {
      if (name === 'crit' || name === 'death') {
        wx.vibrateLong();
      } else {
        wx.vibrateShort({ type: 'light' });
      }
    }
  },

  toggleAudio() {
    this.globalData.audioEnabled = !this.globalData.audioEnabled;
    return this.globalData.audioEnabled;
  }
});
