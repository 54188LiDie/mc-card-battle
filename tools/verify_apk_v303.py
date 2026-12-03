# -*- coding: utf-8 -*-
# v30.3 APK 验证：村庄选人修复 + 技能选目标修复 + 长按技能详情 + AI技能增强
import zipfile, sys, io

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'

def read(zf, name):
    with zf.open('assets/public/' + name) as f:
        return f.read().decode('utf-8', errors='replace')

checks = []
def check(name, cond, detail=''):
    checks.append((name, bool(cond)))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + ((' | ' + detail) if detail and not cond else ''))

with zipfile.ZipFile(APK) as zf:
    ls = read(zf, 'js/local-server.js')
    gm = read(zf, 'js/game.js')
    css = read(zf, 'css/mobile-v2.css')
    sw = read(zf, 'sw.js')

    # ===== 1. 村庄选人修复（playerEntry 带 character）=====
    check('村庄: playerEntry显式携带data.character', 'character: data.character, villageTeam' in ls)
    check('村庄: 注释标记v30.3修复', 'v30.3修复' in ls)

    # ===== 2. 服务端技能队友过滤统一 isSameTeam =====
    check('赐盾: isSameTeam找友军', 'if (!isSameTeam(state, player, p)) return;' in ls and 'v30.3修复：原只认2v2队友' in ls)
    check('矿车: 不命中队友', 'p.alive && p.id !== player.id && !isSameTeam(state, player, p) && p.position.x === cx' in ls)
    check('下界合金剑: 不伤队友', 'if (isSameTeam(state, player, target)) return;' in ls)
    check('践踏: 不伤队友', ls.count('if (isSameTeam(state, player, target)) return;') >= 2)
    check('时之钟: 不晕队友', 'v30.3：不眩晕队友' in ls)
    check('散射: 不伤队友', 'v30.3：不伤害队友' in ls)
    check('光灵箭: isSameTeam过滤', '!isSameTeam(state, player, p) &&\n        manhattanDistance' in ls)
    check('横扫: isSameTeam过滤', 'v30.3：不伤害队友（村庄/2v2）\n        if (isSameTeam(state, player, t)) return;' in ls)
    check('血袭突刺: 沿途不贯穿队友', 'p.alive && p.id !== player.id && !isSameTeam(state, player, p) &&\n        baPath.some' in ls)
    check('破防突刺: 沿途不贯穿队友', 'p.alive && p.id !== player.id && !isSameTeam(state, player, p) &&\n        fsPath.some' in ls)
    check('猛击: isSameTeam拒绝队友', 'if (isSameTeam(state, player, smashTarget))' in ls)
    check('血袭/魔眼/剑锋: isSameTeam', 'if (isSameTeam(state, player, bsTarget))' in ls and 'if (isSameTeam(state, player, deTarget))' in ls and 'if (isSameTeam(state, player, bmTarget))' in ls)

    # ===== 3. AI技能增强 =====
    check('AI: pickBestSkillTarget函数', 'function pickBestSkillTarget(aiPlayer, enemies, state, maxDist, estDmgFn)' in ls)
    check('AI: 斩杀优先评分', 'if (est >= e.hp) score += 1000;' in ls)
    check('AI: 飞刀智能选目标', 'const fkTarget = pickBestSkillTarget(aiPlayer, enemies, state, 3, e => 4);' in ls)
    check('AI: 三叉戟智能选目标', 'const tdTarget = pickBestSkillTarget(aiPlayer, enemies, state, 4, e => 6 + Math.round(e.hp * 0.1));' in ls)
    check('AI: 烟花火箭智能选目标', 'const frTarget = pickBestSkillTarget(aiPlayer, enemies, state, 4, e => 10);' in ls)
    check('AI: 魔眼/剑锋智能选目标', 'const deTarget2 = pickBestSkillTarget(aiPlayer, enemies, state, 3, null);' in ls and 'const bmTarget2 = pickBestSkillTarget(aiPlayer, enemies, state, 3, null);' in ls)
    check('AI: 技能优先级表', "const AI_SKILL_PRIORITY = {" in ls and "'form_strike': 1, 'blood_scythe': 1" in ls)
    check('AI: 增益技能先手块', "const buffFirstIds = ['heart_flow', 'glorious_days', 'code_space', 'form_shift', 'empower', 'door_shield', 'shield_bash', 'parry', 'wither_power'];" in ls)
    check('AI: 增益块受时间预算约束', "if (!aiTimeTight && aiPlayer.character && aiPlayer.character.abilities) {\n    const formAb0" in ls)

    # ===== 4. 前端技能选目标修复 =====
    check('前端: feSameTeam helper', 'function feSameTeam(a, b) {' in gm)
    check('前端: isBuildingAtFE helper', 'function isBuildingAtFE(x, y) {' in gm)
    check('前端: onPieceClick cell类转发', "State.actionMode === 'skill_target') {\n      // v30.3：cell类技能" in gm)
    check('前端: onPieceClick转发onCellClick', 'onCellClick(cp.position.x, cp.position.y);' in gm)
    check('前端: onSummonClick转发', "State.actionMode === 'skill_target' && summon.type === 'vex'" in gm and 'onCellClick(summon.position.x, summon.position.y);' in gm)
    check('前端: onBuildingClick转发', 'const bTarget = (State.game.villageBuildings || []).find(bb => bb.id === buildingId);' in gm and 'onCellClick(bTarget.x, bTarget.y);' in gm)
    check('前端: singleTargetSkills含blade_mark', "['flying_knife', 'trident', 'firework_rocket', 'blood_strike', 'demon_eye', 'blade_mark', 'reel_blade']" in gm)
    # 高亮排除建筑格（9处 cell 类技能：8处 && 形式 + 腥风 continue 形式）
    bldCnt = gm.count('&& !isBuildingAtFE(x, y)') + gm.count('isBuildingAtFE(x, y)) continue')
    check('前端: 高亮排除建筑格>=9处', bldCnt >= 9, 'count=' + str(bldCnt))
    # 高亮队友过滤 feSameTeam（5处）
    check('前端: 高亮队友过滤>=5处', gm.count('if (feSameTeam(') >= 5, 'count=' + str(gm.count('if (feSameTeam(')))

    # ===== 5. 长按技能详情 =====
    check('长按: attachSkillLongPress函数', 'function attachSkillLongPress(btn, infoGetter) {' in gm)
    check('长按: 600ms定时器', "}, 600);" in gm)
    check('长按: 浮层渲染showSkillDetailPop', 'function showSkillDetailPop(info) {' in gm and "pop.id = 'skill-detail-pop';" in gm)
    check('长按: 技能按钮挂长按', "attachSkillLongPress(btn, function() {" in gm)
    check('长按: 大招按钮挂长按', gm.count('attachSkillLongPress(btn, function() {') >= 2)
    check('长按: contextmenu阻止系统菜单', "btn.addEventListener('contextmenu', function(e) { e.preventDefault(); });" in gm)
    check('长按: mouseup延迟重置lpFired', 'setTimeout(function() { lpFired = false; }, 350);' in gm)
    check('长按: CSS浮层样式', '#skill-detail-pop {' in css and '.sdp-header' in css and 'sdpIn' in css)
    check('长按: CSS禁用长按选择', '-webkit-touch-callout: none;' in css)

    # ===== 6. SW缓存版本bump =====
    check('SW: 缓存版本v1.2.0', "CACHE_NAME = 'mc-card-battle-v1.2.0'" in sw)

    # ===== 7. 关键资源存在 =====
    names = zf.namelist()
    for res in ['images/steve.png', 'images/wither.jpg', 'images/vex.jpg', 'images/vex_empowered.jpg',
                'images/building_tower.jpg', 'images/building_core.jpg', 'images/entity303_form1.jpg']:
        check('资源: ' + res, ('assets/public/' + res) in names)

fails = [n for n, ok in checks if not ok]
print('===== 结果: %d/%d PASS =====' % (len(checks) - len(fails), len(checks)))
if fails:
    print('FAIL项: ' + ', '.join(fails))
sys.exit(1 if fails else 0)
