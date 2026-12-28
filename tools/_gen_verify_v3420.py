# -*- coding: utf-8 -*-
"""从 v34.18 验包脚本派生 v34.20 验包脚本：版本串替换 + v34.19/20 新断言。"""
import io, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = io.open(os.path.join(ROOT, 'tools', 'verify_apk_v3418.py'), encoding='utf-8').read()

repls = [
    ('v34.18 APK 产物验证：地狱空间视角 / 圆形日月时钟 / 时间行者 / 香蕉猫CD4 / 全量防回退',
     'v34.20 APK 产物验证：地狱视角修复 / 点券全突破材料 / PVE武器护甲卡片全屏详情 / 全量防回退'),
    (r"D:/破晓之战S7执行者/outputs/v34.18/破晓之战S7执行者-v34.18.0.apk",
     r"D:/破晓之战S7执行者/outputs/v34.20/破晓之战S7执行者-v34.20.0.apk"),
    ("check('VER SW v1.3.231', 'mc-card-battle-v1.3.231' in sw)",
     "check('VER SW v1.3.233', 'mc-card-battle-v1.3.233' in sw)"),
    ("check('VER game?v=210', 'js/game.js?v=210' in idx)",
     "check('VER game?v=211', 'js/game.js?v=211' in idx)"),
    ("check('VER pve?v=57 / pve.css?v=40', 'js/pve.js?v=57' in idx and 'css/pve.css?v=40' in idx)",
     "check('VER pve?v=58 / pve.css?v=41', 'js/pve.js?v=58' in idx and 'css/pve.css?v=41' in idx)"),
    ("check('VER 页脚 v34.18', 'v34.18 · 点击检查更新' in idx)",
     "check('VER 页脚 v34.20', 'v34.20 · 点击检查更新' in idx)"),
    ("'js/points.js?v=7'", "'js/points.js?v=8'"),
    ("check('V3392-2 points.js?v=7 版本串(产物)'", "check('V3392-2 points.js?v=8 版本串(产物)'"),
    ("      'v33.55：潜能/精锻/被动说明移入 pve-opt-name 内' in pv and",
     "      'function gearDetailModal(kind, id, cid, back)' in pv and"),
    ("      '⚒精锻' in pv and 'PVE.gearRefine(' in pv and",
     "      ('⚒精锻' in pv or '⚒ 精锻（' in pv) and ('PVE.gearRefine(' in pv or 'PVE.gdGearRefine(' in pv) and"),
    ("print('APK v34.18 TOTAL", "print('APK v34.20 TOTAL"),
]
for a, b in repls:
    if a not in src:
        raise SystemExit('MISSING REPLACEMENT: ' + a[:100])
    src = src.replace(a, b)

extra = r'''
# --- v34.19 地狱空间视角修复 + 点券购买全部突破材料 ---
check('V3419-1 前端 onGameUpdate 同步 hellDuel + 新局清空 + 即时切换',
      "if (d.hellDuel !== undefined) State.game.hellDuel = d.hellDuel;" in gj and
      'hellDuel: null,' in gj and
      "case 'dread_hell_enter':" in gj and
      "case 'dread_hell_end':" in gj and
      "case 'hell_turn':" in gj and
      "var inHell = !!(hell && hell.active && (hell.dreadId === myId || hell.targetId === myId));" in gj)
check('V3419-2 点券可购买 PVE 全部 6 种突破材料',
      all("matId: '%s'" % m in pts for m in ('iron1','iron2','gold','diamond','tpl1','tpl2')) and
      all("id: 'mat%s'" % n in pts for n in ('Iron1','Iron2','Gold','Diamond','Tpl1','Tpl2')) and
      '2阶锻造模板 ×2' in pts and 'js/points.js?v=8' in idx)

# --- v34.20 PVE 武器/护甲固定卡片 + 全屏详情 ---
check('V3420-1 固定外框卡片 CSS（不随文字变化）与全屏弹窗',
      re.search(r'\.pve-gear-grid \{[\s\S]{0,160}grid-template-columns: repeat\(auto-fill', pcss) and
      re.search(r'\.pve-gear-card \{[\s\S]{0,240}height: 112px;', pcss) and
      re.search(r'\.pve-gear-card \{[\s\S]{0,460}overflow: hidden;', pcss) and
      re.search(r'\.pve-gear-card-name \{[\s\S]{0,180}text-overflow: ellipsis;', pcss) and
      re.search(r'\.pve-modal\.fullscreen \{', pcss) and
      re.search(r'\.pve-modal\.fullscreen \.pve-modal-panel \{[\s\S]{0,220}height: 100dvh;', pcss))
check('V3420-2 卡片只显示贴图与名字，点击打开全屏详情',
      'function gearCardHtml(kind, id, cid, name, iconHtml, on, back)' in pv and
      "PVE.openGearDetail('" in pv and
      "'<span class=\"pve-gear-card-img\">' + iconHtml" in pv and
      "'<span class=\"pve-gear-card-name\">' + esc(name)" in pv and
      'function gearDetailModal(kind, id, cid, back)' in pv and
      'openModal(html, true);' in pv and
      '具体效果' in pv and '升级选项' in pv)
check('V3420-3 角色详情/仓库/替换面板全部改为固定卡片网格',
      "gearCardGridHtml(wCards, '🗡️ 武器栏" in pv and
      "gearCardGridHtml(gCards, '🥾 装备栏" in pv and
      "gearCardGridHtml(wCards, '🗡️ 武器'" in pv and
      "gearCardGridHtml(gCards, '🥾 护甲'" in pv and
      "isGearSlot ? 'pve-gear-grid' : 'pve-opt-list'" in pv)
check('V3420-4 全屏详情升级/突破/精锻/装备/出售选项与回调',
      all(('PVE.%s(' % fn) in pv for fn in ('gdWpnLvUp','gdWpnBreak','gdGearLvUp','gdGearBreak','gdGearRefine','gdEquipW','gdEquipG','gdBack')) and
      'openGearDetail: gearDetailModal' in pv and
      '<div class="pve-gd-row"><span>潜能</span>' in pv and
      '<div class="pve-gd-row"><span>精锻</span>' in pv and
      'pve-gd-passive' in pv)
'''

target = "passed = sum(1 for _, c in results if c)"
if target not in src:
    raise SystemExit('MISSING FOOTER')
src = src.replace(target, extra + '\n' + target)
out = os.path.join(ROOT, 'tools', 'verify_apk_v3420.py')
io.open(out, 'w', encoding='utf-8').write(src)
print('written', out)
