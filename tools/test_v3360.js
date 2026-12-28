/* v33.67 专项：角色语音多音色+概率触发+场景语音 / 豆包局内BGM / PVE抽卡优先未拥有 */
const fs = require('fs');
const path = require('path');
const WWW = path.join(__dirname, '..', 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name, detail === undefined ? '' : detail); }
}

const au = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pve = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const block = (au.match(/const VOICE_LIB = \{([\s\S]*?)\n  \};/) || [])[1] || '';
const KEEP = ['drowned_king_idle.mp3','lidie2_s1.mp3','lidie2_s2.mp3','lidie4_ult.mp3','lidie4_s1.mp3'];

// ---- 语音：技能多句随机（数组结构） ----
const AI_IDS = ['steve','golem_golden','alex','evoker','piglin_priest','blood_abyss','a_camp','wither',
  'entity303','twilight_lich','illusionist','sha','baizhou','ice_mage','druid','wanderer','creeper',
  'zui_ye','ender_dragon','mr_colder','villager_king','puffer_joe','mustard','wither_storm_boss','execution_dragon','drowned_king'];

report('V1 VOICE_LIB 技能槽改为数组（多句随机）', (function () {
  return AI_IDS.every(id => {
    const m = block.match(new RegExp('\\b' + id + ':\\s*\\{([^}]*)\\}'));
    if (!m) return false;
    const s1 = m[1].match(/s1:\s*\[[^\]]+\]/);
    const ult = m[1].match(/ult:\s*\[[^\]]+\]/);
    return !!s1 && !!ult;
  });
})());

report('V2 playVoice 支持数组随机+避免连续重复',
  /Array\.isArray\(entry\)/.test(au) &&
  /_lastVoicePath/.test(au) &&
  /pick === last/.test(au) &&
  /entry\.indexOf\(pick\) \+ 1/.test(au));

report('V3 场景语音 card/attack/move 条目齐全', (function () {
  return AI_IDS.every(id => {
    const m = block.match(new RegExp('\\b' + id + ':\\s*\\{([^}]*)\\}'));
    return m && ['card','attack','move'].every(k => m[1].includes(k + ": 'voice/" + id + '_' + k + ".mp3'"));
  });
})());

report('V4 三个事件已挂场景语音',
  /playSceneVoice\(d\.playerId, 'move'\)/.test(gj) &&
  /playSceneVoice\(d\.attackerId, 'attack'\)/.test(gj) &&
  /playSceneVoice\(d\.playerId, 'card'\)/.test(gj));

report('V5 概率触发（v33.67 降到技能20%/场景8%，少量出现）',
  /VOICE_CHANCE\s*=\s*\{\s*skill:\s*0\.20,\s*scene:\s*0\.08\s*\}/.test(gj) &&
  /Math\.random\(\) >= VOICE_CHANCE\.skill/.test(gj) &&
  /Math\.random\(\) >= VOICE_CHANCE\.scene/.test(gj));

report('V6 语音音量高于BGM，且播放时压低音效（v33.67 voice 1.45 / sfx duck 0.34 / bgm 0.38）',
  /opts\.volume === undefined \? 1\.45 : opts\.volume/.test(au) &&
  /let _bgmVol = 0\.38/.test(au) &&
  /const SFX_DUCK_LEVEL = 0\.34/.test(au) &&
  /duckSfxForVoice\(buf\.duration/.test(au));

report('V7 v33.67 同角色音色统一、角色间区分（固定主音色重建）', (function () {
  const up = fs.readFileSync(path.join(__dirname, 'rebuild_uniform_voice.py'), 'utf8');
  const mp = fs.readFileSync(path.join(__dirname, 'build_voice_multi.py'), 'utf8');
  return up.includes('voice_cfg') && up.includes("'--voice', voice") &&
    !/pool\[i % len\(pool\)\]/.test(up) && /zh-CN-/.test(mp);
})());

report('V8 VOICE_LIB 引用的语音文件全部存在', (function () {
  const paths = [...block.matchAll(/'voice\/([a-z_0-9]+\.mp3)'/g)].map(m => m[1]);
  const missing = paths.filter(f => !fs.existsSync(path.join(WWW, 'voice', f)) || fs.statSync(path.join(WWW, 'voice', f)).size < 1000);
  report('V8a 语音文件数 ' + paths.length + '（>=280）', paths.length >= 280 && missing.length === 0, missing.slice(0,10));
  return missing.length === 0;
})());

report('V9 视频原声 5 条保留', KEEP.every(f => fs.existsSync(path.join(WWW, 'voice', f)) && fs.statSync(path.join(WWW, 'voice', f)).size > 1000));

// ---- BGM ----
report('B1 豆包《破晓向前》加入BGM库与曲库', (function () {
  return au.includes("dawn_forward: 'music/bgm_dawn_forward.mp3'") &&
    gj.includes("['dawn_forward', '破晓向前']") &&
    fs.existsSync(path.join(WWW, 'music', 'bgm_dawn_forward.mp3')) &&
    fs.statSync(path.join(WWW, 'music', 'bgm_dawn_forward.mp3')).size > 100000;
})());

// ---- PVE 抽卡优先未拥有 ----
report('P1 pickPreferUnowned 辅助函数存在',
  pve.includes('function pickPreferUnowned(arr, isOwned)') &&
  /fresh\.length \? fresh : arr/.test(pve));

report('P2 角色/武器/护甲三处均改为优先未拥有',
  pve.includes('grantChar(pickCharDef(star), star)') &&
  pve.includes('pickPreferUnowned(wpool, function (id)') &&
  pve.includes('pickPreferUnowned(gpool, gearOwned)') &&
  (pve.match(/grantChar\(pickCharDef\(star\), star\)/g) || []).length === 2);

report('P3 pickCharDef 基于 roster 判断已拥有',
  /function pickCharDef\(star\)/.test(pve) && /return !!s\.roster\[d\.id\]/.test(pve));

report('P4 版本 bump 到 v33.72',
  idx.includes('js/audio.js?v=31') && idx.includes('js/game.js?v=221') &&
  idx.includes('js/pve.js?v=60') && /v34\.(0[0-9]|1[0-9])/.test(idx) &&
  sw.includes('mc-card-battle-v1.3.246') &&
  fs.readFileSync(path.join(__dirname, '..', 'desktop-app', 'package.json'), 'utf8').includes('"version": "34.32.0"'));

console.log('\n结果: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
