/**
 * v33.48 资源轻量化专项：
 *  1. 视频/BGM 体积显著下降且完整性保留（时长/帧数/音轨用 ffprobe 另验，这里查体积）
 *  2. 原文件已备份，可还原
 *  3. 版本 bump：SW 1.3.247、PC 34.33.0
 *  4. 压缩脚本参数稳健（不用 force_original_aspect_ratio）
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' :: ' + JSON.stringify(detail) : '')); }
}
const sz = p => fs.existsSync(p) ? fs.statSync(p).size : -1;
const MB = 1024 * 1024;

const VID = path.join(ROOT, 'mobile-app/www/videos');
const MUS = path.join(ROOT, 'mobile-app/www/music');
const BAK = path.join(ROOT, 'tools/_assets_original_v3348');

// 1. 视频体积
const videos = ['gacha_normal10.mp4','gacha_source.mp4','blood_assault_ult.mp4','heart_flow_ult.mp4'];
let videoTotal = 0;
fs.readdirSync(VID).filter(f => f.endsWith('.mp4')).forEach(f => { videoTotal += sz(path.join(VID, f)); });
// v33.97 两个完整原始大招视频（烈炎3.35MB/紫电3.11MB）；v34.06 新增水墨破阵4段（商店背景/烈炎/紫电/变身，合计约6.7MB），目录约18.5MB，上限放宽到 < 20MB
report('L1 视频目录 < 20MB（v34.06 含水墨破阵4段视频）', videoTotal < 20 * MB, { videoTotal: (videoTotal/MB).toFixed(2) });
report('L2 gacha_normal10 压缩到 < 3MB（原9.2MB）', sz(path.join(VID,'gacha_normal10.mp4')) < 3*MB);

// 2. BGM 体积
let musicTotal = 0;
fs.readdirSync(MUS).filter(f => f.endsWith('.mp3')).forEach(f => { musicTotal += sz(path.join(MUS, f)); });
report('L3 音乐目录 < 16MB（v33.63 新增豆包BGM后）', musicTotal < 16 * MB, { musicTotal: (musicTotal/MB).toFixed(2) });

// 3. 备份
report('L4 原资源已备份可还原',
  sz(path.join(BAK,'videos/gacha_normal10.mp4')) > 8*MB &&
  sz(path.join(BAK,'music/bgm_boss.mp3')) > 3*MB);

// 4. 版本
const sw = fs.readFileSync(path.join(ROOT,'mobile-app/www/sw.js'),'utf8');
const pkg = fs.readFileSync(path.join(ROOT,'desktop-app/package.json'),'utf8');
report('L5 版本 bump SW1.3.247 / PC34.33.0',
  sw.includes('mc-card-battle-v1.3.247') && pkg.includes('"version": "34.33.0"'));

// 5. 压缩脚本稳健
const comp = fs.readFileSync(path.join(ROOT,'tools/compress_assets_v3348.py'),'utf8');
report('L6 压缩脚本用稳健 scale 参数',
  comp.includes("'-vf', 'scale=1280:-2'") && comp.includes("'-c:a', 'copy'"));

console.log('\nRESULT ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
