// v32.97 PC asar 验证：5 把新 6★武器（裁决/远古法典/守城重弓/绿宝石法球/复苏之杖）
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ASAR = 'C:\\Users\\admin\\WorkBuddy\\2026-06-25-10-42-17\\desktop-app\\dist\\win-unpacked\\resources\\app.asar';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asar3297-'));
execSync(`npx --yes @electron/asar extract "${ASAR}" "${tmp}"`, { stdio: 'pipe' });

const results = [];
function check(name, cond) { results.push(!!cond); console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name); }
const read = n => fs.readFileSync(path.join(tmp, n), 'utf8');

const gm = read('www/js/game.js');
const ls = read('www/js/local-server.js');
const pv = read('www/js/pve.js');
const idx = read('www/index.html');
const sw = read('www/sw.js');
const pkg = JSON.parse(read('package.json'));

// --- 版本 ---
check('版本 package.json 32.98.0', pkg.version === '32.98.0');
check('版本 SW v1.3.110', sw.includes('mc-card-battle-v1.3.110'));
check('版本 local-server?v=97 / pve.js?v=23',
  idx.includes('js/local-server.js?v=98') && idx.includes('js/pve.js?v=24'));

// --- 5 把新武器定义 ---
const defs = ['w6_judgment','w6_ancient_codex','w6_fortress_bow','w6_emerald_orb','w6_revival_staff'];
const pids = ['judgment','ancient_codex','fortress_bow','emerald_orb','revival_staff'];
check('DEF-A 5 把新武器定义存在', defs.every(d => pv.includes(`${d}: { id: '${d}'`)));
check('DEF-B 5 个 passive.id 正确', pids.every(p => pv.includes(`passive: { id: '${p}'`)));
check('DEF-C 5 把已入 WEAPON_POOL[6]', defs.every(d => pv.includes(`'${d}'`)));
check('DEF-D 祈愿说明含 v32.97 新武器', pv.includes('v32.97 新增 6★神兵'));

// --- 各武器词条服务端实现 ---
check('JUDGMENT 技能吸血30% + 回血抑制debuff',
  ls.includes('tpl.skillLifesteal = 0.30') && ls.includes('tpl.skillDamageMult *= 1.20') &&
  ls.includes("type: 'v297_heal_reduce', duration: 2, pct: 0.30") && ls.includes('【裁决·技能吸血】'));
check('CODEX 技能伤害50% + 每10点叠4%上限10层',
  ls.includes('tpl.skillDamageMult *= 1.50') && ls.includes('sdm *= 1 + Math.min(10, attacker.codexStacks) * 0.04') &&
  ls.includes('while (player.codexDamagePool >= 10 && (player.codexStacks || 0) < 10)'));
check('BOW +15攻 + 攻距+2 + 无视75%护甲',
  pv.includes('stats: { atk: 15 }') &&
  ls.includes("if (tpl.wpnPassive === 'fortress_bow') tpl.attackRange = (tpl.attackRange || 1) + 2;") &&
  ls.includes('atkOpts.armorPiercePct = 0.75') && ls.includes('opts.armorPiercePct) effArmor'));
check('ORB +50%生命 + 治疗护盾效率+40%',
  pv.includes('stats: { hpPct: 0.50 }') && ls.includes('if (wpnStats.hpPct)') &&
  ls.includes('amt = Math.round(amt * 1.4)') && ls.includes('return Math.round(rawShield * 1.4);'));
check('REVIVAL +3攻 + 治疗额外10%上限',
  pv.includes('stats: { atk: 3 }') && ls.includes('Math.round((target.maxHp || 0) * 0.10)') &&
  ls.includes("wpnPassive !== 'revival_staff'"));
check('RUNTIME 新字段初始化 + 快照下发',
  ls.includes('skillLifesteal: charData.skillLifesteal || 0') &&
  ls.includes('codexStacks: gp.codexStacks || 0'));

// --- 防回退（v32.96 关键功能仍在） ---
check('REG-A v32.96 站位/卸下/地图仍在',
  ls.includes('const normalizeSpawnPos') && pv.includes('equipWeapon(cid, null);') && pv.includes('mapId: st.map'));
check('REG-B v32.96 特效清理/阎魔刀连招仍在',
  gm.includes('function parkLater(el, ms)') && ls.includes('YAMATO_SPECIAL_IDS.includes(skillId)'));

const passed = results.filter(Boolean).length;
console.log('----');
console.log(`PC v32.97 TOTAL ${results.length} | PASS ${passed} | FAIL ${results.length - passed}`);
process.exit(passed === results.length ? 0 : 1);
