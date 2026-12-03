# -*- coding: utf-8 -*-
import io, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = os.path.join(ROOT, '.workbuddy/memory/MEMORY.md')
s = io.open(p, encoding='utf-8', newline='').read()
nl = '\r\n' if s.count('\r\n') > (s.count('\n') - s.count('\r\n')) else '\n'

anchor = '**待办: 属性技能调整(爆炸=火/弯刀电磁/鱼竿火/冰效视火/冰山免疫酷暑)未实现**'
i = s.find(anchor)
assert i > 0, 'anchor not found'
end = i + len(anchor)

new_lines = [
    '',
    '- **v32.42 罪烨(zui_ye)** 战士epic攻4甲3血50距2商店250: 炎斩flame_slash(锥形2格5火伤+燃烧3+地块火轰cd2)/焚烬ash_burn(3格内闪现斩4+20%已损火伤再返回,大招追加2次X斩2+45%已损 cd2)/余火ember_ghost(虚影1回合受伤-75%+受击反向位移1格每回合1次+受伤+5火盾,火盾期自然寒冷-67%电磁+20% cd4)/大招崅炎jun_yan_armor(3大回合攻+5甲+5普攻灼热炎斩+1焚烬追X斩cd12,每次施加燃烧cd-1)/被动烬痕(同目标每2次火伤→燃烧,每层燃烧增伤5%)。**版本 v62/v64/v52/sw1.3.52/PC32.42.0**；test_v3242 20/20+13套件全绿+UI14/14+verify_apk 19/19+asar 20/20。坑: applyDamage 减伤块必须在 `let hpDamage` 之前, 否则减伤不传导; 位移块别插进 cloak if 内',
    '- **v32.43 流浪者技能目标修复**: ①**根因** fine_snow/ash_burn 误列前端 `skill_target_piece`(只发targetId) 而服务端只读 targetX/targetY → 技能零伤害; ②`frostZoneStrike` 无敌我过滤 → 落霜自伤/伤队友。修复: 前端并入 skill_target(cell)链路+`mustPickEnemy` 点敌校验+hint; 服务端 targetId→坐标兜底; frostZoneStrike 用 judge(敌我,阵亡保留队伍)/attacker(伤害,仅存活) 分离 + 召唤物按 ownerId 过滤 + tickFrostZones 总传 caster。**版本 v63/v65/v53/sw1.3.53/PC32.43.0**；test_v3243_wanderer_fix 19/19+15套件全绿+UI14/14+asar 21/21。**教训: 前后端"目标参数契约"必须一致——piece 类技能服务端要读 targetId, cell 类要读 targetX/targetY**',
]
s = s[:end] + nl + nl.join(new_lines) + s[end:]
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('MEMORY.md updated')
