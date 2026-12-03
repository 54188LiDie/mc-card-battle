# -*- coding: utf-8 -*-
"""v30.0 APK 验证：303形态切换CD+冷却减少 / 史蒂夫旧贴图回退 / AI优化"""
import zipfile, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

APK = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/破晓之战S5虚拟之战赛季-v30.0.apk'
z = zipfile.ZipFile(APK)
names = z.namelist()

def read(p):
    return z.read('assets/public/' + p).decode('utf-8', errors='ignore')

checks = []
def check(name, ok):
    checks.append((name, ok))
    print(('PASS' if ok else 'FAIL'), name)

ls = read('js/local-server.js')
gj = read('js/game.js')
sw = read('sw.js')

# --- 303 形态切换 ---
check('303 form_shift cd=1', "id: 'form_shift', name: '虚化', cd: 1" in ls)
check('303 切换减冷却逻辑存在', 'formSkillIds' in ls and 'cdReduced' in ls)
check('303 镰刀技能组冷却名单', "['blood_scythe', 'gale_dash', 'reel_blade']" in ls)
check('303 太刀技能组冷却名单', "['flash_blade', 'turbulence', 'code_space']" in ls)
check('303 切换日志提及冷却-1', '技能冷却-1' in ls)
check('303 光辉岁月case完整', "case 'glorious_days':" in ls and 'gloriousDaysActive = 3' in ls)

# --- 史蒂夫贴图回退 ---
check('server steve.jpg 引用', "image: 'images/steve.jpg'" in ls)
check('game.js steve.jpg 引用', "image: 'images/steve.jpg'" in gj)
check('sw.js 缓存 steve.jpg', "'/public/images/steve.jpg'" in sw)
check('无 steve.png 残留引用', 'steve.png' not in ls and 'steve.png' not in gj and 'steve.png' not in sw)
check('APK内 steve.jpg 存在', 'assets/public/images/steve.jpg' in names)
check('APK内 steve.png 已移除', 'assets/public/images/steve.png' not in names)

# --- AI 优化 ---
check('AI 普攻优先步骤', '普攻优先' in ls)
check('AI 行动时间预算', 'aiTimeTight' in ls and '_aiTurnStart' in ls)
check('AI 预算阈值5500', 'aiElapsed > 5500' in ls)
check('AI 卡牌阶段受预算约束', 'if (aiPlayer.hand.length > 0 && !aiTimeTight)' in ls)
check('AI 技能阶段受预算约束', 'aiPlayer.character.abilities && !aiTimeTight' in ls)
check('AI 蓄力阶段受预算约束', 'aiPlayer.moveRange + 1 && !aiTimeTight' in ls)
check('AI 延迟已压缩(无1800)', ', 1800);' not in ls)
check('AI 延迟已压缩(决策链无1500)', 'aiTakeTurn(room, aiPlayer), 1500' not in ls)
check('AI 延迟900存在', 'setTimeout(() => aiTakeTurn(room, aiPlayer), 900);' in ls)
check('AI 回合起始延迟600', 'aiTakeTurn(room, current);\n  }, 600);' in ls)

# --- 基础完整性 ---
check('steve hp45 保留', "name: '史蒂夫', rarity: 'common'" in ls and 'hp: 45' in ls)
check('兑换码 ld0925 保留', "'ld0925'" in ls)
check('村庄模式保留', 'state.village' in ls)
check('闪避系统保留', 'DODGE_LIMIT_PER_TURN' in ls)

fails = [n for n, ok in checks if not ok]
print(f"\n共 {len(checks)} 项，通过 {len(checks) - len(fails)}，失败 {len(fails)}")
sys.exit(1 if fails else 0)
