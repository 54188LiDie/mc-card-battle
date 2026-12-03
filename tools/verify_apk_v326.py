# -*- coding: utf-8 -*-
"""v32.6 APK 验证：僵尸可被攻击 + 多人结算修复 + 阵亡通知/观战 + end联机BOSS + 性能(棋盘签名/跳字限流) + v32.5/32.4/32.2 回归"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.6.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')
css = read('css/board.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('SW缓存bump v1.3.15', "mc-card-battle-v1.3.15" in sw)
check('index脚本版本v=28', 'js/local-server.js?v=28' in idx and 'js/game.js?v=28' in idx)

# ===== v32.6 修复 =====
# --- A. 僵尸可被普攻指定 ---
check('A1 普攻高亮白名单含 zombie', "s.type !== 'zombie'" in gm)
check('A2 普攻高亮白名单含 law_energy', "s.type !== 'law_energy'" in gm)
check('A3 召唤物友军过滤用 feSameTeam', "if (owner && feSameTeam(owner, myPlayer)) return;" in gm)
check('A4 点击召唤物含 zombie/law_energy', "summon.type === 'zombie' || summon.type === 'law_energy'" in gm)
check('A5 服务端 handleAttack 支持 zombie 目标', "'zombie'" in ls and 'function handleAttack(' in ls)

# --- B. 多人结算修复：仅"唯一真人"才立即结算 ---
check('B1 结算按 realPlayers.length===1 判定', 'const isSoloHumanGame = realPlayers.length === 1;' in ls)
check('B2 立即结算排除 boss 模式', "if (isSoloHumanGame && !target.isAI && state.mode !== 'boss' && state.mode !== 'village')" in ls)
check('B3 真人阵亡通知不再受 isAIMode 门控', 'if (!target.isAI) {' in ls and 'player_dead' in ls)

# --- C. 阵亡观战 ---
check('C1 前端 spectateAfterDeath 定义', 'window.spectateAfterDeath = function() {' in gm)
check('C2 死亡覆盖层观战按钮', 'spectateAfterDeath()' in idx)
check('C3 死亡覆盖层 hint 文案', 'game still' in idx or '观战' in idx or 'exitAfterDeath' in idx)

# --- D. end 模式联机走 BOSS 构建器 ---
check('D1 startMatchedRoom 支持 end', "mode === 'boss' || mode === 'end'" in ls)
check('D2 end 走 buildBossRoom', 'buildBossRoom' in ls and "'end'" in ls)

# --- E. 性能优化 ---
check('E1 棋盘签名函数 computeBoardSignature', 'function computeBoardSignature(' in ls)
check('E2 广播按签名省略 board', 'room._boardSig' in ls and 'boardChanged' in ls)
check('E3 跳字层元素上限(>=40 裁剪)', 'layer.childElementCount >= 40' in gm)
check('E4 第二跳字入口 showSkillFloatText 同样限流', '_ftLayer.childElementCount >= 40' in gm)

# ===== v32.5 回归 =====
check('回归: 僵尸控制条切换按钮', "zombieControlId = s.id;" in gm)
check('回归: isAllySummon helper', 'function isAllySummon(state, player, summon) {' in ls)
check('回归: AI 召唤物过滤改用它(>=4处)', ls.count('isAllySummon(state, aiPlayer, s)') >= 4)
check('回归: handleAttackSummon 对AI拦截', 'if (player.isAI && isAllySummon(state, player, summon)) {' in ls)
check('回归: 护盾法杖群加 stShielded', 'stShielded.push(t.name)' in ls)
check('回归: 护盾法杖2格内友军', 'manhattanDistance(player.position, t.position) > 2' in ls)
check('回归: applyDragonForceCheat 定义', 'function applyDragonForceCheat(room, player) {' in ls)
check('回归: 聊天栏识别 终焉之力', "'终焉之力'" in ls)
check('回归: 广播事件 dragon_force_cheat', "event: 'dragon_force_cheat'" in ls)
check('回归: 前端处理 dragon_force_cheat', "case 'dragon_force_cheat':" in gm)

# ===== v32.4 回归 =====
check('回归: 角色 twilight_lich', re.search(r"'twilight_lich': \{ id: 'twilight_lich'.*?hp: 60, maxHp: 60, attack: 3.*?attackRange: 2.*?armor: 4", ls, re.S) is not None)
check('回归: 僵尸法杖(CD3)', re.search(r"id: 'zombie_staff', name: '僵尸法杖', cd: 3", ls) is not None)
check('回归: 大招誓约之剑(CD2)', re.search(r"id: 'sword_oath', name: '誓约之剑', cd: 2", ls) is not None)
check('回归: handleControlZombie', 'function handleControlZombie(room, player, data) {' in ls)
check('回归: 召唤物快照 moveUsed/attackUsed/moveRange', 'moveUsed: !!s.moveUsed' in ls and 'attackUsed: !!s.attackUsed' in ls and 'moveRange: s.moveRange || 0' in ls)
check('回归: 客户端僵尸贴图 zombie.jpg', "images/zombie.jpg" in gm)
check('回归: 长按控制 attachZombieLongPress', 'function attachZombieLongPress(el, summonId)' in gm)
check('回归: 控制条 zombie-control-bar', "bar.id = 'zombie-control-bar'" in gm)

# ===== v32.3/v32.2 回归 =====
check('回归: 执行之龙两阶段(400/17/15)', "phaseStats = { hp: 400, attack: 17, armor: 15" in ls)
check('回归: 无名之地(CD7)', re.search(r"id: 'nameless_domain', name: '无名之地', cd: 7", ls) is not None)
check('回归: 吞噬成长常数', "const ABSORB_HEAL = 70, ABSORB_ATK = 7, ABSORB_ARMOR = 3, ABSORB_DR = 0.05;" in ls)
check('回归: startMatchedRoom 分发', 'function startMatchedRoom(mode, matched)' in ls)
check('回归: 李蝶4号分身', re.search(r"id: 'lidie4'.*?hp: 44, maxHp: 44, attack: 5", ls, re.S) is not None)
check('回归: 无友伤守卫 isSameTeam', 'friendlyFireBlocked' in ls and 'function isSameTeam' in ls)
check('回归: 兑换码 ld7891/ld05/ld0925', "'ld7891'" in ls and "'ld0925'" in ls and "'ld05'" in ls)

# --- 打包资源 ---
check('资源: 贴图 zombie.jpg 打包', 'assets/public/images/zombie.jpg' in z.namelist())
check('资源: 贴图 twilight_lich.jpg 打包', 'assets/public/images/twilight_lich.jpg' in z.namelist())

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
