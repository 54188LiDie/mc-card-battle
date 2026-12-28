// v33.52 专项测试：溺尸王大招重做 / 香蕉猫PVE增伤前置 / 4把6星武器 / 2件6星护甲
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app/www');
const srv = fs.readFileSync(path.join(WWW, 'js/local-server.js'), 'utf8');
const pve = fs.readFileSync(path.join(WWW, 'js/pve.js'), 'utf8');
const game = fs.readFileSync(path.join(WWW, 'js/game.js'), 'utf8');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) pass++; else fail++;
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + (detail ? ' | ' + detail : ''));
}

/* ---------- 静态断言 ---------- */
report('A1 溺尸王大招（v33.55）：每把18电磁伤 + 导电每层+20% + 最多5把',
  srv.includes('const blastBase = 18;') &&
  srv.includes('const mult = 1 + 0.2 * layers;') &&
  srv.includes("applyDamage(t, baseDmg, state, player, { element: 'lightning', skillId: 'trident_carnival' })") &&
  srv.includes('var MAX_FIELD_TRIDENTS = 5;'));

report('A2 三叉戟召回（电磁三叉戟词条）',
  srv.includes("player.character.wpnPassive === 'emerald_trident'") &&
  srv.includes("skillId: 'emerald_trident_recall'") &&
  srv.includes('broadcastGameState(room, { event: \'trident_carnival\', detonated, recalled: recalled })'));

report('B1 香蕉猫 PVE 增伤前置函数与跳过重复加成',
  srv.includes('function bcPveAmpMult(state, attacker, opts)') &&
  srv.includes('function bcPveRoll(state, attacker, min, max, opts)') &&
  srv.includes('var bcPreAmp = !!opts.pveAmpPreapplied') &&
  srv.includes('var ampSkip = pctNoAmp || bcPreAmp;') &&
  srv.includes('var mfDmg = (state && state.mode === \'pve\')') &&
  srv.includes('pveAmpPreapplied: mfAmp > 1') &&
  srv.includes('pveAmpPreapplied: bcPreAmpApplied'));

report('B2 导出测试钩子',
  srv.includes('bcPveAmpMult: bcPveAmpMult,') && srv.includes('bcPveRoll: bcPveRoll,'));

report('C1 四把新6星武器定义',
  pve.includes("w6_starlight: { id: 'w6_starlight', name: '星辉剑', star: 6") &&
  pve.includes("w6_red_axe: { id: 'w6_red_axe', name: '红斧', star: 6") &&
  pve.includes("w6_emerald_trident: { id: 'w6_emerald_trident', name: '电磁三叉戟', star: 6") &&
  pve.includes("w6_obsidian_shield: { id: 'w6_obsidian_shield', name: '曜黑盾', star: 6") &&
  pve.includes("'斧': '战士'"));

report('C2 两件新6星护甲定义与入池',
  pve.includes("g_sea_god: { id: 'g_sea_god', name: '海神护甲', star: 6") &&
  pve.includes("g_beast_guard: { id: 'g_beast_guard', name: '巨兽守护', star: 6") &&
  // v33.80 墨蝶守护入池后池尾扩展
  pve.includes("'g_lava', 'g_sea_god', 'g_beast_guard', 'g_wrist_guard', 'g_ancient_armor', 'g_moth_guard']"));

report('C3 武器入池（避开历史断言）',
  pve.includes("'w6_starlight', 'w6_red_axe', 'w6_emerald_trident', 'w6_obsidian_shield',") &&
  pve.includes("'w8_crown_shard', 'w6_butcher', 'w15_blood_rage']"));

report('D1 星辉剑：技能+2 / CD-1 / 寂夜+55%',
  srv.includes('if (wpnStats && wpnStats.skillFlat) tpl.wpnSkillFlat = wpnStats.skillFlat;') &&
  srv.includes('if (wpnStats && wpnStats.cdReduce) tpl.wpnCdReduce = wpnStats.cdReduce;') &&
  srv.includes('damage = Math.max(1, damage + attacker.character.wpnSkillFlat);') &&
  srv.includes("cd = Math.max(1, cd - player.character.wpnCdReduce);") &&
  srv.includes("attacker.character.wpnPassive === 'starlight_sword'") &&
  srv.includes('damage * 1.55'));

report('D2 红斧：+1攻距/+1移距/40%破甲',
  srv.includes('if (wpnStats && wpnStats.atkRange) tpl.attackRange') &&
  srv.includes('if (wpnStats && wpnStats.armorPiercePct) tpl.equipArmorPierce') &&
  srv.includes('finalPierce = Math.max(finalPierce, attacker.character.equipArmorPierce);'));

report('D3 曜黑盾：每回合吸5%血转护盾',
  srv.includes("gp.wpnPassive === 'obsidian_shield' && player.position") &&
  srv.includes('Math.round((q.hp || 0) * 0.05)') &&
  srv.includes("event: 'gear_obsidian_shield'"));

report('D4 海神护甲：水中可普攻 + 电磁+5',
  srv.includes("player.character.gearPassive === 'sea_god'") &&
  srv.includes("cell.effect.type === 'no_attack' && !hasSeaGod") &&
  srv.includes('dmgResult.damage += 5') &&
  srv.includes("atkOpts.element = 'lightning';"));

report('D5 巨兽守护：每回合+3%生命上限',
  srv.includes("gp.gearPassive === 'beast_guard'") &&
  srv.includes('Math.round((player.maxHp || 1) * 0.03)') &&
  srv.includes("event: 'gear_beast_guard'"));

report('E1 前端新事件演出',
  game.includes("case 'gear_obsidian_shield':") && game.includes("case 'gear_beast_guard':") &&
  game.includes('三叉戟狂欢每层+20%伤害'));

/* ---------- 运行时验证 ---------- */
global.localStorage = { _d: {}, getItem(k){return this._d[k]!==undefined?this._d[k]:null;}, setItem(k,v){this._d[k]=String(v);}, removeItem(k){delete this._d[k];} };
global.window = global; global.self = global;
(function(){ let s=20261130; Math.random=function(){ s|=0;s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; })();
eval(srv);
const T = global.LocalGameServer._test;

// R1：bcPveAmpMult 在 PVE 放大、PVP 为 1
{
  const me = T.buildPveAllyCharacter({ id:'banana_cat', star:6, potential:0, level:80, lvAtkMul:3 });
  me.__skillDamageActive = false;
  const ampPve = T.bcPveAmpMult({ mode:'pve' }, me, {});
  const ampPvp = T.bcPveAmpMult({ mode:'pvp' }, me, {});
  report('R1 香蕉猫PVE倍率3倍 / PVP恒1', ampPve === 3 && ampPvp === 1, JSON.stringify({ampPve,ampPvp}));
}

// R2：bcPveRoll 在 PVE 放大随机范围到 30~45
{
  const me = T.buildPveAllyCharacter({ id:'banana_cat', star:6, level:80, lvAtkMul:3 });
  let min=999,max=0;
  for(let i=0;i<200;i++){ const v=T.bcPveRoll({mode:'pve'},me,10,15).damage; min=Math.min(min,v); max=Math.max(max,v); }
  report('R2 PVE 10~15 随机范围放大为 30~45', min===30 && max===45, JSON.stringify({min,max}));
}

// R3：前置加成后 applyDamage 不重复放大
{
  const me = T.buildPveAllyCharacter({ id:'banana_cat', star:6, level:80, lvAtkMul:3 });
  const foe = T.buildPveAllyCharacter({ id:'steve', star:3, level:1 });
  foe.id='f0'; foe.team=1; foe.armor=0;
  me.id='p0'; me.team=0;
  const room={id:'r',mode:'pve',players:[me,foe],ready:{},spectators:[],pve:{stageId:'t'}};
  const state=T.createGameState(room); room.state=state; state.mode='pve';
  state.players.forEach(p=>{p.hp=p.maxHp;});
  // 前置放大后的 45，标记 pveAmpPreapplied，应仍为45（不再×3）
  const r=T.applyDamage(foe,45,state,me,{ pveAmpPreapplied:true, skillId:'moonfall' });
  report('R3 前置加成不重复放大（45→45）', r.totalDamage===45, JSON.stringify({dmg:r.totalDamage}));
}

// R4：新装备定义存在且属性正确
{
  const pveSrc = fs.readFileSync(path.join(WWW,'js/pve.js'),'utf8');
  (function(){ let s=99; Math.random=function(){ s|=0;s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; })();
  report('R4 装备定义可被数据层识别',
    /w6_starlight: \{[\s\S]{0,220}stats: \{ atk: 7, skillFlat: 2, cdReduce: 1 \}/.test(pveSrc) &&
    /w6_red_axe: \{[\s\S]{0,220}armorPiercePct: 0\.40/.test(pveSrc) &&
    /g_sea_god: \{[\s\S]{0,200}passive: \{ id: 'sea_god'/.test(pveSrc) &&
    /g_beast_guard: \{[\s\S]{0,200}passive: \{ id: 'beast_guard'/.test(pveSrc));
}


/* ---------- v33.52 自动更新 ---------- */
report('F1 APK 更新桥接与权限',
  fs.readFileSync(path.join(ROOT,'mobile-app/android/app/src/main/AndroidManifest.xml'),'utf8').includes('REQUEST_INSTALL_PACKAGES') &&
  fs.readFileSync(path.join(ROOT,'mobile-app/android/app/src/main/java/com/mccardbattle/app/UpdateBridge.java'),'utf8').includes('downloadApk') &&
  fs.readFileSync(path.join(ROOT,'mobile-app/android/app/src/main/java/com/mccardbattle/app/MainActivity.java'),'utf8').includes('new UpdateBridge(this)'));

report('F2 PC 更新桥接与IPC',
  fs.readFileSync(path.join(ROOT,'desktop-app/preload.js'),'utf8').includes("exposeInMainWorld('DesktopUpdate'") &&
  fs.readFileSync(path.join(ROOT,'desktop-app/main.js'),'utf8').includes("ipcMain.handle('update:download'") &&
  fs.readFileSync(path.join(ROOT,'desktop-app/package.json'),'utf8').includes('"preload.js"'));

report('F3 前端更新入口与GitHub Releases源',
  game.includes('window.checkForUpdate = function') &&
  game.includes('54188LiDie/mc-card-battle') &&
  game.includes('window.startUpdateDownload') &&
  fs.readFileSync(path.join(WWW,'index.html'),'utf8').includes('id="update-overlay"'));

console.log(`\n==== v33.52 专项: ${pass} pass / ${fail} fail ====`);
process.exit(fail ? 1 : 0);
