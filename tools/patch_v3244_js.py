# -*- coding: utf-8 -*-
# v32.44 战斗UI横屏重构 JS 补丁
import io, sys

P = 'mobile-app/www/js/game.js'
s = io.open(P, encoding='utf-8', newline='').read()
nl = '\r\n' if s.count('\r\n') > (s.count('\n') - s.count('\r\n')) else '\n'

def rep1(s, old, new, tag):
    o1 = old.replace('\n', nl)
    n1 = new.replace('\n', nl)
    cnt = s.count(o1)
    if cnt != 1:
        print('ANCHOR FAIL [%s] count=%d' % (tag, cnt)); sys.exit(1)
    return s.replace(o1, n1, 1)

# 1) showScreen：进入对局时尝试锁定横屏
s = rep1(s, """  function showScreen(id) {
    $$('.screen').forEach(s => s.classList.remove('active'));
    $(id).classList.add('active');
    AudioSystem.play('click');
    bgmForScreen(id);
  }""",
"""  function showScreen(id) {
    $$('.screen').forEach(s => s.classList.remove('active'));
    $(id).classList.add('active');
    AudioSystem.play('click');
    bgmForScreen(id);
    // v32.44 横屏锁定（支持的平台生效，失败静默；竖屏时另有旋转提示遮罩）
    if (id === 'game-screen') {
      try {
        if (window.screen && screen.orientation && screen.orientation.lock) {
          var pLock = screen.orientation.lock('landscape');
          if (pLock && pLock.catch) pLock.catch(function() {});
        }
      } catch (e) {}
    }
  }""", 'showScreen横屏锁定')

# 2) renderPlayers：自己→self-slot，Boss→boss-slot，其余→players-bar
s = rep1(s, """  // ============ 渲染玩家信息栏（增量更新） ============
  var _renderedPanelIds = new Set();""",
"""  // ============ 渲染玩家信息栏（增量更新） ============
  // v32.44 横屏布局：面板归属容器（自己=顶部左 self-slot，Boss=顶部中 boss-slot，其余=左栏 players-bar）
  function playerPanelContainer(p, fallback) {
    const selfSlot = $('self-slot');
    const bossSlot = $('boss-slot');
    if (selfSlot && p.id === State.game.myId) return selfSlot;
    if (bossSlot && p.isBoss) return bossSlot;
    return fallback;
  }
  var _renderedPanelIds = new Set();""", 'panel容器辅助函数')

s = rep1(s, """      if (!panel) {
        panel = document.createElement('div');
        panel.className = 'player-panel';
        panel.id = panelId;
        panel.onclick = () => onPlayerPanelClick(p.id);
        bar.appendChild(panel);
      }
      """,
"""      if (!panel) {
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
      """, 'renderPlayers分栏')

# 3) renderSkillBar：分身模式隐藏大招栏
s = rep1(s, """    // v32.13：操控分身时，技能栏切换为"分身技能"（合体/换位/控制|斩杀/位移/换回/退出）
    if (cloneControlId) { renderCloneSkillBar(bar); return; }""",
"""    // v32.13：操控分身时，技能栏切换为"分身技能"（合体/换位/控制|斩杀/位移/换回/退出）
    if (cloneControlId) {
      var usClone = $('ult-slot');
      if (usClone) { usClone.style.display = 'none'; usClone.innerHTML = ''; }
      renderCloneSkillBar(bar); return;
    }""", '分身隐藏大招')

# 4) renderSkillBar：early-return 时同步隐藏大招栏
s = rep1(s, """    if (!myPlayer || !myPlayer.alive) {
      bar.style.display = 'none';
      bar.innerHTML = ''; bar.dataset.skillSig = ''; // v32.14：隐藏时清空，避免残留旧的技能按钮
      return;
    }
    
    const abilities = myPlayer.characterAbilities || [];
    const ultimate = myPlayer.characterUltimate;
    
    if (abilities.length === 0 && !ultimate) {
      bar.style.display = 'none';
      bar.innerHTML = ''; bar.dataset.skillSig = ''; // v32.14
      return;
    }""",
"""    var ultSlotHide = $('ult-slot');
    if (!myPlayer || !myPlayer.alive) {
      bar.style.display = 'none';
      bar.innerHTML = ''; bar.dataset.skillSig = ''; // v32.14：隐藏时清空，避免残留旧的技能按钮
      if (ultSlotHide) { ultSlotHide.style.display = 'none'; ultSlotHide.innerHTML = ''; }
      return;
    }
    
    const abilities = myPlayer.characterAbilities || [];
    const ultimate = myPlayer.characterUltimate;
    
    if (abilities.length === 0 && !ultimate) {
      bar.style.display = 'none';
      bar.innerHTML = ''; bar.dataset.skillSig = ''; // v32.14
      if (ultSlotHide) { ultSlotHide.style.display = 'none'; ultSlotHide.innerHTML = ''; }
      return;
    }
    // v32.44：无大招时隐藏右侧大招栏
    if (ultSlotHide && !ultimate) { ultSlotHide.style.display = 'none'; ultSlotHide.innerHTML = ''; }""", 'renderSkillBar隐藏分支')

# 5) renderSkillBar：大招按钮渲染到 ult-slot
s = rep1(s, """          desc: ultimate.description || ''
        };
      });
      bar.appendChild(btn);
    }
  }""",
"""          desc: ultimate.description || ''
        };
      });
      // v32.44：大招按钮渲染到右侧独立栏（ult-slot）
      var ultSlot = $('ult-slot');
      if (ultSlot) {
        ultSlot.style.display = '';
        ultSlot.innerHTML = '';
        ultSlot.appendChild(btn);
      } else {
        bar.appendChild(btn);
      }
    }
  }""", '大招入ult-slot')

# 6) updateSkillBar：末尾刷新大招栏 CD/怒气
s = rep1(s, """      btn.disabled = !isMyTurn || cd > 0;
    });
  }
  
  function useSkill(skillId) {""",
"""      btn.disabled = !isMyTurn || cd > 0;
    });

    // v32.44：大招按钮已移至右侧独立栏（ult-slot），这里单独刷新其CD/怒气显示
    var ultUltimate = myPlayer.characterUltimate;
    if (ultUltimate) {
      var ultSlot2 = $('ult-slot');
      var uBtn = ultSlot2 && ultSlot2.querySelector('.skill-btn');
      if (uBtn) {
        var ucd = (myPlayer.skillCooldowns && myPlayer.skillCooldowns[ultUltimate.id]) || 0;
        var cdElU = uBtn.querySelector('.skill-cd');
        if (ultUltimate.id === 'awaken') {
          uBtn.classList.remove('on-cooldown');
          uBtn.disabled = false;
          if (cdElU) { cdElU.className = 'skill-cd ready'; cdElU.textContent = '💜' + (myPlayer.rage || 0); }
        } else {
          uBtn.classList.toggle('on-cooldown', ucd > 0);
          uBtn.disabled = !isMyTurn || ucd > 0;
          if (cdElU) { cdElU.className = 'skill-cd' + (ucd > 0 ? '' : ' ready'); cdElU.textContent = ucd > 0 ? 'CD' + ucd : 'R'; }
        }
      }
    }
  }
  
  function useSkill(skillId) {""", 'updateSkillBar刷新大招')

# 7) 聊天开关
s = rep1(s, """  // ============ 聊天栏（v31：含作弊码风暴铠甲合体） ============
  window.sendChatMessage = function() {""",
"""  // ============ 聊天栏（v31：含作弊码风暴铠甲合体） ============
  // v32.44：聊天改为弹出面板，右上角💬开关
  window.toggleChat = function() {
    const bar = $('chat-bar');
    if (!bar) return;
    bar.classList.toggle('open');
    if (bar.classList.contains('open')) {
      const inp = $('chat-input');
      if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) {} }
    }
  };
  window.sendChatMessage = function() {""", 'toggleChat')

io.open(P, 'w', encoding='utf-8', newline='').write(s)
print('game.js patched, nl =', repr(nl))
