/* v33.67 专项：补全角色二技能/三技能语音 */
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
const block = (au.match(/const VOICE_LIB = \{([\s\S]*?)\n  \};/) || [])[1] || '';

// 26 个 AI 语音角色（排除蝶二/蝶四/溺尸王特殊、TV/香蕉猫/sans/chara 不做）
const AI_IDS = ['steve','golem_golden','alex','evoker','piglin_priest','blood_abyss','a_camp','wither',
  'entity303','twilight_lich','illusionist','sha','baizhou','ice_mage','druid','wanderer','creeper',
  'zui_ye','ender_dragon','mr_colder','villager_king','puffer_joe','mustard','wither_storm_boss','execution_dragon'];
// drowned_king 也补了 s2/s3（AI 合成），一并验证
const ALL_S2S3 = AI_IDS.concat(['drowned_king']);

report('V1 VOICE_LIB 26 角色均含 s2/s3 条目',
  ALL_S2S3.every(id => new RegExp('\\b' + id + ':\\s*\\{[^}]*s2:[^}]*s3:').test(block)));

report('V2 s2/s3 语音文件全部存在且非空', (function () {
  const paths = [...block.matchAll(/'voice\/([a-z_0-9]+\.mp3)'/g)].map(m => m[1]);
  const missing = paths.filter(f => !fs.existsSync(path.join(WWW, 'voice', f)) || fs.statSync(path.join(WWW, 'voice', f)).size < 1000);
  report('V2a 语音文件数 ' + paths.length + '（>=109）', paths.length >= 109 && missing.length === 0, missing);
  return missing.length === 0;
})());

report('V3 蝶二/蝶四 s2/s3/大招/击杀均为视频原声', (function () {
  var l2 = (block.match(/lidie2:\s*\{[\s\S]*?ult: 'voice\/lidie2_ult\.mp3'/) || [])[0] || '';
  var l4 = (block.match(/lidie4:\s*\{[\s\S]*?kill: 'voice\/lidie4_kill\.mp3'/) || [])[0] || '';
  return l2.includes('lidie2_s2.mp3') && l2.includes('lidie2_s3.mp3') && l2.includes('lidie2_ult.mp3') &&
    l4.includes('lidie4_ult.mp3') && l4.includes('lidie4_s2.mp3') && l4.includes('lidie4_s3.mp3') && l4.includes('lidie4_kill.mp3');
})());

report('V4 构建脚本含 52 条新台词（s2/s3）', (function () {
  const src = fs.readFileSync(path.join(__dirname, 'build_voice_assets.py'), 'utf8');
  const n = [...src.matchAll(/\('([a-z_0-9]+)', '(s2|s3)',/g)].filter(m => m[1] !== 'lidie2').length;
  return n === 52;
})());

report('V5 voiceKindForSkill 二三技能映射 s2/s3 逻辑仍在',
  /return \['s1', 's2', 's3'\]\[i\]/.test(gj) && /playCharacterVoice\(caster, skillId\)/.test(gj));

report('V6 版本 bump 到 v33.72', (function () {
  const idx = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
  const pc = fs.readFileSync(path.join(__dirname, '..', 'desktop-app', 'package.json'), 'utf8');
  return idx.includes('js/audio.js?v=31') && /v34\.(0[0-9]|1[0-9])/.test(idx) &&
    sw.includes('mc-card-battle-v1.3.246') && pc.includes('"version": "34.32.0"');
})());

console.log('\n结果: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
