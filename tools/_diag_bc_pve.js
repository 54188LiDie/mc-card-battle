// 诊断：香蕉猫在 PVE 加成下的真实伤害
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const srv = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/local-server.js'), 'utf8');

global.localStorage = { _d: {}, getItem(k){return this._d[k]!==undefined?this._d[k]:null;}, setItem(k,v){this._d[k]=String(v);}, removeItem(k){delete this._d[k];} };
global.window = global; global.self = global;
(function(){ let s=20261130; Math.random=function(){ s|=0;s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; })();
eval(srv);
const T = global.LocalGameServer._test;

function mkFight(){
  const me = T.buildPveAllyCharacter({ id:'banana_cat', star:6, potential:5, level:80, lvAtkMul:3, skillDamageMult:1.4 });
  me.id='p0'; me.team=0; me.isAI=false; me.position={x:1,y:1};
  const enemy = T.buildPveAllyCharacter({ id:'steve', star:3, potential:0, level:1 });
  enemy.id='f0'; enemy.team=1; enemy.isAI=true; enemy.armor=0; enemy.position={x:2,y:1};
  const room={id:'diag',mode:'pve',players:[me,enemy],ready:{},spectators:[],pve:{stageId:'t'}};
  const state=T.createGameState(room); room.state=state; state.mode='pve';
  state.players.forEach(p=>{p.hp=p.maxHp;});
  return {room,state,me,enemy};
}
const {room,state,me,enemy}=mkFight();
console.log('me pveAtkMul=',me.pveAtkMul,' skillDamageMult=',me.skillDamageMult,' potential=',me.potential);

// 技能路径：__skillDamageActive=true 时 applyDamage(base=15)
me.__skillDamageActive=true;
const r1=T.applyDamage(enemy, 15, state, me, {skillId:'moonfall',element:'nature',ignoreArmor:true});
console.log('技能基数15 -> totalDamage=',r1.totalDamage,' (pveAtkMul3 × skillDamageMult1.4 → 期望63)');
me.__skillDamageActive=false;
// 普攻路径
const r2=T.applyDamage(enemy, 15, state, me, {});
console.log('普攻基数15 -> totalDamage=',r2.totalDamage,' (pveAtkMul3 → 期望45)');
