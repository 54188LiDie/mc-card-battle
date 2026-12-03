# -*- coding: utf-8 -*-
"""v33.06 APK 产物验证：击杀浮层最高层 + PVE 普攻场外/局内一致 + 防回退"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6创世之力-v33.06.0.apk'
z = zipfile.ZipFile(APK)
NAMES = set(z.namelist())

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gj = read('js/game.js')
idx = read('index.html')
sw = read('sw.js')
pv = read('js/pve.js')
ls = read('js/local-server.js')

results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS' if cond else 'FAIL') + ' | ' + name)

# --- 版本号 v33.06 ---
check('VER SW v1.3.117', 'mc-card-battle-v1.3.117' in sw)
check('VER game?v=118', 'js/game.js?v=118' in idx)
check('VER local-server?v=101', 'js/local-server.js?v=101' in idx)
check('VER pve?v=26', 'js/pve.js?v=26' in idx)

# --- 击杀浮层最高层 ---
check('L1 浮层提升函数', 'promoteKillOverlaysToTop' in gj and 'v33.06' in gj)
check('L2 三浮层提升到 game-screen', "['kill-subtitle', 'kill-feed', 'crit-subtitle']" in gj and 'gs.appendChild(el)' in gj)
check('L3 缩放变量同步根元素', "document.documentElement.style.setProperty('--fxz', fz)" in gj)

# --- PVE 普攻场外/局内一致 ---
check('A1 下发 atkDisplay=effAttack', 'atkDisplay: effAttack(id)' in pv)
check('A2 服务端消费 atkDisplay', 'const atkDisplay =' in ls and 'entry.atkDisplay' in ls)
check('A3 剥离等级倍率', 'Math.round(atkDisplay / lvAtkMul)' in ls)
check('A4 蓄力同比例放大', 'aligned / prevAtk' in ls)

# --- 防回退 ---
check('REG1 总击杀数语义在(无连杀链)', 'chainTimer' not in gj and '本局累计总击杀数' in gj)
check('REG2 第七章 PVE 在', "id: 7, name: '遗页'" in pv and 'boss_nameless' in pv)
check('REG3 叮音效时机在', '_ultCdPrev' in gj and 'resetUltCooldownWatch()' in gj)
check('REG4 皮肤光环+角色主题在', 'var SKIN_AURA_THEMES = {' in gj and 'var CHARACTER_THEMES = {' in gj)
check('REG5 Canvas粒子引擎在', 'global.FX = {' in read('js/fx-engine.js'))
check('REG6 5v5+每日任务在', 'data-mode="5v5"' in idx and 'mc_daily_v1' in read('js/daily.js'))
check('REG7 第七章素材在', 'assets/public/images/mob_boss_nameless.jpg' in NAMES and 'assets/public/images/ch7_entry_cg.jpg' in NAMES)

passed = sum(1 for _, c in results if c)
print('----')
print('APK v33.06 TOTAL %d | PASS %d | FAIL %d' % (len(results), passed, len(results)-passed))
sys.exit(0 if passed == len(results) else 1)
