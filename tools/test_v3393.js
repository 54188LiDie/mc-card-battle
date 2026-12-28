/* v33.95 专项：PVP 机制与数值微调
   ① 溺尸王远程形态攻击加成 50%→25%
   ② 天机屠龙炮：专属特效 + 双闪避（卡牌【闪】+ Sans MISS 窗口）
   ③ 六职业数值微调：刺客(Chara/幻术师技能)、战士(A营血)、坦克(金契傀儡血)、
      辅助(猪灵祭司血)、法师(凋灵之首)、射手(艾利克斯普攻)
   设计原则：小幅微调制造血皮锁血的胶着感，不新增任何保底机制。
*/
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
const srv = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const game = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const bcss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail !== undefined ? '  ' + JSON.stringify(detail) : '')); }
}

/* ========== ① 溺尸王远程形态 50%→25% ========== */
report('D1 远程形态攻击倍率 1.5→1.25',
  /case 'drowned_form_switch':[\s\S]{0,1000}player\.drownedForm = 'ranged';[\s\S]{0,500}player\.attack = Math\.max\(1, Math\.round\(dBaseAtk \* 1\.25\)\);/.test(srv) &&
  /player\.chargedAttack = Math\.max\(player\.attack, Math\.round\(dBaseCharged \* 1\.25\)\);/.test(srv));
report('D2 近战形态倍率不变（甲+50%/距2）',
  /player\.drownedForm = 'melee';[\s\S]{0,500}player\.armor = dMeleeArmor;/.test(srv) &&
  srv.includes('const dMeleeArmor = (typeof player.drownedMeleeArmor === \'number\') ? player.drownedMeleeArmor : Math.round((dBaseArmor + 3) * 1.5);'));
report('D3 角色/技能/日志描述同步为 +25%',
  srv.includes('远程形态（距离4）额外+25%攻击') &&
  srv.includes('远程（距离4）额外+25%攻击') &&
  srv.includes('额外+25%攻击，普攻附带10%真伤'));

/* ========== ② 天机屠龙炮：双闪避 + 专属特效 ========== */
report('C1 屠龙炮加入可闪避卡牌白名单',
  /const DODGEABLE_CARDS = \[[^\]]*'tianji_dragon_cannon'/.test(srv));
report('C2 屠龙炮闪避预估伤害特判 10000',
  /card\.id === 'tianji_dragon_cannon'\) \{\s*estDamage = 10000 \* amplify/.test(srv));
report('C3 屠龙炮 applyDamage 未传 noMissPrompt（MISS 窗口天然生效）',
  /card\.id === 'tianji_dragon_cannon'\) \{[\s\S]{0,400}applyDamage\(target, 10000, state, player, \{\}\)/.test(srv));
report('C4 前端专属特效函数 playDragonCannonFx',
  game.includes('function playDragonCannonFx(casterId, targetId)') &&
  /card\.id === 'tianji_dragon_cannon'\) \{[\s\S]{0,400}playDragonCannonFx\(d\.playerId, d\.targetId\)/.test(game));
report('C5 专属特效走对象池 + 屏幕空间 --fxm（禁 --fxz）',
  /function playDragonCannonFx[\s\S]{0,1600}fxTake\(layer\)/.test(game) &&
  /function playDragonCannonFx[\s\S]{0,2000}parkLater\(/.test(game) &&
  /#effects-layer > \.dc-beam[\s\S]{0,200}scale: var\(--fxm, 1\)/.test(bcss));
report('C6 专属特效四层样式齐备（炮口/光束/星爆/冲击环）',
  bcss.includes('.dc-muzzle') && bcss.includes('.dc-beam') &&
  bcss.includes('.dc-burst') && bcss.includes('.dc-ring') &&
  bcss.includes('@keyframes dcBeamFire') && bcss.includes('@keyframes dcBurstHit'));

/* ========== ③ 六职业数值微调 ========== */
report('N1 刺客·Chara 技能伤害 +1（真刀一段6/二段9/旋刀一段7）',
  srv.includes("charaHit(room, state, player, t, 6, { skillId: 'chara_true_blade_1' });") &&
  srv.includes("charaHit(room, state, player, t, 9, { skillId: 'chara_true_blade_2' });") &&
  srv.includes("charaHit(room, state, player, t, 7, { skillId: 'chara_spin_1' });"));
report('N2 刺客·幻术师技能数值（幻术之箭17/回魂基础7）',
  /case 'illusion_arrow':[\s\S]{0,900}const arrowDmg = 17;/.test(srv) &&
  /case 'soul_recoil':[\s\S]{0,1000}const recoilDmg = 7 \+ Math\.round\(missing \* 0\.1\)/.test(srv));
report('N3 战士·A营血量 42（+2）',
  /'a_camp': \{ id: 'a_camp'[^\n]*hp: 42, maxHp: 42/.test(srv));
report('N4 坦克·金契傀儡血量 84（+4）',
  /'golem_golden': \{ id: 'golem_golden'[^\n]*hp: 84, maxHp: 84/.test(srv));
report('N5 辅助·猪灵祭司血量 43（+3）',
  /'piglin_priest': \{ id: 'piglin_priest'[^\n]*hp: 43, maxHp: 43/.test(srv));
report('N6 法师·凋灵之首 10→11（玩家+召唤物）',
  /case 'wither_skull':[\s\S]{0,900}applyDamage\(t, 11, state, player/.test(srv) &&
  /bossHitSummon\(room, state, player, sm, 11,/.test(srv));
report('N7 射手·艾利克斯普攻 4/蓄力6（+1）',
  /'alex': \{ id: 'alex'[^\n]*hp: 38, maxHp: 38, attack: 4, chargedAttack: 6/.test(srv));
report('N8 数值微调幅度克制（无保底锁血机制新增）',
  !srv.includes('lockHp') && !srv.includes('deathLock') && !srv.includes('keepAliveAtOne'));

console.log('\n===== v33.95 专项: ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
