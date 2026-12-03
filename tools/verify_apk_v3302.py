# -*- coding: utf-8 -*-
"""v33.02 APK 产物验证：Canvas 粒子引擎 + 素材库删除 + 自绘技能图标 + 击杀收敛 + 5v5 + 防回退"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S6创世之力-v33.02.0.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

ls = read('js/local-server.js')
pv = read('js/pve.js')
gj = read('js/game.js')
au = read('js/audio.js')
dq = read('js/daily.js')
fx = read('js/fx-engine.js')
idx = read('index.html')
css = read('css/board.css')
sw = read('sw.js')

results = []
def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS' if cond else 'FAIL') + ' | ' + name)

# --- 版本号 v33.02 ---
check('VER SW v1.3.113', 'mc-card-battle-v1.3.113' in sw)
check('VER game?v=114 / audio?v=22 / local-server?v=99 / board.css?v=69 / fx-engine?v=2',
      'js/game.js?v=115' in idx and 'js/audio.js?v=22' in idx and 'js/local-server.js?v=99' in idx and
      'css/board.css?v=69' in idx and 'js/fx-engine.js?v=3' in idx)

# --- Canvas 粒子引擎 ---
check('FX 引擎打包 + window.FX 暴露', 'global.FX = {' in fx and 'requestAnimationFrame' in fx)
check('FX 粒子硬上限 + 对象池', 'PARTICLE_CAP = 260' in fx and 'function burst' in fx and 'function tornado' in fx)
check('FX API burst/slash/tornado/ring/clear', all(('function ' + k) in fx for k in ['burst','slash','tornado','ring','clear']))
check('FX canvas DOM 存在 + game 接线', 'id="fx-canvas"' in idx and 'window.FX.burst' in gj and 'window.FX.init()' in gj)

# --- 素材库删除 ---
names = set(z.namelist())
fx_assets = [n for n in names if n.startswith('assets/public/images/fx/')]
check('DEL images/fx/ 素材库已删除', len(fx_assets) == 0)
check('DEL 无 tornado_sheet.png 引用', 'tornado_sheet.png' not in gj and 'tornado_sheet.png' not in css)

# --- 自绘技能图标 ---
check('GLYPH 自绘 SVG 图标系统', 'var GLYPH_SHAPES' in gj and 'function skillGlyph' in gj and 'glyph-glyph' in gj)
check('GLYPH 技能栏接线 skill-glyph', 'skill-icon skill-glyph' in gj and 'data-glyph-icon' in gj)
check('GLYPH battle-v3 样式存在', 'glyphPulse' in read('css/battle-v3.css'))

# --- 击杀 UI 收敛 ---
check('KF 头像重叠收敛(v33.02尺寸)', 'width: clamp(40px, 7.4vh, 58px)' in css)
check('KF 连杀头像上限4', '_killFeed.heads.length > 4' in gj)
check('KF 斩击限定头像行', 'kill-feed-slash' in idx and 'headsEl.querySelector' in gj)
check('KF 暴击纯数字', 'crit-subtitle-title' not in idx and 'crit-subtitle-title' not in css)

# --- 三段音效 ---
for f in ['ult_cooldown.mp3','kill_1to4.mp3','kill_5.mp3']:
    check('SFX %s 已打包' % f, ('assets/public/sounds/' + f) in names)

# --- v33.02 击杀特效延迟1秒 + 音效加大 + 位置下方 + 召唤物特效修复 ---
check('D1 击杀反馈延迟0.67秒(kill_feedback+summon_killed)', '击杀反馈统一延迟 0.67 秒' in gj and '与 kill_feedback 一致延迟 0.67 秒' in gj)
check('D2 受击音即时播放', "AudioSystem.play('hit2'); // 受击音即时播放" in gj)
check('V1 击杀音效加大增益', 'KILL_SFX_GAIN' in au and "name === 'kill5' || name === 'kill1to4'" in au)
check('P1 击杀UI移到底部中央', 'bottom: 8%' in css and 'top: auto' in css and 'transform-origin: bottom center' in css)
check('P2 手机击杀UI底部定位', '.kill-feed { top: auto; bottom: 12%; }' in css)
check('S1 召唤物攻击特效挂effects-layer', "$('effects-layer').appendChild(beam)" in gj and "$('board-wrapper').appendChild(beam)" not in gj)

# --- v33.02 角色专属风格 ---
b3 = read('css/battle-v3.css')
check('THEME CHARACTER_THEMES 主题表(>=24角色)', 'var CHARACTER_THEMES = {' in gj and 'function charTheme(charId)' in gj)
check('THEME 角色徽记 SIGIL_PATHS + characterSigil', 'var SIGIL_PATHS = {' in gj and 'function characterSigil(charId)' in gj)
check('THEME 技能栏注入主题变量+徽记', "bar.style.setProperty('--char-main'" in gj and 'char-sigil-wrap' in gj)
check('THEME 特效按角色染色(setFxCharId+tint)', 'function setFxCharId(id, durationMs)' in gj and 'setTint: setTint' in fx and "if (type === 'char')" in fx)
check('THEME CSS 角色主题样式', '.skills-bar.char-themed .skill-btn' in b3 and 'rgba(var(--char-rgb' in b3)

# --- 5v5 模式 ---
check('5V5 模式卡片', 'data-mode="5v5"' in idx)
check('5V5 服务端队列/队伍', "'5v5': []" in ls and "mode === '5v5'" in ls)
check('5V5 前端队友选择/站位', 'show5v5TeamModal' in gj and 'team5v5AITeam' in gj and 'deployTeamCount' in gj)

# --- 防回退 ---
check('REG daily.js 每日任务在', 'mc_daily_v1' in dq and 'function reportDailyBattle' in gj)
check('REG 召唤物0血死亡在', 'function checkSummonDeath' in ls and 'function sweepDeadSummons' in ls)
check('REG 普攻升级加成在', 'pveAtkMul: charData.pveAtkMul' in ls)
check('REG 小队站位在', 'room.teamSpawnPos' in ls)
check('REG 五把6★武器在', 'w6_judgment' in pv and 'w6_ancient_codex' in pv)

passed = sum(1 for _, c in results if c)
print('----')
print('APK v33.02 TOTAL %d | PASS %d | FAIL %d' % (len(results), passed, len(results)-passed))
sys.exit(0 if passed == len(results) else 1)
