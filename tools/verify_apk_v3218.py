# -*- coding: utf-8 -*-
"""v32.18 APK 验证：修复「刹」技能无法选中目标（useSkill 缺 skill_target_piece 分支）；含 v32.17/v32.16 回归"""
import zipfile, sys, re

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.18.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')
names = z.namelist()

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('SW缓存bump v1.3.27', "mc-card-battle-v1.3.27" in sw)
check('index脚本版本 v=38/v=40', 'js/local-server.js?v=38' in idx and 'js/game.js?v=40' in idx)
check('APK版本命名 v32.18', 'v32.18' in APK)

# ===== v32.18 修复点：刹技能可选中目标 =====
check('FIX1 useSkill 目标棋子分支含 alloy_blade+round_kick',
      "skillId === 'soul_recoil' || skillId === 'alloy_blade' || skillId === 'round_kick' || (skillId === 'arrow_ult' && State.pendingUltMode === 'flash')" in gm)
check('FIX2 合金弯刀提示名', "skillId === 'alloy_blade' ? '合金弯刀'" in gm)
check('FIX3 横踢打击提示名', "skillId === 'round_kick' ? '横踢打击'" in gm)
check('FIX4 进入选目标态 skill_target_piece', "State.actionMode = 'skill_target_piece';" in gm and gm.count("State.actionMode = 'skill_target_piece';") >= 2)
check('FIX5 onPieceClick 白名单含两技能', "'soul_recoil', 'alloy_blade', 'round_kick']" in gm)
check('FIX6 高亮合金弯刀/横踢敌人', "if (skillId === 'alloy_blade' || skillId === 'round_kick') {" in gm)
check('FIX7 确认释放带 targetId', "targetId: target.targetId," in gm)

# ===== 刹·角色定义（回归 v32.17） =====
check('S1 刹角色定义(刺客/epic/250)',
      "id: 'sha', name: '刹', rarity: 'epic'" in ls and "class: '刺客'" in ls and "price: 250" in ls)
check('S2 刹数值 hp20/攻5/距3/甲5',
      "hp: 20, maxHp: 20, attack: 5, chargedAttack: 7, attackRange: 3, moveRange: 2, armor: 5" in ls)
check('S3 三技能+大招定义',
      "id: 'alloy_blade'" in ls and "id: 'round_kick'" in ls and "id: 'blade_dance'" in ls and "id: 'awaken', name: '觉醒', cd: 0" in ls)
check('S4 被动三连击描述', "被动·三连击：每回合可普攻3次" in ls and "skill: '合金弯刀', passive: '三连击'" in ls)
check('S5 贴图指向 sha.jpg', "image: 'images/sha.jpg'" in ls)

# ===== 一技能·合金弯刀 =====
check('A1 alloy_blade case', "case 'alloy_blade': {" in ls)
check('A2 消耗所有护盾', "target.shield = 0" in ls)
check('A3 cd3', "{ id: 'alloy_blade', name: '合金弯刀', cd: 3" in ls)
check('A4 服务端读取 targetId', "const abTargetId = data.targetId;" in ls)

# ===== 二技能·横踢打击 =====
check('B1 round_kick case', "case 'round_kick': {" in ls)
check('B2 位移到目标前+击退', "knockbackPlayer(room, state, rkTarget, rkLand, 1)" in ls)
check('B3 护甲-50%持续3回合', "rkTarget.effects.push({ type: 'armor_shred', pct: 0.5, duration: 3 })" in ls)
check('B4 armor_shred 生效于有效护甲', "if (e.type === 'armor_shred' && e.pct) effArmor = effArmor * (1 - e.pct);" in ls)
check('B5 服务端读取 targetId', "const rkTargetId = data.targetId;" in ls)

# ===== 三技能·连斩 =====
check('C1 blade_dance case', "case 'blade_dance': {" in ls)
check('C2 姿态2回合', "player.bladeDanceTurns = 2;" in ls)
check('C3 每回合两次波次', "resolveBladeDanceWave(room, state, player, 1);" in ls and "resolveBladeDanceWave(room, state, player, 2);" in ls)
check('C4 2格内AOE 10伤', "manhattanDistance(player.position, t.position) <= 2" in ls)
check('C5 命中-1甲/3回合(corrosion)', "t.effects.push({ type: 'corrosion', duration: 3, source: 'blade_dance' });" in ls)
check('C6 回合开始tick钩子', "function tickBladeDancePerTurn(room, state, player) {" in ls and "tickBladeDancePerTurn(room, state, nextPlayer);" in ls)

# ===== 大招·觉醒 =====
check('D1 awaken case(手动禁用)', "case 'awaken':" in ls)
check('D2 死亡时不立即死亡+怒气>=1', "if (target.hp - hpDamage <= 0 && target.characterId === 'sha' && (target.rage || 0) >= 1)" in ls)
check('D3 每层回3血/加1攻', "target.hp = Math.min(target.maxHp, rageUsed * 3);" in ls and "target.attack += rageUsed;" in ls)
check('D4 怒气>10 永久+20%全伤害', "if (rageUsed > 10) target.damageAmp = (target.damageAmp || 0) + 0.2;" in ls)
check('D5 觉醒广播(视频/粒子)', "skillId: 'awaken'," in ls)
check('D6 damageAmp 全伤害增伤钩子', "damage = Math.max(1, Math.round(damage * (1 + attacker.damageAmp)));" in ls)
check('D7 awakenTriggered 标记', "awakenTriggered: true" in ls)

# ===== 被动·三连击 + 怒气 =====
check('E1 回合重置3次普攻', "nextPlayer.shaAttacksLeft = 3;" in ls)
check('E2 普攻消耗(绕单次限制)', "if (player && player.characterId === 'sha' && (player.shaAttacksLeft || 0) > 0)" in ls)
check('E3 命中+1怒气', "player.rage = (player.rage || 0) + 1;" in ls)
check('E4 rage_gained 广播', "event: 'rage_gained'" in ls)
check('E5 快照含 rage/shaAttacksLeft/damageAmp', "rage: gp.rage || 0," in ls and ls.count("rage: gp.rage || 0,") == 2 and "damageAmp: gp.damageAmp || 0," in ls)

# ===== AI 接入 =====
check('F1 AI角色池含 sha', "'illusionist', 'sha']" in ls)
check('F2 AI技能射程表', "'alloy_blade': 3, 'round_kick': 3, 'blade_dance': 2, 'awaken': 0" in ls)
check('F3 AI三技能case', "v32.17 刹·合金弯刀" in ls and "v32.17 刹·横踢打击" in ls and "v32.17 刹·连斩" in ls)
check('F4 商店含 sha', "owned: player.ownedCharacters.includes('sha')" in ls)

# ===== 前端（回归 v32.17） =====
check('G1 技能图标', "'alloy_blade': '🔪', 'round_kick': '🦵', 'blade_dance': '⚔️', 'awaken': '💜'" in gm)
check('G2 技能中文名', "'alloy_blade': '合金弯刀', 'round_kick': '横踢打击', 'blade_dance': '连斩', 'awaken': '觉醒'" in gm)
check('G3 大招视频 sha_awaken.mp4', "playUltimateVideo('videos/sha_awaken.mp4'" in gm)
check('G4 连斩波次特效事件', "case 'blade_dance_wave':" in gm)
check('G5 普攻×3按钮', "'普攻×3' : ('普攻×' + Math.max(0, shaLeft))" in gm)
check('G6 怒气紫色显示💜', "(p.characterId === 'sha' && p.rage > 0) ? '💜' + p.rage" in gm)
check('G7 觉醒为终极技能', "'awaken'].includes(skillId);" in gm)

# ===== 资源 =====
check('R1 贴图 sha.jpg 打进APK', 'assets/public/images/sha.jpg' in names)
check('R2 觉醒视频打进APK', 'assets/public/videos/sha_awaken.mp4' in names)
check('R3 视频体积合理(>1MB)', z.getinfo('assets/public/videos/sha_awaken.mp4').file_size > 1_000_000)

# ===== v32.16 回归 =====
check('回归v3216: 金锭固定卡组', "['golden_apple', 'heal_potion_1', 'block', 'tnt', 'gold_ingot']" in ls)
check('回归v3216: 蓄力上限4层', '蓄力已达上限（4层）' in ls)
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

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
