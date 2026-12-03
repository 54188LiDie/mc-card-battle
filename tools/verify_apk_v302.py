# -*- coding: utf-8 -*-
"""v30.2 APK 验证：恼鬼贴图化 / 村庄选人bug修复 / 史蒂夫代码重置+新贴图"""
import zipfile, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

APK = 'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/破晓之战S5虚拟之战赛季-v30.2.apk'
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

# --- 史蒂夫重置 ---
check('server steve 用新贴图 steve.png', "image: 'images/steve.png'" in ls)
check('game.js steve 用新贴图', "image: 'images/steve.png'" in gj)
check('sw.js 缓存 steve.png', "'/public/images/steve.png'" in sw)
check('无 steve.jpg 残留引用', 'steve.jpg' not in ls and 'steve.jpg' not in gj and 'steve.jpg' not in sw)
check('APK内 steve.png 存在', 'assets/public/images/steve.png' in names)
check('APK内 steve.jpg 已移除', 'assets/public/images/steve.jpg' not in names)
check('steve 技能组完整(门板/珍珠/矿车/合金剑)', "id: 'door_shield'" in ls and "id: 'ender_pearl'" in ls and "id: 'minecart'" in ls and "id: 'netherite_sword'" in ls)
check('steve 重置注释标记', 'v30.2 彻底重置' in ls)

# --- 村庄选人bug ---
check('老角色卡已删除(村民)', "id: 'villager', name: '村民'" not in gj)
check('老角色卡已删除(雪傀儡)', "id: 'snow_golem'" not in gj)
check('老角色卡已删除(末影龙)', "id: 'ender_dragon', name" not in gj)
check('老角色卡已删除(苦力怕)', "id: 'creeper'" not in gj)
check('选人列表注释标记', '修复村庄模式选人无效bug' in gj)
check('9个有效角色完整', all(f"id: '{c}'" in gj for c in ['steve','golem_golden','alex','evoker','piglin_priest','blood_abyss','a_camp','wither','entity303']))

# --- 恼鬼贴图 ---
check('APK内 vex.jpg 存在', 'assets/public/images/vex.jpg' in names)
check('APK内 vex_empowered.jpg 存在', 'assets/public/images/vex_empowered.jpg' in names)
check('召唤时记录强化状态', 'empowered: !!player.empowerActive' in ls)
check('强化技能设置empowered', 's.empowered = true' in ls)
check('summons序列化含empowered', 'empowered: s.empowered || false' in ls)
check('前端恼鬼贴图渲染', "wantEmp ? 'images/vex_empowered.jpg' : 'images/vex.jpg'" in gj)
check('前端强化状态比对触发重建', "summon.dataset.empowered !== String(wantEmp)" in gj)
check('强化红光特效', 'drop-shadow(0 0 5px #f44)' in gj)
check('sw.js 缓存恼鬼贴图', "'/public/images/vex.jpg'" in sw and "'/public/images/vex_empowered.jpg'" in sw)

# --- 回归：v30.0/v30.1 关键点 ---
check('303 form_shift cd=1 保留', "id: 'form_shift', name: '虚化', cd: 1" in ls)
check('乱流十字AOE保留', '对十字5格内所有敌人造成5伤害' in ls)
check('tint-green 保留', '.sprite-fx.tint-green' in read('css/board.css'))
check('AI普攻优先保留', '普攻优先' in ls)
check('兑换码ld0925保留', "'ld0925'" in ls)
check('村庄模式保留', 'state.village' in ls)

fails = [n for n, ok in checks if not ok]
print(f"\n共 {len(checks)} 项，通过 {len(checks) - len(fails)}，失败 {len(fails)}")
sys.exit(1 if fails else 0)
