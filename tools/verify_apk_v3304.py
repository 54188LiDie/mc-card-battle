# -*- coding: utf-8 -*-
"""v33.04 APK 产物验证：第七章《遗页》PVE 关卡整合 + 防回退"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6创世之力-v33.04.0.apk'
z = zipfile.ZipFile(APK)
NAMES = set(z.namelist())

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

pv = read('js/pve.js')
ls = read('js/local-server.js')
pcss = read('css/pve.css')
idx = read('index.html')
sw = read('sw.js')
gj = read('js/game.js')

results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS' if cond else 'FAIL') + ' | ' + name)

# --- 版本号 v33.04 ---
check('VER SW v1.3.115', 'mc-card-battle-v1.3.115' in sw)
check('VER pve.css?v=23 / local-server.js?v=100 / pve.js?v=25',
      'css/pve.css?v=23' in idx and 'js/local-server.js?v=100' in idx and 'js/pve.js?v=25' in idx)

# --- 1. 章节与关卡 ---
check('CH1 CHAPTERS第七章开放', "id: 7, name: '遗页'" in pv and "open: true" in pv[pv.index("id: 7, name: '遗页'"):pv.index("id: 7, name: '遗页'")+80])
check('CH2 关卡7-1~7-5', all(("id: '7-%d'" % i) in pv for i in range(1, 6)))
check('CH3 五关archive地图', pv[pv.index("id: '7-1'"):pv.index("id: '7-5'")+800].count("map: 'archive'") == 5)
check('CH4 7-5章末Boss+无名之羽', 'weapon: \'w7_nameless_quill\'' in pv and "boss: true" in pv[pv.index("id: '7-5'"):pv.index("id: '7-5'")+400])
check('CH5 CG使用入场图', 'images/ch7_entry_cg.jpg' in pv)
check('CH6 关卡列表显示地图标签', 'pve-stage-map' in pv and '灰烬圣所' in pv)

# --- 2. 剧情与编年史 ---
check('ST1 10段第七章对白', all((k + ':') in pv or (k + ' :') in pv for k in ['s7_1_pre','s7_2_pre','s7_3_pre','s7_4_pre','s7_5_pre','s7_5_post']))
check('ST2 核心主题句', '被记住，是恩赐，也是判词' in pv)
check('ST3 四十九轮设定', '四十九轮' in pv)
check('ST4 epic_ch7编年史', "key: 'epic_ch7'" in pv and 'THE UNWRITTEN PAGE' in pv)
check('ST5 编年史并入DIALOGUES', 'DIALOGUES[c.key] = EPIC_CHRONICLE[c.key]' in pv)

# --- 3. Boss与服务端 ---
check('BOSS1 3小怪+3Boss图鉴', all(k in pv and k in ls for k in ['ash_zombie','page_wraith','ink_blot','boss_index_silent','boss_ink_queen','boss_nameless']))
check('BOSS2 archive地图定义', "'archive': {" in ls and '灰烬圣所' in ls)
check('BOSS3 服务端heal技能分支', "ready.kind === 'heal'" in ls and "targets.push(me)" in ls)
check('BOSS4 heal只回血不误伤', "me.hp += amt" in ls and "source: 'pve_boss_skill'" in ls)
check('BOSS5 执笔者无视护甲技能', 'ignoreArmor: true' in ls and 'kind: \'heal\'' in ls)
check('BOSS6 无名之羽武器+池', 'w7_nameless_quill' in pv and 'star: 6' in pv[pv.index('w7_nameless_quill:'):pv.index('w7_nameless_quill:')+200])

# --- 4. 场景样式与素材 ---
check('CSS1 scene-archive氛围', '.gos-dlg.scene-archive .gos-dlg-atmos' in pcss)
check('CSS2 CG图片层', '.gos-cg-art' in pcss and '.gos-cg.has-art .gos-cg-icon' in pcss)
check('CSS3 关卡地图标签样式', '.pve-stage-map' in pcss)
check('IMG1 执笔者立绘', 'assets/public/images/mob_boss_nameless.jpg' in NAMES)
check('IMG2 入场CG', 'assets/public/images/ch7_entry_cg.jpg' in NAMES)
check('IMG3 灰烬圣所背景', 'assets/public/images/ch7_archive_bg.jpg' in NAMES)

# --- 防回退（v33.03 核心特性） ---
check('REG1 叮音效时机', 'var _ultCdPrev = null' in gj and 'resetUltCooldownWatch()' in gj)
check('REG2 皮肤光环', 'var SKIN_AURA_THEMES = {' in gj and 'class="skin-aura"' in gj)
check('REG3 技能流转环', '@keyframes skillIconFlow' in read('css/battle-v3.css'))
check('REG4 角色主题系统', 'var CHARACTER_THEMES = {' in gj)
check('REG5 PVP 5v5', 'data-mode="5v5"' in idx)
check('REG6 每日任务', 'mc_daily_v1' in read('js/daily.js'))

passed = sum(1 for _, c in results if c)
print('----')
print('APK v33.04 TOTAL %d | PASS %d | FAIL %d' % (len(results), passed, len(results)-passed))
sys.exit(0 if passed == len(results) else 1)
