const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');
global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
global.window = global; global.self = global;
global.document = { getElementById: () => null, querySelector: () => null, createElement: () => ({ style: {} }) };
eval(src);
const T = global.LocalGameServer && global.LocalGameServer._test;
let pass = 0, fail = 0;
function ck(name, cond, info) { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name, info || ''); } }

// 角色定义
const defs = global.CHARACTER_DEFINITIONS || (T && T.CHARACTER_DEFINITIONS);
ck('河豚乔角色定义存在', !!(defs && defs.puffer_joe));
ck('河豚乔数值 攻2甲5血40距1', defs.puffer_joe.attack === 2 && defs.puffer_joe.armor === 5 && defs.puffer_joe.hp === 40 && defs.puffer_joe.attackRange === 1);
ck('河豚乔4技能', defs.puffer_joe.abilities.length === 3 && !!defs.puffer_joe.ultimate);
ck('芥末角色定义存在', !!(defs && defs.mustard));
ck('芥末数值 攻4甲2血35距1', defs.mustard.attack === 4 && defs.mustard.armor === 2 && defs.mustard.hp === 35 && defs.mustard.attackRange === 1);
ck('芥末贴图', defs.mustard.image === 'images/mustard.jpg');

// 血量特例（定义值即实战值）
if (T && T.createCharacterTemplate) {
  const pt = T.createCharacterTemplate('puffer_joe');
  const mt = T.createCharacterTemplate('mustard');
  ck('河豚乔血量不被×1.5', pt.hp === 40, { hp: pt.hp });
  ck('芥末血量不被×1.5', mt.hp === 35, { hp: mt.hp });
}

// 暴露的新函数（若无钩子则通过源码断言）
ck('河豚乔被动水域函数存在', src.includes('function pufferWaterTrail'));
ck('河豚乔中毒函数存在', src.includes('function pufferApplyPoison'));
ck('河豚乔反伤函数存在', src.includes('function pufferGiantReflect'));
ck('芥末傀儡定义表存在', src.includes('MUSTARD_PUPPET_DEFS'));
ck('芥末傀儡创建函数存在', src.includes('function mustardSpawnPuppet'));
ck('芥末傀儡成长函数存在', src.includes('function mustardGrowPuppets'));
ck('芥末傀儡收回函数存在', src.includes('function mustardDismissPuppets'));

// 伤害机制落点
ck('毒刺免疫落点', src.includes("e.type === 'puffer_spike'"));
ck('巨大化85%减伤', src.includes('hpDamage * 0.15'));
ck('巨大化反伤20%', src.includes('hpDamage * 0.20'));
ck('钢铁之心35%免伤', src.includes('target.mustardHeartDR'));
ck('武装傀儡无视护甲', src.includes("summon.puppetKind === 'armored') spiritOpts.ignoreArmor = true"));

// 香蕉猫PVE伤害
if (T && T.bcBasicAttackDamage) {
  const pveState = { mode: 'pve', dayNight: { id: 'midnight' } };
  const pvpState = { mode: 'pvp', dayNight: { id: 'midnight' } };
  const pveVal = T.bcBasicAttackDamage(pveState);
  const pvpVal = T.bcBasicAttackDamage(pvpState);
  ck('香蕉猫PVE午夜普攻=10', pveVal === 10, { got: pveVal });
  ck('香蕉猫PVP午夜普攻=15', pvpVal === 15, { got: pvpVal });
  const pveMorn = T.bcBasicAttackDamage({ mode: 'pve', dayNight: { id: 'morning' } });
  ck('香蕉猫PVE早晨普攻=5', pveMorn === 5, { got: pveMorn });
  const pveNoon = T.bcBasicAttackDamage({ mode: 'pve', dayNight: { id: 'noon' } });
  ck('香蕉猫PVE中午普攻=6', pveNoon === 6, { got: pveNoon });
}

// 眩晕按次消费
ck('眩晕下次行动消费', src.includes('消费掉本次眩晕/冰冻'));
ck('眩晕不再按回合递减', /if \(e\.type === 'stun' \|\| e\.type === 'frozen'\) \{\s*shouldKeep = true;\s*\}/.test(src));
// 河豚水中普攻
ck('河豚水中可普攻', src.includes('isPufferSwimmer'));

console.log('RESULT ' + pass + ' pass / ' + fail + ' fail');
process.exit(fail ? 1 : 0);
