# -*- coding: utf-8 -*-
"""v32.35 德鲁伊+属性爆发+击杀特效 APK 内容验证
覆盖：版本号 / 属性爆发·法术爆发 / 德鲁伊角色+四技能+被动+AI三处+商店 / 精灵射手 /
      召唤物被范围命中(applySummonDamage) / kill_feedback击杀特效 / AI思考动画右上角 / v32.32~v32.34 回归
"""
import zipfile, re, sys, os

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.35.apk'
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
bc = rd('css/board.css')
st = rd('css/style.css')

# ============ 版本 ============
report('V01 版本号 index (local-server?v=54 / game?v=56 / board.css?v=47)',
       'js/local-server.js?v=54' in idx and 'js/game.js?v=56' in idx and 'css/board.css?v=47' in idx)
report('V02 Service Worker v1.3.44', "CACHE_NAME = 'mc-card-battle-v1.3.44'" in sw)

# ============ v32.35 属性爆发 ============
report('V03 属性爆发：5次同属性→+10并重置 + elem_burst广播',
       'elemHitCounters' in ls and "event: 'elem_burst'" in ls
       and B(re.search(r'elemHitCounters\[dmgElement\] >= 5[\s\S]{0,400}elemHitCounters\[dmgElement\] = 0', ls)))
report('V04 法术爆发：同回合≥2种属性→每新增+6',
       '_elemHitThisTurn' in ls and B(re.search(r'kinds >= 2', ls)))

# ============ v32.35 德鲁伊 ============
report('V05 德鲁伊角色定义：射手 epic 攻3甲2血40距4 + 四技能 + 被动',
       B(re.search(r"'druid': \{ id: 'druid', name: '德鲁伊', rarity: 'epic', icon: '🌿', class: '射手', image: 'images/druid\.jpg', hp: 40, maxHp: 40, attack: 3", ls))
       and "{ id: 'poison_arrow', name: '毒箭', cd: 2," in ls
       and "{ id: 'growth', name: '生长', cd: 5," in ls
       and "{ id: 'summon_spirits', name: '协同', cd: 5," in ls
       and "{ id: 'nature_blessing', name: '万物有灵', cd: 6," in ls)
report('V06 德鲁伊四技能服务端 case + 被动森林回血',
       all(("case '%s':" % s) in ls for s in ['poison_arrow', 'growth', 'summon_spirits', 'nature_blessing'])
       and "event: 'forest_heal'" in ls)
report('V07 德鲁伊 AI 三处：AI_CHAR_POOL / 商店 / 射程表+优先级',
       "'ice_mage', 'druid']" in ls
       and "{ id: 'druid', name: '德鲁伊', rarity: 'epic', icon: '🌿', price: 250" in ls
       and "'poison_arrow': 4, 'growth': 1, 'summon_spirits': 0, 'nature_blessing': 0" in ls
       and "'poison_arrow': 1, 'summon_spirits': 2, 'growth': 3, 'nature_blessing': 4" in ls)
report('V08 精灵射手：召唤定义 + 协同召唤 + 万物有灵buff + 中毒附加',
       "type: 'spirit_archer'" in ls and 'spirit_archer' in ls
       and 'natureBlessing' in ls and 'blessed' in ls
       and B(re.search(r"summon\.type === 'spirit_archer'[\s\S]{0,600}poison", ls, re.I)))
report('V09 精灵射手贴图进包', any(n.endswith('images/spirit_archer.png') for n in z.namelist()) and any(n.endswith('images/druid.jpg') for n in z.namelist()))

# ============ v32.35 召唤物被范围命中 ============
report('V10 isTargetableSummon/applySummonDamage + hp_float跳字 + 三叉戟/尖牙接入',
       'function isTargetableSummon' in ls and 'function applySummonDamage' in ls
       and B(re.search(r"applySummonDamage\(room, state, summon, [\s\S]{0,600}hp_float", ls))
       and B(re.search(r"case 'trident_carnival'[\s\S]{0,3000}applySummonDamage", ls)))

# ============ v32.35 击杀特效反馈 ============
report('V11 kill_feedback 服务端三处击杀点广播',
       'function broadcastKillFeedback' in ls and "event: 'kill_feedback'" in ls
       and len(re.findall(r'broadcastKillFeedback\(room, state, target, killer\)', ls)) >= 3)
report('V12 kill_feedback 前端特效分支（血爆/烟花/击杀跳字/震屏/红闪/金光）',
       "case 'kill_feedback':" in gs
       and "createFireworkBurst(d.victimId, true)" in gs
       and "showSkillFloatText(d.victimId, '💀击杀!', 'skill-ultimate-golden')" in gs
       and "shakeBoard('heavy')" in gs
       and "kill-flash" in gs and "kill-pulse" in gs)
report('V13 击杀特效CSS（红闪vignette + 击杀者金光）',
       '.board-container.kill-flash::after' in bc and '.piece.kill-pulse' in bc
       and 'killFlashFade' in bc and 'killPulseGold' in bc)

# ============ v32.35 AI思考动画 ============
report('V14 AI思考指示器右上角小徽标（不遮挡棋盘）',
       B(re.search(r'\.ai-thinking-indicator\s*\{[^}]*top:\s*8px[^}]*right:\s*8px', st))
       and B(re.search(r'\.ai-thinking-indicator\s*\{[^}]*font-size:\s*1[0-4]px', st)))

# ============ 回归：v32.32 冰术师 ============
report('V15 冰术师定义与四技能（v32.32回归）',
       B(re.search(r"'ice_mage': \{ id: 'ice_mage', name: '冰术师', rarity: 'epic', icon: '❄️', class: '法师', image: 'images/ice_mage\.jpg', hp: 45", ls))
       and all(("case '%s':" % s) in ls for s in ['ice_wall', 'ice_chunk_impact', 'ice_shield', 'ice_ult']))
report('V16 hp_float 通用跳字 + 元素着色CSS（v32.32回归）',
       "event: 'hp_float'" in ls and 'float-elem-fire' in bc and 'float-elem-ice' in bc
       and 'float-elem-lightning' in bc and 'float-elem-nature' in bc)
# ============ 回归：v32.34 冰冰冰重构 ============
report('V17 tickIceShards 弹射冰块 + 三事件广播（v32.34回归）',
       'function tickIceShards' in ls and 'ice_shard_cast' in ls and 'ice_shard_bounce' in ls and 'ice_shard_gone' in ls)
# ============ 回归：v32.33 冰墙冻结格 ============
report('V18 冰墙冻结格 passable + iceFromMage（v32.33回归）',
       'iceFromMage' in ls and 'passable' in ls)
# ============ 回归：v32.31 溺尸王 ============
report('V19 溺尸王定义 + 三叉戟狂欢（v32.31回归）',
       "'drowned_king': { id: 'drowned_king'" in ls and 'trident_carnival' in ls and 'drowned_form_switch' in ls)
# ============ 回归：v32.30 地形元素状态机 ============
report('V20 terrainHit 中央分发（v32.30回归）', 'function terrainHit' in ls)

print('')
total = len(results)
ok = sum(results)
print('========== v32.35 APK 校验: %d/%d ==========' % (ok, total))
sys.exit(0 if ok == total else 1)
