/**
 * v33.32 专项测试
 *  A) 修复"敌人死亡后不结算"：Sans 龙骨炮 / MISS 超时补算 / 审判能量团 / 猛击四处漏调
 *     死亡结算；checkDeath 尾部统一判全灭作结构性兜底。
 *  B) Chara 真刀一段特效改为向目标发射月牙型剑气（二段与伤害判定不变）。
 *  C) 大招 12 段随机角度斩击中心锁定被禁锢目标（角度仍随机）。
 *  D) 红白刀标记改悬在头顶的剑型特效。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const gm = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const srv = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const css = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER local-server.js?v=195', idx.includes('js/local-server.js?v=195'));
report('VER js/game.js?v=224', idx.includes('js/game.js?v=224'));
report('VER board.css?v=118', idx.includes('css/board.css?v=118'));
report('VER SW v1.3.249', sw.includes('mc-card-battle-v1.3.249'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ============ A. 死亡结算修复 ============ */
report('A1 龙骨炮每段实际扣血后补 checkDeath（原只扣血不结算）',
  /var r = applyDamage\(p, dmg, state, attacker, \{[\s\S]{0,400}?if \(p\.alive && r && !r\.missDeferred && \(r\.hpDamage \|\| 0\) > 0\) \{\s*checkDeath\(room, state, p, attacker\);/.test(srv));

report('A2 MISS 超时异步补算补 checkDeath + checkGameOver',
  srv.includes('var rr = applyDamage(d.target, d.damage, state, d.attacker,') &&
  srv.includes('if (dRoom) checkDeath(dRoom, state, d.target, d.attacker);') &&
  /if \(d\.target && d\.target\.alive[\s\S]{0,400}checkGameOver\(room\);/.test(srv));

report('A3 审判能量团致死结算',
  /if \(jdTarget\.alive && jdRes[\s\S]{0,160}checkDeath\(room, state, jdTarget, player\);/.test(srv));

report('A4 猛击致死结算',
  /if \(!smashResult\.parried && smashTarget\.alive[\s\S]{0,160}checkDeath\(room, state, smashTarget, player\);/.test(srv));

report('A5 checkDeath 普通死亡尾部统一判全灭（结构性兜底）',
  srv.includes('v33.32 结构性兜底') &&
  srv.includes('if (room && !state._gameOver) checkGameOver(room);'));

report('A6 守卫只在 _gameOver 时跳过，未拦截首次结算',
  srv.includes('if (room && !state._gameOver) checkGameOver(room);') &&
  !/function handleEndTurn\(room[^{]*\{[\s\S]{0,120}if \(state\._gameOver\) return;/.test(srv));

/* ============ B. Chara 真刀一段月牙剑气 ============ */
report('B1 新增 createCharaCrescentQi 月牙剑气函数',
  (gm.includes('function createCharaCrescentQi(a, b, crit)') || gm.includes('function createCharaCrescentQi(a, b, crit, shadow)')) &&
  gm.includes("el.className = 'chara-crescent-qi'") &&
  gm.includes("el.style.setProperty('--cqa-crescent'") &&
  gm.includes("el.style.setProperty('--cqa-travel'"));

report('B2 一段由直线楔形剑气改为月牙，二段保持原突进斩',
  (gm.includes('createCharaCrescentQi(l2PieceCenter(d.ownerId) || a, b, false);') || gm.includes('createCharaCrescentQi(l2PieceCenter(d.ownerId) || a, b, false, ks);')) &&
  (gm.includes("beam(a, b, 'chara-qi-beam stage2', 0)") ||
   gm.includes("beam(a, b, 'chara-qi-beam stage2 chara-dash-flash', 0)") ||
   gm.includes("'chara-qi-beam stage2 chara-dash-flash' + (ks ? ' shadow' : '')")) &&
  (gm.includes('🗡️【真刀·一段】月牙剑气！') || gm.includes('🗡️【真刀·一段】剑气光波！')));

report('B3 月牙 CSS（红白弧刃 + 飞行）与二次缩放白名单',
  css.includes('.chara-crescent-qi {') &&
  (css.includes('.chara-crescent-qi::before') || css.includes('.chara-crescent-qi .csw-core')) &&
  (css.includes('@keyframes charaCrescentQi') || css.includes('@keyframes charaSwordWave')) &&
  css.includes('#effects-layer > .chara-crescent-qi {'));

/* ============ C. 大招斩击中心锁定目标 ============ */
report('C1 服务端下发未夹取的 center 与 targetId',
  srv.includes('center: { x: origin.x, y: origin.y }, targetId: opts.targetId || null') &&
  srv.includes('targetId: victim.id,'));

report('C2 前端用目标中心重建线段（角度仍由服务端随机）',
  gm.includes('var ctr = (d.targetId && l2PieceCenter(d.targetId))') &&
  gm.includes('l2CellCenter(Math.round(d.center.x), Math.round(d.center.y))') &&
  (gm.includes('var slashAng = Math.atan2(sb.y - sa.y, sb.x - sa.x)') ||
   gm.includes("var slashAng = (typeof d.angle === 'number')")) &&
  gm.includes('sa = { x: ctr.x - halfX, y: ctr.y - halfY };'));

report('C3 随机角度与分批节奏未被改动',
  srv.includes("var ang = (typeof opts.angle === 'number') ? opts.angle : Math.random() * Math.PI * 2;") &&
  srv.includes('var slashBatchPlan = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];') &&
  srv.includes('var batchDelay = sBatch * CHARA_GENOCIDE_BATCH_MS;')); // v33.34: 300→500

/* ============ D. 头顶剑型标记 ============ */
report('D1 红白刀标记改剑型 polygon（剑尖/剑身/护手/剑柄）',
  css.includes('v33.32 Chara 红刀/白刀标记') &&
  /\.chara-blade-chip \.blade-shard \{[\s\S]{0,300}clip-path: polygon\(50% 0, 62% 14%, 62% 56%, 100% 68%/.test(css));

report('D2 标记仍挂棋子 DOM 并保留层数徽记/增量同步',
  gm.includes('function charaBladeMarkHtml(red, white)') &&
  gm.includes('class="chara-blade-chip red"') &&
  gm.includes('class="chara-blade-chip white"') &&
  gm.includes('cm.dataset.red') && gm.includes('cm.dataset.white'));

/* ============ E. 运行时：最后一敌被龙骨炮击杀后立即结算 ============ */
let runtimeOk = false, runtimeInfo = null;
try {
  global.window = global;
  global.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} };
  const vm = require('vm');
  vm.runInThisContext(srv, { filename: 'local-server.js' });
  const T = (window.LocalGameServer && window.LocalGameServer._test) || null;
  if (T && typeof T.createGameState === 'function' && typeof T.sansFireBlaster === 'function') {
    const room = {
      id: 9932, mode: '1v1', mapId: 'random', isAI: true,
      players: [
        { id: 'me', name: '玩家', isAI: false,
          character: { id: 'steve', name: '史蒂夫', attack: 3, hp: 45, maxHp: 45 }, ws: null },
        { id: 'foe', name: '敌人', isAI: true,
          character: { id: 'sans', name: 'Sans', attack: 5, hp: 45, maxHp: 45 }, ws: null }
      ],
      state: null
    };
    const st = T.createGameState(room);
    room.state = st;
    const me = st.players.find(p => p.id === 'me');
    const foe = st.players.find(p => p.id === 'foe');
    if (me && foe && me.position && foe.position) {
      foe.hp = 1;
      const from = { x: foe.position.x - 1, y: foe.position.y };
      const to = { x: foe.position.x + 1, y: foe.position.y };
      // 锁定随机：AI Sans 有 45% MISS 闪避（v33.34），此处只验证击杀后结算链路，
      // 固定为不闪避（>= AI_SANS_MISS_RATE），避免概率性假失败。
      const _rnd = Math.random;
      Math.random = () => 0.99;
      try {
        T.sansFireBlaster(st, me, from, to, 1, 5, { room });
      } finally {
        Math.random = _rnd;
      }
      runtimeInfo = { alive: foe.alive, over: !!st._gameOver, winner: st.winner };
      runtimeOk = (foe.alive === false && st._gameOver === true);
    } else {
      runtimeInfo = { err: 'no position', me: !!me, foe: !!foe };
    }
  } else {
    runtimeInfo = { err: 'no test hooks' };
  }
} catch (e) {
  runtimeInfo = { error: String(e && e.stack || e) };
}
report('E1 龙骨炮击杀最后一个敌人后立即结算（alive=false + _gameOver=true）', runtimeOk, runtimeInfo);

console.log('\n=== 结果 ===');
console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
