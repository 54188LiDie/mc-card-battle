# -*- coding: utf-8 -*-
# v30.4 APK 验证：匹配立即开始(AI补齐) + 匹配等待卡死修复
import zipfile, io, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'

checks = []
def check(name, ok, detail=''):
    checks.append(ok)
    print(('PASS' if ok else 'FAIL') + ' | ' + name + ((' | ' + detail) if detail else ''))

z = zipfile.ZipFile(APK)
def read(name):
    return z.read('assets/public/' + name).decode('utf-8', errors='ignore')

ls = read('js/local-server.js')
gm = read('js/game.js')
html = read('index.html')
sw = read('sw.js')

# ---- 服务端 ----
check("服务端: force_start case", "case 'force_start':" in ls)
check('服务端: forceStartMatchmaking函数', 'function forceStartMatchmaking' in ls)
check('服务端: AI补齐逻辑', 'const aiCount = required - players.length;' in ls)
check('服务端: AI角色池9角色', "aiCharPool = ['steve', 'alex', 'golem_golden', 'evoker', 'piglin_priest', 'blood_abyss', 'a_camp', 'wither', 'entity303']" in ls)
check('服务端: 匹配失败发error(替代静默return)', "send(ws, 'error', { message: '该模式暂不支持真人对战，请选择AI对战' })" in ls)
check('服务端: 立即开始广播match_found', "send(p.ws, 'match_found', { roomId, mode, isAI: room.isAI })" in ls)

# ---- 前端 ----
check('前端: 立即开始按钮', 'btn-force-start' in html and 'forceStartMatch()' in html)
check('前端: 立即开始按钮文案', '立即开始（AI补齐）' in html)
check('前端: forceStartMatch函数', "window.forceStartMatch = function" in gm)
check('前端: 发送force_start消息', "send('force_start', { mode: State.selectedMode })" in gm)
check('前端: 村庄模式隐藏真人对战按钮', "const isVillage = State.selectedMode === 'village';" in gm)
check('前端: isVillage条件渲染', "${isVillage ? '' : `" in gm)

# ---- 回归关键点（v30.3）----
check('回归: 村庄选人传character', 'character: data.character' in ls)
check('回归: 长按技能详情', 'attachSkillLongPress' in gm)
check('回归: 高亮排除建筑格>=9处', gm.count('isBuildingAtFE(x') >= 9, 'count=' + str(gm.count('isBuildingAtFE(x')))

# ---- SW缓存 ----
check('SW: 缓存版本已bump', 'mc-card-battle-v1.2.1' in sw)

# ---- 资源完整性 ----
names = z.namelist()
for res in ['assets/public/js/local-server.js', 'assets/public/js/game.js', 'assets/public/index.html']:
    check('资源: ' + res.split('/')[-1], res in names)

fails = [i for i, ok in enumerate(checks) if not ok]
print('===== 结果: %d/%d PASS =====' % (len(checks) - len(fails), len(checks)))
sys.exit(1 if fails else 0)
