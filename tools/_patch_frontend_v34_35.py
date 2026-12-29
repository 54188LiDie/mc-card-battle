# -*- coding: utf-8 -*-
import os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'mobile-app', 'www'))
GJ = os.path.join(ROOT, 'js', 'game.js')
AU = os.path.join(ROOT, 'js', 'audio.js')
BC = os.path.join(ROOT, 'css', 'board.css')

def patch(path, reps):
    s = open(path, encoding='utf-8').read()
    for a, b in reps:
        assert a in s, 'NOT FOUND in %s: %s' % (os.path.basename(path), a[:120])
        assert s.count(a) == 1, 'MULTIPLE in %s: %s' % (os.path.basename(path), a[:120])
        s = s.replace(a, b, 1)
    open(path, 'w', encoding='utf-8', newline='').write(s)
    print('patched', os.path.basename(path), len(reps), 'edits')

patch(GJ, [
    # 1) 角色主题配色：血红黑 / 蓝白闪电
    ("    drowned_king_wargod: { main:'#7ce8ff', glow:'rgba(120,230,255,.9)', rgb:'110,225,255', family:'storm', sigil:'blade' },",
     "    drowned_king_wargod: { main:'#7ce8ff', glow:'rgba(120,230,255,.9)', rgb:'110,225,255', family:'storm', sigil:'blade' },\n"
     "    necro_knight: { main:'#ff2b45', glow:'rgba(180,12,32,.92)', rgb:'235,25,48', family:'blood', sigil:'blade' },\n"
     "    him_anim: { main:'#7cd8ff', glow:'rgba(235,250,255,.95)', rgb:'120,215,255', family:'storm', sigil:'bolt' },"),

    # 2) 即时技能提示
    ("    if (skillId === 'wg_overload') showToast('🔋【超载】所有伤害转为可暴击电磁伤害，暴击率+20%，持续1大回合', 'info');",
     "    if (skillId === 'wg_overload') showToast('🔋【超载】所有伤害转为可暴击电磁伤害，暴击率+20%，持续1大回合', 'info');\n"
     "    // v34.35 死灵骑士 / Him（动画人生）\n"
     "    if (skillId === 'nk_death_blade') showToast('🩸【亡灵之刃】点击周围1格地块投刃：格上敌人7伤并留下亡灵之刃', 'info');\n"
     "    if (skillId === 'nk_phantom_charge') showToast('👻【幽灵冲锋】点击3格内落点：位移并在前方1格投刃7伤', 'info');\n"
     "    if (skillId === 'nk_soul_recall') showToast('🩸【回魂引】召回最近亡灵之刃，路径3+15%已损血量伤害并触发被动', 'info');\n"
     "    if (skillId === 'nk_soul_liberation') showToast('💀【灵魂解放】4回合基础攻+3/移速+1，普攻变4格冲刺', 'info');\n"
     "    if (skillId === 'him_lightning') showToast('⚡【闪电】4格内所有敌人8电磁伤害并附加50%法术脆弱', 'info');\n"
     "    if (skillId === 'him_thunder_fall') showToast('🌩️【落雷】点击4格内地块：其上目标受到20电磁伤害', 'info');\n"
     "    if (skillId === 'him_undead_legion') showToast('💀【不死军团】随机召唤1名不死军团成员助战2回合', 'info');"),

    # 3) 选点白名单
    ("|| skillId === 'tt_portal' || skillId === 'wg_thunder_strike') {",
     "|| skillId === 'tt_portal' || skillId === 'wg_thunder_strike' || skillId === 'nk_death_blade' || skillId === 'nk_phantom_charge' || skillId === 'him_thunder_fall') {"),

    # 4) 自动索敌
    ("        dread_orb: 1, dread_hand: 1, wg_thunder_strike: 1 };",
     "        dread_orb: 1, dread_hand: 1, wg_thunder_strike: 1, nk_death_blade: 1, him_thunder_fall: 1 };"),

    # 5) hintText
    ("      else if (skillId === 'wg_thunder_strike') hintText = '🌩️【雷击】点击棋盘选择落点（4格内）：此地块上目标每回合受20电磁伤害，持续6回合';",
     "      else if (skillId === 'wg_thunder_strike') hintText = '🌩️【雷击】点击棋盘选择落点（4格内）：此地块上目标每回合受20电磁伤害，持续6回合';\n"
     "      else if (skillId === 'nk_death_blade') hintText = '🩸【亡灵之刃】点击周围1格地块：投刃标记，格上敌人7伤';\n"
     "      else if (skillId === 'nk_phantom_charge') hintText = '👻【幽灵冲锋】点击3格内落点：位移3格并在前方1格投刃7伤';\n"
     "      else if (skillId === 'him_thunder_fall') hintText = '🌩️【落雷】点击4格内地块：其上目标受到20电磁伤害';"),

    # 6) 地块范围高亮
    ("    // v34.34 溺尸王（战神之刃）·雷击（4格落点，有敌人标红）\n    if (skillId === 'wg_thunder_strike') {",
     "    // v34.35 死灵骑士 / Him（动画人生）选点高亮\n"
     "    if (skillId === 'nk_death_blade' || skillId === 'nk_phantom_charge' || skillId === 'him_thunder_fall') {\n"
     "      const nkRange = skillId === 'nk_death_blade' ? 1 : (skillId === 'nk_phantom_charge' ? 3 : 4);\n"
     "      for (let x = 0; x < boardCols(); x++) for (let y = 0; y < boardRows(); y++) {\n"
     "        const d = Math.abs(x - px) + Math.abs(y - py);\n"
     "        if (d < 1 || d > nkRange) continue;\n"
     "        if (!(State.game.board[y] && State.game.board[y][x])) continue;\n"
     "        highlightCell(x, y, d === 1 ? 'danger' : 'move');\n"
     "      }\n"
     "    }\n"
     "    // v34.34 溺尸王（战神之刃）·雷击（4格落点，有敌人标红）\n    if (skillId === 'wg_thunder_strike') {"),

    # 7) 技能图标
    ("      'wg_sweep': '🌀', 'wg_empower': '⚡', 'wg_overload': '🔋', 'wg_thunder_strike': '🌩️',",
     "      'wg_sweep': '🌀', 'wg_empower': '⚡', 'wg_overload': '🔋', 'wg_thunder_strike': '🌩️',\n"
     "      'nk_death_blade': '🗡️', 'nk_phantom_charge': '👻', 'nk_soul_recall': '🩸', 'nk_soul_liberation': '💀',\n"
     "      'him_lightning': '⚡', 'him_thunder_fall': '🌩️', 'him_undead_legion': '💀', 'him_god_will': '✨',"),

    # 8) 技能名称
    ("    'wg_sweep': '横扫', 'wg_empower': '赋电', 'wg_overload': '超载', 'wg_thunder_strike': '雷击',",
     "    'wg_sweep': '横扫', 'wg_empower': '赋电', 'wg_overload': '超载', 'wg_thunder_strike': '雷击',\n"
     "    'nk_death_blade': '亡灵之刃', 'nk_phantom_charge': '幽灵冲锋', 'nk_soul_recall': '回魂引', 'nk_soul_liberation': '灵魂解放',\n"
     "    'him_lightning': '闪电', 'him_thunder_fall': '落雷', 'him_undead_legion': '不死军团', 'him_god_will': '神之意志',"),

    # 9) 技能音效
    ("      case 'wg_thunder_strike': AudioSystem.play('lightning'); setTimeout(function(){ AudioSystem.play('explosionEpic'); }, 160); break;",
     "      case 'wg_thunder_strike': AudioSystem.play('lightning'); setTimeout(function(){ AudioSystem.play('explosionEpic'); }, 160); break;\n"
     "      case 'nk_death_blade': case 'nk_phantom_charge': case 'nk_soul_recall':\n"
     "        AudioSystem.play('slashHeavy'); setTimeout(function(){ AudioSystem.play('magic3'); }, 90); break;\n"
     "      case 'nk_soul_liberation': AudioSystem.play('explosionEpic'); setTimeout(function(){ AudioSystem.play('slashHeavy'); }, 140); break;\n"
     "      case 'him_lightning': case 'him_thunder_fall':\n"
     "        AudioSystem.play('lightning'); setTimeout(function(){ AudioSystem.play('explosionEpic'); }, 120); break;\n"
     "      case 'him_undead_legion': AudioSystem.play('magic3'); break;"),

    # 10) FX 事件分发
    ("      case 'wg_thunder_strike_tick':\n        playWargodStandaloneFx(event, d);\n        break;",
     "      case 'wg_thunder_strike_tick':\n        playWargodStandaloneFx(event, d);\n        break;\n"
     "      case 'nk_blade_place': case 'nk_blade_pickup': case 'nk_passive': case 'nk_blade_recall':\n"
     "      case 'nk_phantom_charge': case 'nk_soul_liberation': case 'nk_liberation_dash':\n"
     "      case 'him_lightning': case 'him_thunder_fall': case 'him_legion': case 'him_possess': case 'him_revive':\n"
     "        playNecroHimFx(event, d);\n        break;"),

    # 11) 状态栏 chips
    ("    if ((p.wargodOverloadTurns || 0) > 0) {",
     "    // v34.35 死灵骑士 / Him 状态\n"
     "    if ((p.nkLiberationTurns || 0) > 0) {\n"
     "      chips.push({ icon: '💀', text: '灵魂解放 ' + p.nkLiberationTurns, label: '灵魂解放：基础攻击+3、移动+1、普攻4格冲刺', good: true });\n"
     "    }\n"
     "    if (p.himPossessed) {\n"
     "      chips.push({ icon: '✨', text: '神之意志', label: 'Him（动画人生）附身：基础数值+20%', good: true });\n"
     "    }\n"
     "    if (p.effects && p.effects.some(e => e.type === 'vulnerable' && e.source === 'him_lightning')) {\n"
     "      chips.push({ icon: '⚡', text: '法术脆弱50%', label: '法术脆弱：受到的法术/技能伤害+50%', good: false });\n"
     "    }\n"
     "    if ((p.wargodOverloadTurns || 0) > 0) {"),
])

patch(AU, [
    ("    // v34.34 溺尸王（战神之刃）独立角色：沿用此前提供的溺尸王语音资源\n"
     "    drowned_king_wargod: { s1: ['voice/drowned_king_s1.mp3','voice/drowned_king_s1b.mp3'], ult: ['voice/drowned_king_ult.mp3','voice/drowned_king_ultb.mp3'], s2: ['voice/drowned_king_s2.mp3','voice/drowned_king_s2b.mp3'], s3: ['voice/drowned_king_s3.mp3','voice/drowned_king_s3b.mp3'], card: 'voice/drowned_king_card.mp3', attack: 'voice/drowned_king_attack.mp3', move: 'voice/drowned_king_move.mp3' },",
     "    // v34.34 溺尸王（战神之刃）独立角色：沿用此前提供的溺尸王语音资源\n"
     "    drowned_king_wargod: { s1: ['voice/drowned_king_s1.mp3','voice/drowned_king_s1b.mp3'], ult: ['voice/drowned_king_ult.mp3','voice/drowned_king_ultb.mp3'], s2: ['voice/drowned_king_s2.mp3','voice/drowned_king_s2b.mp3'], s3: ['voice/drowned_king_s3.mp3','voice/drowned_king_s3b.mp3'], card: 'voice/drowned_king_card.mp3', attack: 'voice/drowned_king_attack.mp3', move: 'voice/drowned_king_move.mp3' },\n"
     "    // v34.35 死灵骑士 / Him（动画人生）：沿用暗色与雷电角色既有语音文件\n"
     "    necro_knight: { s1: ['voice/blood_abyss_s1.mp3','voice/blood_abyss_s1b.mp3'], ult: ['voice/blood_abyss_ult.mp3','voice/blood_abyss_ultb.mp3'], s2: ['voice/blood_abyss_s2.mp3','voice/blood_abyss_s2b.mp3'], s3: ['voice/blood_abyss_s3.mp3','voice/blood_abyss_s3b.mp3'], card: 'voice/blood_abyss_card.mp3', attack: 'voice/blood_abyss_attack.mp3', move: 'voice/blood_abyss_move.mp3' },\n"
     "    him_anim: { s1: ['voice/entity303_s1.mp3','voice/entity303_s1b.mp3'], ult: ['voice/entity303_ult.mp3','voice/entity303_ultb.mp3'], s2: ['voice/entity303_s2.mp3','voice/entity303_s2b.mp3'], s3: ['voice/entity303_s3.mp3','voice/entity303_s3b.mp3'], card: 'voice/entity303_card.mp3', attack: 'voice/entity303_attack.mp3', move: 'voice/entity303_move.mp3' },"),
])

patch(BC, [
    ("@keyframes tridentPulse {",
     "/* v34.35 死灵骑士·亡灵之刃地块（血红+黑雾） */\n"
     ".ground-trap-undead-blade {\n"
     "  background: radial-gradient(circle, rgba(220,18,45,.62) 0%, rgba(60,0,12,.78) 58%, rgba(0,0,0,.85) 100%) !important;\n"
     "  border: 1px solid rgba(255,45,70,.85) !important;\n"
     "  box-shadow: 0 0 14px rgba(255,20,50,.75), inset 0 0 12px rgba(0,0,0,.9) !important;\n"
     "  animation: necroBladePulse 1.6s ease-in-out infinite;\n"
     "}\n"
     ".ground-trap-undead-blade .ground-trap-icon { filter: drop-shadow(0 0 6px #ff1a3a) contrast(1.2); }\n"
     ".ground-trap-undead-blade::after {\n"
     "  content: ''; position: absolute; inset: -4px; border-radius: 50%;\n"
     "  background: conic-gradient(from 0deg, transparent 0 70%, rgba(0,0,0,.72) 78%, rgba(255,25,55,.55) 92%, transparent 100%);\n"
     "  pointer-events: none; animation: necroBladeSpin 3.2s linear infinite;\n"
     "}\n"
     "@keyframes necroBladePulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.1); } }\n"
     "@keyframes necroBladeSpin { to { transform: rotate(360deg); } }\n"
     "\n"
     "/* v34.35 血红黑 / 蓝白闪电特效层 */\n"
     ".fx-necro-blade { position: absolute; inset: 0; pointer-events: none; overflow: visible; z-index: 48; }\n"
     ".fx-necro-blade .fx-necro-slash {\n"
     "  position: absolute; width: 130px; height: 18px; border-radius: 50%;\n"
     "  background: linear-gradient(90deg, transparent, rgba(0,0,0,.9) 18%, #ff1e3c 55%, #ffd5dc 85%, transparent);\n"
     "  box-shadow: 0 0 18px rgba(255,20,50,.9), 0 0 6px rgba(0,0,0,.9);\n"
     "  transform-origin: center; animation: necroSlashBurst .55s ease-out forwards;\n"
     "}\n"
     ".fx-him-bolt { position: absolute; inset: 0; pointer-events: none; overflow: visible; z-index: 49; }\n"
     ".fx-him-bolt .fx-him-flash {\n"
     "  position: absolute; width: 120px; height: 120px; border-radius: 50%;\n"
     "  background: radial-gradient(circle, #ffffff 0%, #9be8ff 28%, rgba(70,180,255,.55) 55%, transparent 75%);\n"
     "  box-shadow: 0 0 34px #8be0ff, 0 0 12px #ffffff;\n"
     "  animation: himFlashBurst .45s ease-out forwards;\n"
     "}\n"
     ".fx-him-bolt .fx-him-arc {\n"
     "  position: absolute; width: 4px; height: 90px;\n"
     "  background: linear-gradient(180deg, transparent, #ffffff 20%, #5fd4ff 60%, transparent);\n"
     "  box-shadow: 0 0 12px #7fdcff, 0 0 4px #ffffff;\n"
     "  transform: rotate(18deg); animation: himArcBurst .4s ease-out forwards;\n"
     "}\n"
     "@keyframes necroSlashBurst { 0% { opacity: 0; transform: scale(.3) rotate(-35deg); } 35% { opacity: 1; } 100% { opacity: 0; transform: scale(1.25) rotate(35deg); } }\n"
     "@keyframes himFlashBurst { 0% { opacity: 0; transform: scale(.2); } 30% { opacity: 1; } 100% { opacity: 0; transform: scale(1.6); } }\n"
     "@keyframes himArcBurst { 0% { opacity: 0; transform: scaleY(.2) rotate(18deg); } 40% { opacity: 1; } 100% { opacity: 0; transform: scaleY(1.4) rotate(-8deg); } }\n"
     "\n"
     "@keyframes tridentPulse {"),
])
