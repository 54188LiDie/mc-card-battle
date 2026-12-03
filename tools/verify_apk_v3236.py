# -*- coding: utf-8 -*-
"""v32.36 跨网联机+服务器口令 APK 内容验证
覆盖：v32.36 版本号 / 口令验证门(getServerPassword+verify_password+auth_required/auth_failed) /
      客户端口令输入框与自动发送 / host-server 口令解析 / v32.35 全量回归
"""
import zipfile, re, sys, os

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.36.apk'
if not os.path.exists(APK):
    APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'

results = []
def report(name, ok, detail=''):
    results.append(ok)
    print(('PASS' if ok else 'FAIL') + ' | ' + name + ((' | ' + detail) if detail else ''))

z = zipfile.ZipFile(APK)
P = 'assets/public/'
def rd(p):
    return z.read(P + p).decode('utf-8', 'ignore')

def B(x):
    return bool(x)

idx = rd('index.html')
sw = rd('sw.js')
ls = rd('js/local-server.js')
gs = rd('js/game.js')

# ============ v32.36 版本 ============
report('V01 版本号 index (local-server?v=55 / game?v=57)',
       'js/local-server.js?v=55' in idx and 'js/game.js?v=57' in idx)
report('V02 Service Worker v1.3.45', "CACHE_NAME = 'mc-card-battle-v1.3.45'" in sw)

# ============ v32.36 服务器口令 ============
report('V03 服务端口令门：getServerPassword + verify_password 分支',
       'function getServerPassword' in ls and "case 'verify_password'" not in ls
       and "msg.type === 'verify_password'" in ls and "send(ws, 'auth_failed'" in ls)
report('V04 未验证只提示一次 auth_required（防刷屏）',
       'player.authPrompted' in ls and "send(adapter, 'auth_required'" in ls)
report('V05 未验证消息被拦截 return',
       B(re.search(r"if \(_srvPwd && !player\.authOk\) \{[\s\S]{0,900}return;", ls)))
report('V06 客户端：口令输入框 + 保存 + 自动发送',
       'host-pwd-input' in gs and "localStorage.setItem('pkzs_client_password'" in gs
       and "type: 'verify_password'" in gs)
report('V07 客户端：auth_required/auth_failed 处理',
       "case 'auth_required':" in gs and "case 'auth_failed':" in gs
       and 'showJoinHostModal()' in gs)
report('V08 离线模式跳过口令（createWebSocket authOk=true）',
       B(re.search(r"createWebSocket[\s\S]{0,2500}playerInfo\.authOk = true", ls, re.S)))

# ============ 回归：v32.35 ============
report('V09 德鲁伊定义+四技能（v32.35回归）',
       "'druid': { id: 'druid', name: '德鲁伊'" in ls
       and all(("case '%s':" % s) in ls for s in ['poison_arrow', 'growth', 'summon_spirits', 'nature_blessing']))
report('V10 属性/法术爆发（v32.35回归）',
       'elemHitCounters' in ls and "event: 'elem_burst'" in ls and 'kinds >= 2' in ls)
report('V11 kill_feedback 击杀特效（v32.35回归）',
       'function broadcastKillFeedback' in ls and "case 'kill_feedback':" in gs)
report('V12 applySummonDamage 召唤物受击（v32.35回归）',
       'function applySummonDamage' in ls and 'function isTargetableSummon' in ls)
report('V13 德鲁伊/精灵贴图进包',
       any(n.endswith('images/druid.jpg') for n in z.namelist())
       and any(n.endswith('images/spirit_archer.png') for n in z.namelist()))
report('V14 tickIceShards 弹射冰块（v32.34回归）',
       'function tickIceShards' in ls and 'ice_shard_bounce' in ls)
report('V15 溺尸王三叉戟狂欢（v32.31回归）',
       "'drowned_king': { id: 'drowned_king'" in ls and 'trident_carnival' in ls)
report('V16 terrainHit 中央分发（v32.30回归）', 'function terrainHit' in ls)

print('')
total = len(results)
ok = sum(results)
print('========== v32.36 APK 校验: %d/%d ==========' % (ok, total))
sys.exit(0 if ok == total else 1)
