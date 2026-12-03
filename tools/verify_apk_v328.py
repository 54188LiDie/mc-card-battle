# -*- coding: utf-8 -*-
"""v32.8 APK 验证：幻术师(刺客新角色)全量 + 移除僵尸手动控制 + 召唤物每小回合攻击 + 恼鬼cd3；含 v32.7~v32.3 回归"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.8.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')
css = read('css/board.css')
sty = read('css/style.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('SW缓存bump v1.3.17', "mc-card-battle-v1.3.17" in sw)
check('index脚本版本v=30', 'js/local-server.js?v=30' in idx and 'js/game.js?v=30' in idx)
check('board.css版本v=34', 'css/board.css?v=34' in idx)

# ===== v32.8 新增 =====
# --- A. 移除僵尸手动控制（前端入口） ---
check('A1 前端无 zombieControlId 手动控制', 'zombieControlId' not in gm)

# --- B. 召唤物每小回合攻击 ---
check('B1 回合结束位调 processSummonsAtTurnStart', 'processSummonsAtTurnStart(room, state, endingPlayer)' in ls)
check('B2 下一位玩家回合开始位也调', 'processSummonsAtTurnStart(room, state, nextPlayer)' in ls)
check('B3 autoActIllusionistMasters 定义并挂末尾', 'function autoActIllusionistMasters(room, state) {' in ls and 'autoActIllusionistMasters(room, state);' in ls)

# --- C. 恼鬼 CD 5→3 ---
check('C1 恼鬼 cd3', re.search(r"id: 'vexes', name: '恼鬼', cd: 3", ls) is not None)

# --- D. 幻术师角色定义 ---
check('D1 幻术师定义 攻5/血35/距3/甲2', re.search(r"'illusionist': \{ id: 'illusionist', name: '幻术师'.*?hp: 35, maxHp: 35, attack: 5.*?attackRange: 3.*?armor: 2", ls, re.S) is not None)
check('D2 职业=刺客 epic', re.search(r"'illusionist'.{0,80}class: '刺客'", ls) is not None and re.search(r"'illusionist'.{0,60}rarity: 'epic'", ls) is not None)
check('D3 四技能 id+CD', re.search(r"id: 'illusion_clone', name: '幻术分身', cd: 3", ls) and re.search(r"id: 'illusion_arrow', name: '幻术之箭', cd: 2", ls) and re.search(r"id: 'soul_recoil', name: '回魂', cd: 2", ls) and re.search(r"id: 'illusion_space', name: '幻术空间', cd: 5", ls))
check('D4 商店上架 幻术师', re.search(r"price: 250.{0,80}class: '刺客'", ls) is not None)
check('D5 AI 池含 illusionist', "'illusionist'" in ls.split('AI_CHAR_POOL = [')[1][:400])

# --- E. 分身运行时 ---
check('E1 handleCloneSkill 定义', 'function handleCloneSkill(room, player, data) {' in ls)
check('E2 分身技能CD白名单', "['merge_back', 'swap_pos', 'clone_stun', 'clone_blink']" in ls)
check('E3 二段斩杀线 7%', 'target.maxHp * 0.07' in ls)
check('E4 复制分身3大回合到期', 'state.turn - s.bornTurn >= 3' in ls)
check('E5 幻术空间分身伤害x1.2', re.search(r"cloneDamageMultiplier.{0,200}1\.2", ls, re.S) is not None or 'return 1.2;' in ls)
check('E6 丝线伤害 dealThreadDamage', 'function dealThreadDamage(' in ls and '丝线扯伤' in ls)
check('E7 幻术空间免死 effect', "{ type: 'illusion_space', duration: 3, deathSaveUsed: false" in ls)
check('E8 分身消散(主人死亡)', 'v32.8 主人已死亡的幻术分身直接消散' in ls)

# --- F. 前端接入 ---
check('F1 主渲染循环调 renderCloneThreads', 'renderCloneThreads();' in gm)
check('F2 renderCloneThreads 函数定义', 'function renderCloneThreads()' in gm)
check('F3 本体紫色 space-master 类', "p.effects.some(e => e.type === 'illusion_space')" in gm and "'space-master' : ''" in gm)
check('F4 分身蓝色 clone-space-on', "spaceOn ? ' clone-space-on' : ''" in gm)
check('F5 分身控制条 clone-control-bar', "bar.id = 'clone-control-bar'" in gm)
check('F6 长按复制弹窗 showCloneCopyModal', 'function showCloneCopyModal()' in gm and "ability.id === 'illusion_clone' ? showCloneCopyModal : null" in gm)
check('F7 attachSkillLongPress 定义', 'function attachSkillLongPress(btn, infoGetter, onLongPress)' in gm)

# --- G. CSS 特效 ---
check('G1 丝线层 #clone-thread-layer', '#clone-thread-layer' in css)
check('G2 .clone-thread 流动虚线', '.clone-thread' in css and 'cloneThreadFlow' in css)
check('G3 本体双轨道 spaceMasterOrbit', 'spaceMasterOrbit' in css and '.piece.space-master::before' in css)
check('G4 分身跳动粒子 cloneSpaceOrbit/Jump', 'cloneSpaceOrbit' in css and 'cloneSpaceJump' in css and '.illusion-clone-unit.clone-space-on::before' in css)

# --- H. 贴图资源 ---
check('H1 贴图 illusionist.jpg 打包', 'assets/public/images/illusionist.jpg' in z.namelist())
check('H2 贴图 illusion_clone.jpg 打包', 'assets/public/images/illusion_clone.jpg' in z.namelist())

# ===== v32.7 回归 =====
check('回归v327: killedLawEnergies 已声明', 'const killedLawEnergies = [];' in ls)
check('回归v327: 龙无敌按场上法能判定', "return (state.summons || []).some(s => s.type === 'law_energy' && s.hp > 0);" in ls)
check('回归v327: 变身龙技能前端注册', "State.skillTargetId === 'dragon_breath'" in gm and "skillId === 'dragon_charge'" in gm)
check('回归v327: singleTargetSkills 含 dragon_charge', "['flying_knife', 'trident', 'firework_rocket', 'blood_strike', 'demon_eye', 'blade_mark', 'reel_blade', 'impact_shot', 'dragon_charge']" in gm)
check('回归v327: AI 出牌6秒', "return (player && player.isAI) ? 6000 : TURN_TIME_LIMIT;" in ls)
check('回归v327: AI 卡牌横幅', 'top: 10px;' in sty and '不再遮挡棋盘视野' in sty)
check('回归v327: 村庄自选AI队友', 'aiAllies' in ls and 'function showVillageTeamModal()' in gm)
check('回归v327: 召唤体智能化 collectEnemyTargets', 'const collectEnemyTargets = (out) => {' in ls)
check('回归v327: boss立即开始二次确认', "modal.id = 'force-start-modal';" in gm and '确认开局（' in gm)
check('回归v327: 艾利克斯大招CD2伤害19', re.search(r"id: 'firework_rocket', name: '烟花火箭', cd: 2, description: '对1个角色造成19伤害", ls) is not None)

# ===== v32.6 回归 =====
check('回归v326: 普攻高亮白名单含 zombie/law_energy', "s.type !== 'zombie'" in gm and "s.type !== 'law_energy'" in gm)
check('回归v326: 召唤物友军过滤 feSameTeam', "if (owner && feSameTeam(owner, myPlayer)) return;" in gm)
check('回归v326: 结算按 realPlayers.length===1', 'const isSoloHumanGame = realPlayers.length === 1;' in ls)
check('回归v326: 阵亡观战 spectateAfterDeath', 'window.spectateAfterDeath = function() {' in gm)
check('回归v326: 棋盘签名 computeBoardSignature', 'function computeBoardSignature(' in ls)
check('回归v326: 跳字层上限40', 'layer.childElementCount >= 40' in gm)

# ===== v32.5 回归 =====
check('回归v325: isAllySummon helper', 'function isAllySummon(state, player, summon) {' in ls)
check('回归v325: AI 召唤物过滤用 isAllySummon(>=4处)', ls.count('isAllySummon(state, aiPlayer, s)') >= 4)
check('回归v325: 作弊码 终焉之力', 'function applyDragonForceCheat(room, player) {' in ls and "'终焉之力'" in ls)

# ===== v32.4 回归 =====
check('回归v324: 巫妖王定义', re.search(r"'twilight_lich': \{ id: 'twilight_lich'.*?hp: 60, maxHp: 60, attack: 3.*?attackRange: 2.*?armor: 4", ls, re.S) is not None)
check('回归v324: 服务端 handleControlZombie 保留', 'function handleControlZombie(room, player, data) {' in ls)
check('回归v324: 召唤物快照 moveUsed/attackUsed/moveRange', 'moveUsed: !!s.moveUsed' in ls and 'attackUsed: !!s.attackUsed' in ls)
check('回归v324: 僵尸贴图', 'images/zombie.jpg' in gm)

# ===== v32.3/32.2 回归 =====
check('回归v323: 执行之龙两阶段(400/17/15)', "phaseStats = { hp: 400, attack: 17, armor: 15" in ls)
check('回归v323: 无名之地(CD7)', re.search(r"id: 'nameless_domain', name: '无名之地', cd: 7", ls) is not None)
check('回归v323: 李蝶4号', re.search(r"id: 'lidie4'.*?hp: 44, maxHp: 44, attack: 5", ls, re.S) is not None)
check('回归v322: 兑换码', "'ld7891'" in ls and "'ld0925'" in ls and "'ld05'" in ls)
check('回归v322: 兑换码 A营666', "'a营666'" in ls)

# --- 其他资源 ---
check('资源: 贴图 twilight_lich.jpg 打包', 'assets/public/images/twilight_lich.jpg' in z.namelist())

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
