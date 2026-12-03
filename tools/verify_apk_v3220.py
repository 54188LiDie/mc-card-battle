# -*- coding: utf-8 -*-
"""v32.20 APK 验证：刹·连斩释放体验修复 + 觉醒(每层+5血/无上限/+10上限) + 怒气UI + AI优化 + 蓄力上限4层；含 v32.17/v32.16 回归"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.20.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
css = read('css/style.css')
idx = read('index.html')
names = z.namelist()

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本: SW缓存bump v1.3.29', 'mc-card-battle-v1.3.29' in sw)
check('版本: index脚本 v=40/v=42', 'js/local-server.js?v=40' in idx and 'js/game.js?v=42' in idx)
check('版本: APK命名 v32.20', 'v32.20' in APK)

# ===== v32.20-1 连斩释放体验修复 =====
check('连斩1: 姿态剩余回合改为1（首轮已即时结算）', 'player.bladeDanceTurns = 1;' in ls)
check('连斩2: 施放即刻结算两波',
      'resolveBladeDanceWave(room, state, player, 1);' in ls and 'resolveBladeDanceWave(room, state, player, 2);' in ls)
check('连斩3: 波次内 checkDeath 结算死亡', 'checkDeath(room, state, t, player); // v32.20' in ls)
check('连斩4: 姿态重复施放提示「连斩姿态已在进行中」', '连斩姿态已在进行中' in ls)
check('连斩5: 回合开始tick钩子', 'function tickBladeDancePerTurn(room, state, player) {' in ls and 'tickBladeDancePerTurn(room, state, nextPlayer);' in ls)
check('连斩6: 2格内AOE 10伤', 'manhattanDistance(player.position, t.position) <= 2' in ls)
check('连斩7: 命中-1甲/3回合(corrosion)', "t.effects.push({ type: 'corrosion', duration: 3, source: 'blade_dance' });" in ls)

# ===== v32.20-2 觉醒数值 =====
check('觉醒1: 每层回5血·无上限(不按maxHp截断)', 'target.hp = rageUsed * 5;' in ls)
check('觉醒2: 每次觉醒永久+10血量上限', 'target.maxHp = (target.maxHp || target.hp) + 10;' in ls)
check('觉醒3: 每层+1攻击', 'target.attack += rageUsed;' in ls)
check('觉醒4: 怒气>10 永久+20%全伤害', 'if (rageUsed > 10) target.damageAmp = (target.damageAmp || 0) + 0.2;' in ls)
check('觉醒5: 死亡时怒气>=1自动触发', "if (target.hp - hpDamage <= 0 && target.characterId === 'sha' && (target.rage || 0) >= 1)" in ls)
check('觉醒6: 广播含 maxHpBonus:10 / maxHp', 'maxHpBonus: 10,' in ls and 'maxHp: target.maxHp' in ls)
check('觉醒7: 觉醒描述已更新(+10血量上限)', '每层恢复5血量（无上限）' in ls and '血量上限+10' in ls)
check('觉醒8: awaken case 手动禁用', 'case \'awaken\':' in ls)
check('觉醒9: damageAmp 全伤害增伤钩子',
      'if (damage > 0 && attacker && (attacker.damageAmp || 0) > 0)' in ls
      and 'damage = Math.max(1, Math.round(damage * (1 + attacker.damageAmp)));' in ls)

# ===== v32.20-3 怒气UI(大招显示怒气层数) =====
check('UI1: 觉醒按钮渲染 💜N', "const isAwakenBtn = ultimate.id === 'awaken';" in gm and '`<span class="skill-cd ready">💜${awakenRageVal}</span>`' in gm)
check('UI2: 大招title显示当前怒气', '当前怒气：${awakenRageVal} 层' in gm)
check('UI3: updateSkillBar 觉醒分支显示💜N', "if (ability.id === 'awaken')" in gm)
check('UI4: 点觉醒给出被动说明toast', '觉醒为被动大招' in gm)
check('UI5: 连斩按钮姿态中显示⚔N回合', "cdSpanB.textContent = '⚔' + bdLeft + '回合';" in gm)
check('UI6: 姿态中再点连斩提示剩余回合', '连斩姿态进行中（剩余' in gm)
check('UI7: stance-active 高亮类', "btn.classList.add('stance-active');" in gm)

# ===== v32.20-4 AI优化 + 蓄力上限4层 =====
check('AI1: AI_SKILL_PRIORITY 刹(连斩1/合金2/横踢3)',
      "'blade_dance': 1, 'alloy_blade': 2, 'round_kick': 3" in ls)
check('AI2: 合金弯刀AI逻辑(斩杀/破盾/攒怒)', 'v32.20 刹·合金弯刀' in ls)
check('AI3: 横踢AI逻辑(护甲≥2或够不到才踢)', 'v32.20 刹·横踢打击' in ls and '≥2' in ls)
check('AI4: 连斩AI逻辑(2格内有敌才开)', 'v32.20 刹·连斩' in ls)
check('AI5: AI蓄力可堆叠至满(CHARGE_MAX_LEVEL)', ls.count('(aiPlayer.chargeLevel || 0) < CHARGE_MAX_LEVEL') == 2)
check('蓄力1: 常量 CHARGE_MAX_LEVEL = 4', 'const CHARGE_MAX_LEVEL = 4;' in ls)
check('蓄力2: handleCharge 用常量判定', 'if (curLevel >= CHARGE_MAX_LEVEL) {' in ls)
check('蓄力3: 上限提示文案(4层)', '蓄力已达上限（${CHARGE_MAX_LEVEL}层）' in ls)
check('蓄力4: _test 导出 CHARGE_MAX_LEVEL', 'CHARGE_MAX_LEVEL: CHARGE_MAX_LEVEL,' in ls)
check('蓄力5: 前端常量 CHARGE_MAX_LEVEL_CLIENT = 4', 'var CHARGE_MAX_LEVEL_CLIENT = 4;' in gm)
check('蓄力6: 蓄力按钮标签 x/4', "chargeLabel.textContent = chLvl > 0 ? ('蓄力 ' + chLvl + '/' + CHARGE_MAX_LEVEL_CLIENT) : '蓄力';" in gm)
check('蓄力7: 蓄力按钮禁用判定用常量', '(myPlayer.chargeLevel || 0) >= CHARGE_MAX_LEVEL_CLIENT' in gm)

# ===== v32.20 前端特效/血条 =====
check('特效1: 连斩波次2格紫闪 blade-dance-flash', 'blade-dance-flash' in gm)
check('特效2: CSS .board-cell.blade-dance-flash', '.board-cell.blade-dance-flash' in css)
check('特效3: CSS .skill-btn.stance-active', '.skill-btn.stance-active' in css)
check('特效4: 血条宽度封顶100%(觉醒可超上限)', 'hpPercent = Math.min(100, (p.hp / p.maxHp) * 100);' in gm)

# ===== 刹·角色/技能基础(回归) =====
check('回归k1: 刹角色定义(刺客/epic/250)', "id: 'sha', name: '刹', rarity: 'epic'" in ls and "class: '刺客'" in ls and 'price: 250' in ls)
check('回归k2: 刹数值 hp20/攻5/距3/甲5', 'hp: 20, maxHp: 20, attack: 5, chargedAttack: 7, attackRange: 3, moveRange: 2, armor: 5' in ls)
check('回归k3: 三技能+大招定义', "id: 'alloy_blade'" in ls and "id: 'round_kick'" in ls and "id: 'blade_dance'" in ls and "id: 'awaken', name: '觉醒', cd: 0" in ls)
check('回归k4: 被动三连击', '每回合可普攻3次' in ls and "passive: '三连击'" in ls)
check('回归k5: 合金弯刀消耗所有护盾', 'target.shield = 0' in ls)
check('回归k6: 横踢位移+击退+削甲', 'knockbackPlayer(room, state, rkTarget, rkLand, 1)' in ls and "rkTarget.effects.push({ type: 'armor_shred', pct: 0.5, duration: 3 })" in ls)
check('回归k7: 快照含 rage/shaAttacksLeft/damageAmp', 'rage: gp.rage || 0,' in ls and 'damageAmp: gp.damageAmp || 0,' in ls)
check('回归k8: AI角色池含 sha', "'illusionist', 'sha']" in ls)
check('回归k9: AI技能射程表', "'alloy_blade': 3, 'round_kick': 3, 'blade_dance': 2, 'awaken': 0" in ls)
check('回归k10: 前端技能图标/中文名', "'alloy_blade': '🔪', 'round_kick': '🦵', 'blade_dance': '⚔️', 'awaken': '💜'" in gm and "'alloy_blade': '合金弯刀'" in gm)
check('回归k11: 单体目标白名单含 alloy_blade/round_kick', "singleTargetSkills = [" in gm and "'alloy_blade', 'round_kick']" in gm)
check('回归k12: 大招视频 sha_awaken.mp4', "playUltimateVideo('videos/sha_awaken.mp4'" in gm)

# ===== v32.16 回归 =====
check('回归v3216: 金锭固定卡组', "['golden_apple', 'heal_potion_1', 'block', 'tnt', 'gold_ingot']" in ls)
check('回归v3216: 蓄力已达上限常量文案', '蓄力已达上限（${CHARGE_MAX_LEVEL}层）' in ls)
check('回归v3216: 蛛网首回合锁', "{ type: 'disable_skill', duration: 1, firstTurnLock: true }" in ls)
check('回归v3216: 末影飞雷神3次免疫', 'target.counterCharges > 3' in ls)
check('回归v3216: 终极进化模式', 'const EVOLUTION_SHOP_ITEMS' in ls and 'data-mode="evolution"' in idx)
check('回归v3216: 召唤物可被技能攻击', 'function findUnitTarget(state, id, byPlayer)' in ls)

# ===== 更早版本关键回归 =====
check('回归v3215: 分身自动接管', 'function autoEnterCloneControlIfAny(ev) {' in gm)
check('回归: isAllySummon', 'function isAllySummon(state, player, summon) {' in ls)
check('回归: 兑换码', "'ld7891'" in ls and "'ld0925'" in ls and "'a营666'" in ls)
check('回归: BOSS排最后', 'isBossMode ? (i < 4 ? 0 : 1) : i' in ls)
check('回归: 幻术师资源', 'assets/public/images/illusionist.jpg' in names and 'assets/public/images/zombie.jpg' in names)

# ===== 资源 =====
check('资源1: 贴图 sha.jpg 打进APK', 'assets/public/images/sha.jpg' in names)
check('资源2: 觉醒视频 sha_awaken.mp4 打进APK', 'assets/public/videos/sha_awaken.mp4' in names)
check('资源3: 视频体积合理(>1MB)', z.getinfo('assets/public/videos/sha_awaken.mp4').file_size > 1_000_000)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
