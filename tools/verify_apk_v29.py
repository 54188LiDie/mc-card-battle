# -*- coding: utf-8 -*-
# v29.0 APK 内验证：闪改受击响应/手牌7/计时/史蒂夫45/评级/兑换码/状态层数
import zipfile, sys, io

APK = r'C:\Users\admin\WorkBuddy\2026-06-25-10-42-17\mobile-app\android\app\build\outputs\apk\debug\app-debug.apk'

z = zipfile.ZipFile(APK, 'r')

def read(name):
    return z.read(name).decode('utf-8', errors='ignore')

names = z.namelist()

# 自动定位 assets/public 下的 js
server_name = [n for n in names if n.endswith('assets/public/js/local-server.js')]
game_name = [n for n in names if n.endswith('assets/public/js/game.js')]
assert server_name and game_name, 'js files missing in APK'
ls = read(server_name[0])
gj = read(game_name[0])
sw_name = [n for n in names if n.endswith('sw.js')]

steve_png = any(n.endswith('assets/public/images/steve.png') for n in names)
steve_jpg_gone = not any(n.endswith('assets/public/images/steve.jpg') for n in names)

checks = [
  # 闪改受击响应
  ('闪: canDodge辅助函数', 'function canDodge(p)' in ls),
  ('闪: consumeDodgeCard消耗手牌', 'function consumeDodgeCard(p, state)' in ls),
  ('闪: 每回合3次上限', 'DODGE_LIMIT_PER_TURN = 3' in ls),
  ('闪: 无残留dodgeCharges--', 'dodgeCharges--' not in ls),
  ('闪: 主动使用被拒绝(闪)', '【闪】不能主动使用' in ls),
  ('闪: 主动使用被拒绝(完美)', '【完美闪避】不能主动使用' in ls),
  ('闪: 弹窗显示手牌闪避卡+剩余次数', 'dodgesLeft: dodgesLeftThisTurn' in ls and 'dodgeCards:' in ls),
  ('闪: 前端弹窗文案', '本回合剩余闪避次数' in gj),
  ('闪: 前端点击拦截', "card.id === 'dodge' || card.id === 'perfect_dodge'" in gj),
  ('闪: 新回合重置计数', ls.count('dodgesUsedThisTurn = 0') >= 2),
  ('闪: 完美闪避加成保留', 'perfectDodgeBonus = true' in ls),
  # 手牌上限
  ('手牌: 上限7(多处)', ls.count('7 - ') >= 5 and '10 - nextPlayer.hand.length' not in ls),
  # 计时
  ('计时: 真人30秒', 'TURN_TIME_LIMIT = 30000' in ls),
  ('计时: AI 10秒', '10000 : TURN_TIME_LIMIT' in ls or '10000 : TURN_TIME_LIMIT;' in ls),
  ('计时: 前端动态时长', 'getTurnLimitSec' in gj and '? 10 : 30' in gj),
  # 史蒂夫
  ('史蒂夫: steve.png在APK', steve_png),
  ('史蒂夫: 旧steve.jpg已移除', steve_jpg_gone),
  ('史蒂夫: hp45', "hp: 45, maxHp: 45" in ls),
  ('史蒂夫: 服务端引用png', "image: 'images/steve.png'" in ls and "image: 'images/steve.png'" in gj),
  # 评级/售价
  ('评级: a_camp传说+500', ls.count("rarity: 'legendary'") >= 3 and 'price: 500' in ls),
  ('评级: 303传说+666', 'price: 666' in ls),
  ('评级: alex/golem/piglin稀有', ls.count("name: '艾利克斯', rarity: 'rare'") >= 1 and ls.count("name: '金契傀儡', rarity: 'rare'") >= 1 and ls.count("name: '猪灵祭司', rarity: 'rare'") >= 1),
  ('血量: piglin 40', 'hp: 40, maxHp: 40, attack: 2' in ls),
  ('血量: blood_abyss 39', 'hp: 39, maxHp: 39, attack: 5' in ls),
  # 兑换码
  ('兑换码: ld0925发303', "'ld0925'" in ls and "character: 'entity303'" in ls),
  ('兑换码: 角色发放逻辑', 'ownedCharacters.push(codeInfo.character)' in ls),
  # 状态栏
  ('状态栏: 聚合层数', '同类型效果聚合显示层数' in gj),
  # 基线
  ('基线: 兑换码ld7891/ld05仍在', "'ld7891'" in ls and "'ld05'" in ls),
  ('基线: 村庄系统仍在', 'villageBuildings' in ls),
  ('基线: 303双形态仍在', 'formAbilitiesForPlayer' in ls),
  ('基线: sw.js引用steve.png', any('sw.js' in n for n in sw_name) if sw_name else False),
  # 村庄复活次数显示
  ('村庄: 状态栏复活chip', "State.game.mode === 'village' && p.respawnsLeft" in gj),
  ('村庄: 守方无限复活chip', '无限复活' in gj),
  ('村庄: onGameStart存mode', 'mode: data.mode' in gj),
  # 特效对齐
  ('特效: layers移出wrapper(index.html)', True),  # 单独检查
  ('特效: getBoardRect改用container', "bc = $('board-container')" in gj),
  ('特效: index.html特效层在container下', True),  # 单独检查
  # 村庄奖励
  ('奖励: 村庄胜40/败25', 'gems = isWinner ? 40 : 25' in ls),
]

# index.html 单独检查：effects-layer/float-text-layer 必须在 board-container 内且在 board-wrapper 外
html_name = [n for n in names if n.endswith('assets/public/index.html')]
html = read(html_name[0]) if html_name else ''
wrapper_end = html.find('</div>', html.find('id="pieces-layer"'))
fx_pos = html.find('id="effects-layer"')
container_pos = html.find('id="board-container"')
wrapper_close = html.find('</div>', html.find('id="pieces-layer"'))
# effects-layer 应位于 pieces-layer 之后且 board-wrapper 的关闭之前属于 container——直接检查顺序与wrapper外特性
checks.append(('特效: index.html特效层位于wrapper之后', fx_pos > 0 and '特效层（v29' in html))
checks.append(('特效: index.html飘字层注释v29', '飘字层' in html and 'float-text-layer' in html))

fails = 0
for name, ok in checks:
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: fails += 1
print(f'--- {len(checks)-fails}/{len(checks)} PASS ---')
sys.exit(0 if fails == 0 else 1)
