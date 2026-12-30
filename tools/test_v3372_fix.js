/* v33.72 专项：格灵关敌方水中可攻 + PVE 蛇刃普攻约 350 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8').replace(/^\uFEFF/, '');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.72 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.252') &&
  html.includes('js/local-server.js?v=196') &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (100|101)/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle));

/* ================= 静态断言 ================= */
report('S1 格灵关敌方水中豁免逻辑存在',
  ls.includes('isGrinnWaterFoe') &&
  /player\.team === 1 &&\s*\(state\.fleetBattle \|\| state\.islandBattle\)/.test(ls) &&
  ls.includes('!hasWaterCharm && !isGrinnWaterFoe'));
report('S2 PVE 蛇刃 350 基准与形态缩放逻辑存在',
  ls.includes('pveSnakeAtk') &&
  ls.includes('const pveSnakeAtk = 350 + (star - 3) * 15;') &&
  /player\.pveSnakeAtk > 0[\s\S]{0,240}cfg\.attack \/ SNAKE_HIM_FORMS\.liberated\.attack/.test(ls));
report('S3 PVP 零回归：pveSnakeAtk 仅 PVE 下发',
  /pveSnakeAtk: \(isPve && charData\.id === 'snake_him'\).*: 0/.test(ls));

/* ================= 运行时（vm） ================= */
function loadServer() {
  const sandbox = {
    console: console,
    setTimeout: setTimeout, clearTimeout: clearTimeout,
    setInterval: setInterval, clearInterval: clearInterval,
    Date: Date, Math: Math, JSON: JSON, Set: Set, Map: Map,
    localStorage: { getItem: function () { return null; }, setItem: function () {} },
    TextEncoder: TextEncoder, TextDecoder: TextDecoder
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(ls, sandbox, { filename: 'local-server.js' });
  return sandbox;
}
let T = null;
try { T = loadServer().LocalGameServer._test; } catch (e) { T = null; }
report('F0 服务端测试钩子可加载', !!(T && T.buildPveAllyCharacter && T.snakeHimTransform && T.handleAttack));

if (T) {
  const a3 = T.buildPveAllyCharacter({ id: 'snake_him', star: 3 });
  const a6 = T.buildPveAllyCharacter({ id: 'snake_him', star: 6 });
  report('F1 PVE 蛇刃 3★ 攻击 = 350（一刀约350）',
    a3.attack === 350 && a3.pveSnakeAtk === 350 && a3.snakeForm === 'liberated',
    { attack: a3.attack, pveSnakeAtk: a3.pveSnakeAtk, form: a3.snakeForm });
  report('F2 PVE 蛇刃 6★ 攻击小幅上浮（350~400）',
    a6.attack > 350 && a6.attack < 400 && a6.pveSnakeAtk === a6.attack,
    { attack: a6.attack, pveSnakeAtk: a6.pveSnakeAtk });

  const state = { mode: 'pve', players: [], log: [], fleetBattle: null, islandBattle: { kind: 'throne' } };
  const p = { characterId: 'snake_him', character: JSON.parse(JSON.stringify(a3)), snakeForm: 'liberated',
    hp: 40, maxHp: 40, attack: a3.attack, baseAttack: a3.attack, pveSnakeAtk: a3.pveSnakeAtk, armor: 3 };
  state.players.push(p);
  T.snakeHimTransform(null, state, p, 'devoured', 'test');
  const devAtk = p.attack;
  T.snakeHimTransform(null, state, p, 'yohun', 'test');
  const yoAtk = p.attack;
  report('F3 形态切换后强化按形态比例保持（噬魂≈233 / 曜魂≈204）',
    devAtk >= 225 && devAtk <= 245 && yoAtk >= 195 && yoAtk <= 215,
    { devoured: devAtk, yohun: yoAtk });
  report('F4 PVP/其他角色不受强化影响',
    T.buildPveAllyCharacter({ id: 'steve', star: 3 }).attack !== 350 &&
    !T.buildPveAllyCharacter({ id: 'steve', star: 3 }).pveSnakeAtk);

  // 水域攻击：捕获 error 消息（send 走 ws.onmessage 异步回传）
  function attackErr(hasIsland, team, withFleet) {
    return new Promise(function (resolve) {
      const msgs = [];
      const ws = { readyState: 1, onmessage: function (ev) {
        try { msgs.push(JSON.parse(ev.data)); } catch (e) {}
      } };
      const board = Array.from({ length: 16 }, function () {
        return Array.from({ length: 16 }, function () { return { effect: { type: 'no_attack' } }; });
      });
      const st = { mode: 'pve', players: [], log: [], actionUsed: {}, board,
        fleetBattle: withFleet ? { kind: 'coast' } : null,
        islandBattle: hasIsland ? { kind: 'throne' } : null };
      const foe = { id: 'foe1', team: team, characterId: 'mob_x',
        character: { id: 'mob_x', name: '测试怪' }, position: { x: 1, y: 1 },
        ws: ws, effects: [], alive: true };
      st.players.push(foe);
      const room = { mode: 'pve', pve: {}, state: st, players: [{ id: 'foe1', ws: ws }] };
      T.handleAttack(room, foe, { targetId: 'nonexistent' });
      setTimeout(function () {
        const errs = msgs.filter(function (m) { return m.type === 'error'; })
          .map(function (m) { return m.data && m.data.message; });
        resolve(errs.join('|') || '(no-error)');
      }, 30);
    });
  }

  (async function () {
    const wGrinn = await attackErr(true, 1, false);
    const wFleet = await attackErr(false, 1, true);
    const wNormal = await attackErr(false, 1, false);
    const wMine = await attackErr(true, 0, false);
    report('W1 格灵岛关敌方(team1)水中可攻（通过水域检查）',
      wGrinn === '无效目标', { msg: wGrinn });
    report('W2 格灵舰队关敌方(team1)水中可攻',
      wFleet === '无效目标', { msg: wFleet });
    report('W3 普通 PVE 敌方水中仍被禁攻（零回归）',
      wNormal === '在水中无法攻击', { msg: wNormal });
    report('W4 格灵关我方(team0)水中仍禁攻（避水咒规则不变）',
      wMine === '在水中无法攻击', { msg: wMine });
    console.log('==== v33.72 专项: ' + pass + '/' + (pass + fail) + ' ====');
    process.exit(fail ? 1 : 0);
  })();
} else {
  console.log('==== v33.72 专项: ' + pass + '/' + (pass + fail) + ' ====');
  process.exit(fail ? 1 : 0);
}
