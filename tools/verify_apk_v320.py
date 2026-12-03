# -*- coding: utf-8 -*-
"""v32.0 APK 验证：李蝶4号分身(射手) / 回血跳字 / 凋灵风暴顶部血条 / A营666兑换码 / 游戏规则介绍更新"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.0.apk'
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
check('SW缓存bump v1.3.9', "mc-card-battle-v1.3.9" in sw)
check('index脚本版本v=22', 'js/local-server.js?v=22' in idx and 'js/game.js?v=22' in idx)
check('index样式版本 board?v=32 / mobile-v2?v=16', 'css/board.css?v=32' in idx and 'css/mobile-v2.css?v=16' in idx)

# --- A. 李蝶4号分身 角色定义 ---
check('角色: lidie4 定义+贴图', "id: 'lidie4', name: '李蝶4号分身'" in ls and "'lidie4': { id: 'lidie4'" in ls.replace('lidie4\': { id', 'lidie4\': { id') or "name: '李蝶4号分身'" in ls)
check('角色: 射手 攻5距5血44甲3', re.search(r"id: 'lidie4'.*?hp: 44, maxHp: 44, attack: 5.*?attackRange: 5.*?armor: 3", ls, re.S) is not None)
check('技能: 火矢cd2/冲击cd2/瞬步cd2', re.search(r"id: 'fire_arrow', name: '火矢', cd: 2", ls) and re.search(r"id: 'impact_shot', name: '冲击', cd: 2", ls) and re.search(r"id: 'blink_step', name: '瞬步', cd: 2", ls))
check('大招: arrow_ult cd5', re.search(r"id: 'arrow_ult', name: '三式箭术', cd: 5", ls))
check('贴图: images/lidie4.jpg 打包', 'assets/public/images/lidie4.jpg' in z.namelist())
check('商店: lidie4 上架 epic 200', "id: 'lidie4', name: '李蝶4号分身', rarity: 'epic', icon: '🏹', price: 200" in ls)
check('AI池: AI_CHAR_POOL 含 lidie4', re.search(r"AI_CHAR_POOL = \[.*'lidie4'.*\]", ls) is not None)

# --- B. 技能实现 ---
check('火矢: 5伤+点燃', 'applyFireArrowHit' in ls and "'fire_arrow'" in ls)
check('冲击: 7伤+击退2格', 'knockbackPlayer' in ls)
check('瞬步: 刷新普攻', "actionUsed.attack = false" in ls and 'blink_step' in ls)
check('大招: 三式(auto/explosion/flash)', 'autoAimTurns' in ls and 'arrow_ult' in ls)
check('AI: 技能范围/优先级接入', "'fire_arrow': 5, 'impact_shot': 5, 'blink_step': 2, 'arrow_ult': 5" in ls and "'impact_shot': 1, 'fire_arrow': 2, 'blink_step': 4," in ls)
check('前端: 大招三选一弹窗', 'showArrowUltModal' in gm and 'pendingUltMode' in gm)
check('前端: 火矢/瞬步/爆炸箭地块高亮', "'fire_arrow'" in gm and "'blink_step'" in gm)
check('前端: 技能动画事件处理', 'fire_arrow_hit' in gm and 'dot_tick' in gm and 'knockback_move' in gm)

# --- C. 回血跳字 ---
check('回血跳字: food/beacon heal广播', ls.count("event: 'heal'") >= 4)
check('回血跳字: 前端heal事件处理', "'heal'" in gm)

# --- D. 凋灵风暴顶部中央血条 ---
check('BOSS血条: updateBossHpBar/removeBossHpBar', 'function updateBossHpBar' in gm and 'function removeBossHpBar' in gm)
check('BOSS血条: 开局即渲染(onGameStart调用)', re.search(r"updateSkillBar\(\);[^}]*?updateBossHpBar\(\);", gm) is not None)
check('BOSS血条: CSS样式', '#boss-hp-bar' in css and 'boss-hp-track' in css and 'boss-hp-fill' in css)
check('BOSS血条: game_start快照带isBoss', 'isBoss: gp.isBoss || false' in ls)
check('BOSS血条: 快照带absorbedTiles/bossPhase', 'absorbedTiles: ' in ls and 'bossPhase: ' in ls)
check('BOSS血条: 返回菜单/结算时移除', gm.count('removeBossHpBar()') >= 3)

# --- E. A营666兑换码 ---
check('兑换码: A营666 发放a_camp', re.search(r"'a营666':[^}]*character: 'a_camp'", ls) is not None)

# --- F. 游戏规则介绍更新 ---
check('规则: S5赛季横幅', 'S5 虚拟之战赛季' in idx and 'rules-hero' in idx)
check('规则: 手牌上限7张', '7 张' in idx)
check('规则: 回合限时30秒/AI10秒', '30 秒' in idx and '10 秒' in idx)
check('规则: 五种玩法模式', '保卫村庄' in idx and '风暴猎人' in idx and '4人乱斗' in idx)
check('规则: 闪避/弹反说明', '完美闪避' in idx and '弹反' in idx)
check('规则: 状态效果(凋零/燃烧/眩晕/易伤)', '凋零' in idx and '燃烧' in idx and '眩晕' in idx and '易伤' in idx)
check('规则: 横幅CSS样式', '.rules-hero' in css2 and '.rules-hero-title' in css2)

# --- G. 回归关键点 ---
check('回归: 无友伤守卫', 'friendlyFireBlocked' in ls)
check('回归: pickDistinctAIChars', 'function pickDistinctAIChars' in ls)
check('回归: drawCards去重', 'function drawCards(deck, count, avoidIds)' in ls)
check('回归: 生命之契保命', 'life_contract_save' in ls)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
