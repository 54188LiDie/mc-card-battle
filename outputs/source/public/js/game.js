/**
 * Minecraft风格卡牌对战游戏 - 前端游戏逻辑
 */
(function() {
  'use strict';

  // ============ 全局状态 ============
  const State = {
    ws: null,
    playerId: null,
    playerName: '玩家',
    gems: 100,
    ownedCharacters: [],
    ownedSkins: ['skin_default'],
    equippedSkin: 'skin_default',
    equippedSkinIcon: '🧙',
    selectedMode: null,
    selectedCharacter: null,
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
    zoomLevel: 1,
    cellSize: 50,
    panX: 0,
    panY: 0,
    
    // 回合计时器
    turnTimeLeft: 20,
    _turnTimerInterval: null,
    _turnTimerStart: 0
  };

  // ============ 工具函数 ============
  function $(id) { return document.getElementById(id); }
  function $$(sel) { return document.querySelectorAll(sel); }

  function showToast(msg, type = '') {
    const toast = $('toast');
    toast.textContent = msg;
    toast.className = 'toast show ' + type;
    setTimeout(() => toast.className = 'toast', 2500);
  }

  function showScreen(id) {
    $$('.screen').forEach(s => s.classList.remove('active'));
    $(id).classList.add('active');
    AudioSystem.play('click');
  }

  function manhattanDist(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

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

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${location.host}`;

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

    State.ws = new WebSocket(wsUrl);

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
        indicator.textContent = '🟢 已连接';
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
      console.log(`[WS] Disconnected (code:${event.code}), reconnecting...`);
      const indicator = $('ws-status');
      if (indicator) {
        indicator.textContent = '🔴 重连中...';
        indicator.className = 'ws-status disconnected';
      }
      scheduleReconnect();
    };

    State.ws.onerror = (err) => {
      console.error('[WS] Error:', err);
      // 更新UI让用户知道出错（onerror不一定触发onclose，如DNS失败）
      const indicator = $('ws-status');
      if (indicator) {
        indicator.textContent = '🔴 连接错误';
        indicator.className = 'ws-status disconnected';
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

  // ============ 消息处理 ============
  function handleMessage(msg) {
    switch (msg.type) {
      case 'welcome':
        // 游戏中重连时不覆盖游戏状态
        if (!State._gameActive) {
          State.playerId = msg.data.playerId;
          State.gems = msg.data.gems;
          State.ownedCharacters = msg.data.ownedCharacters;
          if (msg.data.ownedSkins) State.ownedSkins = msg.data.ownedSkins;
          if (msg.data.equippedSkin) {
            State.equippedSkin = msg.data.equippedSkin;
            State.equippedSkinIcon = getSkinIcon(msg.data.equippedSkin);
          }
        }
        updatePlayerInfo();
        break;

      case 'name_set':
        State.playerName = msg.data.name;
        $('player-name-display').textContent = State.playerName;
        break;

      case 'matchmaking_started':
        $('match-mode').textContent = modeName(State.selectedMode);
        showScreen('matching');
        break;

      case 'matchmaking_status':
        $('match-status').textContent = `等待中... (${msg.data.current}/${msg.data.required})`;
        break;

      case 'matchmaking_cancelled':
        showScreen('mode-select');
        break;

      case 'match_found':
        AudioSystem.play('matchFound');
        $('opponent-select').style.display = 'none';
        break;

      case 'game_start':
        onGameStart(msg.data);
        break;

      case 'game_update':
        onGameUpdate(msg.data);
        break;

      case 'game_over':
        onGameOver(msg.data);
        break;

      case 'rejoin_success':
        // 重连成功，恢复游戏状态
        onGameStart(msg.data);
        showToast('已重新连接！', 'success');
        break;

      case 'rejoin_failed':
        showToast('无法恢复游戏，返回主菜单', 'error');
        returnToMenu();
        break;

      case 'error':
        showToast(msg.data.message, 'error');
        break;

      case 'shop_data':
        renderShop(msg.data);
        break;

      case 'purchase_success':
        AudioSystem.play('purchase');
        State.gems = msg.data.gems;
        showToast('购买成功!', 'success');
        updatePlayerInfo();
        break;

      case 'character_selected':
        break;

      case 'skin_shop_data':
        renderSkinShop(msg.data);
        break;

      case 'skin_purchase_success':
        AudioSystem.play('purchase');
        State.gems = msg.data.gems;
        showToast('皮肤购买成功!', 'success');
        updatePlayerInfo();
        break;

      case 'skin_equipped':
        State.equippedSkin = msg.data.skinId;
        State.equippedSkinIcon = msg.data.skinIcon;
        showToast(`已装备: ${msg.data.skinName}`, 'success');
        break;

      case 'chat':
        // TODO: 显示聊天
        break;
    }
  }

  // ============ 界面导航 ============
  window.showModeSelect = function() {
    AudioSystem.init();
    AudioSystem.play('click');
    $('opponent-select').style.display = 'none';
    State.selectedCharacter = null;
    showScreen('mode-select');
  };

  window.showShop = function() {
    AudioSystem.play('click');
    send('get_shop', {});
    showScreen('shop-screen');
  };

  window.showSkinShop = function() {
    AudioSystem.play('click');
    send('get_skin_shop', {});
    showScreen('skin-shop-screen');
  };

  window.showRules = function() {
    AudioSystem.play('click');
    showScreen('rules-screen');
  };

  window.showScreen = showScreen;

  function modeName(mode) {
    return { '1v1': '1v1 对战', '2v2': '2v2 配合', 'ffa': '4人乱斗' }[mode] || mode;
  }

  function updatePlayerInfo() {
    $('player-gems').textContent = State.gems;
    $('shop-gems-count').textContent = State.gems;
    $('skin-shop-gems-count').textContent = State.gems;
    $('player-name-display').textContent = State.playerName;
  }

  // ============ 模式选择 ============
  window.selectMode = function(mode) {
    AudioSystem.play('click');
    State.selectedMode = mode;
    State.selectedCharacter = null;
    // 隐藏对手选择（之前可能显示过）
    const oppSelect = $('opponent-select');
    if (oppSelect) oppSelect.style.display = 'none';
    // 重置确认按钮
    const confirmBtn = $('confirm-character');
    if (confirmBtn) confirmBtn.disabled = true;
    // 直接进入角色选择界面
    renderCharacterSelect();
    showScreen('character-select');
  };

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
    
    if (isAI) {
      send('create_ai_game', {
        mode: State.selectedMode,
        character: State.selectedCharacter
      });
    } else {
      send('matchmaking', {
        mode: State.selectedMode,
        character: State.selectedCharacter
      });
    }
  };

  // ============ 角色选择 ============
  function renderCharacterSelect() {
    const grid = $('character-grid');
    if (!grid) { console.error('character-grid not found'); return; }
    grid.innerHTML = '';
    
    // 确保ownedCharacters有值（防止WebSocket未连接时为空）
    const owned = (State.ownedCharacters && State.ownedCharacters.length > 0)
      ? State.ownedCharacters
      : ['steve', 'alex', 'golem_golden'];
    
    // 角色定义 - 与服务器端 CHARACTER_DEFINITIONS 保持一致
    const characters = [
      { id: 'steve', name: '史蒂夫', rarity: 'common', icon: '⚔️', hp: 25, atk: 3, range: 1, desc: '多技能战士', className: '战士', image: '/public/images/steve.jpg' },
      { id: 'alex', name: '艾利克斯', rarity: 'common', icon: '🏹', hp: 100, atk: 15, range: 3, desc: '远程射手', className: '射手' },
      { id: 'golem_golden', name: '金契傀儡', rarity: 'epic', icon: '🗿', hp: 60, atk: 2, range: 1, desc: '坦克型·多技能', className: '坦克', image: '/public/images/golem.jpg' },
      { id: 'villager', name: '村民', rarity: 'common', icon: '🧑‍🌾', hp: 90, atk: 12, range: 1, desc: '辅助型' },
      { id: 'snow_golem', name: '雪傀儡', rarity: 'common', icon: '⛄', hp: 85, atk: 14, range: 2, desc: '控制型' },
      { id: 'iron_golem', name: '铁傀儡', rarity: 'rare', icon: '🤖', hp: 160, atk: 20, range: 1, desc: '坦克型' },
      { id: 'skeleton', name: '骷髅射手', rarity: 'rare', icon: '💀', hp: 95, atk: 22, range: 3, desc: '远程输出' },
      { id: 'witch', name: '女巫', rarity: 'rare', icon: '🧙', hp: 85, atk: 16, range: 2, desc: '治疗型' },
      { id: 'blaze', name: '烈焰人', rarity: 'rare', icon: '🔥', hp: 100, atk: 24, range: 2, desc: '火系输出' },
      { id: 'enderman', name: '末影人', rarity: 'epic', icon: '👤', hp: 110, atk: 22, range: 2, desc: '高机动刺客' },
      { id: 'creeper', name: '苦力怕', rarity: 'epic', icon: '🟩', hp: 95, atk: 26, range: 1, desc: '爆发型' },
      { id: 'piglin', name: '猪灵', rarity: 'epic', icon: '🐷', hp: 115, atk: 20, range: 1, desc: '增益型' },
      { id: 'guardian', name: '远古守卫者', rarity: 'epic', icon: '🐡', hp: 140, atk: 18, range: 3, desc: '防御型' },
      { id: 'ender_dragon', name: '末影龙', rarity: 'legendary', icon: '🐉', hp: 200, atk: 28, range: 3, desc: '终极存在' },
      { id: 'wither', name: '凋零', rarity: 'legendary', icon: '☠️', hp: 180, atk: 30, range: 2, desc: '毁灭化身' }
    ];
    
    characters.forEach(char => {
      const isOwned = owned.includes(char.id);
      const card = document.createElement('div');
      card.className = 'character-card' + (isOwned ? '' : ' locked');
      if (char.id === State.selectedCharacter) card.classList.add('selected');
      card.dataset.charId = char.id;
      
      // 如果有贴图，显示贴图；否则显示emoji
      const avatarHTML = char.image
        ? `<div class="character-avatar" style="background-image:url('${char.image}');background-size:cover;background-position:center;"></div>`
        : `<div class="character-avatar">${char.icon}</div>`;
      
      const classBadge = char.className ? `<span class="char-class-tag">${char.className}</span>` : '';
      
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
    return { common: '普通', rare: '稀有', epic: '史诗', legendary: '传说' }[r] || r;
  }

  window.confirmCharacter = function() {
    AudioSystem.play('click');
    
    if (!State.selectedCharacter) {
      showToast('请先选择一个角色', 'error');
      return;
    }
    
    // 显示对手选择
    const oppSelect = $('opponent-select');
    if (oppSelect) {
      oppSelect.style.display = 'block';
      // 滚动到对手选择区域
      setTimeout(() => oppSelect.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 100);
    }
    
    showToast('角色已选择！请选择对手类型', 'success');
  };

  window.cancelMatch = function() {
    AudioSystem.play('click');
    send('cancel_matchmaking', {});
  };

  // ============ 游戏开始 ============
  function onGameStart(data) {
    State._gameActive = true;
    State.game.board = data.board;
    State.game.players = data.players;
    State.game.myId = data.myId;
    State.game.myHand = data.myHand;
    State.game.turn = data.turn;
    State.game.currentPlayerId = data.currentPlayerId;
    State.game.roomId = data.roomId;  // 用于重连
    
    showScreen('game-screen');
    renderBoard();
    renderPlayers();
    renderHand();
    renderSkillBar();
    updateTurnInfo();
    updateActionButtons();
    updateSkillBar();
    
    AudioSystem.play('turnChange');
    showTurnTransition();
    startTurnTimer();
  }

  // ============ 渲染棋盘 ============
  function renderBoard() {
    const board = $('game-board');
    board.innerHTML = '';
    
    const cellSize = window.innerWidth < 768 ? (window.innerWidth < 480 ? 32 : 38) : 50;
    State.cellSize = cellSize;
    
    // 设置网格大小
    board.style.gridTemplateColumns = `repeat(8, ${cellSize}px)`;
    
    State.game.board.forEach((row, y) => {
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
      });
    });
    
    renderPieces();
  }

  // ============ 渲染棋子 ============
  function renderPieces() {
    const layer = $('pieces-layer');
    layer.innerHTML = '';
    
    State.game.players.forEach(p => {
      if (!p.alive) return;
      
      const piece = document.createElement('div');
      piece.className = `piece team-${p.team} ${p.id === State.game.currentPlayerId ? 'current' : ''}`;
      piece.id = `piece-${p.id}`;
      piece.style.left = (p.position.x * (State.cellSize + 1)) + 'px';
      piece.style.top = (p.position.y * (State.cellSize + 1)) + 'px';
      piece.style.width = State.cellSize + 'px';
      piece.style.height = State.cellSize + 'px';
      
      const hpPercent = (p.hp / p.maxHp) * 100;
      const pieceBodyHTML = p.characterImage
        ? `<div class="piece-body" style="background-image:url('${p.characterImage}');background-size:cover;background-position:center;border-radius:4px;"></div>`
        : `<div class="piece-body">${getPieceIcon(p)}</div>`;
      
      piece.innerHTML = `
        <div class="piece-hp-bar">
          <div class="piece-hp-fill" style="width:${hpPercent}%"></div>
        </div>
        <div class="piece-charge ${p.chargeLevel > 0 ? 'active' : ''}">⚡</div>
        ${pieceBodyHTML}
        <div class="piece-nickname">${p.name}</div>
        ${p.characterName ? `<div class="piece-char-name">${p.characterName}</div>` : ''}
      `;
      
      piece.onclick = () => onPieceClick(p.id);
      layer.appendChild(piece);
    });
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
    const skinIcons = {
      'skin_default': '🧙', 'skin_alex': '🧝', 'skin_zombie': '🧟',
      'skin_skeleton': '💀', 'skin_creeper': '🟩', 'skin_enderman': '👤',
      'skin_pigman': '🐷', 'skin_blaze': '🔥', 'skin_wither': '☠️',
      'skin_dragon': '🐉', 'skin_villager': '🧑‍🌾', 'skin_golem': '🤖'
    };
    return skinIcons[skinId] || '🧙';
  }

  // ============ 渲染玩家信息栏 ============
  function renderPlayers() {
    const bar = $('players-bar');
    bar.innerHTML = '';
    
    State.game.players.forEach(p => {
      const panel = document.createElement('div');
      panel.className = 'player-panel';
      panel.id = `panel-${p.id}`;
      if (p.id === State.game.currentPlayerId) panel.classList.add('current-turn');
      if (!p.alive) panel.classList.add('dead');
      
      const hpPercent = (p.hp / p.maxHp) * 100;
      
      panel.innerHTML = `
        <div class="player-avatar-small">${getPieceIcon(p)}</div>
        <div class="player-info-mini">
          <span class="player-name-mini">${p.name}</span>
          <div class="player-hp-bar">
            <div class="player-hp-fill" style="width:${hpPercent}%"></div>
            <span class="player-hp-text">${p.hp}/${p.maxHp}</span>
          </div>
        </div>
        <div class="charge-indicator ${p.chargeLevel > 0 ? 'active' : ''}">⚡</div>
      `;
      
      panel.onclick = () => onPlayerPanelClick(p.id);
      bar.appendChild(panel);
    });
  }

  // ============ 渲染手牌 ============
  function renderHand() {
    const handArea = $('hand-area');
    handArea.innerHTML = '';
    
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    
    State.game.myHand.forEach(card => {
      const cardEl = document.createElement('div');
      cardEl.className = `card card-${card.type}`;
      if (State.selectedCardUid === card.uid) cardEl.classList.add('selected');
      if (!isMyTurn) cardEl.classList.add('disabled');
      
      cardEl.innerHTML = `
        <div class="card-rarity-badge rarity-${card.rarity || 'common'}">${rarityLabel(card.rarity)}</div>
        <div class="card-name">${card.name}</div>
        <div class="card-type-icon">${getCardIcon(card)}</div>
        <div class="card-desc">${card.description || ''}</div>
        <div class="card-range">距离:${card.range || 3} ${card.value ? '| 数值:'+card.value : ''}</div>
      `;
      
      // 左键点击 - 选中/取消
      cardEl.onclick = (e) => {
        e.stopPropagation();
        if (!isMyTurn) return;
        onCardClick(card);
      };
      
      // 右键点击 - 显示详情
      cardEl.oncontextmenu = (e) => {
        e.preventDefault();
        showCardDetail(card);
      };
      
      // 手机端长按显示详情
      let touchTimer = null;
      cardEl.addEventListener('touchstart', (e) => {
        touchTimer = setTimeout(() => {
          e.preventDefault();
          showCardDetail(card);
          touchTimer = null;
        }, 500);
      });
      cardEl.addEventListener('touchend', () => {
        if (touchTimer) clearTimeout(touchTimer);
      });
      cardEl.addEventListener('touchmove', () => {
        if (touchTimer) { clearTimeout(touchTimer); touchTimer = null; }
      });
      
      handArea.appendChild(cardEl);
    });
    
    if (State.game.myHand.length === 0) {
      handArea.innerHTML = '<div style="color:#888; padding:30px; font-size:14px;">手牌为空</div>';
    }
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
      'tianji_dragon_cannon': '🐉', 'life_spirit': '✨', 'kill': '⚔️',
      'golden_apple': '🍎', 'heal_potion_1': '🧪', 'heal_potion_2': '🧪', 'milk': '🥛',
      'food': '🍗', 'beacon': '🔮', 'redstone': '🔴', 'ender_thunder': '⚡',
      'chest': '📦', 'telescope': '🔭', 'chest_minecart': '📦', 'jump_crit': '⬆️'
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
    
    if (State.selectedCardUid === card.uid) {
      // 取消选中
      State.selectedCardUid = null;
      State.selectedCard = null;
      State.cardTargetMode = false;
      State.actionMode = null;
      clearHighlights();
      setHint('选择你的行动');
    } else {
      // 选中卡牌
      State.selectedCardUid = card.uid;
      State.selectedCard = card;
      State.cardTargetMode = true;
      State.actionMode = 'card';
      
      // 高亮卡牌范围
      highlightCardRange(card.range || 3);
      setHint(`已选中【${card.name}】：点击金色高亮的目标棋子或角色面板使用 (再次点击卡牌取消)`);
    }
    
    renderHand();
  }

  function showCardDetail(card) {
    const popup = $('card-detail-popup');
    const content = $('card-detail-content');
    
    content.innerHTML = `
      <div class="card-name-large">${card.name}</div>
      <div class="card-type">${getCardIcon(card.type)} ${card.type}</div>
      <div class="card-desc-large">${card.description}</div>
      <div class="card-range-large">使用距离: ${card.range || 3} 格</div>
      ${card.value ? `<div style="margin-top:8px; color:#e85020;">数值: ${card.value}</div>` : ''}
      ${card.duration ? `<div style="color:#8a3ac0;">持续: ${card.duration} 回合</div>` : ''}
    `;
    
    popup.style.display = 'block';
    setTimeout(() => {
      popup.onclick = () => popup.style.display = 'none';
    }, 100);
  }

  // ============ 棋盘交互 ============
  function onCellClick(x, y) {
    // 如果刚刚拖拽了棋盘，不触发点击
    if (hasMovedSinceDown) return;
    
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    if (!isMyTurn) return;
    
    if (State.actionMode === 'move') {
      // 移动
      send('game_action', {
        action: 'move',
        target: { x, y }
      });
      State.actionMode = null;
      clearHighlights();
      AudioSystem.play('move');
    } else if (State.actionMode === 'skill_target' && (State.skillTargetId === 'ender_pearl' || State.skillTargetId === 'grant_shield')) {
      // 末影珍珠/赐盾 - 选择空地块位移
      send('game_action', {
        action: 'use_skill',
        skillId: State.skillTargetId,
        targetX: x,
        targetY: y
      });
      cancelSkillTargeting();
      AudioSystem.play('move');
    } else if (State.actionMode === 'card' && State.selectedCard) {
      // 传送卡牌 - 选择空地块
      if (State.selectedCard.type === 'teleport') {
        send('game_action', {
          action: 'use_card',
          cardUid: State.selectedCardUid,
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
    
    const targetPiece = $(`piece-${playerId}`);
    const targetPanel = $(`panel-${playerId}`);
    const isTargetable = (targetPiece && targetPiece.classList.contains('targetable')) ||
                         (targetPanel && targetPanel.classList.contains('targetable'));
    
    if (State.actionMode === 'attack') {
      // 必须点击高亮的目标才能攻击
      if (!isTargetable) {
        showToast('请点击高亮标记的敌人进行攻击', 'error');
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
      // 必须点击高亮的目标才能使用卡牌
      if (!isTargetable) {
        showToast('请点击高亮标记的目标使用卡牌', 'error');
        return;
      }
      // 使用卡牌
      send('game_action', {
        action: 'use_card',
        cardUid: State.selectedCardUid,
        targetId: playerId
      });
      cancelCardSelection();
    } else if (State.actionMode === 'skill_target_piece') {
      // 飞刀等需要选择目标棋子的技能
      if (!isTargetable && State.skillTargetId === 'flying_knife') {
        showToast('请点击高亮标记的敌人', 'error');
        return;
      }
      send('game_action', {
        action: 'use_skill',
        skillId: State.skillTargetId,
        targetId: playerId
      });
      cancelSkillTargeting();
      AudioSystem.play('attack');
    }
  }

  function onPlayerPanelClick(playerId) {
    onPieceClick(playerId);
  }

  function cancelCardSelection() {
    State.selectedCard = null;
    State.selectedCardUid = null;
    State.cardTargetMode = false;
    State.actionMode = null;
    clearHighlights();
    renderHand();
    updateActionButtons();
    setHint('选择你的行动');
  }

  function cancelSkillTargeting() {
    State.actionMode = null;
    State.skillTargetId = null;
    State.cardTargetMode = false;
    clearHighlights();
    setHint('选择你的行动');
  }

  // ============ 行动模式 ============
  window.setActionMode = function(mode) {
    AudioSystem.play('click');
    
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    if (!isMyTurn) {
      showToast('不是你的回合', 'error');
      return;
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
    
    State.actionMode = mode;
    
    switch (mode) {
      case 'move':
        highlightMoveRange();
        setHint('移动模式：点击蓝色高亮地块进行移动');
        break;
      case 'attack':
        highlightAttackRange();
        setHint('攻击模式：点击红色高亮的敌人棋子或角色面板进行攻击');
        break;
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
      c.classList.remove('move-range', 'attack-range', 'card-range', 'selected-cell');
    });
    $$('.piece').forEach(p => {
      p.classList.remove('targetable', 'highlight');
    });
    $$('.player-panel').forEach(p => {
      p.classList.remove('targetable');
    });
  }

  function highlightMoveRange() {
    clearHighlights();
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    if (!myPlayer) return;
    
    const range = myPlayer.moveRange || 2;
    
    for (let dy = -range; dy <= range; dy++) {
      for (let dx = -range; dx <= range; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (Math.abs(dx) + Math.abs(dy) > range) continue;
        
        const x = myPlayer.position.x + dx;
        const y = myPlayer.position.y + dy;
        
        if (x < 0 || x >= 8 || y < 0 || y >= 8) continue;
        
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
    
    const range = myPlayer.attackRange || 1;
    
    State.game.players.forEach(p => {
      if (!p.alive || p.id === State.game.myId) return;
      if (State.game.mode === '2v2' && p.team === myPlayer.team) return;
      
      const dist = manhattanDist(myPlayer.position, p.position);
      if (dist <= range) {
        const piece = $(`piece-${p.id}`);
        if (piece) piece.classList.add('targetable');
        const panel = $(`panel-${p.id}`);
        if (panel) panel.classList.add('targetable');
      }
    });
  }

  function highlightCardRange(range) {
    clearHighlights();
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    if (!myPlayer) return;
    
    // 高亮范围内的所有棋子
    State.game.players.forEach(p => {
      if (!p.alive) return;
      // 自己也可以是目标(治疗、buff等)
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
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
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
  function updateTurnInfo() {
    $('turn-number').textContent = `第 ${State.game.turn} 回合`;
    const current = State.game.players.find(p => p.id === State.game.currentPlayerId);
    if (current) {
      $('current-turn-name').textContent = current.name + ' 的回合';
    }
    
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    $('end-turn-btn').disabled = !isMyTurn;
    
    // 更新回合计时器显示
    updateTurnTimer();
  }
  
  // ============ 回合计时器 ============
  function startTurnTimer() {
    stopTurnTimer();
    State.turnTimeLeft = 20;
    State._turnTimerStart = Date.now();
    updateTurnTimer();
    
    State._turnTimerInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - State._turnTimerStart) / 1000);
      State.turnTimeLeft = Math.max(0, 20 - elapsed);
      updateTurnTimer();
      
      if (State.turnTimeLeft <= 0) {
        stopTurnTimer();
      }
    }, 200);
  }
  
  function stopTurnTimer() {
    if (State._turnTimerInterval) {
      clearInterval(State._turnTimerInterval);
      State._turnTimerInterval = null;
    }
  }
  
  function updateTurnTimer() {
    const timerEl = $('turn-timer');
    if (!timerEl) return;
    
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    const currentPlayer = State.game.players.find(p => p.id === State.game.currentPlayerId);
    const isAITurn = currentPlayer && currentPlayer.isAI;
    
    const t = State.turnTimeLeft;
    timerEl.textContent = t + 's';
    
    // AI回合标色
    if (isAITurn) {
      timerEl.className = 'turn-timer ai-turn';
    } else if (!isMyTurn) {
      timerEl.className = 'turn-timer enemy-turn';
    } else if (t <= 5) {
      timerEl.className = 'turn-timer urgent';
    } else if (t <= 10) {
      timerEl.className = 'turn-timer warning';
    } else {
      timerEl.className = 'turn-timer';
    }
  }

  function updateActionButtons() {
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    
    const moveBtn = $('btn-move');
    const attackBtn = $('btn-attack');
    const chargeBtn = $('btn-charge');
    
    [moveBtn, attackBtn, chargeBtn].forEach(btn => btn.classList.remove('active'));
    
    if (!isMyTurn || !myPlayer) {
      [moveBtn, attackBtn, chargeBtn].forEach(btn => btn.disabled = true);
      return;
    }
    
    moveBtn.disabled = State.game.actionUsed.move;
    attackBtn.disabled = State.game.actionUsed.attack;
    chargeBtn.disabled = State.game.actionUsed.charge || myPlayer.chargeLevel > 0;
    
    if (State.actionMode === 'move') moveBtn.classList.add('active');
    if (State.actionMode === 'attack') attackBtn.classList.add('active');
  }

  // ============ 技能系统 ============
  function renderSkillBar() {
    const bar = $('skills-bar');
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    
    if (!myPlayer || !myPlayer.alive) {
      bar.style.display = 'none';
      return;
    }
    
    const abilities = myPlayer.characterAbilities || [];
    const ultimate = myPlayer.characterUltimate;
    
    if (abilities.length === 0 && !ultimate) {
      bar.style.display = 'none';
      return;
    }
    
    bar.style.display = 'flex';
    bar.innerHTML = '';
    
    // 渲染普通技能
    abilities.forEach(ability => {
      const cd = (myPlayer.skillCooldowns && myPlayer.skillCooldowns[ability.id]) || 0;
      const btn = document.createElement('button');
      btn.className = 'skill-btn' + (cd > 0 ? ' on-cooldown' : '');
      btn.innerHTML = `
        <span class="skill-icon">${ability.icon || '⚡'}</span>
        <span class="skill-name">${ability.name}</span>
        ${cd > 0 ? `<span class="skill-cd">CD${cd}</span>` : '<span class="skill-cd ready">✓</span>'}
      `;
      btn.title = `${ability.name}\nCD: ${ability.cd}回合\n${ability.description}`;
      btn.onclick = () => useSkill(ability.id);
      bar.appendChild(btn);
    });
    
    // 渲染大招
    if (ultimate) {
      const cd = (myPlayer.skillCooldowns && myPlayer.skillCooldowns[ultimate.id]) || 0;
      const btn = document.createElement('button');
      btn.className = 'skill-btn ultimate' + (cd > 0 ? ' on-cooldown' : '');
      btn.innerHTML = `
        <span class="skill-icon">${ultimate.icon || '💥'}</span>
        <span class="skill-name">${ultimate.name}</span>
        ${cd > 0 ? `<span class="skill-cd">CD${cd}</span>` : '<span class="skill-cd ready">R</span>'}
      `;
      btn.title = `【大招】${ultimate.name}\nCD: ${ultimate.cd}回合\n${ultimate.description}`;
      btn.onclick = () => useSkill(ultimate.id);
      bar.appendChild(btn);
    }
  }
  
  function updateSkillBar() {
    const bar = $('skills-bar');
    if (bar.style.display === 'none') return;
    
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    if (!myPlayer) return;
    
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    
    // 更新每个按钮的CD状态
    const buttons = bar.querySelectorAll('.skill-btn');
    buttons.forEach(btn => {
      const skillName = btn.querySelector('.skill-name').textContent;
      const abilities = myPlayer.characterAbilities || [];
      const ultimate = myPlayer.characterUltimate;
      
      let ability = abilities.find(a => a.name === skillName);
      if (!ability && ultimate && ultimate.name === skillName) ability = ultimate;
      if (!ability) return;
      
      const cd = (myPlayer.skillCooldowns && myPlayer.skillCooldowns[ability.id]) || 0;
      const cdSpan = btn.querySelector('.skill-cd');
      
      if (cd > 0) {
        btn.classList.add('on-cooldown');
        if (cdSpan) { cdSpan.className = 'skill-cd'; cdSpan.textContent = 'CD' + cd; }
      } else if (isMyTurn) {
        btn.classList.remove('on-cooldown');
        if (cdSpan) { cdSpan.className = 'skill-cd ready'; cdSpan.textContent = '✓'; }
      } else {
        btn.classList.add('on-cooldown');
      }
      
      btn.disabled = !isMyTurn || cd > 0;
    });
  }
  
  function useSkill(skillId) {
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    if (!myPlayer) return;
    
    const isMyTurn = State.game.currentPlayerId === State.game.myId;
    if (!isMyTurn) {
      showToast('不是你的回合', 'error');
      return;
    }
    
    const cd = (myPlayer.skillCooldowns && myPlayer.skillCooldowns[skillId]) || 0;
    if (cd > 0) {
      showToast('技能冷却中', 'error');
      return;
    }
    
    // 检查是否被禁用技能
    if (myPlayer.effects && myPlayer.effects.some(e => e.type === 'disable_skill')) {
      showToast('技能被禁用', 'error');
      return;
    }
    
    // 末影珍珠/赐盾需要选择目标位置
    if (skillId === 'ender_pearl' || skillId === 'grant_shield') {
      State.actionMode = 'skill_target';
      State.skillTargetId = skillId;
      State.cardTargetMode = false;
      State.selectedCard = null;
      var hintText = skillId === 'ender_pearl' ? '点击棋盘选择末影珍珠的目标位置（4格内）' : '点击棋盘选择赐盾的位移位置（2格内）';
      setHint(hintText);
      highlightSkillTargets(skillId);
      return;
    }
    
    // 飞刀需要选择目标敌人棋子
    if (skillId === 'flying_knife') {
      State.actionMode = 'skill_target_piece';
      State.skillTargetId = skillId;
      State.selectedCard = null;
      setHint('点击敌人棋子选择飞刀目标（3格内）');
      highlightSkillTargets(skillId);
      return;
    }
    
    // 其他技能直接使用
    AudioSystem.play('click');
    send('game_action', { action: 'use_skill', skillId: skillId });
  }
  
  function highlightSkillTargets(skillId) {
    clearHighlights();
    const myPlayer = State.game.players.find(p => p.id === State.game.myId);
    if (!myPlayer) return;
    const px = myPlayer.position.x;
    const py = myPlayer.position.y;
    
    if (skillId === 'ender_pearl') {
      for (let x = 0; x < 8; x++) {
        for (let y = 0; y < 8; y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist >= 1 && dist <= 4 && (State.game.board[y] && State.game.board[y][x])) {
            highlightCell(x, y, 'move');
          }
        }
      }
    }
    
    if (skillId === 'grant_shield') {
      for (let x = 0; x < 8; x++) {
        for (let y = 0; y < 8; y++) {
          const dist = Math.abs(x - px) + Math.abs(y - py);
          if (dist >= 1 && dist <= 2 && (State.game.board[y] && State.game.board[y][x])) {
            highlightCell(x, y, 'move');
          }
        }
      }
    }
    
    if (skillId === 'flying_knife') {
      State.game.players.forEach(target => {
        if (!target.alive || target.id === myPlayer.id) return;
        const dist = Math.abs(px - target.position.x) + Math.abs(py - target.position.y);
        if (dist <= 3) {
          highlightCell(target.position.x, target.position.y, 'danger');
        }
      });
    }
  }
  
  function handleSkillUsedEvent(d) {
    AudioSystem.play('attack');
    // 显示伤害飘字
    if (d.targets && d.targets.length > 0) {
      d.targets.forEach(t => {
        const target = State.game.players.find(p => p.id === t.id);
        if (target) {
          showFloatText(target.position.x, target.position.y, '-' + t.damage, 'damage');
        }
      });
    }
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
    text.style.color = isMe ? '#17c060' : '#e8b830';
    
    el.classList.remove('show');
    void el.offsetWidth; // 触发重排
    el.classList.add('show');
    
    setTimeout(() => el.classList.remove('show'), 1500);
  }

  // ============ 游戏更新处理 ============
  function onGameUpdate(data) {
    const event = data.event;
    const d = data.data || data;
    
    // 更新游戏状态
    if (d.board) State.game.board = d.board;
    if (d.players) State.game.players = d.players;
    if (d.turn !== undefined) State.game.turn = d.turn;
    if (d.currentPlayerId !== undefined) State.game.currentPlayerId = d.currentPlayerId;
    if (d.myHand !== undefined) State.game.myHand = d.myHand;
    if (d.actionUsed !== undefined) State.game.actionUsed = d.actionUsed;
    if (d.log) State.game.log = d.log;
    
    // 处理不同事件
    switch (event) {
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
        handleTurnChangeEvent(d);
        break;
      case 'skill_used':
        handleSkillUsedEvent(d);
        break;
    }
    
    // 刷新UI
    renderBoard();
    renderPlayers();
    renderHand();
    updateTurnInfo();
    updateActionButtons();
    updateSkillBar();
    updateLog();
  }

  function handleMoveEvent(d) {
    AudioSystem.play('move');
    if (d.terrainEffect) {
      if (d.terrainEffect.type === 'burn') {
        showFloatText(d.playerId, `-${d.terrainEffect.damage}`, 'damage');
        AudioSystem.play('hurt');
      }
    }
  }

  function handleAttackEvent(d) {
    if (d.isCritical) {
      AudioSystem.play('crit');
      showFloatText(d.targetId, `-${d.damage} 暴击!`, 'crit');
      createParticles(d.targetId, 'fire', 15);
    } else {
      AudioSystem.play('attack');
      showFloatText(d.targetId, `-${d.damage}`, 'damage');
      createParticles(d.targetId, 'physical', 8);
    }
    
    // 攻击线特效
    createAttackBeam(d.attackerId, d.targetId);
    
    // 震动效果
    shakeBoard();
  }

  function handleCardEvent(d) {
    AudioSystem.play('cardPlay');
    
    const card = d.card;
    const effect = d.effect || {};
    
    // AI卡牌：显示大型卡牌弹出动画
    const cardPlayer = State.game.players.find(p => p.id === d.playerId);
    if (cardPlayer && cardPlayer.isAI) {
      showAICardPopup(d.playerId, d.targetId, card);
    }
    
    // 根据卡牌ID和类型播放特定效果
    const damageCards = ['tnt', 'tnt_minecart', 'arrow', 'wind_charge', 'pointed_dripstone', 'anvil', 'fire_charge', 'volley', 'firework_crossbow'];
    const healCards = ['golden_apple', 'heal_potion_1', 'heal_potion_2'];
    const controlCards = ['obsidian', 'boat', 'cobweb', 'minecart', 'shulker_bullet'];
    const dotCards = ['lava_bucket', 'sand_gravel', 'flint_and_steel'];
    
    if (card.type === 'damage' || damageCards.includes(card.id)) {
      if (card.id === 'firework_crossbow') {
        AudioSystem.play('explosion');
      } else if (card.id === 'fire_charge') {
        AudioSystem.play('fireball');
      } else {
        AudioSystem.play('attack');
      }
      
      if (effect.damage) {
        const text = effect.trueDamage ? `-${effect.damage} 真伤!` : `-${effect.damage}`;
        const cls = effect.trueDamage ? 'true-damage' : (effect.isCritical ? 'crit' : 'damage');
        showFloatText(d.targetId, text, cls);
        createParticles(d.targetId, 'fire', 15);
      }
      
      // 溅射伤害
      if (effect.splashDamage) {
        effect.splashDamage.forEach(s => {
          showFloatText(s.id, `-${s.damage} 溅射!`, 'damage');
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
      }
    }
    
    else if (card.id === 'water_bucket') {
      AudioSystem.play('shield');
      createParticles(d.targetId, 'heal', 15);
    }
    
    else if (card.id === 'ender_pearl') {
      if (effect.teleport) {
        AudioSystem.play('teleport');
        createParticles(d.playerId, 'physical', 15);
      } else if (effect.chase) {
        AudioSystem.play('attack');
        showFloatText(d.targetId, `-${effect.damage} 追击!`, 'damage');
        createParticles(d.targetId, 'fire', 10);
      } else {
        AudioSystem.play('heal');
        createParticles(d.targetId, 'heal', 8);
      }
    }
    
    else if (card.id === 'dodge') {
      AudioSystem.play('shield');
      createParticles(d.targetId, 'ice', 8);
    }
    
    else if (card.id === 'fishing_rod') {
      AudioSystem.play('attack');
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
      AudioSystem.play('explosion');
      showFloatText(d.targetId, '秒杀!', 'crit');
      createParticles(d.targetId, 'fire', 35);
      shakeBoard();
    }
    
    else if (card.id === 'life_spirit') {
      AudioSystem.play('charge');
      if (effect.instakill) {
        showFloatText(d.targetId, '斩杀!', 'crit');
        createParticles(d.targetId, 'fire', 30);
      }
      if (effect.heal) {
        showFloatText(d.playerId, `+${effect.heal}`, 'heal');
        createParticles(d.playerId, 'heal', 15);
      }
      createParticles(d.playerId, 'fire', 20);
    }
    
    else if (card.id === 'kill') {
      AudioSystem.play('attack');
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
    
    // 显示卡牌使用动画
    showCardUseEffect(d.targetId || d.playerId, card);
  }

  function handleChargeEvent(d) {
    AudioSystem.play('charge');
    createParticles(d.playerId, 'fire', 10);
  }

  function handleAttackBlockedEvent(d) {
    AudioSystem.play('shield');
    showFloatText(d.targetId, '🛡️ 格挡!', 'shield');
    createParticles(d.targetId, 'ice', 10);
  }

  function handleAttackDodgedEvent(d) {
    AudioSystem.play('teleport');
    showFloatText(d.targetId, '闪避!', 'shield');
    createParticles(d.targetId, 'physical', 8);
  }

  function handleTurnChangeEvent(d) {
    AudioSystem.play('turnChange');
    showTurnTransition();
    cancelCardSelection();
    cancelSkillTargeting();
    startTurnTimer();
    removeAIThinkingIndicator();
    const flash = document.createElement('div');
    flash.className = 'turn-flash';
    $('board-container').appendChild(flash);
    setTimeout(() => flash.remove(), 500);
  }

  // AI思考中事件处理
  function handleAIThinkingEvent(d) {
    showAIThinkingIndicator(d.playerName);
  }

  function showAIThinkingIndicator(aiName) {
    let el = document.getElementById('ai-thinking-indicator');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ai-thinking-indicator';
      el.className = 'ai-thinking-indicator';
      $('board-container').appendChild(el);
    }
    el.textContent = '🤔 ' + (aiName || 'AI') + ' 思考中...';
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
  function showFloatText(targetId, text, type) {
    const piece = $(`piece-${targetId}`);
    const panel = $(`panel-${targetId}`);
    
    let x, y;
    if (piece) {
      const rect = piece.getBoundingClientRect();
      const boardRect = $('board-wrapper').getBoundingClientRect();
      x = rect.left - boardRect.left + rect.width / 2;
      y = rect.top - boardRect.top;
    } else if (panel) {
      const rect = panel.getBoundingClientRect();
      const boardRect = $('board-container').getBoundingClientRect();
      x = rect.left - boardRect.left + rect.width / 2;
      y = rect.top - boardRect.top;
    } else {
      return;
    }
    
    const el = document.createElement('div');
    el.className = `float-text ${type}`;
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    
    $('float-text-layer').appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }

  function createParticles(targetId, type, count) {
    const piece = $(`piece-${targetId}`);
    if (!piece) return;
    
    const rect = piece.getBoundingClientRect();
    const boardRect = $('board-wrapper').getBoundingClientRect();
    const cx = rect.left - boardRect.left + rect.width / 2;
    const cy = rect.top - boardRect.top + rect.height / 2;
    
    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = `particle ${type}`;
      p.style.left = cx + 'px';
      p.style.top = cy + 'px';
      
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const dist = 30 + Math.random() * 40;
      p.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
      p.style.setProperty('--dy', Math.sin(angle) * dist + 'px');
      p.style.animation = `particleExplode ${0.5 + Math.random() * 0.3}s forwards`;
      
      $('effects-layer').appendChild(p);
      setTimeout(() => p.remove(), 1000);
    }
  }

  function createAttackBeam(attackerId, targetId) {
    const attacker = $(`piece-${attackerId}`);
    const target = $(`piece-${targetId}`);
    if (!attacker || !target) return;
    
    const aRect = attacker.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    const boardRect = $('board-wrapper').getBoundingClientRect();
    
    const x1 = aRect.left - boardRect.left + aRect.width / 2;
    const y1 = aRect.top - boardRect.top + aRect.height / 2;
    const x2 = tRect.left - boardRect.left + tRect.width / 2;
    const y2 = tRect.top - boardRect.top + tRect.height / 2;
    
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    
    const beam = document.createElement('div');
    beam.className = 'attack-beam';
    beam.style.left = x1 + 'px';
    beam.style.top = y1 + 'px';
    beam.style.width = len + 'px';
    beam.style.transform = `rotate(${angle}deg)`;
    
    $('effects-layer').appendChild(beam);
    setTimeout(() => beam.remove(), 500);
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
    
    // 移除
    setTimeout(() => {
      popup.classList.add('ai-card-popup-out');
      setTimeout(() => popup.remove(), 400);
    }, 1800);
  }

  function createAICardBeam(attackerId, targetId, color) {
    const attacker = $(`piece-${attackerId}`);
    const target = $(`piece-${targetId}`);
    if (!attacker || !target) return;
    
    const aRect = attacker.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    const boardRect = $('board-wrapper').getBoundingClientRect();
    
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
    beam.style.transform = `rotate(${angle}deg)`;
    beam.style.background = `linear-gradient(90deg, ${color}88, ${color}44, transparent)`;
    
    $('effects-layer').appendChild(beam);
    setTimeout(() => beam.remove(), 2000);
  }

  function showCardUseEffect(targetId, card) {
    const piece = $(`piece-${targetId}`);
    if (!piece) return;
    
    const rect = piece.getBoundingClientRect();
    const boardRect = $('board-wrapper').getBoundingClientRect();
    
    const el = document.createElement('div');
    el.className = 'card-use-effect';
    el.textContent = getCardIcon(card.type);
    el.style.left = (rect.left - boardRect.left) + 'px';
    el.style.top = (rect.top - boardRect.top) + 'px';
    
    $('effects-layer').appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  function shakeBoard() {
    const board = $('board-wrapper');
    board.style.transform = `translate(${State.panX + 2}px, ${State.panY + 2}px) scale(${State.zoomLevel})`;
    setTimeout(() => {
      board.style.transform = `translate(${State.panX - 2}px, ${State.panY - 1}px) scale(${State.zoomLevel})`;
    }, 50);
    setTimeout(() => {
      board.style.transform = `translate(${State.panX}px, ${State.panY}px) scale(${State.zoomLevel})`;
    }, 100);
  }

  // ============ 日志 ============
  function updateLog() {
    const content = $('log-content');
    if (!content) return;
    
    content.innerHTML = '';
    State.game.log.slice(-30).forEach(entry => {
      const el = document.createElement('div');
      el.className = 'log-entry';
      if (entry.message) {
        el.textContent = entry.message;
      } else if (entry.action === 'use_card') {
        el.innerHTML = `<span style="color:#e8b830;">[${entry.turn}]</span> ${entry.player} → ${entry.target}: <span style="color:#3acbe8;">${entry.cardName}</span> - ${entry.cardEffect}`;
      }
      content.appendChild(el);
    });
    
    content.scrollTop = content.scrollHeight;
  }

  window.toggleLog = function() {
    AudioSystem.play('click');
    const log = $('battle-log');
    log.style.display = log.style.display === 'none' ? 'flex' : 'none';
  };

  // ============ 缩放控制 ============
  window.zoomBoard = function(factor) {
    State.zoomLevel = Math.max(0.5, Math.min(2.5, State.zoomLevel * factor));
    constrainPan();
    applyZoom();
  };

  window.resetZoom = function() {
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

  function applyZoom() {
    $('board-wrapper').style.transform = `translate(${State.panX}px, ${State.panY}px) scale(${State.zoomLevel})`;
  }

  // 限制平移范围，确保棋盘不会完全拖出可视区域
  function constrainPan() {
    const container = $('board-container');
    const containerW = container.clientWidth;
    const containerH = container.clientHeight;
    const boardW = (State.cellSize + 1) * 8 * State.zoomLevel;
    const boardH = (State.cellSize + 1) * 8 * State.zoomLevel;
    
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
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) hasMovedSinceDown = true;
    State.panX = panStartPanX + dx;
    State.panY = panStartPanY + dy;
    constrainPan();
    applyZoom();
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
  });
  
  boardContainer.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const factor = dist / pinchDist;
      State.zoomLevel = Math.max(0.5, Math.min(2.5, State.zoomLevel * factor));
      pinchDist = dist;
      constrainPan();
      applyZoom();
    } else if (e.touches.length === 1 && touchPanStart) {
      const dx = e.touches[0].clientX - touchPanStart.x;
      const dy = e.touches[0].clientY - touchPanStart.y;
      State.panX = touchPanStartPan.x + dx;
      State.panY = touchPanStartPan.y + dy;
      constrainPan();
      applyZoom();
    }
  }, { passive: false });
  
  boardContainer.addEventListener('touchend', () => {
    touchPanStart = null;
    touchPanStartPan = null;
  });

  // 滚轮缩放 - 以鼠标位置为中心
  boardContainer.addEventListener('wheel', (e) => {
    e.preventDefault();
    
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
    applyZoom();
  }, { passive: false });

  // ============ 游戏结束 ============
  function onGameOver(data) {
    State._gameActive = false;
    stopTurnTimer();
    const myResult = data.results.find(r => r.id === State.game.myId);
    const isWin = myResult && myResult.isWinner;
    
    $('victory-title').textContent = isWin ? '胜利!' : '失败...';
    $('victory-title').style.color = isWin ? '#e8b830' : '#888';
    
    // 显示统计
    const statsEl = $('victory-stats');
    statsEl.innerHTML = '';
    
    data.results.forEach(r => {
      const row = document.createElement('div');
      row.className = 'stat-row';
      row.innerHTML = `
        <span class="stat-label">${r.name} ${r.isWinner ? '👑' : ''}</span>
        <span class="stat-value">伤害:${r.damageDealt} 击杀:${r.kills}</span>
      `;
      statsEl.appendChild(row);
    });
    
    // 显示奖励
    const gemsEl = $('victory-gems');
    if (myResult && myResult.gems > 0) {
      gemsEl.innerHTML = `💎 +${myResult.gems} 绿宝石`;
      State.gems += myResult.gems;
      updatePlayerInfo();
      AudioSystem.play('victory');
    } else {
      gemsEl.innerHTML = '无奖励';
      if (!isWin) AudioSystem.play('defeat');
    }
    
    showScreen('victory-screen');
  }

  window.returnToMenu = function() {
    AudioSystem.play('click');
    stopTurnTimer();
    State._gameActive = false;
    State.game = {
      board: null, players: [], myId: null, myHand: [],
      turn: 1, currentPlayerId: null,
      actionUsed: { move: false, attack: false, card: false, charge: false },
      log: []
    };
    State.actionMode = null;
    State.selectedCard = null;
    State.selectedCardUid = null;
    showScreen('main-menu');
  };

  window.quickRestart = function() {
    AudioSystem.play('click');
    if (State.isAIGame && State.selectedMode && State.selectedCharacter) {
      if (!State.ws || State.ws.readyState !== WebSocket.OPEN) {
        showToast('网络未连接，请稍候重试...', 'error');
        return;
      }
      send('create_ai_game', {
        mode: State.selectedMode,
        character: State.selectedCharacter
      });
    } else {
      showScreen('mode-select');
    }
  };

  // ============ 商店 ============
  function renderShop(data) {
    State.gems = data.gems;
    updatePlayerInfo();
    
    const grid = $('shop-grid');
    grid.innerHTML = '';
    
    const rarityColors = {
      common: '#666', rare: '#3a6ac0', epic: '#8a3ac0', legendary: '#e8b830'
    };
    
    data.characters.forEach(char => {
      const item = document.createElement('div');
      item.className = 'shop-item' + (char.owned ? ' owned' : '');
      
      const icon = getCharacterIcon(char.id);
      const canBuy = !char.owned && char.rarity !== 'legendary' && State.gems >= char.price;
      
      item.innerHTML = `
        <div class="shop-avatar">${icon}</div>
        <div class="shop-name">${char.name}</div>
        <div class="rarity-badge rarity-${char.rarity}">${rarityName(char.rarity)}</div>
        ${char.hp ? `<div class="shop-stats">HP:${char.hp} ATK:${char.attack || char.atk} 距离:${char.attackRange || char.range}</div>` : ''}
        ${char.description ? `<div class="shop-desc">${char.description}</div>` : ''}
        <div class="shop-price ${char.rarity === 'legendary' ? 'unpurchasable' : ''}">
          ${char.owned ? '已拥有 ✅' : (char.rarity === 'legendary' ? '不可购买' : `💎 ${char.price}`)}
        </div>
        ${!char.owned && char.rarity !== 'legendary' ? 
          `<button class="buy-btn" ${canBuy ? '' : 'disabled'} onclick="buyCharacter('${char.id}')">购买</button>` : ''}
      `;
      
      grid.appendChild(item);
    });
  }

  function getCharacterIcon(id) {
    const icons = {
      'steve': '⚔️', 'alex': '🏹', 'villager': '🧑‍🌾', 'snow_golem': '⛄',
      'iron_golem': '🤖', 'skeleton': '💀', 'witch': '🧙', 'blaze': '🔥',
      'enderman': '👤', 'creeper': '🟩', 'piglin': '🐷', 'guardian': '🐡',
      'golem_golden': '🗿', 'ender_dragon': '🐉', 'wither': '☠️'
    };
    return icons[id] || '🎮';
  }

  window.buyCharacter = function(id) {
    AudioSystem.play('click');
    send('buy_character', { characterId: id });
  };

  // ============ 棋子皮肤商店 ============
  function renderSkinShop(data) {
    State.gems = data.gems;
    updatePlayerInfo();
    $('skin-shop-gems-count').textContent = State.gems;

    const grid = $('skin-shop-grid');
    grid.innerHTML = '';

    data.skins.forEach(skin => {
      const item = document.createElement('div');
      item.className = 'skin-shop-item';
      if (skin.owned) item.classList.add('owned');
      if (skin.equipped) item.classList.add('selected');

      const canBuy = !skin.owned && State.gems >= skin.price;

      let actionHtml = '';
      if (skin.equipped) {
        actionHtml = `<button class="skin-buy-btn equipped" disabled>已装备</button>`;
      } else if (skin.owned) {
        actionHtml = `<button class="skin-buy-btn" onclick="equipSkin('${skin.id}')">装备</button>`;
      } else {
        actionHtml = `<button class="skin-buy-btn" ${canBuy ? '' : 'disabled'} onclick="buySkin('${skin.id}')">购买</button>`;
      }

      item.innerHTML = `
        <div class="skin-preview-icon">${skin.icon}</div>
        <div class="skin-name">${skin.name}</div>
        <div class="rarity-badge rarity-${skin.rarity}">${rarityName(skin.rarity)}</div>
        <div class="skin-price">
          ${skin.owned ? '已拥有 ✅' : `💎 ${skin.price}`}
        </div>
        ${actionHtml}
      `;

      grid.appendChild(item);
    });

    // 更新预览
    const equipped = data.skins.find(s => s.equipped);
    if (equipped) {
      $('piece-preview').textContent = equipped.icon;
      $('skin-name-display').textContent = equipped.name;
    }
  }

  window.buySkin = function(id) {
    AudioSystem.play('click');
    send('buy_skin', { skinId: id });
  };

  window.equipSkin = function(id) {
    AudioSystem.play('click');
    send('equip_skin', { skinId: id });
  };

  // ============ 加载画面管理 ============
  const LoadingScreen = {
    _timer: null,
    _running: false,
    _progress: 0,
    _targetProgress: 0,
    _statusMessages: [
      '正在连接服务器...',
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
      if (el) {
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
            el.classList.add('hidden');
            this.stop();
          }, 200);
        }, 400);
      }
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

    start() {
      this._running = true;
      this._tick();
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
      if (this._timer) {
        clearInterval(this._timer);
        this._timer = null;
      }
    },

    _tick() {
      if (!this._running) return;  // 停止后不再循环
      // 平滑追赶目标进度
      if (this._progress < this._targetProgress) {
        this._progress += (this._targetProgress - this._progress) * 0.08;
        if (this._targetProgress - this._progress < 0.3) {
          this._progress = this._targetProgress;
        }
      }
      // 更新分段经验条
      const fill = document.getElementById('loading-xp-fill');
      if (fill) fill.style.width = this._progress + '%';
      // 更新等级数字（0-30 对应 0%-100%）
      const xpNum = Math.min(Math.floor((this._progress / 100) * 30), 30);
      const num = document.getElementById('loading-xp-number');
      if (num) num.textContent = xpNum;

      if (this._running && (this._progress < 100 || !document.getElementById('loading-screen')?.classList.contains('hidden'))) {
        requestAnimationFrame(() => this._tick());
      }
    },

    // 强制跳转完成（连接已建立）
    complete() {
      this._targetProgress = 100;
      setTimeout(() => this.hide(), 200);
    }
  };
  function init() {
    connectWS();
    
    // 首次点击初始化音频
    document.addEventListener('click', () => {
      AudioSystem.init();
      AudioSystem.resume();
    }, { once: true });
    
    // 设置默认名称
    setTimeout(() => {
      if (State.playerName === '玩家') {
        const name = '玩家' + Math.floor(Math.random() * 10000);
        State.playerName = name;
        send('set_name', { name });
        $('player-name-display').textContent = name;
      }
    }, 1000);
    
    console.log('Game initialized');
  }

  // 启动
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
