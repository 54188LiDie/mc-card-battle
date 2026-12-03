# -*- coding: utf-8 -*-
# v32.42 罪烨(zui_ye) 补丁：local-server.js / game.js / board.css / index.html / sw.js
# CRLF 安全：检测换行符，多行插入用检测到的 nl 拼接；所有锚点必须唯一命中，否则报错退出
import io, sys, os

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), '..'))

def load(rel):
    p = os.path.join(ROOT, rel)
    s = io.open(p, encoding='utf-8', newline='').read()
    # 混合换行文件：取多数换行符
    nl = '\r\n' if s.count('\r\n') > s.count('\n') * 0.5 else '\n'
    return p, s, nl

def save(p, s, nl):
    io.open(p, 'w', encoding='utf-8', newline='').write(s)

def rep1(s, old, new, tag):
    n = s.count(old)
    if n != 1:
        # 双变体尝试：换行符混用时互换 \n 与 \r\n 再试
        if '\n' in old:
            old2 = old.replace('\r\n', '\n').replace('\n', '\r\n')
            n2 = s.count(old2)
            if n2 == 1:
                new2 = new.replace('\r\n', '\n').replace('\n', '\r\n') if '\n' in new else new
                return s.replace(old2, new2, 1)
        print('ANCHOR FAIL [%s] count=%d' % (tag, n)); sys.exit(1)
    return s.replace(old, new, 1)

def ins_after(s, anchor, block, tag, indent=''):
    return rep1(s, anchor, anchor + block, tag) if not indent else rep1(s, anchor, anchor + block, tag)

# ================= local-server.js =================
p, s, nl = load('mobile-app/www/js/local-server.js')

# 1. AI 池
s = rep1(s, "'wanderer', 'creeper'];", "'wanderer', 'creeper', 'zui_ye'];", 'AI池')

# 2. 角色定义（插在苦力怕定义之后）
anchor = "  ultimate: { id: 'creeper_soul_swap', name: '魂移', cd: 2, description: '与自己的一个复制体交换位置，并恢复10点生命', icon: '🌀' } },"
zuiye_def = nl.join([
"  'zui_ye': { id: 'zui_ye', name: '罪烨', rarity: 'epic', icon: '🔥', class: '战士', image: 'images/zuiye.jpg', hp: 50, maxHp: 50, attack: 4, chargedAttack: 6, attackRange: 2, moveRange: 2, armor: 3, skill: '炎斩', passive: '烬痕', description: '烈焰战士(攻4甲3血50距2)：炎斩(选方向扇形2格，5灼热伤+燃烧3回合+地块火轰)/焚烬(3格内目标，闪现面前斩击4+20%已损灼热伤后返回)/余火(虚影1大回合：受击位移1格每回合一次，受伤-75%，每次受伤+5火盾：自然/寒冷无视67%、电磁+20%)。大招崅炎(cd12)：铠甲合体3大回合，攻+5甲+5，普攻灼热，炎斩范围+1，焚烬追加两次X形斩击(各2+45%已损)。被动烬痕：每造成2次灼热伤害施加一次燃烧，目标每层燃烧受到罪烨伤害+5%，每次施加燃烧大招冷却-1', abilities: [",
"    { id: 'flame_slash', name: '炎斩', cd: 2, description: '向选定方向斩出扇形火焰剑气：该方向2格内的目标受到5点灼热伤害并燃烧3回合，范围内地块同时受到一次火属性轰击', icon: '🔥' },",
"    { id: 'ash_burn', name: '焚烬', cd: 2, description: '对3格内一个目标使用：闪现到此目标面前进行一次火属性斩击，造成(4+20%目标已损生命)的灼热伤害，然后返回原位置', icon: '⚔️' },",
"    { id: 'ember_ghost', name: '余火', cd: 4, description: '进入虚影状态1个大回合：受到攻击时向远离攻击者的方向位移1格（每回合仅触发一次），虚影期间受到伤害-75%，每次受到伤害获得5点火属性护盾（火盾存在时自然/寒冷伤害无视67%，电磁伤害+20%）', icon: '👻' }",
"  ],",
"  ultimate: { id: 'jun_yan_armor', name: '崅炎', cd: 12, description: '召唤崅炎铠甲合体持续3大回合：+5攻击+5护甲，普攻变为灼热伤害，炎斩范围+1，焚烬造成伤害后额外进行两次X形斩击（每次2+45%目标已损生命灼热伤害）。每次施加燃烧使大招冷却-1回合', icon: '🗡️' } },",
"",
])
s = rep1(s, anchor, anchor + nl + zuiye_def, '角色定义')

# 3. 辅助函数（插在 tickIceShards 之前）
anchor = 'function tickIceShards(room, state) {'
helpers = nl.join([
"// ============ v32.42 罪烨：燃烧施加 / 烬痕计数 / 火伤增幅 ============",
"// 施加燃烧（层数=多个burn效果），并为罪烨大招冷却-1（每次造成燃烧减少1回合cd）",
"function zuiyeApplyBurn(room, state, source, target, duration, damage) {",
"  if (!target || !target.alive) return false;",
"  if (isControlImmune(target)) { addLog(state, '🛡️ ' + target.name + ' 免疫控制，未被点燃'); return false; }",
"  target.effects = target.effects || [];",
"  target.effects.push({ type: 'burn', damage: damage || 2, duration: duration || 3, source: 'zui_ye' });",
"  addLog(state, '🔥 ' + target.name + ' 被点燃（燃烧' + (duration || 3) + '回合）');",
"  if (room) broadcastGameState(room, { event: 'zuiye_burn', targetId: target.id, duration: duration || 3 });",
"  if (source && source.characterId === 'zui_ye') {",
"    const ultId = 'jun_yan_armor';",
"    if ((source.skillCooldowns || {})[ultId] > 0) {",
"      source.skillCooldowns[ultId] = Math.max(0, source.skillCooldowns[ultId] - 1);",
"      addLog(state, '🗡️ ' + source.name + ' 的【崅炎】冷却因燃烧-1（剩余' + source.skillCooldowns[ultId] + '回合）');",
"      if (room) broadcastGameState(room, { event: 'zuiye_cd_reduce', playerId: source.id, cd: source.skillCooldowns[ultId] });",
"    }",
"  }",
"  return true;",
"}",
"function zuiyeBurnLayers(target) {",
"  if (!target || !target.effects) return 0;",
"  return target.effects.filter(e => e.type === 'burn').length;",
"}",
"// 烬痕：每对同一目标造成2次灼热（火属性）伤害→施加一次燃烧3回合",
"function zuiyeOnFireHit(room, state, source, target) {",
"  if (!source || source.characterId !== 'zui_ye' || !target || !target.alive || target === source) return;",
"  source._zuiyeFireHits = source._zuiyeFireHits || {};",
"  const key = target.id;",
"  source._zuiyeFireHits[key] = (source._zuiyeFireHits[key] || 0) + 1;",
"  if (source._zuiyeFireHits[key] >= 2) {",
"    source._zuiyeFireHits[key] = 0;",
"    zuiyeApplyBurn(room, state, source, target, 3, 2);",
"  }",
"}",
"",
"",
])
s = rep1(s, anchor, helpers + anchor, '辅助函数')

# 4a. applyDamage：燃烧增伤/虚影减伤/火盾（插在弹反块之前）
anchor = '  // 弹反（BloodAbyss）：受到第一次伤害时免疫，反弹50%给来源，并为大招充能+2'
block = nl.join([
"  // v32.42 罪烨被动·烬痕：目标身上每层燃烧，受到罪烨的伤害+5%",
"  if (damage > 0 && attacker && attacker.characterId === 'zui_ye' && target.effects) {",
"    const zyBurnLayers = target.effects.filter(e => e.type === 'burn').length;",
"    if (zyBurnLayers > 0) {",
"      const preZy = damage;",
"      damage = Math.max(1, Math.round(damage * (1 + 0.05 * zyBurnLayers)));",
"      if (state) addLog(state, '🔥 ' + target.name + ' 身上有' + zyBurnLayers + '层燃烧，' + attacker.name + ' 的伤害从' + preZy + '提升至' + damage + '（+' + (5 * zyBurnLayers) + '%）');",
"    }",
"  }",
"  // v32.42 罪烨·余火虚影：受到伤害-75%",
"  if (damage > 0 && target.effects && target.effects.some(e => e.type === 'zuiye_phantom')) {",
"    const prePhantom = damage;",
"    damage = Math.max(1, Math.round(damage * 0.25));",
"    if (state) addLog(state, '👻 ' + target.name + ' 处于【余火】虚影状态，伤害从' + prePhantom + '降至' + damage + '（-75%）');",
"  }",
"  // v32.42 罪烨·火属性护盾：自然/寒冷伤害无视67%，电磁伤害+20%，先于普通护盾吸收",
"  if (damage > 0 && (target.zuiyeFireShield || 0) > 0) {",
"    if (dmgElement === 'nature' || dmgElement === 'ice') {",
"      const preFs = damage;",
"      damage = Math.max(1, Math.round(damage * 0.33));",
"      if (state) addLog(state, '🔥 ' + target.name + ' 的火属性护盾无视了大部分自然/寒冷伤害（' + preFs + '→' + damage + '）');",
"    } else if (dmgElement === 'lightning') {",
"      const preFs = damage;",
"      damage = Math.max(1, Math.round(damage * 1.2));",
"      if (state) addLog(state, '⚡ 电磁击穿 ' + target.name + ' 的火属性护盾，伤害从' + preFs + '升至' + damage + '（+20%）');",
"    }",
"    const fsAbsorb = Math.min(target.zuiyeFireShield, damage);",
"    if (fsAbsorb > 0) {",
"      target.zuiyeFireShield -= fsAbsorb;",
"      damage -= fsAbsorb;",
"      if (state) addLog(state, '🔥 ' + target.name + ' 的火属性护盾吸收了' + fsAbsorb + '点伤害');",
"    }",
"  }",
"",
])
s = rep1(s, anchor, block + anchor, 'applyDamage入块')

# 4b. applyDamage：火伤计数 + 虚影受伤得火盾（插在属性爆发块之前）
anchor = '  // v32.35 属性爆发/法术爆发：'
block = nl.join([
"  // v32.42 罪烨·烬痕：火属性伤害命中计数；余火虚影每次受伤+5火盾",
"  if (hpDamage > 0 && dmgElement === 'fire' && attacker && attacker.characterId === 'zui_ye' && target !== attacker && !opts.noBurst) {",
"    zuiyeOnFireHit(findPlayerRoom(target.id) || null, state, attacker, target);",
"  }",
"  if (hpDamage > 0 && target.effects && target.effects.some(e => e.type === 'zuiye_phantom')) {",
"    target.zuiyeFireShield = (target.zuiyeFireShield || 0) + 5;",
"    const zsRoom = findPlayerRoom(target.id);",
"    if (zsRoom) broadcastGameState(zsRoom, { event: 'zuiye_shield_gain', targetId: target.id, shield: target.zuiyeFireShield });",
"  }",
"",
])
s = rep1(s, anchor, block + anchor, 'applyDamage尾块')

# 5. resolveAttackDamage：虚影受击位移（插在流浪斗篷块之后）
anchor = '    return { damage: 0, totalDamage: 0, parried: false, blocked: true, isCritical: false, shieldAbsorb: 0, chargeUsed: false, targetHp: target.hp };'
block = nl.join([
"  // v32.42 罪烨·余火虚影：受到攻击时向远离攻击者方向位移1格（每回合仅一次）",
"  if (target && target.effects && target.effects.some(e => e.type === 'zuiye_phantom') && state && (target._zuiyePhantomTurn || -1) !== state.turn) {",
"    const pgRows = state.board.length, pgCols = state.board[0] ? state.board[0].length : 0;",
"    let pgBest = null, pgBestD = -1;",
"    for (let pgDx = -1; pgDx <= 1; pgDx++) {",
"      for (let pgDy = -1; pgDy <= 1; pgDy++) {",
"        if (pgDx === 0 && pgDy === 0) continue;",
"        const pgX = target.position.x + pgDx, pgY = target.position.y + pgDy;",
"        if (pgX < 0 || pgY < 0 || pgX >= pgCols || pgY >= pgRows) continue;",
"        const pgCell = state.board[pgY][pgX];",
"        if (!pgCell || pgCell.passable === false) continue;",
"        if (state.players.some(q => q.alive && q !== target && q.position.x === pgX && q.position.y === pgY)) continue;",
"        if ((state.summons || []).some(sm => isTargetableSummon(sm) && sm.position.x === pgX && sm.position.y === pgY)) continue;",
"        const pgD = player.position ? manhattanDistance(player.position, { x: pgX, y: pgY }) : 0;",
"        if (pgD > pgBestD) { pgBestD = pgD; pgBest = { x: pgX, y: pgY }; }",
"      }",
"    }",
"    if (pgBest && pgBestD > manhattanDistance(player.position, target.position)) {",
"      target._zuiyePhantomTurn = state.turn;",
"      const pgFrom = { x: target.position.x, y: target.position.y };",
"      target.position = pgBest;",
"      addLog(state, '👻 ' + target.name + ' 的【余火】虚影飘离，闪避到远离攻击者的位置（' + (pgBest.x + 1) + ',' + (pgBest.y + 1) + '）');",
"      if (room) broadcastGameState(room, { event: 'zuiye_phantom_shift', targetId: target.id, from: pgFrom, to: pgBest });",
"    }",
"  }",
])
s = rep1(s, anchor, anchor + nl + block, '虚影位移')

# 5b. 普攻灼热（大招期间）
s = rep1(s, '  const damageResult = applyDamage(target, dmgResult.damage, state, player);',
  "  // v32.42 罪烨大招：普攻变为灼热（火属性）伤害\n  const zyFireAttack = player.characterId === 'zui_ye' && (player.zuiyeUltTurns || 0) > 0;\n  const damageResult = applyDamage(target, dmgResult.damage, state, player, zyFireAttack ? { element: 'fire' } : undefined);",
  '普攻灼热')

# 6. 大招倒计时（插在图腾冷却之前）
anchor = '    // V26：不死图腾冷却递减（唤魔者，触发后5回合冷却，归零重新可用）'
block = nl.join([
"    // v32.42 罪烨·崅炎铠甲倒计时（当前玩家回合结束时-1）",
"    if (p.zuiyeUltTurns && p.zuiyeUltTurns > 0 && (p.id === player.id || (p.isAI && p === player))) {",
"      p.zuiyeUltTurns--;",
"      if (p.zuiyeUltTurns <= 0) {",
"        p.zuiyeUltTurns = 0;",
"        p.attack = Math.max(0, p.attack - 5);",
"        p.armor = Math.max(0, (p.armor || 0) - 5);",
"        addLog(state, '🗡️ ' + p.name + ' 的【崅炎铠甲】解体，火焰环绕消散，攻击与护甲回归常态');",
"        const zyEndRoom = findPlayerRoom(p.id);",
"        if (zyEndRoom) broadcastGameState(zyEndRoom, { event: 'zuiye_ult_end', playerId: p.id });",
"      } else {",
"        addLog(state, '🗡️ ' + p.name + ' 的【崅炎铠甲】燃烧中（剩余' + p.zuiyeUltTurns + '回合）');",
"      }",
"    }",
"",
])
s = rep1(s, anchor, block + anchor, '大招倒计时')

# 7. 虚影效果倒计时（插在保护附魔书之前）
anchor = '      // v32.28 保护附魔书：纯倒计时'
block = nl.join([
"      // v32.42 罪烨·余火虚影：1个大回合后消散",
"      if (e.type === 'zuiye_phantom') {",
"        e.duration--;",
"        shouldKeep = e.duration > 0;",
"        if (!shouldKeep) addLog(state, '👻 ' + p.name + ' 的【余火】虚影消散');",
"      }",
"",
])
s = rep1(s, anchor, block + anchor, '虚影倒计时')

# 8. 技能case（插在流浪者技能区之前）
anchor = '    // ============ v32.40 流浪者技能 ============'
cases = nl.join([
"    // ============ v32.42 罪烨技能 ============",
"    case 'flame_slash': {",
"      // 炎斩：选方向，扇形范围内目标5灼热伤+燃烧3，地块火轰",
"      const fsX = data.targetX, fsY = data.targetY;",
"      if (fsX === undefined || fsY === undefined) { send(ws, 'error', { message: '请选择剑气方向' }); return; }",
"      const fsDx = fsX - player.position.x, fsDy = fsY - player.position.y;",
"      if (fsDx === 0 && fsDy === 0) { send(ws, 'error', { message: '不能以自身为方向' }); return; }",
"      const fsCheb = Math.max(Math.abs(fsDx), Math.abs(fsDy));",
"      if (fsCheb > 3) { send(ws, 'error', { message: '请选择周围1~3格内的方向' }); return; }",
"      const fsRange = (player.zuiyeUltTurns || 0) > 0 ? 3 : 2;",
"      const fsDirX = Math.sign(fsDx), fsDirY = Math.sign(fsDy);",
"      const fsCells = [];",
"      const fsRows = state.board.length, fsCols = state.board[0] ? state.board[0].length : 0;",
"      for (let fOx = -fsRange; fOx <= fsRange; fOx++) {",
"        for (let fOy = -fsRange; fOy <= fsRange; fOy++) {",
"          if (Math.max(Math.abs(fOx), Math.abs(fOy)) < 1) continue;",
"          let fIn = false;",
"          if (fsDirX !== 0 && fsDirY !== 0) fIn = fOx * fsDirX > 0 && fOy * fsDirY > 0;",
"          else if (fsDirX !== 0) fIn = fOx * fsDirX > 0 && Math.abs(fOy) <= Math.abs(fOx);",
"          else fIn = fOy * fsDirY > 0 && Math.abs(fOx) <= Math.abs(fOy);",
"          if (!fIn) continue;",
"          const fCx = player.position.x + fOx, fCy = player.position.y + fOy;",
"          if (fCx < 0 || fCy < 0 || fCx >= fsCols || fCy >= fsRows) continue;",
"          fsCells.push({ x: fCx, y: fCy });",
"        }",
"      }",
"      if (fsCells.length === 0) { send(ws, 'error', { message: '方向无效' }); return; }",
"      // 地块火属性轰击",
"      fsCells.forEach(fc => { terrainHit(room, state, fc.x, fc.y, 'fire', player, '炎斩'); });",
"      // 扇形内目标",
"      const fsTargets = state.players.filter(q => q.alive && q !== player && !isSameTeam(state, player, q) &&",
"        fsCells.some(fc => fc.x === q.position.x && fc.y === q.position.y));",
"      fsTargets.forEach(t => {",
"        const fsRes = applyDamage(t, 5, state, player, { element: 'fire' });",
"        if (!fsRes.parried && !fsRes.domainBlocked) player.damageDealt += fsRes.totalDamage;",
"        let burned = false;",
"        if (!fsRes.parried && !fsRes.domainBlocked && t.alive) burned = zuiyeApplyBurn(room, state, player, t, 3, 2);",
"        targets.push({ id: t.id, damage: fsRes.parried ? 0 : fsRes.totalDamage, burned: burned });",
"        checkDeath(room, state, t, player);",
"      });",
"      addLog(state, '🔥 ' + player.name + ' 斩出【炎斩】，扇形火焰席卷' + fsCells.length + '格，命中' + fsTargets.length + '个目标');",
"      broadcastGameState(room, { event: 'zuiye_flame_slash', playerId: player.id, cells: fsCells.slice(0, 14), dirX: fsDirX, dirY: fsDirY });",
"      targets.push({ id: player.id, damage: 0, cast: true });",
"      success = true;",
"      break;",
"    }",
"    case 'ash_burn': {",
"      // 焚烬：3格内目标，闪现面前斩击(4+20%已损)后返回",
"      const abX = data.targetX, abY = data.targetY;",
"      if (abX === undefined || abY === undefined) { send(ws, 'error', { message: '请选择焚烬目标' }); return; }",
"      if (manhattanDistance(player.position, { x: abX, y: abY }) > 3) { send(ws, 'error', { message: '焚烬范围为3格' }); return; }",
"      const abTarget = state.players.find(q => q.alive && q.position.x === abX && q.position.y === abY);",
"      if (!abTarget) { send(ws, 'error', { message: '目标位置上没有角色' }); return; }",
"      if (isSameTeam(state, player, abTarget)) { send(ws, 'error', { message: '不能对友军使用焚烬' }); return; }",
"      const abRows = state.board.length, abCols = state.board[0] ? state.board[0].length : 0;",
"      const abFrom = { x: player.position.x, y: player.position.y };",
"      let abLand = null, abBestD = 999;",
"      for (let aDx = -1; aDx <= 1; aDx++) {",
"        for (let aDy = -1; aDy <= 1; aDy++) {",
"          if (aDx === 0 && aDy === 0) continue;",
"          const aX = abX + aDx, aY = abY + aDy;",
"          if (aX < 0 || aY < 0 || aX >= abCols || aY >= abRows) continue;",
"          if (aX === abFrom.x && aY === abFrom.y) { if (!abLand || abBestD > 0) { abLand = { x: aX, y: aY }; abBestD = 0; } continue; }",
"          const aCell = state.board[aY][aX];",
"          if (!aCell || aCell.passable === false) continue;",
"          if (state.players.some(q => q.alive && q !== player && q.position.x === aX && q.position.y === aY)) continue;",
"          if ((state.summons || []).some(sm => isTargetableSummon(sm) && sm.position.x === aX && sm.position.y === aY)) continue;",
"          const aD = manhattanDistance(abFrom, { x: aX, y: aY });",
"          if (aD < abBestD) { abBestD = aD; abLand = { x: aX, y: aY }; }",
"        }",
"      }",
"      if (!abLand) { send(ws, 'error', { message: '目标周围没有落脚点' }); return; }",
"      const abMoved = !(abLand.x === abFrom.x && abLand.y === abFrom.y);",
"      if (abMoved) player.position = abLand;",
"      broadcastGameState(room, { event: 'zuiye_ash_dash', playerId: player.id, from: abFrom, land: abLand, targetId: abTarget.id, phase: 'in' });",
"      const abMissing = abTarget.maxHp - abTarget.hp;",
"      const abDmg = 4 + Math.floor(abMissing * 0.2);",
"      const abRes = applyDamage(abTarget, abDmg, state, player, { element: 'fire' });",
"      if (abRes.parried) {",
"        targets.push({ id: abTarget.id, damage: 0, parried: true });",
"        addLog(state, '⚔️ ' + abTarget.name + ' 的【弹反】化解了焚烬！');",
"      } else {",
"        if (!abRes.domainBlocked) player.damageDealt += abRes.totalDamage;",
"        addLog(state, '⚔️ ' + player.name + ' 焚烬突进斩击 ' + abTarget.name + '，造成' + abRes.totalDamage + '点灼热伤害');",
"        // 大招：额外两次X形斩击（各2+45%已损灼热伤害）",
"        if ((player.zuiyeUltTurns || 0) > 0 && abTarget.alive) {",
"          for (let xI = 0; xI < 2; xI++) {",
"            const xDmg = 2 + Math.floor((abTarget.maxHp - abTarget.hp) * 0.45);",
"            const xRes = applyDamage(abTarget, xDmg, state, player, { element: 'fire' });",
"            if (!xRes.parried && !xRes.domainBlocked) player.damageDealt += xRes.totalDamage;",
"            targets.push({ id: abTarget.id, damage: xRes.parried ? 0 : xRes.totalDamage, xSlash: true });",
"            addLog(state, '🗡️ 崅炎X形斩击' + (xI + 1) + '！' + abTarget.name + ' 受到' + (xRes.parried ? 0 : xRes.totalDamage) + '点灼热伤害');",
"            broadcastGameState(room, { event: 'zuiye_x_slash', targetId: abTarget.id, index: xI + 1 });",
"          }",
"        }",
"      }",
"      if (abMoved) {",
"        player.position = abFrom;",
"        broadcastGameState(room, { event: 'zuiye_ash_dash', playerId: player.id, from: abLand, land: abFrom, targetId: abTarget.id, phase: 'out' });",
"      }",
"      checkDeath(room, state, abTarget, player);",
"      success = true;",
"      break;",
"    }",
"    case 'ember_ghost': {",
"      // 余火：进入虚影状态1个大回合",
"      player.effects = player.effects || [];",
"      player.effects = player.effects.filter(e => e.type !== 'zuiye_phantom');",
"      player.effects.push({ type: 'zuiye_phantom', duration: 1, source: 'ember_ghost' });",
"      addLog(state, '👻 ' + player.name + ' 化作【余火】虚影（1个大回合：受击位移1格/受伤-75%/受伤+5火盾）');",
"      broadcastGameState(room, { event: 'zuiye_ember_ghost', playerId: player.id });",
"      targets.push({ id: player.id, damage: 0, phantom: true });",
"      success = true;",
"      break;",
"    }",
"    case 'jun_yan_armor': {",
"      // 崅炎：铠甲合体3大回合",
"      if ((player.zuiyeUltTurns || 0) > 0) { send(ws, 'error', { message: '崅炎铠甲已在燃烧中' }); return; }",
"      player.attack += 5;",
"      player.armor = (player.armor || 0) + 5;",
"      player.zuiyeUltTurns = 3;",
"      addLog(state, '🗡️ ' + player.name + ' 召唤【崅炎铠甲】合体！火焰环绕周身：攻击+5（当前' + player.attack + '）护甲+5（当前' + player.armor + '），普攻化为灼热伤害，持续3大回合');",
"      broadcastGameState(room, { event: 'zuiye_ult_cast', playerId: player.id, attack: player.attack, armor: player.armor });",
"      targets.push({ id: player.id, damage: 0, ult: true, attack: player.attack, armor: player.armor });",
"      success = true;",
"      break;",
"    }",
"",
])
s = rep1(s, anchor, cases + nl + anchor, '技能case')

# 9. AI 射程表
s = rep1(s, "'creeper_vanish': 0, 'creeper_blast': 0, 'creeper_soul_swap': 0",
  "'creeper_vanish': 0, 'creeper_blast': 0, 'creeper_soul_swap': 0, 'flame_slash': 2, 'ash_burn': 3, 'ember_ghost': 0, 'jun_yan_armor': 0", 'AI射程')

# 10. AI 出牌case（插在苦力怕魂移AI case 之后）
anchor_lines = [
"      const aiClone = (state.summons || []).find(sm => sm.type === 'creeper_clone' && sm.ownerId === aiPlayer.id && sm.hp > 0);",
"      if (aiClone) { handleUseSkill(room, aiPlayer, { skillId, targetX: aiClone.position.x, targetY: aiClone.position.y }); return true; }",
"      break;",
"    }",
]
anchor = nl.join(anchor_lines)
ai_cases = nl.join([
"",
"    case 'flame_slash': {",
"      // 炎斩：朝最近敌人方向斩（切比雪夫距离1~2/大招3）",
"      const zyCheb = nearestEnemy ? Math.max(Math.abs(nearestEnemy.position.x - px), Math.abs(nearestEnemy.position.y - py)) : 99;",
"      if (nearestEnemy && zyCheb >= 1 && zyCheb <= ((aiPlayer.zuiyeUltTurns || 0) > 0 ? 3 : 2)) {",
"        handleUseSkill(room, aiPlayer, { skillId, targetX: nearestEnemy.position.x, targetY: nearestEnemy.position.y });",
"        return true;",
"      }",
"      break;",
"    }",
"    case 'ash_burn':",
"      // 焚烬：3格内有敌人打最弱的",
"      if (nearestDist <= 3 && weakestEnemy) { handleUseSkill(room, aiPlayer, { skillId, targetX: weakestEnemy.position.x, targetY: weakestEnemy.position.y }); return true; }",
"      break;",
"    case 'ember_ghost':",
"      // 余火：残血或敌人贴脸时进入虚影",
"      if (aiPlayer.hp < aiPlayer.maxHp * 0.6 || nearestDist <= 2) { handleUseSkill(room, aiPlayer, { skillId }); return true; }",
"      break;",
"    case 'jun_yan_armor':",
"      // 崅炎：敌人在5格内就开铠甲",
"      if (nearestDist <= 5) { handleUseSkill(room, aiPlayer, { skillId }); return true; }",
"      break;",
])
s = rep1(s, anchor, anchor + ai_cases, 'AI case')

# 11. AI 优先级
s = rep1(s, "'creeper_soul_swap': 4", "'creeper_soul_swap': 4, 'flame_slash': 1, 'ash_burn': 2, 'ember_ghost': 4, 'jun_yan_armor': 2", 'AI优先级')

# 12. 商店
anchor = "    { id: 'creeper', name: '苦力怕', rarity: 'rare', icon: '💥', price: 200, owned: player.ownedCharacters.includes('creeper'), class: '法师', hp: 20, attack: 1, attackRange: 2, description: '爆炸法师(甲2距2血20)：复制(召唤同款复制体，敌人无法分辨)/隐匿(1个大回合不可被指定为目标，受伤显形)/自爆(扣当前一半血量，2格内敌人20爆炸伤害)。大招魂移(cd2)：与复制体换位+回10血。被动：受电磁伤害变闪电苦力怕，爆炸伤害+10' }"
shop_line = "    { id: 'zui_ye', name: '罪烨', rarity: 'epic', icon: '🔥', price: 250, owned: player.ownedCharacters.includes('zui_ye'), class: '战士', hp: 50, attack: 4, attackRange: 2, description: '烈焰战士(攻4甲3血50距2)：炎斩(方向扇形5灼热伤+燃烧3+地块火轰)/焚烬(3格闪现斩击4+20%已损后返回)/余火(虚影1大回合：受击位移1格每回合一次，受伤-75%，受伤+5火盾：自然/寒冷无视67%电磁+20%)。大招崅炎(cd12)：铠甲合体3大回合攻+5甲+5普攻灼热炎斩+1焚烬追加两次X斩(2+45%已损)。被动烬痕：2次灼热→燃烧，每层燃烧伤害+5%，燃烧使大招cd-1' }"
s = rep1(s, anchor, anchor + nl + shop_line, '商店')

# 13. 快照白名单两处
s = rep1(s, "            chargedCreeper: gp.chargedCreeper || false,",
  "            chargedCreeper: gp.chargedCreeper || false,\n            zuiyeFireShield: gp.zuiyeFireShield || 0,\n            zuiyeUltTurns: gp.zuiyeUltTurns || 0,", '快照1')
s = rep1(s, "      chargedCreeper: gp.chargedCreeper || false,\n      drownedForm: gp.drownedForm || null,",
  "      chargedCreeper: gp.chargedCreeper || false,\n      zuiyeFireShield: gp.zuiyeFireShield || 0,\n      zuiyeUltTurns: gp.zuiyeUltTurns || 0,\n      drownedForm: gp.drownedForm || null,", '快照2')

# 14. _test 钩子
s = rep1(s, "    isVanished: isVanished,",
  "    isVanished: isVanished,\n    zuiyeApplyBurn: zuiyeApplyBurn,\n    zuiyeOnFireHit: zuiyeOnFireHit,\n    zuiyeBurnLayers: zuiyeBurnLayers,", '_test钩子')

save(p, s, nl)
print('local-server.js OK')

# ================= game.js =================
p, s, nl = load('mobile-app/www/js/game.js')

# 1. useSkill 选格分流（插在 creeper_soul_swap 之后，保持旧断言存活）
s = rep1(s, " || skillId === 'creeper_soul_swap' || (skillId === 'arrow_ult' && State.pendingUltMode === 'explosion')",
  " || skillId === 'creeper_soul_swap' || skillId === 'flame_slash' || (skillId === 'arrow_ult' && State.pendingUltMode === 'explosion')", '选格分流')

# 2. 提示文案（插在苦力怕魂移提示之后）
anchor = "      else if (skillId === 'creeper_soul_swap') hintText = '🌀【魂移】点击你的复制体（绿色高亮）与其交换位置并恢复10点生命';"
hint = "      else if (skillId === 'flame_slash') hintText = '🔥【炎斩】点击棋盘选择剑气方向（周围1~3格），扇形范围内目标受5点灼热伤害并燃烧3回合，地块被火焰轰击' + ((myPlayer.zuiyeUltTurns || 0) > 0 ? '（崅炎：范围+1）' : '');"
s = rep1(s, anchor, anchor + nl + hint, '提示')

# 3. 选敌分流（ash_burn 加入单体技能）
s = rep1(s, "skillId === 'fine_snow' || (skillId === 'arrow_ult' && State.pendingUltMode === 'flash')) {",
  "skillId === 'fine_snow' || skillId === 'ash_burn' || (skillId === 'arrow_ult' && State.pendingUltMode === 'flash')) {", '选敌分流')

# 4. rangeHint / nameHint
s = rep1(s, "var rangeHint = skillId === 'fine_snow' ? '4格内' :",
  "var rangeHint = skillId === 'ash_burn' ? '3格内' : skillId === 'fine_snow' ? '4格内' :", 'rangeHint')
s = rep1(s, "var nameHint = skillId === 'fine_snow' ? '细雪' :",
  "var nameHint = skillId === 'ash_burn' ? '焚烬' : skillId === 'fine_snow' ? '细雪' :", 'nameHint')

# 5. 高亮（插在德鲁伊毒箭注释之前）
anchor = '    // v32.35 德鲁伊毒箭：4格内敌人（含敌方召唤物）标红'
block = nl.join([
"    // v32.42 罪烨：炎斩方向格（周围1~3格）/ 焚烬目标（3格内敌人标红）",
"    if (skillId === 'flame_slash') {",
"      for (let x = 0; x < boardCols(); x++) {",
"        for (let y = 0; y < boardRows(); y++) {",
"          const zyDx = x - px, zyDy = y - py;",
"          const zyCheb = Math.max(Math.abs(zyDx), Math.abs(zyDy));",
"          if (zyCheb < 1 || zyCheb > 3) continue;",
"          if (isBuildingAtFE(x, y)) continue;",
"          highlightCell(x, y, 'move');",
"        }",
"      }",
"    }",
"    if (skillId === 'ash_burn') {",
"      State.game.players.forEach(t => {",
"        if (!t.alive || t.id === myPlayer.id || feSameTeam(t, myPlayer)) return;",
"        if (Math.abs(t.position.x - px) + Math.abs(t.position.y - py) <= 3) highlightCell(t.position.x, t.position.y, 'danger');",
"      });",
"    }",
"",
])
s = rep1(s, anchor, block + anchor, '高亮')

# 6. 图标/名称映射
s = rep1(s, "'creeper_soul_swap': '🌀',",
  "'creeper_soul_swap': '🌀', 'flame_slash': '🔥', 'ash_burn': '⚔️', 'ember_ghost': '👻', 'jun_yan_armor': '🗡️',", '图标')
s = rep1(s, "'creeper_soul_swap': '魂移',",
  "'creeper_soul_swap': '魂移', 'flame_slash': '炎斩', 'ash_burn': '焚烬', 'ember_ghost': '余火', 'jun_yan_armor': '崅炎',", '名称')

# 7. 音效
anchor = "      case 'creeper_soul_swap': AudioSystem.play('teleport'); AudioSystem.play('heal'); break;"
audio = nl.join([
"      case 'flame_slash': AudioSystem.play('explosion'); AudioSystem.play('slashHeavy'); break;",
"      case 'ash_burn': AudioSystem.play('whooshFast'); AudioSystem.play('slashHeavy'); break;",
"      case 'ember_ghost': AudioSystem.play('magicCast'); break;",
"      case 'jun_yan_armor': AudioSystem.play('charge'); AudioSystem.play('explosionBig'); break;",
])
s = rep1(s, anchor, anchor + nl + audio, '音效')

# 8. 技能特效（插在苦力怕魂移特效之后）
anchor = nl.join([
"      case 'creeper_soul_swap':",
"        createParticlesById(d.playerId, 'nature', 18);",
"        showSkillFloatText(d.playerId, '🌀 魂移 +' + (d.heal || 0), 'float-elem-nature');",
"        break;",
])
fx = nl.join([
"",
"      // ============ v32.42 罪烨 ============",
"      case 'flame_slash':",
"        if (d.cells && d.cells.length) {",
"          d.cells.forEach(function(c, i) {",
"            setTimeout(function() {",
"              var cellEl = document.querySelector('.board-cell[data-x=\"' + c.x + '\"][data-y=\"' + c.y + '\"]');",
"              if (cellEl) { cellEl.classList.add('zuiye-flame-cell'); setTimeout(function() { if (cellEl) cellEl.classList.remove('zuiye-flame-cell'); }, 700); }",
"            }, i * 40);",
"          });",
"        }",
"        createSkillAOE(d.playerId, 70, 'damage');",
"        shakeBoard();",
"        break;",
"      case 'ash_burn':",
"        targets.forEach(function(t) {",
"          if (t.parried) showSkillFloatText(t.id, '⚔️弹反!', 'heal');",
"          else if (t.damage > 0) {",
"            createSkillIconPopupById(t.id, '⚔️');",
"            createParticlesById(t.id, 'fire', 18);",
"            playSpriteFx(t.id, 'slash_fire');",
"            showSkillFloatText(t.id, '-' + t.damage + (t.xSlash ? ' ✕斩' : ''), 'float-elem-fire');",
"          }",
"        });",
"        shakeBoard();",
"        break;",
"      case 'ember_ghost':",
"        createShieldEffectById(d.playerId);",
"        createParticlesById(d.playerId, 'fire', 16);",
"        showSkillFloatText(d.playerId, '👻 余火虚影', 'float-elem-neutral');",
"        break;",
"      case 'jun_yan_armor':",
"        createShieldEffectById(d.playerId);",
"        createParticlesById(d.playerId, 'fire', 34);",
"        showSkillFloatText(d.playerId, '🗡️崅炎铠甲合体! 攻+5 甲+5', 'float-elem-fire');",
"        shakeBoard();",
"        break;",
])
s = rep1(s, anchor, anchor + fx, '技能特效')

# 9. 棋子 class（虚影/铠甲环绕）
s = rep1(s, "      const vanishCls = p.effects && p.effects.some(e => e.type === 'vanish') ? 'vanish-active' : '';",
  "      const vanishCls = p.effects && p.effects.some(e => e.type === 'vanish') ? 'vanish-active' : '';\n      // v32.42 罪烨：虚影半透明 / 崅炎铠甲火焰环绕\n      const zuiyePhantomCls = p.effects && p.effects.some(e => e.type === 'zuiye_phantom') ? 'zuiye-phantom' : '';\n      const zuiyeUltCls = (p.zuiyeUltTurns && p.zuiyeUltTurns > 0) ? 'zuiye-ult-aura' : '';",
  '棋子class')
s = rep1(s, " ${spaceMaster} ${vanishCls}`.trim();",
  " ${spaceMaster} ${vanishCls} ${zuiyePhantomCls} ${zuiyeUltCls}`.trim();", 'class拼接')

# 10. 状态chip（插在闪电苦力怕 chip 块之后）
anchor = nl.join([
"    if (p.chargedCreeper) {",
"      chips.push({ icon: '⚡', text: '闪电', label: '闪电苦力怕：爆炸伤害+10（受到电磁伤害后激活）', good: true });",
"    }",
])
chips = nl.join([
"",
"    // v32.42 罪烨：虚影 / 火盾 / 崅炎",
"    if ((p.effects || []).some(e => e.type === 'zuiye_phantom')) {",
"      chips.push({ icon: '👻', text: '虚影', label: '余火虚影：受伤-75%，受击向远离方向位移1格（每回合一次），每次受伤+5火盾', good: true });",
"    }",
"    if ((p.zuiyeFireShield || 0) > 0) {",
"      chips.push({ icon: '🔥', text: '火盾' + p.zuiyeFireShield, label: '火属性护盾：自然/寒冷伤害无视67%，电磁伤害+20%', good: true });",
"    }",
"    if ((p.zuiyeUltTurns || 0) > 0) {",
"      chips.push({ icon: '🗡️', text: '崅炎' + p.zuiyeUltTurns, label: '崅炎铠甲：攻+5 甲+5，普攻灼热，炎斩范围+1，焚烬追加X形斩击', good: true });",
"    }",
])
s = rep1(s, anchor, anchor + chips, '状态chip')

# 11. 自定义事件（插在 forest_heal 之前）
anchor = "      case 'forest_heal':"
events = nl.join([
"      case 'zuiye_ash_dash':",
"        // v32.42 焚烬：闪现突进/返回特效",
"        createTeleportEffect(d.playerId);",
"        AudioSystem.play('whooshFast');",
"        break;",
"      case 'zuiye_phantom_shift':",
"        // v32.42 余火虚影受击位移",
"        createParticlesById(d.targetId, 'fire', 12);",
"        showSkillFloatText(d.targetId, '👻虚影闪避', 'float-elem-neutral');",
"        AudioSystem.play('teleport');",
"        break;",
"      case 'zuiye_burn':",
"        createParticlesById(d.targetId, 'fire', 8);",
"        showSkillFloatText(d.targetId, '🔥燃烧' + (d.duration || 3) + '回合!', 'float-elem-fire');",
"        break;",
"      case 'zuiye_x_slash':",
"        playSpriteFx(d.targetId, 'slash_fire');",
"        break;",
"      case 'zuiye_ult_cast':",
"        createParticlesById(d.playerId, 'fire', 36);",
"        createShieldEffectById(d.playerId);",
"        shakeBoard();",
"        AudioSystem.play('explosionBig');",
"        break;",
"      case 'zuiye_shield_gain':",
"        createShieldEffectById(d.targetId);",
"        showSkillFloatText(d.targetId, '🔥火盾+' + (d.shield || 5), 'float-elem-fire');",
"        break;",
"      case 'zuiye_ult_end':",
"        showSkillFloatText(d.playerId, '崅炎铠甲解体', 'float-elem-neutral');",
"        break;",
])
s = rep1(s, anchor, events + nl + anchor, '自定义事件')

save(p, s, nl)
print('game.js OK')

# ================= board.css =================
p, s, nl = load('mobile-app/www/css/board.css')
css = nl.join([
"",
"/* ============ v32.42 罪烨 ============ */",
".zuiye-flame-cell::after { content: ''; position: absolute; inset: 0; background: radial-gradient(circle, rgba(255,130,30,.6) 0%, rgba(255,60,10,.3) 60%, transparent 100%); animation: zuiyeFlameCell .7s ease-out forwards; pointer-events: none; z-index: 3; border-radius: 6px; }",
"@keyframes zuiyeFlameCell { 0% { transform: scale(.4); opacity: 0; } 30% { opacity: 1; } 100% { transform: scale(1.3); opacity: 0; } }",
".piece.zuiye-ult-aura { animation: zuiyeUltAura 1.6s ease-in-out infinite; }",
"@keyframes zuiyeUltAura { 0%, 100% { box-shadow: 0 0 12px 4px rgba(255,110,20,.7); } 50% { box-shadow: 0 0 22px 10px rgba(255,150,40,.95); } }",
".piece.zuiye-phantom { opacity: .45; filter: saturate(.5) brightness(1.2); }",
"",
])
s = s.rstrip('\r\n') + nl + nl + css.strip('\r\n') + nl
save(p, s, nl)
print('board.css OK')

# ================= index.html 版本 bump =================
p, s, nl = load('mobile-app/www/index.html')
s = rep1(s, 'js/local-server.js?v=61', 'js/local-server.js?v=62', 'html server版本')
s = rep1(s, 'js/game.js?v=63', 'js/game.js?v=64', 'html game版本')
s = rep1(s, 'css/board.css?v=51', 'css/board.css?v=52', 'html css版本')
save(p, s, nl)
print('index.html OK')

# ================= sw.js =================
p, s, nl = load('mobile-app/www/sw.js')
s = rep1(s, "CACHE_NAME = 'mc-card-battle-v1.3.51'", "CACHE_NAME = 'mc-card-battle-v1.3.52'", 'sw版本')
save(p, s, nl)
print('sw.js OK')

print('ALL PATCHES APPLIED')
