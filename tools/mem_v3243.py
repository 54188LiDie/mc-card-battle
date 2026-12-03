# -*- coding: utf-8 -*-
import io, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = os.path.join(ROOT, '.workbuddy/memory/2026-10-31.md')
s = io.open(p, encoding='utf-8', newline='').read()
nl = '\r\n' if s.count('\r\n') > (s.count('\n') - s.count('\r\n')) else '\n'

lines = [
    "",
    "## v32.43 修复流浪者技能目标错误（技能打不出伤害）",
    "- **根因1（目标链路错配）**: `fine_snow`(细雪) / `ash_burn`(焚烬) 被错误列入前端 useSkill 的 `skill_target_piece`（选棋子）分支，confirmSkill 只发 `targetId`；而服务端这两个技能只读 `data.targetX/targetY` → 直接报\"请选择细雪目标\"并 return，**技能零伤害**。对比 flying_knife/trident 等 piece 类技能服务端都读 targetId，只有这两个读坐标",
    "- **根因2（领域自伤）**: `frostZoneStrike` 遍历 state.players **无任何敌我过滤** → 流浪者大招【落霜】（含每大回合 tick）会打施法者自己和队友",
    "- 修复①前端: fine_snow/ash_burn 从 piece 分支移除、并入 cell 分支（skillId==='flame_slash'||'fine_snow'||'ash_burn'）+ 补 hint 文案 + 新增 `mustPickEnemy=['fine_snow','ash_burn','poison_arrow']` 在 onCellClick 校验该格必须有敌方角色",
    "- 修复②服务端: fine_snow/ash_burn 增加 targetId→坐标兜底解析（`let fsX/abX = data.targetX` + `find(q => String(q.id)===String(data.targetId))`），兼容旧客户端",
    "- 修复③服务端: `frostZoneStrike` 拆 judge(敌我判定,施法者阵亡也保留队伍归属) 与 attacker(伤害归属,仅存活)；玩家过滤 p===judge||String(p.id)===String(judge.id)||isSameTeam；召唤物按 ownerId 及其 owner 的 isSameTeam 过滤；tickFrostZones 改为总是传 caster",
    "- 版本: local-server?v=63 / game?v=65 / board.css?v=53 / sw 1.3.53 / package.json 32.43.0",
    "- 测试: 新建 test_v3243_wanderer_fix.js 19/19（S0-S8 源码 + U1-U10 运行时：细雪 targetId/坐标各10伤+减速3、打自己与超距被拒、焚烬 targetId/坐标+已损血加成8伤+返回原位、落霜不自伤且敌人15伤、tick 不自伤、慢箭5伤且不打4格外/自身无伤）",
    "- 全量回归: 15 个纯 Node 套件全绿（v3217 18, v3223 24, v3224 25, v3227 26, v3228 30, v3229 33, v3230 28, v3231 27, v3232 39, v3235 31, v3238 25, v3240 18, v3241 20, v3242 20, v3243 19）+ UI v3217_sha_ui 14/14",
    "- **坑**: ①批量 bump 脚本里正则转义版本断言 `1\\.3\\.52` 只能写单反斜杠（双反斜杠匹配不到，造成 S1 假失败）②test_v3240_wanderer S9 与 test_v3217_sha_ui S1 都硬断言\"A 链接里含 fine_snow\"，迁移链路后必须同步改 ③UI 套件 U5(破盾10伤) 依赖随机对手护甲，实测 8 伤偶发 FAIL，重跑即过 ④测试里用 wanderer 调 ash_burn 会因\"技能不存在\"静默失败，测焚烬必须 mkRoom('zui_ye')",
]
add = nl.join(lines) + nl
s = s.rstrip('\r\n') + nl + add
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('memory written')
