// Renders the favicon set and the social preview image. Run: node scripts/generate-brand-assets.mjs
// (set CHROMIUM_PATH if Playwright's bundled Chromium is not installed).
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pub = (f) => fileURLToPath(new URL(`../public/${f}`, import.meta.url));
const icon = readFileSync(pub('icon.svg'), 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage();

const render = async (html, out, w, h, scale = 1) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  const p = await ctx.newPage();
  await p.setContent(html);
  const buf = await p.screenshot({ omitBackground: true });
  await ctx.close();
  if (out) writeFileSync(pub(out), buf);
  return buf;
};

const iconHtml = (s) => `<style>html,body{margin:0;background:transparent}svg{display:block;width:${s}px;height:${s}px}</style>${icon}`;
const png16 = await render(iconHtml(16), 'favicon-16.png', 16, 16);
const png32 = await render(iconHtml(32), 'favicon-32.png', 32, 32);
const png48 = await render(iconHtml(48), null, 48, 48);

// favicon.ico with embedded PNG images (16, 32, 48).
const images = [[16, png16], [32, png32], [48, png48]];
const header = Buffer.alloc(6);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(images.length, 4);
let offset = 6 + 16 * images.length;
const entries = images.map(([size, buf]) => {
  const e = Buffer.alloc(16);
  e[0] = size; e[1] = size; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
  e.writeUInt32LE(buf.length, 8); e.writeUInt32LE(offset, 12);
  offset += buf.length;
  return e;
});
writeFileSync(pub('favicon.ico'), Buffer.concat([header, ...entries, ...images.map(([, b]) => b)]));

const social = `<style>
  html,body{margin:0}
  .c{width:1280px;height:640px;box-sizing:border-box;padding:72px 88px;display:flex;align-items:center;gap:72px;
     background:linear-gradient(135deg,#0b6e5c 0%,#005445 100%);color:#fff;font-family:'Work Sans','Segoe UI',system-ui,sans-serif;position:relative;overflow:hidden}
  .c::before{content:"";position:absolute;right:-160px;top:-160px;width:560px;height:560px;border-radius:50%;background:rgba(255,255,255,.07)}
  .c::after{content:"";position:absolute;right:120px;bottom:-220px;width:420px;height:420px;border-radius:50%;background:rgba(255,255,255,.05)}
  .logo{width:240px;height:240px;flex:none;filter:drop-shadow(0 18px 30px rgba(0,0,0,.25))}
  .logo svg{width:100%;height:100%}
  h1{font-size:112px;line-height:1;margin:0 0 20px;letter-spacing:-2px}
  p{font-size:38px;line-height:1.3;margin:0;opacity:.92;max-width:700px}
  .tag{margin-top:34px;font-size:26px;opacity:.75;letter-spacing:.5px}
</style>
<div class="c"><div class="logo">${icon}</div><div><h1>TapQuiz</h1>
<p>Live quizzes for a shared screen and everyone's phone.</p>
<div class="tag">No accounts · No installs · No servers</div></div></div>`;
await render(social, '../docs/assets/social-preview.png', 1280, 640);
await browser.close();
