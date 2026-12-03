# -*- coding: utf-8 -*-
import io
p = '.workbuddy/memory/2026-10-31.md'
s = io.open(p, encoding='utf-8', newline='').read()
nl = '\r\n' if s.count('\r\n') > (s.count('\n') - s.count('\r\n')) else '\n'
SEL = '#skills-bar .skill-btn, #ult-slot .skill-btn'
add = nl.join([
'',
'## v32.44 战斗UI横屏重构 + 大招运镜',
'- 按用户手稿重构 #game-screen：顶部(自己血条+状态=self-slot | 回合/Boss血条=boss-slot | 日志/聊天/商城/音乐/缩放按钮) 左栏(players-bar其余玩家) 中央棋盘 右栏(卡牌信息dock+ult-slot大招) 底部(移动/蓄力/合成 | 提示+手牌+使用取消 | 技能1-3+普攻)。竖屏显示 #rotate-hint 旋转提示；showScreen 进对局尝试 screen.orientation.lock(landscape)',
'- 新文件 css/battle-v3.css?v=1（战斗界面唯一样式来源，#game-screen 前缀高优先级）；小屏横屏(max-height:500px)与PC(>1400px)两档媒体查询',
'- **删除旧UI**: tools/strip_v3244_oldcss.py 括号感知删除 style.css/mobile.css 全部战斗布局规则（game-top-bar/players-bar/player-panel/board-container/hand-area/action-buttons/skill-btn/battle-log/chat-bar/zoom 等，含@media内层）；坑: ①规则前有注释会进选择器文本需剥注释再匹配 ②@media前有注释导致整块被当普通规则跳过 ③删除吞块后紧跟规则粘行需人工清一条',
'- JS: renderPlayers 加 playerPanelContainer()（自己→self-slot/Boss(p.isBoss)→boss-slot/其余→players-bar，含跨容器校正）；renderSkillBar 大招渲染进 #ult-slot（无大招隐藏，分身模式隐藏，updateSkillBar 尾部单独刷新 ult CD/怒气）；window.toggleChat 弹出聊天；普攻 btn-attack 移出 action-buttons 独立右下（ID不变故 updateActionButtons 无需改）',
'- **大招运镜(王者荣耀式)**: cameraFocusUltimateCaster(pid)=镜头平移到施法者+推近1.12+380ms后shakeBoard(heavy)+1.8s回自己角色；钩子在 handleSkillUsedEvent 开头，大招判定=快照 characterUltimate(BOSS) 否则 window.CHARACTER_DEFINITIONS[charId].ultimate；运镜期间置 _camInteractUntil 抑制闲置回中',
'- 版本: local-server.js?v=63(未动) / game.js?v=66 / board.css?v=53 / battle-v3.css?v=1 / style.css?v=2 / mobile.css?v=2 / sw1.3.54 / package 32.44.0',
'- 测试: 截图体检 tools/shot_v3244_ui.js（PC 1280x720 + 手机横屏 844x390，九项布局断言全过）；15纯Node套件全绿 + UI套件 v3217 14/14、v3223 24/24、v3224 25/25、v3220 23/23(连斩伤害随机偶发复跑过)、v3229 U12已知偶发',
'- **坑**: ①UI套件 clickSkillByName 只查 #skills-bar，大招移到 #ult-slot 后 11 个套件选择器改为 "' + SEL + '" ②并行 Edit 同一文件会互相覆盖（index.html 丢过一次 game?v=66）③bash -c 内联 python 里 $() 会被 shell 命令替换吃掉（$函数调用变空）——复杂补丁必须写脚本文件 ④旧套件版本断言分散在 S1/S15/S0 且有 includes 与正则两种形式 ⑤删除旧CSS带走 .skill-btn.stance-active 高亮，已在 battle-v3.css 补回并让 v3220 的 css 断言拼上 battle-v3.css',
'- 交付: 破晓之战S6创世之力-v32.44.apk / PC版-32.44.0.exe；verify 脚本升 S12(加battle-v3.css链接)+S23/S24(横屏UI断言)',
])
s = s.rstrip('\r\n') + nl + nl.join(add.split(nl)) + nl
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('ok')
