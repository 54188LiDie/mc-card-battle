# -*- coding: utf-8 -*-
"""v30.1 APK 验证：乱流技能改版（十字5格AOE+代码空间席卷+绿色特效）"""
import zipfile, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

APK = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/破晓之战S5虚拟之战赛季-v30.1.apk'
z = zipfile.ZipFile(APK)

def read(p):
    return z.read('assets/public/' + p).decode('utf-8', errors='ignore')

checks = []
def check(name, ok):
    checks.append((name, ok))
    print(('PASS' if ok else 'FAIL'), name)

ls = read('js/local-server.js')
gj = read('js/game.js')
css = read('css/board.css')

# --- 乱流新效果 ---
check('技能描述已更新(十字5格)', '对十字5格内所有敌人造成5伤害' in ls)
check('描述含代码空间席卷', '改为对代码空间内全部敌人发动' in ls)
check('5点伤害逻辑', 'applyDamage(t, 5, state, player)' in ls)
check('50%削甲', "type: 'armor_shred', duration: 2, pct: 0.5, label: '乱流削甲'" in ls)
check('20%易伤', "type: 'vulnerable', duration: 2, ampPct: 0.2, label: '乱流'" in ls)
check('附加1层侵蚀', 'applyCorrosionBy303(t, 1, state, player)' in ls)
check('十字判定(同行/列5格)', 'Math.max(dxT, dyT) <= 5' in ls)
check('代码空间内判定+全空间目标', 'tbInCS' in ls and 'turbulenceHits' in ls)
check('旧投射物不再生成', "state.turbulences.push({" not in ls)
check('弹反处理保留', '的【弹反】化解了乱流' in ls)

# --- AI ---
check('AI乱流决策已更新', 'tbVictims' in ls)
check('AI不再需要发射方向', "targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y });\n          return true;\n        }\n      }\n      break;\n    }\n\n    case 'code_space'" not in ls)

# --- 前端特效 ---
check('绿色染色类tint-green', '.sprite-fx.tint-green' in css)
check('绿色滤镜含sepia转色', 'sepia(1) saturate(3.5) hue-rotate(55deg)' in css)
check('乱流skill_used改AOE特效', 'playSpriteFx(t.id, \'tornado\', { cls: \'tint-green\', scaleMul: tbScale })' in gj)
check('代码空间席卷提示', '乱流席卷代码空间!' in gj)
check('旧追踪提示已移除', '乱流追踪中!' not in gj)
check('乱流无需选目标(已从列表移除)', "skillId === 'flash_blade' || skillId === 'turbulence'" not in gj and "State.skillTargetId === 'flash_blade' || State.skillTargetId === 'turbulence'" not in gj)
check('乱流选目标高亮已移除', '高亮纵横方向4格内的地块' not in gj)
check('点击直接释放路径存在', "send('game_action', { action: 'use_skill', skillId: skillId })" in gj)

# --- v30.0 关键点回归 ---
check('303 form_shift cd=1 保留', "id: 'form_shift', name: '虚化', cd: 1" in ls)
check('切换减冷却保留', 'formSkillIds' in ls)
check('steve.jpg 保留', "image: 'images/steve.jpg'" in ls and "image: 'images/steve.jpg'" in gj)
check('AI普攻优先保留', '普攻优先' in ls)
check('AI时间预算保留', 'aiTimeTight' in ls)

fails = [n for n, ok in checks if not ok]
print(f"\n共 {len(checks)} 项，通过 {len(checks) - len(fails)}，失败 {len(fails)}")
sys.exit(1 if fails else 0)
