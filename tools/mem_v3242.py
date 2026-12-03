# -*- coding: utf-8 -*-
# v32.42 追加记忆到 2026-10-31.md
import io, os
p = os.path.join(os.path.dirname(__file__), '..', '.workbuddy', 'memory', '2026-10-31.md')
s = io.open(p, encoding='utf-8', newline='').read()
nl = '\r\n' if '\r\n' in s else '\n'
add = nl.join([
"",
"## v32.42 新角色罪烨(zui_ye)",
"- 战士epic 攻4/甲3/血50/距2/移2 商店250；贴图 images/zuiye.jpg",
"- 技能: flame_slash炎斩(cd2, 选方向格Chebyshev1~3→锥形扇区(range2,大招3)：扇区内敌人5火伤+燃烧3回合(zuiyeApplyBurn), 扇区地块terrainHit火轰)/ash_burn焚烬(cd2, 3格内敌人→闪现到其相邻最近格, 4+20%已损火伤, 返回原位; 大招期间追加2次X斩各2+45%当前已损)/ember_ghost余火(cd4, effects zuiye_phantom duration1)/ultimate jun_yan_armor崅炎(cd12, zuiyeUltTurns=3, 攻+5甲+5, 普攻resolveAttackDamage按zuiyeUltTurns>0传{element:'fire'})",
"- 被动烬痕: applyDamage尾部火伤命中计数(_zuiyeFireHits[target.id], 每2次→zuiyeApplyBurn燃烧3)；applyDamage头部每层燃烧伤害+5%(zyBurnLayers)",
"- 余火: resolveAttackDamage入口虚影受击向远离攻击者位移1格(_zuiyePhantomTurn每回合一次)；applyDamage受伤-75%(×0.25)；zuiyeFireShield火盾池(受伤+5, 自然/寒冷×0.33, 电磁×1.2, 先于普通护盾吸收)",
"- 崅炎倒计时: handleEndTurn内 zuiyeUltTurns-- 归零还攻甲；zuiyeApplyBurn内每次施加燃烧→大招cd-1",
"- 前端: flame_slash选格(4865链+creeper_soul_swap之后)/ash_burn选敌(4924链fine_snow后)/高亮/图标名/音效/特效(zuiye-flame-cell格子火焰+slash_fire)/chip(虚影👻/火盾🔥/崅炎🗡️)/棋子class(zuiye-phantom半透明/zuiye-ult-aura火焰环绕)",
"- 版本 local-server?v=62 / game?v=64 / board.css?v=52 / sw1.3.52 / PC32.42.0；test_v3242_zuiye 20/20",
"- **重大坑1**: applyDamage里我插的减伤块位于'弹反'注释之前, 但 `let hpDamage = damage;` 在更前面——damage改了hpDamage没跟上, -75%/火盾全部失效(U6/U7挂)。修法: 把这两行let移到减伤块之后、弹反之前",
"- **重大坑2**: 在 resolveAttackDamage 的 cloak_immune `return {...};` 行后插入代码会插进 if 块内部成死代码(return后)。必须把 if 的收尾 `}` 一起处理——先插块再补 `}`, 删掉多余的旧 `}`",
"- 坑3: X斩按'当前已损'放大, 残血目标会被斩杀(45血25残→8+14+21=43), 测试预期要按 maxHp 算; 虚影位移选曼哈顿距离最大格(对角格优于直线格)",
"- 坑4: local-server.js 是混合换行(103 CRLF+其余LF)——python补丁要按'多数换行'检测并对多行锚点做\\n/\\r\\n双变体尝试",
"- 坑5: 旧UI套件 test_v3217_sha_ui.js S1 正则匹配 useSkill 选敌长链, 插入新选敌技能(ash_burn/fine_snow)都会破坏, 需同步更新正则",
])
if not s.endswith(nl):
    s += nl
s += add + nl
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('memory appended')
