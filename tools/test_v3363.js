/* v33.63 专项：蝶二/蝶四视频原声扩充 / 剑图标与剑雨大招 / BGM 轮播 */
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
const ls = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8').replace(/^\uFEFF/, '');
const css = fs.readFileSync(path.join(WWW, 'css', 'battle-v3.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));
const cloudPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'cloud', 'package.json'), 'utf8'));
const gradle = fs.readFileSync(path.join(ROOT, 'mobile-app', 'android', 'app', 'build.gradle'), 'utf8');

/* ================= 版本 ================= */
report('VER v33.66 bump 全端一致',
  sw.includes('mc-card-battle-v1.3.260') &&
  html.includes('js/audio.js?v=33') && html.includes('js/local-server.js?v=201') &&
  html.includes('js/game.js?v=231') && html.includes('css/battle-v3.css?v=52') &&
  /^1\.0(?:\.\d+)?$/.test(pkg.version) && /^1\.0(?:\.\d+)?$/.test(cloudPkg.version) &&
  /versionCode (343[0-9]|344[0-9]|3[5-9][0-9]{2}|[1-9][0-9]{2,})\b|versionCode (10[0-9])/.test(gradle) && /versionName "(34\.3[0-9]|1\.0(?:\.\d+)?)"/.test(gradle) &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html));

/* ================= 视频原声语音 ================= */
const voiceDir = path.join(WWW, 'voice');
const newVoices = [
  'lidie2_s1b', 'lidie2_s2b', 'lidie2_s3', 'lidie2_ult',
  'lidie4_s1b', 'lidie4_s2', 'lidie4_s3', 'lidie4_kill'
];
report('V1 8 条视频原声文件已入库',
  newVoices.every(function (n) { return fs.existsSync(path.join(voiceDir, n + '.mp3')); }));
report('V2 蝶二语音槽：s1/s2 多句 + s3 + 大招斩杀',
  /lidie2:\s*\{\s*s1:\s*\['voice\/lidie2_s1\.mp3',\s*'voice\/lidie2_s1b\.mp3'\]/.test(au) &&
  /s2:\s*\['voice\/lidie2_s2\.mp3',\s*'voice\/lidie2_s2b\.mp3'\]/.test(au) &&
  /s3:\s*'voice\/lidie2_s3\.mp3'/.test(au) &&
  /ult:\s*'voice\/lidie2_ult\.mp3'/.test(au));
report('V3 蝶四语音槽：s1 多句 + s2/s3 + 击杀语音',
  /lidie4:\s*\{\s*s1:\s*\['voice\/lidie4_s1\.mp3',\s*'voice\/lidie4_s1b\.mp3'\]/.test(au) &&
  /s2:\s*'voice\/lidie4_s2\.mp3'/.test(au) &&
  /s3:\s*'voice\/lidie4_s3\.mp3'/.test(au) &&
  /kill:\s*'voice\/lidie4_kill\.mp3'/.test(au));
report('V4 本人击杀时触发击杀语音（未登记角色不回退）',
  /AudioSystem\.playVoice\(_kvP\.characterId, 'kill', \{ volume: 0\.9 \}\)/.test(gj) &&
  /if \(d\.killerId && State\.game && State\.game\.players\)/.test(gj) &&
  /if \(key === 'kill' && !lib\.kill\) return false;/.test(au));

/* ================= BGM 轮播 ================= */
report('B1 定义 5 首新曲轮播池',
  /const BGM_NEW_TRACKS = \['the_end', 'shenjiao', 'fen', 'blood_cross', 'dawn_forward'\]/.test(au) &&
  /const BGM_BASE_TRACKS = \{[^}]*menu: 1[^}]*battle: 1[^}]*\}/.test(au));
report('B2 场景曲生成歌单且单曲不循环',
  /BGM_BASE_TRACKS\[name\] \? \[name\]\.concat\(BGM_NEW_TRACKS\) : null/.test(au) &&
  /src\.buffer = buf; src\.loop = !playlist;/.test(au));
report('B3 播完自动切下一首并可跨屏续播',
  /src\.onended = function\(\)/.test(au) &&
  /_bgmPlaylistIndex = \(_bgmPlaylistIndex \+ 1\) % playlist\.length/.test(au) &&
  /playlist\.indexOf\(_bgmName\) >= 0/.test(au));

/* ================= 剑图标与剑雨大招 ================= */
report('S1 角色/技能图标改为剑',
  /'snake_him': \{ id: 'snake_him', name: '蛇刃Him', rarity: 'legendary', icon: '🗡️'/.test(ls) &&
  /id: 'sh_extend', name: '伸展'[\s\S]{0,160}icon: '🗡️'/.test(ls) &&
  /chips\.push\(\{ icon: '🗡️', text: shFormNames\[p\.snakeForm\]/.test(gj));
report('S2 角色主题符号改为剑',
  /snake_him:\s*\{[^}]*family:'sword',\s*sigil:'sword'/.test(gj));
report('S3 大招剑雨特效：8列密集落剑（v33.66 剑刃放大为20×56）',
  /shEl\('sh-sword-rain', sx, sy, 20, 56/.test(gj) &&
  /for \(var scol = 0; scol < 8; scol\+\+\)/.test(gj) &&
  /for \(var srow = 0; srow < 5; srow\+\+\)/.test(gj));
report('S4 剑雨 CSS 仅按 --fxm 缩放',
  /\.sh-sword-rain::before[\s\S]{0,400}clip-path: polygon/.test(css) &&
  /@keyframes shSwordFall[\s\S]{0,500}var\(--fxm\)/.test(css) &&
  !/@keyframes shSwordFall[\s\S]{0,500}var\(--fxz\)/.test(css) &&
  /\.sh-sword-rain, \.sh-hit-core \{ animation-duration: \.4s/.test(css));

console.log('\n结果: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
