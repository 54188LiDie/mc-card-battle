# -*- coding: utf-8 -*-
"""v33.05 APK 产物验证：击杀 UI 总击杀数（无连杀链）+ 防回退"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6创世之力-v33.05.0.apk'
z = zipfile.ZipFile(APK)
NAMES = set(z.namelist())

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gj = read('js/game.js')
idx = read('index.html')
sw = read('sw.js')
pv = read('js/pve.js')

results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS' if cond else 'FAIL') + ' | ' + name)

# --- 版本号 v33.05 ---
check('VER SW v1.3.116', 'mc-card-battle-v1.3.116' in sw)
check('VER game?v=117', 'js/game.js?v=117' in idx)

# --- 总击杀数（无连杀链） ---
check('K1 v33.05 总击杀数标记', 'v33.05' in gj and '本局累计总击杀数' in gj)
check('K2 无 chainTimer 字段', 'chainTimer' not in gj)
check('K3 无 4.2 秒超时归零', 'setTimeout(resetKillFeed, 4200)' not in gj and '4.2 秒无新击杀' not in gj)
check('K4 count 持续累加', '_killFeed.count += 1' in gj)
check('K5 resetKillFeed 归零(本局边界)', 'function resetKillFeed()' in gj and '_killFeed.count = 0' in gj)
check('K6 count 渲染到 DOM', 'countEl.textContent = String(_killFeed.count)' in gj)
check('K7 音效按总击杀数分层', gj.count("AudioSystem.play(_kc") >= 2 and ">= 5 ? 'kill5' : 'kill1to4'" in gj)
check('K8 击杀反馈延迟0.67秒', gj.count('}, 670);') >= 2)
check('K9 __killFeed 钩子在', 'window.__killFeed' in gj and 'count: _killFeed.count' in gj)

# --- 防回退 ---
check('REG1 第七章 PVE 在', "id: 7, name: '遗页'" in pv and 'boss_nameless' in pv)
check('REG2 叮音效时机在', '_ultCdPrev' in gj and 'resetUltCooldownWatch()' in gj)
check('REG3 皮肤光环+角色主题在', 'var SKIN_AURA_THEMES = {' in gj and 'var CHARACTER_THEMES = {' in gj)
check('REG4 Canvas粒子引擎在', 'global.FX = {' in read('js/fx-engine.js'))
check('REG5 5v5+每日任务在', 'data-mode="5v5"' in idx and 'mc_daily_v1' in read('js/daily.js'))
check('REG6 第七章素材在', 'assets/public/images/mob_boss_nameless.jpg' in NAMES and 'assets/public/images/ch7_entry_cg.jpg' in NAMES)

passed = sum(1 for _, c in results if c)
print('----')
print('APK v33.05 TOTAL %d | PASS %d | FAIL %d' % (len(results), passed, len(results)-passed))
sys.exit(0 if passed == len(results) else 1)
