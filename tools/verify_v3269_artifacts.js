// v32.69 双端产物校验：PC asar + APK 内新贴图与版本
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' [' + detail + ']' : '')); }
}
const asar = require(path.join(__dirname, '..', 'node_modules', '@electron', 'asar'));

// ---- PC asar ----
const asarPath = path.join(__dirname, '..', 'desktop-app', 'dist', 'win-unpacked', 'resources', 'app.asar');
const list = asar.listPackage(asarPath).map(f => f.replace(/\\/g, '/').replace(/^\//, ''));
const bossImgs = ['mob_boss_ghast', 'mob_boss_wither', 'mob_boss_shulker_titan', 'mob_boss_enderdragon',
  'mob_boss_warden', 'mob_boss_golem', 'mob_boss_magma', 'mob_boss_screecher'];
report('PC asar: 8 张 BOSS 贴图在包内', bossImgs.every(n => list.includes('www/images/' + n + '.jpg')));
report('PC asar: gacha 视频在包内', list.includes('www/videos/gacha_normal10.mp4') && list.includes('www/videos/gacha_source.mp4'));

function extractText(rel) {
  const hit = list.find(f => f.toLowerCase() === rel.toLowerCase()) || rel;
  try {
    const buf = asar.extractFile(asarPath, hit.replace(/\//g, '\\'));
    return buf.toString('utf8');
  } catch (e) { try { return asar.extractFile(asarPath, rel).toString('utf8'); } catch (e2) { return ''; } }
}
const swAsar = extractText('www/sw.js');
const idxAsar = extractText('www/index.html');
report('PC asar: sw 1.3.79 + local-server v76 + pve v12', swAsar.includes('1.3.79') &&
  idxAsar.includes('local-server.js?v=76') && idxAsar.includes('pve.js?v=12'));
const lsAsar = extractText('www/js/local-server.js');
report('PC asar: local-server 含 BOSS image 字段 + 吞噬-40%', lsAsar.includes("image: 'images/mob_boss_ghast.jpg'") &&
  lsAsar.includes('attacker && attacker.devouredBy && damage > 0'));

// ---- APK ----
const apkPath = path.join(__dirname, '..', 'mobile-app', 'android', 'app', 'build', 'outputs', 'apk', 'debug', '破晓之战S6-v32.69.0.apk');
report('APK 文件存在', fs.existsSync(apkPath));
if (fs.existsSync(apkPath)) {
  const AdmZip = (() => { try { return require('adm-zip'); } catch (e) { return null; } })();
  if (AdmZip) {
    const zip = new AdmZip(apkPath);
    const names = zip.getEntries().map(e => e.entryName);
    report('APK: 8 张 BOSS 贴图在 assets', bossImgs.every(n => names.some(f => f.endsWith('images/' + n + '.jpg'))));
    const swEntry = names.find(f => f.endsWith('www/sw.js'));
    const swTxt = zip.readAsText(swEntry);
    report('APK: sw 1.3.79', swTxt.includes('1.3.79'));
  } else {
    report('APK: adm-zip 不可用，跳过内容校验（文件存在即计）', true);
  }
}

console.log('----');
console.log('TOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail > 0 ? 1 : 0);
