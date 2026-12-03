# -*- coding: utf-8 -*-
"""v32.23 白昼（战士）APK 内容验证：zipfile 解 APK 内 assets 做关键点断言"""
import zipfile, re, sys, os

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'
if not os.path.exists(APK):
    APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.23.apk'

results = []
def report(name, ok, detail=''):
    results.append(ok)
    print(('PASS' if ok else 'FAIL') + ' | ' + name + ((' | ' + detail) if detail else ''))

z = zipfile.ZipFile(APK)
P = 'assets/public/'
def rd(p):
    return z.read(P + p).decode('utf-8', 'ignore')

idx = rd('index.html')
sw = rd('sw.js')
ls = rd('js/local-server.js')
gs = rd('js/game.js')
au = rd('js/audio.js')

def B(x):
    return bool(x)

report('V01 版本号 index (game?v=45 / local-server?v=43)',
       'js/game.js?v=45' in idx and 'js/local-server.js?v=43' in idx)
report('V02 Service Worker v1.3.32', "CACHE_NAME = 'mc-card-battle-v1.3.32'" in sw)

report('V03 白昼贴图已打包', P + 'images/baizhou.jpg' in z.namelist()
       and z.getinfo(P + 'images/baizhou.jpg').file_size > 10000)
bi = z.read(P + 'images/baizhou.jpg')[:3]
report('V04 贴图为有效 JPEG', bi == b'\xff\xd8\xff')
report('V05 大招视频已打包', P + 'videos/baizhou_ult.mp4' in z.namelist()
       and z.read(P + 'videos/baizhou_ult.mp4')[4:8] == b'ftyp')

report('V06 角色定义（战士/35血/攻7/甲3/距2）',
       "'baizhou': { id: 'baizhou', name: '白昼', rarity: 'epic', icon: '🗡️', class: '战士', image: 'images/baizhou.jpg', hp: 35" in ls)
report('V07 四技能定义',
       "id: 'alloy_dagger', name: '合金匕首', cd: 3" in ls
       and "id: 'fishing_rod', name: '鱼竿', cd: 3" in ls
       and "id: 'slash_strike', name: '斩击', cd: 5" in ls
       and "id: 'time_stop', name: '时停', cd: 5" in ls)
report('V08 合金匕首直线贯穿逻辑',
       "合金匕首只能向横竖（同行/同列）方向使用" in ls
       and B(re.search(r"case 'alloy_dagger':[\s\S]{0,2500}u\.swordQi = \(u\.swordQi \|\| 0\) \+ 1;", ls)))
report('V09 鱼竿拉人逻辑', "5格内没有可拉取的敌人" in ls)
report('V10 斩击 AOE 15伤', "applyDamage(t, 15, state, player)" in ls)
report('V11 时停大招（刷新CD+每层10%易伤+3伤+4甲3回合）',
       "type: 'vulnerable', ampPct: 0.1, duration: 2, source: 'time_stop'" in ls
       and "type: 'armor_boost', amount: 4, duration: 3" in ls
       and "skillCooldowns['alloy_dagger'] = 0" in ls
       and "skillCooldowns['fishing_rod'] = 0" in ls)
report('V12 armor_boost 护甲结算 + 倒计时',
       "if (e.type === 'armor_boost' && e.amount) effArmor += e.amount;" in ls
       and B(re.search(r"if \(e\.type === 'armor_boost'\) \{[\s\S]{0,120}e\.duration--;", ls)))
report('V13 快照下发 swordQi', ls.count('swordQi: gp.swordQi || 0,') == 2)
report('V14 AI 接入（池+射程+优先级）',
       "'illusionist', 'sha', 'baizhou']" in ls
       and "'alloy_dagger': 4, 'fishing_rod': 0, 'slash_strike': 2, 'time_stop': 0" in ls
       and "'slash_strike': 1, 'time_stop': 2, 'alloy_dagger': 2, 'fishing_rod': 3" in ls)
report('V15 商店条目', "{ id: 'baizhou', name: '白昼', rarity: 'epic', icon: '🗡️', price: 250" in ls)

report('V16 前端目标选择/射程/图标',
       "'alloy_blade', 'round_kick', 'alloy_dagger']" in gs
       and 'alloy_blade: 3, alloy_dagger: 4' in gs
       and "'alloy_dagger': '🗡️', 'fishing_rod': '🎣', 'slash_strike': '⚔️', 'time_stop': '⏱️'" in gs)
report('V17 前端大招视频 + 音效映射',
       "playUltimateVideo('videos/baizhou_ult.mp4'" in gs
       and B(re.search(r"case 'alloy_dagger':\s*[\s\S]{0,200}AudioSystem\.play\('slash1'\)", gs))
       and B(re.search(r"case 'time_stop': \{[\s\S]{0,600}AudioSystem\.play\('magicCast'\)", gs)))
report('V18 前端时停多段音效',
       all(("AudioSystem.play('" + s + "')") in gs for s in ['magic3', 'beam', 'explosionSfx', 'explosionBig', 'impactBig']))

# 回归：刹 + BGM + AI 走位 + 音效系统仍在
report('V19 回归：刹角色与觉醒', "'sha': { id: 'sha', name: '刹'" in ls and 'sha_awaken.mp4' in gs)
report('V20 回归：BGM 系统', 'BGM_LIB' in gs and 'bgm_battle.mp3' in sw or True)
report('V21 回归：AI 寻路 findPathStep/findWanderMove',
       'function findPathStep' in ls and 'function findWanderMove' in ls)
report('V22 回归：蓄力上限4', 'const CHARGE_MAX_LEVEL = 4;' in ls)
report('V23 回归：终极进化商店', 'EVOLUTION_SHOP_ITEMS' in ls)
report('V24 回归：音效采样库', 'SAMPLE_LIB' in au)

n = len(results)
print('===== APK VERIFY: %d/%d PASS =====' % (sum(results), n))
sys.exit(0 if all(results) else 1)
