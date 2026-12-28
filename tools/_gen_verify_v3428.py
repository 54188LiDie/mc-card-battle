# -*- coding: utf-8 -*-
"""从 v34.24 验包脚本派生 v34.28 验包脚本：版本串替换 + v34.25~v34.28 新断言。"""
import io, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = io.open(os.path.join(ROOT, 'tools', 'verify_apk_v3424.py'), encoding='utf-8').read()

repls = [
    ('v34.24 APK 产物验证：本地延迟归零 / 特效层视角对齐 / 时间嵌合 / 俯视3D特效 / 地块修复 / 全量防回退',
     'v34.28 APK 产物验证：视野优化 / 金坷垃 / 提示时机 / 饰品双槽 / 湮灭之息黑雾 / 全量防回退'),
    (r"D:/破晓之战S7执行者/outputs/v34.24/破晓之战S7执行者-v34.24.0.apk",
     r"D:/破晓之战S7执行者/outputs/v34.28/破晓之战S7执行者-v34.28.0.apk"),
    ("check('VER SW v1.3.238', 'mc-card-battle-v1.3.238' in sw)",
     "check('VER SW v1.3.242', 'mc-card-battle-v1.3.242' in sw)"),
    ("check('VER game?v=214 / role3d?v=1', 'js/game.js?v=214' in idx and 'js/role3d.js?v=1' in idx)",
     "check('VER game?v=218 / role3d?v=1', 'js/game.js?v=218' in idx and 'js/role3d.js?v=1' in idx)"),
    ("check('VER local-server?v=191 / battle-v3?v=47', 'js/local-server.js?v=191' in idx and 'css/battle-v3.css?v=47' in idx)",
     "check('VER local-server?v=193 / battle-v3?v=47', 'js/local-server.js?v=193' in idx and 'css/battle-v3.css?v=47' in idx)"),
    ("check('VER pve?v=58 / pve.css?v=41', 'js/pve.js?v=58' in idx and 'css/pve.css?v=41' in idx)",
     "check('VER pve?v=60 / pve.css?v=41', 'js/pve.js?v=60' in idx and 'css/pve.css?v=41' in idx)"),
    ("check('VER board?v=115 style?v=26 audio?v=31 daily?v=5',\n      'css/board.css?v=115' in idx and 'css/style.css?v=26' in idx and",
     "check('VER board?v=117 style?v=27 audio?v=31 daily?v=5',\n      'css/board.css?v=117' in idx and 'css/style.css?v=27' in idx and"),
    ("check('VER 页脚 v34.24', 'v34.24 · 点击检查更新' in idx)",
     "check('VER 页脚 v34.28', 'v34.28 · 点击检查更新' in idx)"),
    ("re.search(r\"midnight: 1\", gj) and",
     "re.search(r\"midnight: 2\", gj) and"),
    ("re.search(r\"return Math\\.max\\(1, base\\)\", gj))",
     "re.search(r\"return Math\\.max\\(2, base\\)\", gj) and\n      'function visionBlockerTerrain' in gj and 'function isVisionBlockedByTerrain' in gj)"),
    ("print('APK v34.24 TOTAL", "print('APK v34.28 TOTAL"),
]
for a, b in repls:
    if a not in src:
        raise SystemExit('MISSING REPLACEMENT: ' + a[:120])
    src = src.replace(a, b)

extra = r'''
# --- v34.25：卡牌效果重做 + 随机牌库 ---
check('V3425-1 TNT 放置/1回合引爆/3格衰减伤害与击退',
      "type: 'tnt_place'" in ls and
      'plantedTnts' in ls and
      'function tickPlantedTnts' in ls and
      'tnt_placed' in ls and 'tnt_explode' in ls and
      '.tnt-planted-cell' in bcss and '.tnt-explode-fx' in bcss)
check('V3425-2 牛奶净化 / 末影飞雷神5回合 / 守卫者之眼攻击类',
      "type: 'cleanse'" in ls and
      'target.enderThunderTurns = card.duration || 5;' in ls and
      "card.id !== 'guardian_eye'" in ls and
      "'guardian_eye'" in ls and
      'State.game.plantedTnts = d.plantedTnts;' in gj)
check('V3425-3 随机加权牌库 + 末影珍珠权重提升',
      'function weightedCardTemplates' in ls and
      'DECK_RARITY_WEIGHT' in ls and
      'ender_pearl' in ls and
      'window.renderHand = renderHand;' in gj and
      'window.__sentActions' in gj)

# --- v34.26：视野优化 + 金坷垃开局选形态 ---
check('V3426-1 最小视野2格 + 山脉/迷雾遮挡后方一格',
      'midnight: 2' in gj and 'ziye: 3' in gj and
      'return Math.max(2, base);' in gj and
      'function visionBlockerTerrain' in gj and
      'function isVisionBlockedByTerrain' in gj and
      "cell.id === 'mountain'" in gj and "cell.id === 'fog'" in gj)
check('V3426-2 金坷垃饰品与开局变形被动',
      "a_jin_kela: { id: 'a_jin_kela', name: '金坷垃'" in pv and
      "passive: { id: 'acc_form_choice'" in pv and
      "'a_jin_kela'" in pv and
      'tpl.accFormChoice = accPassives.indexOf(\'acc_form_choice\') >= 0;' in ls)
check('V3426-3 开局形态弹窗 + 服务端真实变身',
      'function showStartFormModal' in gj and
      'var START_FORM_CHOICES' in gj and
      'if (!cfg.startForms && showStartFormModal(cfg)) return;' in gj and
      'var startForms = cfg.startForms || {};' in ls and
      "event: 'start_forms_applied'" in ls)

# --- v34.27：提示时机 + 饰品双槽修复 ---
check('V3427-1 启动画面完全结束后才弹安全风险提示',
      'function startupScreensFinished()' in gj and
      "document.getElementById('splash-overlay'), 'force-hidden'" in gj and
      "document.getElementById('loading-screen'), 'hidden'" in gj and
      'function showHealthWarningOverlay()' in gj and
      'window.__startupScreensFinished' in gj)
check('V3427-2 饰品双槽显示索引修复（acc0→0, acc1→1）',
      "var idx = slotType === 'acc0' ? 0 : 1;" in pv and
      "var accIdx = slotType === 'acc0' ? 0 : 1;" in pv and
      'if (defId && r.accs[1 - slot] === defId) return false;' in pv)

# --- v34.28：湮灭之息周身黑雾 ---
check('V3428-1 棋子按 nihil_breath 状态注入黑雾 class',
      "const nihilMistCls = _et.has('nihil_breath') ? 'nihil-mist-aura' : '';" in gj and
      '${nihilMistCls}`' in gj and
      'window.renderPieces = renderPieces;' in gj)
check('V3428-2 少量黑色雾气伪元素 + 轻量漂浮动画',
      '.piece.nihil-mist-aura::before,' in bcss and
      '.piece.nihil-mist-aura::after' in bcss and
      'rgba(18, 16, 26, .74)' in bcss and
      'animation: nihilMistFloatA 2.8s ease-in-out infinite;' in bcss and
      'animation: nihilMistFloatB 3.6s ease-in-out infinite;' in bcss and
      '@keyframes nihilMistFloatA' in bcss and
      '@keyframes nihilMistFloatB' in bcss)
check('V3428-3 保留一次性命中黑雾且视野外自动隐藏',
      "ev === 'null_nihil_apply'" in gj and
      'spawnNullMistOn(d.targetId, 110, 700)' in gj and
      '.piece.vision-hidden, .player-panel.vision-hidden { display: none !important; }' in scss)
'''
marker = '\npassed = sum('
assert marker in src
src = src.replace(marker, extra + marker, 1)
io.open(os.path.join(ROOT, 'tools', 'verify_apk_v3428.py'), 'w', encoding='utf-8').write(src)
print('generated tools/verify_apk_v3428.py')
