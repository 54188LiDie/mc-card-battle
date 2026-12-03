# -*- coding: utf-8 -*-
"""v33.07 APK 产物验证：PVE地狱模式 + 副本拆出主线 + 阎魔刀严格连招 + 单人小队出生点修复"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6创世之力-v33.07.0.apk'
z = zipfile.ZipFile(APK)
NAMES = set(z.namelist())

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gj = read('js/game.js')
idx = read('index.html')
sw = read('sw.js')
pv = read('js/pve.js')
ls = read('js/local-server.js')
css = read('css/pve.css')

results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS' if cond else 'FAIL') + ' | ' + name)

# --- 版本号 v33.07 ---
check('VER SW v1.3.118', 'mc-card-battle-v1.3.118' in sw)
check('VER game?v=119', 'js/game.js?v=119' in idx)
check('VER local-server?v=102', 'js/local-server.js?v=102' in idx)
check('VER pve?v=27', 'js/pve.js?v=27' in idx)
check('VER pve.css?v=24', 'css/pve.css?v=24' in idx)

# --- PVE 地狱模式 ---
check('H1 三难度定义', "hell:   { id: 'hell'" in pv and "hard:   { id: 'hard'" in pv and "normal: { id: 'normal'" in pv)
check('H2 地狱倍率常量', 'HELL_BASE = 4.00' in pv and 'HELL_BOSS_HP_FLOOR = 7000' in pv)
check('H3 地狱解锁标记迁移', 'hellUnlocked' in pv and 'typeof d.hellUnlocked' in pv)
check('H4 setDifficulty 校验解锁', 'd === \'hell\' && s.hellUnlocked !== true' in pv)
check('H5 困难通关解锁地狱', "runDiff === 'hard' && !hellUnlocked()" in pv)
check('H6 服务端地狱倍率', 'PVE_HELL = {' in ls and 'bossHpFloor: 7000' in ls)
check('H7 服务端 BOSS 血量下限', 'o.bossHpFloor > 0' in ls and 'Math.max(buffedHp' in ls)
check('H8 地狱样式', '.pve-diff-btn.hell' in css and '.pve-stage.is-hell' in css)

# --- 副本拆出主线 ---
check('D1 第5/6章标记 dungeon', "name: '秘境试炼'" in pv and 'dungeon: true' in pv and "name: '经验试炼'" in pv)
check('D2 主线/副本分组函数', 'function mainChapters()' in pv and 'function dungeonChapters()' in pv)
check('D3 主线解锁跳过副本', 'function prevMainStageId(idx)' in pv and 'isRepeatStage(STAGES[j])' in pv)
check('D4 分区渲染', 'pve-mainline-title' in pv and 'pve-dungeon-title' in pv)
check('D5 副本分区样式', '.pve-dungeon-title' in css and '.pve-chapter.is-dungeon' in css)

# --- 阎魔刀严格连招 ---
check('C1 严格序列模式表', 'YAMATO_COMBO_PATTERNS = {' in ls and 'void_blade:' in ls)
check('C2 严格后缀匹配', 'function yamatoSeqEndsWith' in ls and 'function yamatoSeqEndsWithSet' in ls)
check('C3 错误动作清空序列', 'function yamatoBreakCombo(player)' in ls and 'player.yamatoCombo.seq = []' in ls)
check('C4 已解锁技能保留', 'yamatoComboReady[id] = true' in ls and 'yamatoBreakCombo(player);' in ls)
check('C5 打牌视为错误动作', '打牌属于「错误动作」' in ls)
check('C6 前端严格连贯描述', gj.count('严格连贯') >= 5)

# --- 单人小队出生点修复 ---
check('S1 按阵营内索引分槽', 'const allyN = (room.pve && room.pve.allyCount)' in ls)
check('S2 怪物用 pveEnemySlots', 'pveEnemySlots[i - allyN]' in ls)

# --- 防回退（v33.06 及之前核心功能）---
check('REG1 击杀浮层置顶', 'promoteKillOverlaysToTop' in gj)
check('REG2 本局累计总击杀数', 'chainTimer' not in gj and '本局累计总击杀数' in gj)
check('REG3 第七章遗页在', "id: 7, name: '遗页'" in pv and 'boss_nameless' in pv)
check('REG4 PVE普攻场外局内一致', 'atkDisplay: effAttack(id)' in pv and 'aligned / prevAtk' in ls)
check('REG5 叮音效时机', '_ultCdPrev' in gj and 'resetUltCooldownWatch()' in gj)
check('REG6 角色主题+皮肤光环', 'var CHARACTER_THEMES = {' in gj and 'var SKIN_AURA_THEMES = {' in gj)
check('REG7 Canvas粒子引擎', 'global.FX = {' in read('js/fx-engine.js'))
check('REG8 5v5+每日任务', 'data-mode="5v5"' in idx and 'mc_daily_v1' in read('js/daily.js'))
check('REG9 第七章素材在', 'assets/public/images/mob_boss_nameless.jpg' in NAMES and 'assets/public/images/ch7_entry_cg.jpg' in NAMES)

passed = sum(1 for _, c in results if c)
print('----')
print('APK v33.07 TOTAL %d | PASS %d | FAIL %d' % (len(results), passed, len(results)-passed))
sys.exit(0 if passed == len(results) else 1)
