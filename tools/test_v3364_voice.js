/* v33.64 专项：语音少量出现 + 同角色音色统一（角色间区分） */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const au = fs.readFileSync(path.join(WWW, 'js', 'audio.js'), 'utf8').replace(/^\uFEFF/, '');
const gj = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.66 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.255') &&
  html.includes('js/audio.js?v=33') && html.includes('js/game.js?v=227') &&
  html.includes('js/local-server.js?v=199') && html.includes('css/battle-v3.css?v=50') &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-2])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle) &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html));

/* ================= 语音频率：少量出现 ================= */
report('F1 技能/场景语音概率降到 20%/8%',
  /var VOICE_CHANCE = \{ skill: 0\.20, scene: 0\.08 \};/.test(gj) &&
  /if \(Math\.random\(\) >= VOICE_CHANCE\.skill\) return;/.test(gj) &&
  /if \(Math\.random\(\) >= VOICE_CHANCE\.scene\) return;/.test(gj));
report('F2 全局语音冷却 2.8s + 同句节流 4s',
  /const VOICE_GAP_MS = 2800;/.test(au) &&
  /let _lastAnyVoiceAt = 0;/.test(au) &&
  /now - \(_lastVoiceAt\[path\] \|\| 0\) < \(opts\.throttle \|\| 4000\)/.test(au) &&
  /now - _lastAnyVoiceAt < VOICE_GAP_MS/.test(au) &&
  /_lastAnyVoiceAt = now;/.test(au));
report('F3 溺尸王回合语音降到 10% 且不绕过冷却',
  /Math\.random\(\) < 0\.1 && AudioSystem\.playVoice/.test(gj) &&
  /AudioSystem\.playVoice\('drowned_king', 'idle', \{ volume: 0\.72 \}\)/.test(gj) &&
  !/drowned_king', 'idle', \{ volume: 0\.72, force: true \}/.test(gj));
report('F4 诊断接口暴露冷却参数',
  /voiceGap: VOICE_GAP_MS, voiceThrottle: 4000/.test(au));

/* ================= 音色：同角色统一，角色间不同 ================= */
const rb = fs.readFileSync(path.join(ROOT, 'tools', 'rebuild_uniform_voice.py'), 'utf8');
const bm = fs.readFileSync(path.join(ROOT, 'tools', 'build_voice_multi.py'), 'utf8');
report('T1 重建脚本按角色固定单一音色（无轮换池）',
  /voice, rate, pitch = voice_cfg\.get\(cid/.test(rb) &&
  /for kind, text in items:/.test(rb) &&
  /'--voice', voice,\s*\n\s*'--rate=' \+ rate, '--pitch=' \+ pitch/.test(rb) &&
  !/pool\[i % len\(pool\)\]/.test(rb));
report('T2 视频原声 13 条受 KEEP 保护', (() => {
  const m = rb.match(/KEEP = \{([\s\S]*?)\n\}/);
  if (!m) return false;
  const keep = [...m[1].matchAll(/'([^']+\.mp3)'/g)].map(x => x[1]);
  return keep.length === 13 && keep.includes('lidie4_kill.mp3') && keep.includes('lidie2_ult.mp3') &&
         keep.includes('drowned_king_idle.mp3');
})());
report('T3 各角色音色参数组合唯一', (() => {
  const m = bm.match(/\nV = \{([\s\S]*?)\n\}/);
  if (!m) return false;
  const rows = [...m[1].matchAll(/'([a-z0-9_]+)':\s*\('([^']+)','([^']+)','([^']+)'\)/g)]
    .map(x => x.slice(1).join('|'));
  const combos = rows.map(r => r.split('|').slice(1).join('|'));
  return rows.length >= 25 && new Set(combos).size === combos.length;
})());
report('T4 语音资源总数 299 且视频原声文件齐全', (() => {
  const dir = path.join(WWW, 'voice');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.mp3'));
  const originals = [
    'drowned_king_idle', 'lidie2_s1', 'lidie2_s1b', 'lidie2_s2', 'lidie2_s2b',
    'lidie2_s3', 'lidie2_ult', 'lidie4_s1', 'lidie4_s1b', 'lidie4_s2',
    'lidie4_s3', 'lidie4_ult', 'lidie4_kill'
  ];
  return files.length === 299 && originals.every(n => {
    const p = path.join(dir, n + '.mp3');
    return fs.existsSync(p) && fs.statSync(p).size > 1000;
  });
})());

console.log('\n结果: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
