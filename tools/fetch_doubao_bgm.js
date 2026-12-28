// 解析豆包音乐分享页 → 调 get_video 接口拿视频 URL → 下载视频 → 提取音频
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const WWW = path.join(__dirname, '..', 'mobile-app', 'www');
const SHARE = 'https://www.doubao.com/music-sharing?vid=v0d292g10006dc9bnola0nc4rb4bbge0&source_type=mobile&share_id=63796342445811202&task_id=0';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/admin/AppData/Local/Google/Chrome/Application/chrome.exe', args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1' });
  let apiResp = null, apiUrl = null;
  page.on('response', async res => {
    if (res.url().includes('/alice/media/bigmusic/get_video')) {
      apiUrl = res.request().url();
      try { apiResp = await res.json(); } catch (e) {}
    }
  });
  await page.goto(SHARE, { waitUntil: 'domcontentloaded', timeout: 40000 });
  await page.waitForTimeout(6000);
  await browser.close();

  if (!apiResp || !apiResp.data || !apiResp.data.url) {
    console.log('NO_VIDEO_URL', JSON.stringify(apiResp).slice(0, 800));
    process.exit(1);
  }
  console.log('nickname', apiResp.data.nickname);
  const vurl = apiResp.data.url;
  console.log('videoUrl len', vurl.length);
  const title = await (async () => { return '破晓向前'; })();
  console.log('title', title);

  // 下载视频
  const rawVideo = path.join(__dirname, '_doubao_raw.mp4');
  const python = require('child_process').execSync('python -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"').toString().trim();
  const fetchJs = `
const fs=require('fs');
(async()=>{
  const r = await fetch(${JSON.stringify(vurl)});
  if(!r.ok){ console.log('DL_STATUS',r.status); process.exit(1); }
  const buf = Buffer.from(await r.arrayBuffer());
  fs.writeFileSync(${JSON.stringify(rawVideo)}, buf);
  console.log('DL_OK', buf.length);
})();
`;
  fs.writeFileSync(path.join(__dirname, '_fetch_doubao_raw.js'), fetchJs);
  console.log(execFileSync('node', [path.join(__dirname, '_fetch_doubao_raw.js')], { encoding: 'utf8' }));

  // 提取音频 → 64k mono MP3
  const out = path.join(WWW, 'music', 'bgm_dawn_forward.mp3');
  execFileSync(python, ['-y', '-loglevel', 'error', '-i', rawVideo, '-vn', '-ac', '1', '-b:a', '64k', out], { stdio: 'inherit' });
  console.log('SAVED', out, fs.statSync(out).size);
  fs.unlinkSync(rawVideo);
  fs.unlinkSync(path.join(__dirname, '_fetch_doubao_raw.js'));
})();
