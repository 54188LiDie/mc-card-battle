/* v33.55+ 游戏内更新下载加速专项测试：国内镜像 + 自动回退 + 慢源看门狗 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' | ' + JSON.stringify(detail) : '')); }
}

const gj = fs.readFileSync(path.join(ROOT, 'mobile-app/www/js/game.js'), 'utf8');
// 只截取自动更新 IIFE 段，避免误匹配其他模块
const seg = gj.slice(gj.indexOf('v33.51 游戏内自动更新'));

report('M1 镜像列表含 ghfast.top / gh-proxy.com 且保留 null 直连兜底',
  /var DL_MIRRORS = \['https:\/\/gh-proxy\.com\/', 'https:\/\/ghfast\.top\/', null\]/.test(seg));

report('M2 镜像拼接用完整原始 URL 作为路径（403 格式已修正）',
  /list\.push\(DL_MIRRORS\[i\] \? DL_MIRRORS\[i\] \+ original : original\)/.test(seg) &&
  seg.includes('完整原始 URL') && !/DL_MIRRORS\[i\] \+ rest/.test(seg));

report('M3 检测到新版本时构建 URL 候选列表并重置索引',
  /state\.urls = state\.asset \? buildDownloadUrls\(state\.asset\.browser_download_url\) : \[\]/.test(seg) &&
  /state\.urlIndex = 0;/.test(seg));

report('M4 startUpdateDownload 从候选列表按序取 URL，失败自动回退',
  /var url = state\.urls\[state\.urlIndex\] \|\| state\.asset\.browser_download_url/.test(seg) &&
  /function tryNextSource\(reason\)/.test(seg) &&
  /state\.urlIndex\+\+/.test(seg) &&
  /startDownloadAttempt\(\)/.test(seg));

report('M5 慢源看门狗：10 秒无进度推进自动切源',
  /Date\.now\(\) - dlWatch\.lastTick > 10000/.test(seg) &&
  /setInterval\(function \(\)/.test(seg) &&
  /function startWatchdog\(\) \{\s*stopWatchdog\(\);\s*dlWatch\.lastPct = -1/.test(seg));

report('M6 APK 与 PC 两端进度回调都刷新看门狗时间戳',
  /window\.__apkDownloadProgress = function \(pct\) \{ setProgress\(pct\); onDlProgress\(pct\); \}/.test(seg) &&
  /window\.__pcDownloadProgress = function \(pct\) \{ setProgress\(pct\); onDlProgress\(pct\); \}/.test(seg));

report('M7 PC 下载完成/APK 下载结束都会停止看门狗',
  /\.then\(function \(r\) \{\s*stopWatchdog\(\);/.test(seg) &&
  /window\.__apkDownloadDone = function \(ok, message\) \{\s*stopWatchdog\(\);/.test(seg));

report('M8 所有源用尽后给出失败提示（不留死循环）',
  /state\.urlIndex < state\.urls\.length - 1/.test(seg) &&
  /下载失败：/.test(seg));

console.log('下载加速专项: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
