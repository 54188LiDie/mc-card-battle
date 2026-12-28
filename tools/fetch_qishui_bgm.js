const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
let pw;
try { pw = require('playwright-core'); } catch (e) { pw = require(path.join(ROOT, 'node_modules', 'playwright-core')); }
const CHROME = process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe';
const LINKS = [
  ['The End', 'https://qishui.douyin.com/s/i485fQX1/'],
  ['神教', 'https://qishui.douyin.com/s/i485PN7B/'],
  ['焚', 'https://qishui.douyin.com/s/i4859snj/'],
  ['血色十字架', 'https://qishui.douyin.com/s/i485kPKe/']
];
const OUT = path.join(ROOT, 'mobile-app', 'www', 'music');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('https://www.toolpro.cc/tool/qishui-music', { waitUntil: 'domcontentloaded', timeout: 60000 });
  for (const [name, url] of LINKS) {
    const outName = { 'The End': 'the_end', '神教': 'shenjiao', '焚': 'fen', '血色十字架': 'blood_cross' }[name];
    const outFile = path.join(OUT, 'bgm_' + outName + '.bin');
    if (fs.existsSync(outFile) && fs.statSync(outFile).size > 100000) { console.log(name, 'skip-existing'); continue; }
    let done = false;
    for (let attempt = 1; attempt <= 6 && !done; attempt++) {
      try {
        const json = await page.evaluate(async (u) => {
          const r = await fetch('/tool/qishui-music', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'action=parse&url=' + encodeURIComponent(u) });
          return await r.json();
        }, url);
        console.log(name, 'parse attempt', attempt, json.code, json.msg, json.data && json.data.audio_url ? 'audio-ok' : 'no-audio', json.data && json.data.duration_str);
        if (!json.data || !json.data.audio_url) continue;
        const proxy = '/tool/qishui-music?action=download&type=audio&url=' + encodeURIComponent(json.data.audio_url);
        const b64 = await page.evaluate(async (u) => {
          const r = await fetch(u);
          if (!r.ok) throw new Error('download status ' + r.status);
          const buf = new Uint8Array(await r.arrayBuffer());
          let s = '';
          for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode.apply(null, buf.subarray(i, i + 32768));
          return btoa(s);
        }, proxy);
        fs.writeFileSync(outFile, Buffer.from(b64, 'base64'));
        console.log('saved', outFile, fs.statSync(outFile).size);
        done = true;
      } catch (e) { console.log(name, 'attempt', attempt, 'failed:', e.message); }
    }
    if (!done) console.log(name, 'FAILED after retries');
  }
  await browser.close();
})().catch(e => { console.error('ERR', e); process.exit(1); });
