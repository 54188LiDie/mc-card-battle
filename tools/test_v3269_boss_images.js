// v32.69 专项：BOSS 贴图 + 被吞噬可行动（伤害-40%）
const fs = require('fs');
const path = require('path');
const WWW = path.join(__dirname, '..', 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name + (detail ? '  [' + JSON.stringify(detail) + ']' : '')); }
  else { fail++; console.log('FAIL ' + name + (detail ? '  [' + JSON.stringify(detail) + ']' : '')); }
}

const serverSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

// S1 版本
report('S1 版本号（local-server?v=77 / pve?v=13 / pve.css?v=44 / sw 1.3.25x）',
  html.includes('local-server.js?v=201') && html.includes('pve.js?v=61') &&
  html.includes('pve.css?v=44') && swSrc.includes('1.3.258'));

// S2 8 张 BOSS 贴图文件存在
const imgs = ['mob_boss_ghast', 'mob_boss_wither', 'mob_boss_shulker_titan', 'mob_boss_enderdragon',
  'mob_boss_warden', 'mob_boss_golem', 'mob_boss_magma', 'mob_boss_screecher'];
report('S2 8 张 BOSS 贴图文件均已入包 images/',
  imgs.every(n => fs.existsSync(path.join(WWW, 'images', n + '.jpg'))));

// S3 服务端 PVE_MONSTER_DEFS 8 个 BOSS 带 image 字段
report('S3 服务端 8 个 BOSS 定义 image: images/mob_boss_*.jpg',
  imgs.every(n => serverSrc.includes("image: 'images/" + n + ".jpg'")));

// S4 buildPveMonsterCharacter 透传 image
report('S4 buildPveMonsterCharacter image: d.image || null',
  serverSrc.includes('image: d.image || null'));

// S5 图鉴定义 + 图鉴渲染贴图
report('S5 pve.js 图鉴 8 BOSS image + 渲染 has-img 分支',
  imgs.every(n => pveSrc.includes("image: 'images/" + n + ".jpg'")) &&
  pveSrc.includes("pve-dex-icon' + (got && m.image ? ' has-img' : '')") &&
  pveSrc.includes("pve-dex-detail-icon' + (m.image ? ' has-img' : '')"));

// S6 图鉴贴图样式
report('S6 pve.css .has-img cover 样式',
  pveCss.includes('.pve-dex-icon.has-img') && pveCss.includes('background-size: cover'));

// U 系列运行时：吞噬可行动 + 伤害-40%
const seed = 20261103;
let a = 0;
function mulberry32(x) { return function () { x |= 0; x = x + 0x6D2B79F5 | 0; let t = Math.imul(x ^ x >>> 15, 1 | x); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
Math.random = mulberry32(seed);

const CharacterDefinitionsStub = {
  steve: { id: 'steve', name: '史蒂夫', image: null, hp: 45, maxHp: 45, attack: 3, chargedAttack: 5, attackRange: 3, moveRange: 2, armor: 2, skill: '门板', passive: '护甲', abilities: [], ultimate: null },
  alex: { id: 'alex', name: '艾利克斯', image: null, hp: 38, maxHp: 38, attack: 3, chargedAttack: 5, attackRange: 4, moveRange: 2, armor: 2, skill: '三叉戟', passive: '鹰眼', abilities: [], ultimate: null }
};
global.localStorage = { _m: {}, getItem(k) { return this._m[k] !== undefined ? this._m[k] : null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } };
global.window = global;
global.navigator = { userAgent: 'node' };
global.io = () => ({ on() {}, emit() {} });
global.characterImageCache = {};

const serverCode = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
try { new Function(serverCode)(); } catch (e) { console.log('EVAL-ERR', e.message); }
const T = global.PKZS_SKIN_DEFS ? global : null;
const LS = global.LocalGameServer || (global.window && global.window.LocalGameServer);

if (LS && LS._test) {
  const TT = LS._test;
  // U1 被吞单位造成伤害 -40%
  try {
    const r = TT.createTestGame ? TT.createTestGame() : null;
    if (r && r.state) {
      const st = r.state;
      const atk = st.players.find(p => p.alive && p.team === 0 && !p.isBoss) || st.players[0];
      const foe = st.players.find(p => p.alive && p.team !== atk.team);
      foe.hp = 100; foe.maxHp = 100; foe.armor = 0; foe.shield = 0;
      atk.attack = 10; atk.devouredBy = 'dragon_test';
      const before = foe.hp;
      if (TT.applyDamage) {
        TT.applyDamage(foe, 10, st, atk, {});
        const d = before - foe.hp;
        report('U1 被吞单位造成伤害-40%（10 → 6）', d === 6, { dmg: d });
        // U2 正常单位不受影响
        atk.devouredBy = null; foe.hp = 100;
        TT.applyDamage(foe, 10, st, atk, {});
        const d2 = 100 - foe.hp;
        report('U2 非被吞单位伤害不变（10）', d2 === 10, { dmg: d2 });
      } else {
        report('U1/U2 applyDamage 未导出，跳过运行时', false);
      }
      // U3 普攻/技能守卫已移除（源码级）
      report('U3 吞噬禁攻禁技守卫已移除',
        !serverSrc.includes("send(player.ws || getWs(room, player.id), 'error', { message: '被吞噬中，无法行动' });") &&
        !serverSrc.includes("send(ws, 'error', { message: '被吞噬中，无法行动' });") &&
        !/if \(aiPlayer\.devouredBy\) \{\s*\n\s*handleEndTurn/.test(serverSrc));
      // U4 移动守卫仍在
      report('U4 被吞移动守卫保留', serverSrc.includes("return rejectMove('devoured', '被吞噬中，无法行动');"));
      // U5 描述文案更新
      report('U5 吞噬描述含「造成的伤害降低40%」', serverSrc.includes('造成的伤害降低40%'));
    } else {
      report('U1-U5 运行时钩子不可用（createTestGame 缺失），仅源码级', serverSrc.includes('attacker && attacker.devouredBy && damage > 0'));
    }
  } catch (e) {
    report('U 系列运行时异常：' + e.message, false);
  }
} else {
  // 源码级兜底断言
  report('U1 被吞伤害-40% 钩子存在（源码级）', serverSrc.includes('attacker && attacker.devouredBy && damage > 0'));
  report('U3 吞噬禁攻禁技守卫已移除（源码级）',
    !serverSrc.includes("send(player.ws || getWs(room, player.id), 'error', { message: '被吞噬中，无法行动' });") &&
    !serverSrc.includes("send(ws, 'error', { message: '被吞噬中，无法行动' });"));
  report('U4 被吞移动守卫保留（源码级）', serverSrc.includes("return rejectMove('devoured', '被吞噬中，无法行动');"));
  report('U5 吞噬描述含「造成的伤害降低40%」（源码级）', serverSrc.includes('造成的伤害降低40%'));
}

console.log('----');
console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail > 0 ? 1 : 0);
