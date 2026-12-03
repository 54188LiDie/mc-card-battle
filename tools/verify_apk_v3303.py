# -*- coding: utf-8 -*-
"""v33.03 APK 产物验证：叮音效时机 + 皮肤常驻光环 + 技能图标流转特效 + 防回退"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6创世之力-v33.03.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gj = read('js/game.js')
au = read('js/audio.js')
idx = read('index.html')
css = read('css/board.css')
b3 = read('css/battle-v3.css')
sw = read('sw.js')
fx = read('js/fx-engine.js')
ls = read('js/local-server.js')
pv = read('js/pve.js')
dq = read('js/daily.js')

results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS' if cond else 'FAIL') + ' | ' + name)

# --- 版本号 v33.03 ---
check('VER SW v1.3.114', 'mc-card-battle-v1.3.114' in sw)
check('VER game?v=116 / board.css?v=70 / battle-v3.css?v=23',
      'js/game.js?v=116' in idx and 'css/board.css?v=70' in idx and 'css/battle-v3.css?v=23' in idx)

# --- 1. 叮音效时机：使用时不播，冷却完成时播 ---
check('DING1 使用大招处已移除900ms播放', "setTimeout(function () { try { AudioSystem.play('ultCooldown')" not in gj)
check('DING2 CD监听状态+重置函数', 'var _ultCdPrev = null' in gj and 'function resetUltCooldownWatch()' in gj)
check('DING3 CD由>0归0播放叮', '_ultCdPrev.cd > 0 && ucd === 0' in gj and "AudioSystem.play('ultCooldown')" in gj)
check('DING4 同大招id才触发', '_ultCdPrev.id === ultUltimate.id' in gj)
check('DING5 新局重置基线', 'resetUltCooldownWatch(); } catch' in gj)
check('DING6 audio采样仍在', "ultCooldown: 'sounds/ult_cooldown.mp3'" in au and "ultCooldown: 'ultCooldown'" in au)
check('DING7 三段音效采样仍在', all(('assets/public/sounds/' + f) in set(z.namelist()) for f in ['ult_cooldown.mp3','kill_1to4.mp3','kill_5.mp3']))

# --- 2. 皮肤常驻光环 ---
check('AURA1 皮肤光环主题表(4款)', 'var SKIN_AURA_THEMES = {' in gj and gj[gj.index('var SKIN_AURA_THEMES'):gj.index('var DEFAULT_SKIN_AURA')].count("'skin-") >= 4)
check('AURA2 skinAuraHtml 生成器', 'function skinAuraHtml(skinId)' in gj and 'class="skin-aura"' in gj and 'sa-spark' in gj)
check('AURA3 棋子渲染注入光环', '${p.equippedSkin ? skinAuraHtml(p.equippedSkin) : \'\'}' in gj)
check('AURA4 CSS 光环双环+光点', '.skin-aura {' in css and '.sa-ring-a' in css and '.sa-ring-b' in css and '.sa-spark' in css)
check('AURA5 光环动画关键帧', '@keyframes saSpin' in css and '@keyframes saSparkPulse' in css)
check('AURA6 光环按皮肤主题色', 'var(--sa-main' in css and 'var(--sa-glow' in css)
check('AURA7 保留命中触发式皮肤特效', "d.skinId === 'skin-enderdragon-mcwar'" in gj and 'spawnSkinOrbitFx' in gj)

# --- 3. 技能图标流转特效 ---
check('FLOW1 流转关键帧', '@keyframes skillIconFlow' in b3)
check('FLOW2 图标before/after双环', '.char-themed .skill-btn .skill-icon::before' in b3 and '.char-themed .skill-btn .skill-icon::after' in b3)
check('FLOW3 流转色随角色主题', 'border-top-color: var(--char-main' in b3 and 'border-right-color: var(--char-glow' in b3)
check('FLOW4 冷却暂停流转', 'animation-play-state: paused' in b3)
check('FLOW5 大招流转更快', 'animation-duration: 2.2s' in b3)

# --- 防回退（v33.02 及更早核心特性） ---
check('REG1 角色主题系统在', 'var CHARACTER_THEMES = {' in gj and 'function characterSigil' in gj)
check('REG2 Canvas粒子引擎在', 'global.FX = {' in fx and 'PARTICLE_CAP = 260' in fx and 'id="fx-canvas"' in idx)
check('REG3 images/fx 素材库已删', len([n for n in z.namelist() if n.startswith('assets/public/images/fx/')]) == 0)
check('REG4 击杀UI底部定位在', 'bottom: 8%' in css and 'transform-origin: bottom center' in css)
check('REG5 击杀反馈延迟0.67秒在', '击杀反馈统一延迟 0.67 秒' in gj)
check('REG6 自绘技能图标在', 'var GLYPH_SHAPES' in gj and 'skill-icon skill-glyph' in gj)
check('REG7 每日任务在', 'mc_daily_v1' in dq)
check('REG8 5v5在', 'data-mode="5v5"' in idx and 'show5v5TeamModal' in gj)
check('REG9 六星武器在', 'w6_judgment' in pv)

passed = sum(1 for _, c in results if c)
print('----')
print('APK v33.03 TOTAL %d | PASS %d | FAIL %d' % (len(results), passed, len(results)-passed))
sys.exit(0 if passed == len(results) else 1)
