// pages/index/index.js - 首页逻辑
const app = getApp()
const { CHARACTER_DEFINITIONS } = require('../../utils/config.js')

Page({
  data: {
    currentScreen: 'loading',
    loadProgress: 0,
    loadingText: '正在连接服务器...',

    // 玩家信息
    playerName: '玩家',
    gems: 100,
    wsStatusText: '🟡 连接中...',
    wsStatusClass: 'connecting',

    // 角色选择
    characterList: [],
    selectedCharacter: null,
    showOpponentSelect: false,

    // 匹配
    matchStatus: '正在寻找对手',
    matchMode: '',

    // 名字弹窗
    showNameModal: false,
    nameInput: ''
  },

  onLoad() {
    this.setupEventHandlers()
    this.startLoadingAnimation()
  },

  onShow() {
    this.updatePlayerInfo()
  },

  onUnload() {
    this.removeEventHandlers()
  },

  // 更新玩家信息
  updatePlayerInfo() {
    this.setData({
      playerName: app.globalData.playerName,
      gems: app.globalData.gems
    })
  },

  // 加载动画
  startLoadingAnimation() {
    let progress = 0
    const timer = setInterval(() => {
      progress += Math.random() * 15 + 5
      if (progress >= 100) {
        progress = 100
        clearInterval(timer)
        setTimeout(() => {
          if (app.globalData.wsConnected) {
            this.setData({ currentScreen: 'menu' })
          } else {
            this.setData({
              loadingText: '连接失败，正在重试...'
            })
            this.startLoadingAnimation()
          }
        }, 500)
      }
      this.setData({ loadProgress: Math.min(progress, 100) })
    }, 200)
  },

  // ============ 事件处理 ============
  setupEventHandlers() {
    this._handlers = {
      ws_connected: () => {
        this.setData({
          wsStatusText: '🟢 已连接',
          wsStatusClass: 'connected'
        })
        if (this.data.currentScreen === 'loading') {
          setTimeout(() => {
            this.setData({ currentScreen: 'menu' })
          }, 500)
        }
      },
      ws_disconnected: () => {
        this.setData({
          wsStatusText: '🔴 已断开',
          wsStatusClass: 'disconnected'
        })
      },
      welcome: (data) => {
        app.globalData.gems = data.gems || app.globalData.gems
        app.globalData.ownedCharacters = data.ownedCharacters || ['steve']
        app.globalData.ownedSkins = data.ownedSkins || ['skin-default']
        app.globalData.equippedSkin = data.equippedSkin || 'skin-default'
        this.updatePlayerInfo()
        this.buildCharacterList()
      },
      matchmaking_started: (data) => {
        this.setData({
          currentScreen: 'matching',
          matchStatus: '正在寻找对手',
          matchMode: this.getModeText(data.mode)
        })
      },
      matchmaking_status: (data) => {
        this.setData({
          matchStatus: data.message || '正在寻找对手'
        })
      },
      matchmaking_cancelled: () => {
        this.setData({ currentScreen: 'character' })
      },
      match_found: (data) => {
        // 跳转到游戏页面
        app.globalData.selectedMode = data.mode
        app.globalData.isAIGame = data.isAI || false
        wx.redirectTo({ url: '/pages/game/game' })
      },
      character_selected: (data) => {
        app.globalData.selectedCharacter = data.character
      },
      error: (data) => {
        if (data.message) {
          wx.showToast({ title: data.message, icon: 'none' })
        }
      }
    }

    Object.keys(this._handlers).forEach(event => {
      app.on(event, this._handlers[event])
    })
  },

  removeEventHandlers() {
    if (this._handlers) {
      Object.keys(this._handlers).forEach(event => {
        app.off(event, this._handlers[event])
      })
    }
  },

  // ============ 构建角色列表 ============
  buildCharacterList() {
    const owned = app.globalData.ownedCharacters
    const list = Object.values(CHARACTER_DEFINITIONS).map(char => {
      const ownedFlag = owned.includes(char.id)
      const rarityText = { common: '普通', rare: '稀有', epic: '史诗', legendary: '传说' }
      return {
        id: char.id,
        name: char.name,
        icon: char.icon,
        rarity: char.rarity,
        rarityText: rarityText[char.rarity] || char.rarity,
        hp: char.hp,
        attack: char.attack,
        moveRange: char.moveRange,
        class: char.class,
        owned: ownedFlag
      }
    })
    this.setData({ characterList: list })
  },

  // ============ 页面切换 ============
  showScreen(e) {
    const screen = e.currentTarget.dataset.screen || 'menu'
    app.playSound('click')
    this.setData({ currentScreen: screen })
  },

  showModeSelect() {
    app.playSound('click')
    this.setData({
      currentScreen: 'mode',
      showOpponentSelect: false,
      selectedCharacter: null
    })
  },

  goShop() {
    app.playSound('click')
    wx.navigateTo({ url: '/pages/shop/shop?type=character' })
  },

  goSkinShop() {
    app.playSound('click')
    wx.navigateTo({ url: '/pages/shop/shop?type=skin' })
  },

  goRules() {
    app.playSound('click')
    wx.navigateTo({ url: '/pages/rules/rules' })
  },

  // ============ 模式选择 ============
  selectMode(e) {
    const mode = e.currentTarget.dataset.mode
    app.playSound('click')
    app.globalData.selectedMode = mode
    this.buildCharacterList()
    this.setData({
      currentScreen: 'character',
      selectedCharacter: null,
      showOpponentSelect: false
    })
  },

  // ============ 角色选择 ============
  selectCharacter(e) {
    const id = e.currentTarget.dataset.id
    const owned = e.currentTarget.dataset.owned === 'true' || e.currentTarget.dataset.owned === true
    if (!owned) {
      wx.showToast({ title: '未拥有该角色', icon: 'none' })
      return
    }
    app.playSound('click')
    this.setData({
      selectedCharacter: id,
      showOpponentSelect: true
    })
  },

  confirmCharacter() {
    if (!this.data.selectedCharacter) return
    app.sendMsg({
      type: 'select_character',
      data: { character: this.data.selectedCharacter }
    })
    this.setData({ showOpponentSelect: true })
  },

  // ============ 开始游戏 ============
  startGame(e) {
    const isAI = e.currentTarget.dataset.ai === 'true' || e.currentTarget.dataset.ai === true
    app.playSound('click')
    app.globalData.isAIGame = isAI

    const mode = app.globalData.selectedMode
    if (isAI) {
      // AI对战 - 直接请求创建AI游戏
      app.sendMsg({
        type: 'create_ai_game',
        data: {
          mode: mode,
          character: this.data.selectedCharacter
        }
      })
    } else {
      // 真人对战 - 加入匹配队列
      app.sendMsg({
        type: 'start_matchmaking',
        data: {
          mode: mode,
          character: this.data.selectedCharacter
        }
      })
    }
  },

  // ============ 取消匹配 ============
  cancelMatch() {
    app.playSound('click')
    app.sendMsg({ type: 'cancel_matchmaking', data: {} })
    this.setData({ currentScreen: 'character' })
  },

  // ============ 名字设置 ============
  openNameModal() {
    this.setData({
      showNameModal: true,
      nameInput: this.data.playerName
    })
  },

  closeNameModal() {
    this.setData({ showNameModal: false })
  },

  onNameInput(e) {
    this.setData({ nameInput: e.detail.value })
  },

  saveName() {
    const name = this.data.nameInput.trim()
    if (!name) {
      wx.showToast({ title: '请输入名字', icon: 'none' })
      return
    }
    app.globalData.playerName = name
    app.sendMsg({ type: 'set_name', data: { name } })
    this.setData({
      showNameModal: false,
      playerName: name
    })
  },

  // ============ 工具函数 ============
  getModeText(mode) {
    const map = { '1v1': '1v1对战', '2v2': '2v2配合', 'ffa': '4人乱斗' }
    return map[mode] || mode
  }
})
