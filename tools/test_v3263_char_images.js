// v32.63 抽卡/对话角色贴图 专项测试
// 用法: node tools/test_v3263_char_images.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail || null)); }
}

const indexHtml = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swJs = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const pveCss = fs.readFileSync(path.join(WWW, 'css', 'pve.css'), 'utf8');

report('S1 版本（pve.js?v=10 / pve.css?v=10 / sw 1.3.247）',
  indexHtml.includes('js/pve.js?v=60') && indexHtml.includes('css/pve.css?v=43') &&
  swJs.includes("CACHE_NAME = 'mc-card-battle-v1.3.247'"),
  {});

report('S2 贴图解析助手（charImgOf / nameImgOf + 缓存）',
  pveSrc.includes('function charImgOf(defId)') && pveSrc.includes('function nameImgOf(who)') &&
  pveSrc.includes('_nameImgCache'),
  {});

report('S3 抽卡结果卡片：角色用 pve-pull-img，武器/怪物回退 emoji',
  pveSrc.includes("x.kind === 'char' ? charImgOf(x.defId) : null") &&
  pveSrc.includes('class="pve-pull-img"'),
  {});

report('S4 CG 卡牌：hero 角色用 pve-cine-img',
  pveSrc.includes("hero.kind === 'char' ? charImgOf(hero.defId) : null") &&
  pveSrc.includes('class="pve-cine-img"'),
  {});

report('S5 对话立绘：说话人按名字匹配贴图 gos-dlg-pimg',
  pveSrc.includes("var dimg = nameImgOf(ln.who);") &&
  pveSrc.includes('gos-dlg-pimg') && pveSrc.includes("portrait.classList.add('has-img')"),
  {});

report('S6 CSS：三处贴图样式齐全',
  pveCss.includes('.pve-pull-icon .pve-pull-img') && pveCss.includes('.pve-cine-card-icon .pve-cine-img') &&
  pveCss.includes('.gos-dlg-portrait .gos-dlg-pimg'),
  {});

report('S7 PVE 命名空间导出 charImgOf/nameImgOf',
  pveSrc.includes('charImgOf: charImgOf, nameImgOf: nameImgOf,'),
  {});

// ---------- 运行时 ----------
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global;
global.document = {
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, appendChild() {}, remove() {}, querySelector: () => null, setAttribute() {} }),
  addEventListener() {},
  body: { classList: { add() {}, remove() {}, contains: () => false }, appendChild() {} }
};

const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
eval(lsSrc);   // 先 eval local-server：CHARACTER_DEFINITIONS 由它派生到 window
eval(pveSrc);
const P = window.PVE;

report('U1 charImgOf：末影龙 → images/ender_dragon.jpg',
  P.charImgOf('ender_dragon') === 'images/ender_dragon.jpg',
  { got: P.charImgOf('ender_dragon') });

report('U2 charImgOf：steve → images/steve.png（png 也要支持）',
  P.charImgOf('steve') === 'images/steve.png',
  { got: P.charImgOf('steve') });

report('U3 charImgOf：不存在的 id → null',
  P.charImgOf('not_a_char') === null,
  { got: P.charImgOf('not_a_char') });

report('U4 nameImgOf：对话说话人「史蒂夫」→ images/steve.png',
  P.nameImgOf('史蒂夫') === 'images/steve.png',
  { got: P.nameImgOf('史蒂夫') });

report('U5 nameImgOf：怪物/未知说话人「岩心·伊格尼斯」→ null（回退 emoji）',
  P.nameImgOf('岩心·伊格尼斯') === null,
  { got: P.nameImgOf('岩心·伊格尼斯') });

report('U6 贴图文件真实存在（抽查 5 个角色）',
  ['ender_dragon', 'steve', 'zui_ye', 'creeper', 'a_camp'].every(id => {
    const img = P.charImgOf(id);
    return img && fs.existsSync(path.join(WWW, img));
  }),
  {});

console.log('\n========== v32.63 角色贴图 专项: ' + pass + ' PASS / ' + fail + ' FAIL ==========');
process.exit(fail > 0 ? 1 : 0);
