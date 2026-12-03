# -*- coding: utf-8 -*-
"""v32.99 APK 产物验证：击杀UI头像分层 + 斩击限定 + 暴击纯数字 + 三段原声音效"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6创世之力-v32.99.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

ls = read('js/local-server.js')
pv = read('js/pve.js')
gj = read('js/game.js')
au = read('js/audio.js')
dq = read('js/daily.js')
idx = read('index.html')
css = read('css/board.css')
sw = read('sw.js')

results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS' if cond else 'FAIL') + ' | ' + name)

# --- 版本号 ---
check('VER SW v1.3.110', 'mc-card-battle-v1.3.110' in sw)
check('VER game?v=112 / audio?v=21 / board.css?v=67 / daily.js',
      'js/game.js?v=112' in idx and 'js/audio.js?v=21' in idx and 'css/board.css?v=67' in idx and 'js/daily.js' in idx)

# --- 三段音效文件真实打包 ---
names = set(z.namelist())
for f in ['ult_cooldown.mp3','kill_1to4.mp3','kill_5.mp3']:
    check('SFX 文件 %s 已打包' % f, ('assets/public/sounds/' + f) in names)
check('SFX audio.js 注册三段', "ultCooldown: 'sounds/ult_cooldown.mp3'" in au and "kill1to4: 'sounds/kill_1to4.mp3'" in au and "kill5: 'sounds/kill_5.mp3'" in au)
check('SFX 击杀接线 kill5/kill1to4', gj.count(">= 5 ? 'kill5' : 'kill1to4'") >= 2)
check('SFX 大招完成 ultCooldown', "AudioSystem.play('ultCooldown')" in gj)

# --- 视觉改动 ---
check('VIS 头像大小分层', '.kill-feed-head.latest {\n  width: clamp(52px, 10vh, 82px)' in css)
check('VIS 斩击限定头像行', 'inset: -4px;' in css and 'kill-feed-slash' in idx and 'headsEl.querySelector' in gj)
check('VIS 暴击纯数字(无文字)', 'crit-subtitle-title' not in idx and 'crit-subtitle-title' not in css)

# --- 防回退（v32.98 关键功能仍在） ---
check('REG daily.js 数据层在', 'mc_daily_v1' in dq and 'function reportDailyBattle' in gj)
check('REG 召唤物0血死亡在', 'function checkSummonDeath' in ls and 'function sweepDeadSummons' in ls)
check('REG 普攻升级加成在', 'pveAtkMul: charData.pveAtkMul' in ls and 'finalSummonDmg' in ls)
check('REG 小队站位在', 'teamSpawnPos' in gj and 'room.teamSpawnPos' in ls)

passed = sum(1 for _, c in results if c)
print('----')
print('APK v32.99 TOTAL %d | PASS %d | FAIL %d' % (len(results), passed, len(results)-passed))
sys.exit(0 if passed == len(results) else 1)
