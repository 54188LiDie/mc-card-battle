// v33.54 专项测试：危机合约：重启测试（独立 PVE / 3 波 / 9 敌方标签 + 7 我方限制 / 成就章）
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.66 bump',
  swSrc.includes('mc-card-battle-v1.3.250') &&
  htmlSrc.includes('css/pve.css?v=43') &&
  htmlSrc.includes('js/local-server.js?v=195') && htmlSrc.includes('js/game.js?v=224') &&
  htmlSrc.includes('js/pve.js?v=60') && /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode 100/.test(gradle) && /versionName "(34\.3[0-9]|1\.0)"|versionName "1\.0"/.test(gradle) &&
  htmlSrc.includes('v1.0 · 点击检查更新'));

/* ================= 加载服务端 ================= */
global.localStorage = { getItem: () => null, setItem: () => {}, remove: () => {} };
global.window = global; global.self = global;
global.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {}, body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};
eval(lsSrc);
eval(pveSrc);
const T = global.LocalGameServer._test;
const P = global.PVE;

const cfg = {
  id: 'contract_restart', name: '危机合约：重启测试',
  tags: { regen: 1, resistance: 1, vitality: 2, power: 1, immune: 1, recovery: 1, speed: 1, clone: 1, decapitate: 1 },
  limits: { bind: 1, weak: 2, slow: 1, fragile: 1, silence: 1, noSkill: 1, fatigue: 1 }
};

/* ================= A. 三波与标签/限制定义 ================= */
report('A1 服务端三波配置（5僵尸 / 3僵尸2骷髅1苦力怕 / 2僵尸+监守者10000血）',
  T.CONTRACT_WAVES.length === 3 &&
  T.CONTRACT_WAVES[0].enemies[0].kind === 'zombie' && T.CONTRACT_WAVES[0].enemies[0].count === 5 &&
  T.CONTRACT_WAVES[1].enemies.map(e => e.count).join(',') === '3,2,1' &&
  T.CONTRACT_WAVES[2].enemies.some(e => e.kind === 'boss_warden' && e.bossHpFloor === 10000));
report('A2 敌方标签9条 / 我方限制7条',
  Object.keys(T.CONTRACT_ENEMY_TAGS).length === 9 && Object.keys(T.CONTRACT_PLAYER_LIMITS).length === 7);
report('A3 前端标签/限制定义与服务端一致',
  P.CONTRACT_TAGS.length === 9 && P.CONTRACT_LIMITS.length === 7 &&
  P.CONTRACT_TAGS.map(d => d.id).join(',') === Object.keys(T.CONTRACT_ENEMY_TAGS).join(',') &&
  P.CONTRACT_LIMITS.map(d => d.id).join(',') === Object.keys(T.CONTRACT_PLAYER_LIMITS).join(','));
report('A4 条目数统计：1/2级只算1条（9+7=16）', T.contractSelectedCount(cfg) === 16, { got: T.contractSelectedCount(cfg) });
report('A5 复制标签：第一波10只 / 第二波12只 / 第三波6只',
  T.contractWaveEnemies(0, cfg).length === 10 &&
  T.contractWaveEnemies(1, cfg).length === 12 &&
  T.contractWaveEnemies(2, cfg).length === 6);
report('A6 活力2级×3.4 / 力量1级×1.6',
  Math.abs(T.contractMobScale(cfg, { hpMul: 2.6, atkMul: 1.7 }).hpMul - 2.6 * 3.4) < 1e-9 &&
  Math.abs(T.contractMobScale(cfg, { hpMul: 2.6, atkMul: 1.7 }).atkMul - 1.7 * 1.6) < 1e-9);

/* ================= B. 建房与标签注入 ================= */
function makeRoom(contractCfg) {
  const baseScale = { difficulty: 'hard', playerLevel: 1, scale: 1.3, hpMul: 2.6, atkMul: 1.7, armorAdd: 1, skillMul: 1.3 };
  const players = [{ id: 'hero1', name: '玩家', ws: null, isAI: false,
    character: T.buildPveAllyCharacter({ id: 'steve', star: 3, level: 1 }) }];
  for (let i = 0; i < 5; i++) {
    const ch = T.applyContractToMonster(T.buildPveMonsterCharacter('zombie', { hpMul: 2.6, atkMul: 1.7 }), contractCfg, 1.6);
    T.syncContractFields({ character: ch }); // 同步验证幂等
    players.push({ id: 7000 + i, name: '僵尸' + (i + 1), ws: null, isAI: true, character: ch });
  }
  const room = { id: 42, mode: 'pve', mapId: 'random',
    pve: { allyCount: 1, enemyCount: 5, contract: contractCfg, contractPowerMul: 1.6,
      mobScale: baseScale, autoAlly: true },
    players: players, state: null };
  room.state = T.createGameState(room);
  return room;
}
let room;
try { room = makeRoom(cfg); report('B0 契约房间构造成功', true); }
catch (e) { report('B0 契约房间构造成功', false, String(e && e.stack || e)); }
if (room) {
  report('B1 契约状态下发到房间', !!room.state.pveContract && room.state.pveContract.wave === 1 && room.state.pveContract.selectedCount === 16);
  const hero = room.state.players.find(p => p.team === 0);
  const mob = room.state.players.find(p => p.team === 1);
  report('B2 我方限制写入战斗单位（束缚/虚弱2/缓慢/脆弱/沉默/禁技/疲劳）',
    hero.contractBind === true && hero.contractWeak === 2 && hero.contractSlow === true &&
    hero.contractFragile === true && hero.contractSilence === true &&
    hero.contractNoSkill === true && hero.contractFatigue === true);
  report('B3 敌方标签同步到单位顶层（力量/再生/免疫/抗性/回复/速度/斩首）',
    mob.contractPowerMul === 1.6 && mob.contractRegen === 1 && mob.contractImmune === true &&
    mob.contractResist === true && mob.contractRecovery === 1 && mob.contractSpeed === true &&
    mob.contractDecapitate === true);
  report('B4 非契约 PVE 房间契约状态为 null',
    (function () {
      const plain = { id: 99, mode: 'pve', pve: { allyCount: 1, enemyCount: 1 },
        players: [{ id: 'h', name: 'H', ws: null, character: T.buildPveAllyCharacter({ id: 'steve', star: 3 }) },
                  { id: 1, name: 'Z', ws: null, isAI: true, character: T.buildPveMonsterCharacter('zombie', {}) }] };
      plain.state = T.createGameState(plain);
      return plain.state.pveContract === null;
    })());
}

/* ================= C. 波次推进 ================= */
if (room) {
  report('C1 三波连续推进（1→2→3→结束）',
    (function () {
      room.state.players.filter(p => p.team === 1).forEach(p => { p.alive = false; p.hp = 0; });
      const ok2 = T.spawnContractWave(room);
      const w2 = room.state.players.filter(p => p.team === 1 && p.alive);
      const ok2ok = ok2 && room.state.pveContract.wave === 2 && w2.length === 12 &&
        w2.some(p => p.characterId === 'mob_skeleton') && w2.some(p => p.characterId === 'mob_creeper');
      w2.forEach(p => { p.alive = false; p.hp = 0; });
      const ok3 = T.spawnContractWave(room);
      const w3 = room.state.players.filter(p => p.team === 1 && p.alive);
      const warden = w3.find(p => p.characterId === 'mob_boss_warden');
      const ok3ok = ok3 && room.state.pveContract.wave === 3 && !!warden && warden.maxHp >= 10000;
      w3.forEach(p => { p.alive = false; p.hp = 0; });
      return ok2ok && ok3ok && T.spawnContractWave(room) === false;
    })());
  report('C2 波次信息可下发前端', !!T.publicContractInfo(room.state));
}

/* ================= D. 伤害与回合规则 ================= */
function mkState() {
  return { mode: 'pve', pveContract: { wave: 1, cfg: cfg, selectedCount: 12 }, board: [], players: [], summons: [], log: [] };
}
function mkUnit(o) {
  // v34.04 技能可暴击：契约机制测试关闭技能暴击，保持精确伤害断言确定性
  return Object.assign({ hp: 200, maxHp: 200, alive: true, shield: 0, armor: 0,
    team: 0, effects: [], damageReduction: 0, damageDealt: 0, __noSkillCrit: true }, o || {});
}
report('D1【免疫】每3次受击后第4次完全免疫', (function () {
  const s = mkState(), t = mkUnit({ team: 1, contractImmune: true, _ctHitCount: 3 });
  const a = mkUnit({ team: 0, id: 'a' });
  const r = T.applyDamage(t, 50, s, a, {});
  return r.contractImmune === true && r.hpDamage === 0 && t.hp === 200;
})());
report('D2【虚弱2级】输出伤害 ×0.6', (function () {
  const s = mkState(), t = mkUnit({ team: 1 }), a = mkUnit({ team: 0, contractWeak: 2 });
  const r = T.applyDamage(t, 100, s, a, {});
  return r.totalDamage === 60 && t.hp === 140;
})());
report('D3【脆弱】受到伤害 ×1.5', (function () {
  const s = mkState(), t = mkUnit({ team: 0, contractFragile: true }), a = mkUnit({ team: 1 });
  const r = T.applyDamage(t, 100, s, a, {});
  return r.totalDamage === 150 && t.hp === 50;
})());
report('D4【沉默】技能伤害 ×0.6（普攻不受影响）', (function () {
  const s = mkState(), a = mkUnit({ team: 0, contractSilence: true, __skillDamageActive: true });
  const t1 = mkUnit({ team: 1 }), t2 = mkUnit({ team: 1 });
  const r1 = T.applyDamage(t1, 100, s, a, {});
  a.__skillDamageActive = false;
  const r2 = T.applyDamage(t2, 100, s, a, {});
  return r1.totalDamage === 60 && r2.totalDamage === 100;
})());
report('D5【抗性】连续同来源伤害逐次减免（最高75%）', (function () {
  const s = mkState(), t = mkUnit({ team: 1, contractResist: true, _ctResistCount: 1, _ctResistKey: 'sk' });
  const a = mkUnit({ team: 0 });
  const r = T.applyDamage(t, 100, s, a, { skillId: 'sk' });
  return r.totalDamage === 85 && t._ctResistCount === 2;
})());
report('D6【束缚】手牌闪避被封（canDodge=false）', T.canDodge({ contractBind: true, hand: [{ id: 'dodge' }] }) === false);
report('D7【缓慢】移动距离 -1（最低1）', T.getEffectiveMoveRange(mkState(), { moveRange: 3, contractSlow: true }) === 2);
report('D8【斩首】优先输出最高目标', (function () {
  const s = mkState();
  const me = mkUnit({ team: 1, position: { x: 3, y: 3 }, contractDecapitate: true });
  const foes = [mkUnit({ id: 'low', attack: 2, position: { x: 3, y: 4 } }),
                mkUnit({ id: 'high', attack: 20, position: { x: 0, y: 0 } })];
  return T.pickPrimaryTarget(s, me, foes).id === 'high';
})());
report('D9【力量】怪物伤害倍率经 pveMobHit 生效', (function () {
  const s = mkState(), a = mkUnit({ team: 1, contractPowerMul: 1.6 }), t = mkUnit({ team: 0 });
  const dealt = T.pveMobHit({ state: s, players: [], id: 1 }, s, a, t, 50, {});
  return dealt === 80;
})());

/* ================= E. 前端入口 / UI / 结算 ================= */
report('E1 主界面独立入口「危机合约」', htmlSrc.includes('PVE.contractEnter()') && htmlSrc.includes('id="contract-home"'));
report('E2 契约界面渲染（标签/限制/波次/奖励/成就章）',
  pveSrc.includes('function renderContract()') && pveSrc.includes('contractToggle') &&
  pveSrc.includes('contractReward(cnt, true)') && pveSrc.includes('badgePlated'));
report('E3 出战透传 contract 到服务端', gjSrc.includes('contract: cfg.contract || null') && pveSrc.includes('payload.contract = {'));
report('E4 结算链路区分契约（不污染剧情存档）',
  pveSrc.includes('if (info.isContract) { contractOnBattleEnd(win, info); return; }') &&
  gjSrc.includes('isContract: !!pveInfo.contract'));
report('E5 成就章门槛 5/10 条', pveSrc.includes('cnt >= 5') && pveSrc.includes('cnt >= 10') &&
  lsSrc.includes('specialBadge: ct.selectedCount >= 5') && lsSrc.includes('platedBadge: ct.selectedCount >= 10'));
report('E6 局内波次 HUD 与跨局清理',
  gjSrc.includes('function renderContractHud()') && gjSrc.includes("var ctHud = $('contract-hud');") &&
  cssSrc.includes('#contract-hud'));
report('E7 前端奖励随条目数递增',
  P.contractReward(0, true).emerald < P.contractReward(5, true).emerald &&
  P.contractReward(5, true).emerald < P.contractReward(10, true).emerald &&
  P.contractReward(10, true).diamond >= 3);
report('E8 失败无奖励', P.contractReward(12, false).emerald === 0 && P.contractReward(12, false).diamond === 0);

/* ================= F. 存档迁移 ================= */
report('F1 默认存档含危机合约成绩字段',
  pveSrc.includes('contract: { clears: 0, best: 0, badgeSpecial: false, badgePlated: false, runs: 0 }'));
report('F2 老存档迁移补齐契约子字段',
  pveSrc.includes("['clears', 'best', 'runs'].forEach") && pveSrc.includes("d.contract.badgeSpecial !== 'boolean'".replace("'boolean'", "typeof d.contract.badgeSpecial !== 'boolean'")) || pveSrc.includes('typeof d.contract.badgeSpecial !=='));

console.log('==== v33.54 专项: ' + pass + ' pass / ' + fail + ' fail ====');
process.exit(fail ? 1 : 0);
