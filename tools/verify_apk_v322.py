# -*- coding: utf-8 -*-
"""v32.2 APK 验证：凋灵风暴吞噬成长 / 三阶段CD-1 / BOSS+村庄联机匹配 + v32.1 全部功能回归"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.2.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('SW缓存bump v1.3.11', "mc-card-battle-v1.3.11" in sw)
check('index脚本版本v=24', 'js/local-server.js?v=24' in idx and 'js/game.js?v=24' in idx)

# --- A. 凋灵风暴吞噬地图成长 ---
check('吞噬成长常数 70血/7攻/3防/5%减伤',
      "const ABSORB_HEAL = 70, ABSORB_ATK = 7, ABSORB_ARMOR = 3, ABSORB_DR = 0.05;" in ls)
check('吞噬成长: 回血+攻击+护甲', 'boss.maxHp += ABSORB_HEAL;' in ls and 'boss.attack += ABSORB_ATK;' in ls and 'boss.armor = (boss.armor || 0) + ABSORB_ARMOR;' in ls)
check('吞噬成长: 伤害减免叠加上限90%', 'boss.damageReduction = Math.min(0.9, (boss.damageReduction || 0) + ABSORB_DR);' in ls)
check('吞噬成长: 广播 boss_absorb_buff 事件', re.search(r"event: 'boss_absorb_buff'", ls) is not None)
check('减伤结算: damageReduction 护甲之后应用', 'target.damageReduction > 0' in ls and "hpDamage * (1 - target.damageReduction)" in ls)
check('减伤结算: 最低保留1点伤害', re.search(r"hpDamage = Math\.max\(1, Math\.round\(hpDamage \* \(1 - target\.damageReduction\)\)\)", ls) is not None)
check('快照下发 damageReduction（game_start + game_update）', ls.count('damageReduction: gp.damageReduction || 0') >= 2)

# --- B. 三阶段技能CD-1 ---
check('三阶段CD-1（仅凋灵风暴）',
      re.search(r"player\.characterId === 'wither_storm_boss' && bossPhaseOf\(player, state\) >= 3", ls) is not None and 'cd = Math.max(0, cd - 1);' in ls)

# --- C. BOSS 联机匹配 ---
check('匹配队列含 boss/village', "matchmaking: { '1v1': [], '2v2': [], 'ffa': [], 'boss': [], 'village': [] }" in ls)
check('匹配人数: boss=4 / village=6', "mode === 'boss' ? 4" in ls and "mode === 'village' ? 6" in ls)
check('buildBossRoom 通用构建器', 'function buildBossRoom(realPlayers, roomId, mapId, forcedAIChars)' in ls)
check('buildVillageRoom 通用构建器', 'function buildVillageRoom(realPlayers, roomId)' in ls)
check('startMatchedRoom 按模式分发', 'function startMatchedRoom(mode, matched)' in ls and "if (mode === 'boss')" in ls and "else if (mode === 'village')" in ls)
check('BOSS 恒为AI（房间 isAI:true）', re.search(r"mode: 'boss',\s*\n\s*mapId: mapId \|\| 'random',\s*\n\s*players,\s*\n\s*state: null,\s*\n\s*isAI: true", ls) is not None)
check('force_start 支持 boss/village', "if (mode === 'boss' || mode === 'village') {" in ls)
check('村庄联机携带 side（服务端 push）', 'side: data.side' in ls)
check('村庄真人按阵营分配 + 单边超3人溢出', 'while (attackers.length > 3 && defenders.length < 3)' in ls and 'while (defenders.length > 3 && attackers.length < 3)' in ls)
check('村庄攻守交替排序', 'for (let i = 0; i < 3; i++) players.push(attackers[i], defenders[i]);' in ls)
check('测试钩子 _test 暴露纯逻辑', "processBossTick: processBossTick" in ls and "applyDamage: applyDamage" in ls and "handleUseSkill: handleUseSkill" in ls)

# --- D. 前端联机入口 ---
check('客户端: 村庄匹配携带 side', "side: State.villageSide || 'attack'" in gm)
check('客户端: BOSS 弹出「真人对战/AI队友」选择', 'function showBossModeChoiceModal' in gm and "boss-mode-online" in gm and "boss-mode-ai" in gm)
check('客户端: 选AI队友才进入组队弹窗(事件用JS绑定)', "aiBtn.onclick = (e) => { e.stopPropagation(); modal.remove(); showBossTeamModal(); };" in gm)
check('客户端: 村庄对手弹窗含真人对战(旧条件已移除)', "const isVillage = State.selectedMode === 'village';" not in gm and '🤝 真人对战' in gm)
check('客户端: modeName 含 boss/village', "'village': '保卫村庄', 'boss': '风暴猎人'" in gm)
check('客户端: boss_absorb_buff 事件处理(跳字+血条)', "case 'boss_absorb_buff':" in gm and 'function handleBossAbsorbBuffEvent' in gm)

# --- E. 规则页更新 ---
check('规则页: 联机对战章节', '联机对战' in idx and '🌐 联机对战' in idx)
check('规则页: 凋灵风暴成长章节', '世界之力' in idx and '凋灵风暴（BOSS）' in idx)
check('规则页: 吞噬成长数值70/7/3/5%', '恢复 <b>70</b> 点生命' in idx and '攻击 <b>+7</b>' in idx and '护甲 <b>+3</b>' in idx and '伤害减免 <b>+5%</b>' in idx)
check('规则页: 三阶段CD-1说明', '所有技能冷却 <b>-1</b>' in idx)
check('规则页: 保留S5横幅+手牌上限7', 'S5 虚拟之战赛季' in idx and '7 张' in idx)

# --- F. v32.1 回归：大招形态选择修复 ---
check('回归: arrow_ult 守卫排除已选形态', "if (skillId === 'arrow_ult' && !State.pendingUltMode) {" in gm)
check('回归: 爆炸箭/闪光箭分支可达', "(skillId === 'arrow_ult' && State.pendingUltMode === 'explosion')" in gm and "(skillId === 'arrow_ult' && State.pendingUltMode === 'flash')" in gm)
check('回归: autoAimTurns=3 + 回合结束自动射火矢', "player.autoAimTurns = 3;" in ls and 'p.autoAimTurns && p.autoAimTurns > 0' in ls)

# --- G. v32.0/v31.2 回归 ---
check('回归: 李蝶4号分身(攻5距5血44甲3)', re.search(r"id: 'lidie4'.*?hp: 44, maxHp: 44, attack: 5.*?attackRange: 5.*?armor: 3", ls, re.S) is not None)
check('回归: 贴图 lidie4.jpg 打包', 'assets/public/images/lidie4.jpg' in z.namelist())
check('回归: BOSS顶部血条开局渲染', 'function updateBossHpBar' in gm and re.search(r"updateSkillBar\(\);[^}]*?updateBossHpBar\(\);", gm) is not None)
check('回归: 快照含 isBoss', 'isBoss: gp.isBoss || false' in ls)
check('回归: 兑换码A营666→a_camp', re.search(r"'a营666':[^}]*character: 'a_camp'", ls) is not None)
check('回归: 兑换码 ld7891/ld05/ld0925', "'ld7891'" in ls and "'ld05'" in ls and "'ld0925'" in ls)
check('回归: 无友伤守卫 / isSameTeam', 'friendlyFireBlocked' in ls and 'function isSameTeam' in ls)
check('回归: 生命之契 / AI去重 / 抽牌去重', 'life_contract_save' in ls and 'function pickDistinctAIChars' in ls and 'function drawCards(deck, count, avoidIds)' in ls)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
