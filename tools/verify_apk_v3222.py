# -*- coding: utf-8 -*-
"""v32.22 APK 验证：热血背景音乐（3 首 Mixkit BGM）+ AI 寻敌(BFS 绕障)/不断走动(游走巡逻)"""
import zipfile, sys

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\破晓之战S5虚拟之战赛季-v32.22.apk'
z = zipfile.ZipFile(APK)

def read(n):
    return z.read('assets/public/' + n).decode('utf-8', 'ignore')

gm = read('js/game.js')
au = read('js/audio.js')
ls = read('js/local-server.js')
sw = read('sw.js')
idx = read('index.html')
css = read('css/mobile-v2.css')
names = z.namelist()

results = []
def check(name, cond, detail=''):
    results.append((name, cond, detail))
    print(('PASS' if cond else 'FAIL') + ' | ' + name + (' | ' + detail if detail else ''))

# --- 版本号 ---
check('版本: SW缓存bump v1.3.31', 'mc-card-battle-v1.3.31' in sw)
check('版本: index 脚本 v=20/v=42/v=44',
      'js/audio.js?v=20' in idx and 'js/local-server.js?v=42' in idx and 'js/game.js?v=44' in idx)
check('版本: APK命名 v32.22', 'v32.22' in APK)

# ===== A) 背景音乐资源 =====
BGM = ['bgm_menu', 'bgm_battle', 'bgm_boss']
bgm_in_apk = [n for n in names if n.startswith('assets/public/music/') and n.endswith('.mp3')]
check('BGM资源1: APK 内含 3 首 BGM', len(bgm_in_apk) == 3, 'count=%d' % len(bgm_in_apk))
missing = [s for s in BGM if ('assets/public/music/%s.mp3' % s) not in names]
check('BGM资源2: 3 首 BGM 全部打进 APK', not missing, 'missing=%s' % (missing or 'none'))
sizes = {n: z.getinfo(n).file_size for n in bgm_in_apk}
small = [n for n, s in sizes.items() if s < 100_000]
check('BGM资源3: 每首 BGM 体积有效(>100KB)', not small, 'small=%s' % (small or 'none'))
total_mb = sum(sizes.values()) / 1048576.0
check('BGM资源4: BGM 总体积合理（3~15MB）', 3 <= total_mb <= 15, 'total=%.2fMB' % total_mb)

# ===== audio.js BGM 系统 =====
check('BGM1: BGM_LIB 定义 menu/battle/boss',
      'const BGM_LIB = {' in au and "menu:" in au and "battle:" in au and "boss:" in au)
check('BGM2: 独立音乐音量节点 musicGain（与音效总音量分离）',
      'musicGain = ctx.createGain();' in au and 'musicGain.connect(masterGain);' in au)
check('BGM3: 循环播放', 'src.loop = true;' in au)
check('BGM4: 淡入淡出', 'linearRampToValueAtTime' in au)
check('BGM5: 导出 playBgm/stopBgm/toggleBgm/isBgmEnabled/setBgmVolume',
      'playBgm, stopBgm, toggleBgm, isBgmEnabled, setBgmVolume' in au)
check('BGM6: loadMusic 懒加载 + 并发合并', 'function loadMusic(name)' in au and '_bgmLoading[name].push(resolve)' in au)
check('BGM7: 同曲不重启（防重复叠加）',
      '_bgmRequested === name || _bgmName === name' in au)
check('BGM8: 只读诊断 getBgmState 暴露', 'getBgmState: function()' in au)

# ===== game.js 挂点 =====
check('挂点1: bgmForScreen 按屏幕切歌',
      'function bgmForScreen(id)' in gm and "AudioSystem.playBgm(isBoss ? 'boss' : 'battle')" in gm and "AudioSystem.playBgm('menu')" in gm)
check('挂点2: showScreen 触发切歌', 'bgmForScreen(id);' in gm)
check('挂点3: BOSS 模式判定 mode==="boss"', "State.game.mode === 'boss'" in gm)
check('挂点4: 首次点击开播菜单曲',
      "AudioSystem.resume();" in gm and 'initMusicPref();' in gm and "bgmForScreen('main-menu');" in gm)
check('挂点5: 音乐开关 toggleMusic + localStorage 持久化',
      'window.toggleMusic = function()' in gm and "localStorage.setItem('mc_music_enabled'" in gm)
check('挂点6: 对局结束停止 BGM', 'AudioSystem.stopBgm(0.7)' in gm)
check('挂点7: 结算界面不再播菜单曲（保留胜负音效）',
      "id === 'loading-screen' || id === 'splash-overlay' || id === 'victory-screen'" in gm)
check('挂点8: 音乐开关按钮（菜单+对局）',
      'id="music-toggle"' in idx and 'id="music-toggle-game"' in idx and idx.count('onclick="toggleMusic()"') >= 2)
check('挂点9: 音乐开关按钮样式', '.music-toggle-btn' in css and '.music-toggle-btn.music-off' in css)

# ===== B) AI 寻敌 / 不断走动 =====
check('AI1: BFS 寻路 findPathStep 存在', 'function findPathStep(board, aiPlayer, goalPos, state, goalRange, opts)' in ls)
check('AI2: 游走巡逻 findWanderMove 存在', 'function findWanderMove(board, aiPlayer, state)' in ls)
check('AI3: 移动步骤优先 BFS 寻路（失败退回距离启发）',
      'let bestMove = findPathStep(state.board, aiPlayer, targetPos, state);' in ls and
      'if (!bestMove) bestMove = findBestMove(state.board, aiPlayer, moveTarget, state);' in ls)
check('AI4: 新增游走回退（人机不断走动）',
      '4.9 v32.22' in ls and 'const wander = findWanderMove(state.board, aiPlayer, state);' in ls)
check('AI5: 搭方块封路判定 isAIMoveTargetBlocked', 'function isAIMoveTargetBlocked(state, x, y)' in ls)
check('AI6: 多格移动直线畅通校验 aiLineClear', 'function aiLineClear(board, from, to)' in ls)
check('AI7: 寻路 BFS 单向四邻扩展 + 避障', 'const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];' in ls)
check('AI8: 寻路沿路径取最远合法格（不越 moveRange）',
      'const maxIdx = Math.min(path.length - 1, Math.max(1, aiPlayer.moveRange));' in ls)
check('AI9: 启发式/退避/游走均排除封路地块',
      ls.count('isAIMoveTargetBlocked(') >= 5)
check('AI10: 启发式/退避/游走均校验直线畅通',
      ls.count('aiLineClear(board, aiPlayer.position') >= 3)
check('AI11: 避免原路折返（_lastMovedFrom 惩罚）',
      'aiPlayer._lastMovedFrom' in ls and 'score -= 8;' in ls)
check('AI12: 回合内行动保护（防异常态死循环）',
      'aiPlayer._aiActions > 40' in ls and 'current._aiActions = 0;' in ls)
check('AI13: AI 移动后记录起点',
      'aiPlayer._lastMovedFrom = { x: aiPlayer.position.x, y: aiPlayer.position.y };' in ls)

# ===== 既有回归 =====
check('回归v32.21: 音效采样库仍在', 'const SAMPLE_LIB = {' in au)
check('回归v32.21: 采样 mp3 仍在 APK',
      len([n for n in names if n.startswith('assets/public/sounds/') and n.endswith('.mp3')]) >= 28)
check('回归v32.20: 蓄力上限4层', 'const CHARGE_MAX_LEVEL = 4;' in ls)
check('回归v32.20: 连斩即时结算', 'player.bladeDanceTurns = 1;' in ls)
check('回归v32.20: 觉醒每层+5血', 'target.hp = rageUsed * 5;' in ls)
check('回归v32.19: 终极进化模式', 'const EVOLUTION_SHOP_ITEMS' in ls)
check('回归: sha 贴图 + 觉醒视频', 'assets/public/images/sha.jpg' in names and 'assets/public/videos/sha_awaken.mp4' in names)
check('回归: 幻术师资源', 'assets/public/images/illusionist.jpg' in names)

fails = [r for r in results if not r[1]]
print('===== 结果: %d/%d PASS =====' % (len(results) - len(fails), len(results)))
sys.exit(1 if fails else 0)
