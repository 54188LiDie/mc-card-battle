# -*- coding: utf-8 -*-
"""v32.1 APK 验证：李蝶4号大招【三式箭术】形态选择修复 + v32.0 全部功能回归"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.1.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')
css = read('css/board.css')
css2 = read('css/mobile-v2.css')

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('SW缓存bump v1.3.10', "mc-card-battle-v1.3.10" in sw)
check('index脚本版本v=23', 'js/local-server.js?v=23' in idx and 'js/game.js?v=23' in idx)

# --- A. 本次修复：大招形态选择不再被守卫拦回弹窗 ---
check('修复: useSkill守护条件加了 !State.pendingUltMode',
      "if (skillId === 'arrow_ult' && !State.pendingUltMode) {" in gm)
check('修复: 旧的无条件守卫已移除',
      "if (skillId === 'arrow_ult') {\n      requestPauseTurnTimer();" not in gm)
check('修复: 爆炸箭分支可达(选点 skill_target)',
      "(skillId === 'arrow_ult' && State.pendingUltMode === 'explosion')" in gm)
check('修复: 闪光箭分支可达(选目标 skill_target_piece)',
      "(skillId === 'arrow_ult' && State.pendingUltMode === 'flash')" in gm)
check('修复: 弹窗按钮设置 pendingUltMode 后再调 useSkill',
      "State.pendingUltMode = 'explosion';" in gm and "State.pendingUltMode = 'flash';" in gm)
check('修复: 取消/确认后清空 pendingUltMode',
      "State.pendingUltMode = null;" in gm and gm.count('State.pendingUltMode = null;') >= 3)

# --- B. 大招三形态（服务端逻辑，回归） ---
check('服务端: arrow_ult 三形态 auto/explosion/flash', "if (!['auto', 'explosion', 'flash'].includes(ultMode))" in ls)
check('服务端: 自瞄 autoAimTurns=3', "player.autoAimTurns = 3;" in ls)
check('服务端: 自瞄回合结束自动射火矢', "p.autoAimTurns && p.autoAimTurns > 0" in ls and 'applyFireArrowHit(room, state, p, t)' in ls)
check('服务端: 爆炸箭4格内/周围2格/10伤/点燃', "> 4) {" in ls and "<= 2)" in ls and "t.hp - 10" in ls)
check('服务端: 闪光箭眩晕duration3', "flTarget.effects.push({ type: 'stun', duration: 3 })" in ls)
check('服务端: 大招CD=5(定义)', "id: 'arrow_ult', name: '三式箭术', cd: 5" in ls)
check('客户端: 大招动画三形态处理', "if (targets.length === 1 && targets[0].autoAim)" in gm and "targets.some(function(t) { return t.stun; })" in gm)

# --- C. 李蝶4号分身 角色回归 ---
check('角色: 射手 攻5距5血44甲3', re.search(r"id: 'lidie4'.*?hp: 44, maxHp: 44, attack: 5.*?attackRange: 5.*?armor: 3", ls, re.S) is not None)
check('技能: 火矢/冲击/瞬步 CD2', re.search(r"id: 'fire_arrow', name: '火矢', cd: 2", ls) and re.search(r"id: 'impact_shot', name: '冲击', cd: 2", ls) and re.search(r"id: 'blink_step', name: '瞬步', cd: 2", ls))
check('贴图: images/lidie4.jpg 打包', 'assets/public/images/lidie4.jpg' in z.namelist())
check('商店/AI池接入', "id: 'lidie4', name: '李蝶4号分身', rarity: 'epic', icon: '🏹', price: 200" in ls and re.search(r"AI_CHAR_POOL = \[.*'lidie4'.*\]", ls) is not None)

# --- D. v32.0 功能回归 ---
check('回血跳字(heal广播)', ls.count("event: 'heal'") >= 4)
check('BOSS顶部血条(开局渲染)', 'function updateBossHpBar' in gm and re.search(r"updateSkillBar\(\);[^}]*?updateBossHpBar\(\);", gm) is not None)
check('BOSS快照含isBoss', 'isBoss: gp.isBoss || false' in ls)
check('兑换码A营666→a_camp', re.search(r"'a营666':[^}]*character: 'a_camp'", ls) is not None)
check('规则页S5横幅+手牌上限7', 'S5 虚拟之战赛季' in idx and '7 张' in idx)
check('规则页含风暴猎人/保卫村庄', '风暴猎人' in idx and '保卫村庄' in idx)

# --- E. 其它回归 ---
check('回归: 无友伤守卫', 'friendlyFireBlocked' in ls)
check('回归: 随机AI选人不重复', 'function pickDistinctAIChars' in ls)
check('回归: 抽牌去重', 'function drawCards(deck, count, avoidIds)' in ls)
check('回归: 生命之契保命', 'life_contract_save' in ls)
check('回归: isSameTeam', 'function isSameTeam' in ls)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
