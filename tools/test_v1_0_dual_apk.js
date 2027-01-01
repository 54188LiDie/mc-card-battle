// v1.0 双 APK / 强制更新 / 作者工具 / 账号登录模式 / 版本号专项测试
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
let pass = 0, fail = 0;
function report(name, ok) {
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name);
  ok ? pass++ : fail++;
}

const gradle = read('mobile-app/android/app/build.gradle');
const bridge = read('mobile-app/android/app/src/main/java/com/mccardbattle/app/UpdateBridge.java');
const html = read('mobile-app/www/index.html');
const game = read('mobile-app/www/js/game.js');
const points = read('mobile-app/www/js/points.js');
const account = read('mobile-app/www/js/account.js');
const manifest = JSON.parse(read('hotupdate/manifest.json'));
const playerPts = read('mobile-app/android/app/src/player/assets/public/js/points.js');
const authorPts = read('mobile-app/android/app/src/author/assets/public/js/points.js');
const playerHtml = read('mobile-app/android/app/src/player/assets/public/index.html');
const authorHtml = read('mobile-app/android/app/src/author/assets/public/index.html');

report('A1 Android 双 flavor + 1.0 版本',
  /flavorDimensions 'edition'/.test(gradle) &&
  /player \{[\s\S]*?applicationId 'com\.mccardbattle\.app'[\s\S]*?versionCode (10[0-9])[\s\S]*?versionName '1\.0(?:\.\d+)?'/.test(gradle) &&
  /author \{[\s\S]*?applicationId 'com\.mccardbattle\.author'[\s\S]*?versionCode (10[0-9])[\s\S]*?versionName '1\.0(?:\.\d+)?'/.test(gradle) &&
  /buildConfigField "String", "BUILD_MODE", "\\"player\\""/.test(gradle) &&
  /buildConfigField "String", "BUILD_MODE", "\\"author\\""/.test(gradle));

report('A2 UpdateBridge 构建模式与作者版禁用热更新覆盖',
  /public static final String BUILD_MODE = BuildConfig\.BUILD_MODE/.test(bridge) &&
  /public String getBuildMode\(\)/.test(bridge) &&
  /NATIVE_REV = 2/.test(bridge) &&
  /if \("author"\.equals\(BUILD_MODE\)\) return null/.test(bridge));

report('A3 版本号 1.0 全端落地',
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(html) &&
  read('mobile-app/www/sw.js').includes('mc-card-battle-v1.3.258') &&
  /^1\.0(?:\.\d+)?$/.test(JSON.parse(read('desktop-app/package.json')).version) &&
  /^1\.0(?:\.\d+)?$/.test(JSON.parse(read('cloud/package.json')).version) &&
  /^1\.0(?:\.\d+)?$/.test(manifest.version) && manifest.native === 2);

report('B1 玩家版强制更新：不可关闭、无每日节流、隐藏稍后',
  /var FORCE_UPDATE = BUILD_MODE === 'player'/.test(game) &&
  /if \(FORCE_UPDATE\) return;/.test(game) &&
  /if \(!manual && !FORCE_UPDATE\)/.test(game) &&
  /cancel\.style\.display = FORCE_UPDATE \? 'none' : ''/.test(game) &&
  /id="update-cancel-btn"/.test(html));

report('B2 作者版不启动强制更新',
  /function isAuthorEdition\(\) \{ return BUILD_MODE === 'author'; \}/.test(game) &&
  /if \(isAuthorEdition\(\) && !manual\) return;/.test(game) &&
  /var wantAuthor = isAuthorEdition\(\)/.test(game));

report('B3 两版统一账号登录模式',
  /var FORCE_ACCOUNT = BUILD_MODE === 'player' \|\| BUILD_MODE === 'author'/.test(account) &&
  /if \(FORCE_ACCOUNT && !currentId\(\)\) open\(true\)/.test(account) &&
  /if \(forceRequired && !current\(\)\) return;/.test(account));

report('C1 源码按构建模式控制作者工具',
  /var HAS_AUTHOR_TOOL = BUILD_MODE !== 'player'/.test(points) &&
  /if \(!HAS_AUTHOR_TOOL\) return '<div class="pts-empty">作者工具仅在作者工具安装包提供。<\/div>'/.test(points));

report('C2 玩家版 APK 资产物理移除作者兑换码生成工具',
  playerHtml.includes('content="player"') &&
  !playerPts.includes('生成兑换码') &&
  !playerPts.includes('onclick="PointsUI.doGenerateAuthorCode()"') &&
  !playerPts.includes('作者专用工具') &&
  /function authorCode\(\) \{ return \{ ok: false/.test(playerPts));

report('C3 作者版 APK 资产保留完整作者兑换码工具',
  authorHtml.includes('content="author"') &&
  authorPts.includes('生成兑换码') &&
  authorPts.includes('onclick="PointsUI.doGenerateAuthorCode()"') &&
  authorPts === points);

report('D1 五端关键文件一致',
  ['mobile-app/android/app/src/main/assets/public', 'desktop-app/www', 'cloud/www', 'public']
    .every(d => ['index.html', 'sw.js', 'js/game.js', 'js/points.js', 'js/account.js',
      'js/local-server.js', 'js/audio.js', 'css/board.css', 'images/necro_knight.webp', 'images/him_anim.webp']
      .every(f => fs.existsSync(path.join(ROOT, d, f)) &&
        fs.readFileSync(path.join(ROOT, d, f)).equals(fs.readFileSync(path.join(ROOT, 'mobile-app/www', f))))));

console.log('\n==== v1.0 双 APK / 强制更新 / 作者工具专项：' + pass + '/' + (pass + fail) + ' ====');
process.exit(fail ? 1 : 0);
