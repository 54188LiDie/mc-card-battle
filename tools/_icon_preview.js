const fs = require('fs');
const path = require('path');
const pw = require('playwright-core');
const { ART, LEGEND } = require('./_icon_art');
const CHROME = [process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const keys = Object.keys(ART);
const cell = (k, size) => `<div class="c ${k==='_default'?'def':''}"><svg viewBox="0 0 24 24" class="hfi" style="width:${size}px;height:${size}px"><g class="hfi-a">${ART[k]}</g><g class="hfi-b" transform="rotate(-4 12 12) translate(.5 -.45)">${ART[k]}</g></svg><i>${k}</i></div>`;
(async () => {
  const html = `<!doctype html><meta charset="utf-8"><style>
  body{margin:0;background:#12141c;color:#9aa;font:11px/1.2 Consolas,monospace;padding:10px}
  .grid{display:flex;flex-wrap:wrap;gap:6px}
  .c{width:84px;display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px 0;border:1px solid #22283a;border-radius:6px;background:#1a1e2c}
  .c.bad .hfi{color:#ff9a86}.c.good .hfi{color:#8fe7a6}
  .c i{font-style:normal;font-size:9px;color:#8a90aa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:80px}
  .hfi path,.hfi circle,.hfi rect,.hfi ellipse,.hfi polygon,.hfi line{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  .hfi .fill{fill:currentColor;stroke:none}
  .hfi .hfi-a{opacity:.95}.hfi .hfi-b{opacity:.4}
  h3{color:#ccd;margin:10px 0 4px;font:12px sans-serif}
  </style>
  <h3>48px 大图（按图鉴分类着色）</h3>
  <div class="grid">${LEGEND.map(([k,n,d,b]) => {
    const art = ART[k] || ART._default;
    return `<div class="c ${b?'bad':'good'}"><svg viewBox="0 0 24 24" class="hfi" style="width:48px;height:48px"><g class="hfi-a">${art}</g><g class="hfi-b" transform="rotate(-4 12 12) translate(.5 -.45)">${art}</g></svg><i>${n}</i></div>`;
  }).join('')}</div>
  <h3>16px 实际显示大小</h3>
  <div class="grid">${LEGEND.map(([k,n,d,b]) => {
    const art = ART[k] || ART._default;
    return `<div class="c ${b?'bad':'good'}" style="width:40px"><svg viewBox="0 0 24 24" class="hfi" style="width:16px;height:16px"><g class="hfi-a">${art}</g><g class="hfi-b" transform="rotate(-4 12 12) translate(.5 -.45)">${art}</g></svg><i>${k.slice(0,4)}</i></div>`;
  }).join('')}</div>
  <h3>全部 ART 键（${keys.length}）</h3><div style="color:#667">${keys.join(', ')}</div>`;
  fs.writeFileSync('outputs/_icon_preview.html', html);
  const browser = await pw.chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 900, height: 1000 } });
  await page.goto('file:///' + path.resolve('outputs/_icon_preview.html').replace(/\\/g, '/'));
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'outputs/_icon_preview.png', fullPage: true });
  await browser.close();
  console.log('keys', keys.length, 'legend', LEGEND.length);
})();
