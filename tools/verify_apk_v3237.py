# -*- coding: utf-8 -*-
"""v32.37 平衡+觉醒PvP+UI表现 APK 内容验证
覆盖：v32.37 版本号 / 执行之龙强化 / 德鲁伊协同削弱(cd3上限2) / 觉醒PvP匹配 /
      末影珍珠价格3 / 受击红闪+镜头跟随+冲刺曲线 / 职业配色 / 前版全量回归
"""
import zipfile, re, sys, os

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.37.apk'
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
bcss = rd('css/board.css')

# ============ v32.37 版本 ============
report('V01 版本号 index (local-server?v=57 / game?v=59 / board.css?v=48)',
       'js/local-server.js?v=57' in idx and 'js/game.js?v=59' in idx and 'css/board.css?v=48' in idx)
report('V02 Service Worker v1.3.47', "CACHE_NAME = 'mc-card-battle-v1.3.47'" in sw)

# ============ 平衡调整 ============
report('V03 执行之龙一阶段 400hp/10甲',
       B(re.search(r"'execution_dragon': \{[^}]*hp: 400, maxHp: 400[^}]*armor: 10", ls)))
report('V04 执行之龙二阶段 540/22/18',
       B(re.search(r"hp: 540, attack: 22, armor: 18", ls)))
report('V05 龙息22 + 龙威冲撞 28/14 + 震荡波22',
       'dragon_breath' in ls and B(re.search(r"dcDamage = kbMoved === 0 \? 28 : 14", ls))
       and 'applyDamage(t, 22' in ls)
report('V06 德鲁伊协同：上限2只+cd3',
       B(re.search(r"summon_spirits[\s\S]{0,400}SPIRIT_CAP = 2", ls))
       and B(re.search(r"id: 'summon_spirits', name: '协同', cd: 3", ls)))

# ============ 觉醒PvP + 珍珠价格 ============
report('V07 觉醒PvP子队列 evolution_1v1/2v2/ffa',
       "evolution_' + evoMode" in ls and 'evolutionMode: evoMode' in ls
       and 'startMatchedRoom(mode, matched, evoMode)' in ls)
report('V08 forceStart 反查队列含觉醒模式',
       B(re.search(r"forceStartMatchmaking[\s\S]{0,1200}indexOf\('evolution_'\)", ls)))
report('V09 末影珍珠服务端与前端均3金锭',
       B(re.search(r"pearl_card[\s\S]{0,120}cost: 3", ls))
       and B(re.search(r"pearl_card[\s\S]{0,200}cost: 3", gs)))

# ============ UI 表现 ============
report('V10 受击屏幕红闪：hitFlashScreen + CSS',
       'function hitFlashScreen' in gs and 'board-container.hit-flash::after' in bcss)
report('V11 镜头跟随+3秒还原：cameraFollowPiece',
       'function cameraFollowPiece' in gs and '_camRevertTimer' in gs)
report('V12 移动曲线：setMoveCurve dash',
       'function setMoveCurve' in gs and 'cubic-bezier(0.75, 0, 1, 1)' in gs)
report('V13 职业配色：CLASS_COLORS + 选中标签 + 棋子职业名',
       'CLASS_COLORS' in gs and 'function classTagStyle' in gs
       and 'function classColorOf' in gs)
report('V14 跳字图标已移除（激流/导电等）',
       '🌊激流!' not in gs and '⚡导电' not in gs and '🧊弹射' not in gs)

# ============ 前版回归 ============
report('V15 服务器口令（v32.36回归）',
       'function getServerPassword' in ls and "msg.type === 'verify_password'" in ls
       and 'host-pwd-input' in gs)
report('V16 德鲁伊定义+爆发+击杀特效（v32.35回归）',
       "'druid': { id: 'druid', name: '德鲁伊'" in ls and 'elemHitCounters' in ls
       and 'function broadcastKillFeedback' in ls)
report('V17 tickIceShards（v32.34回归）', 'function tickIceShards' in ls)
report('V18 terrainHit（v32.30回归）', 'function terrainHit' in ls)
report('V19 德鲁伊/精灵贴图进包',
       any(n.endswith('images/druid.jpg') for n in z.namelist())
       and any(n.endswith('images/spirit_archer.png') for n in z.namelist()))

print('')
total = len(results)
ok = sum(results)
print('========== v32.37 APK 校验: %d/%d ==========' % (ok, total))
sys.exit(0 if ok == total else 1)
