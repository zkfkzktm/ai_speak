// 그림책 장면 그리기. 그림을 바꿀 때만 실행
// 준비: npm i --no-save @lobehub/fluent-emoji-3d playwright, ImageMagick
// 실행: node scripts/draw.js <이모지 assets 폴더> [책 이름]
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { NAMES, SCENES } from './scenes.js';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const [assets, only] = process.argv.slice(2);
const W = 480;
const H = 360;
const BACK = {
  day: 'linear-gradient(#bfe6ff 0 55%, transparent 55%), radial-gradient(120% 60% at 30% 100%, #8fd46a, #a9e07f)',
  forest: 'linear-gradient(#d3efd0 0 50%, transparent 50%), radial-gradient(120% 60% at 60% 100%, #5fae58, #86c873)',
  room: 'linear-gradient(#ffe9c9 0 66%, #d9a56f 66% 67.5%, #edc08c 67.5%)',
  night: 'linear-gradient(#25306b 0 60%, transparent 60%), radial-gradient(120% 60% at 50% 100%, #3f6b52, #55836a)',
  snow: 'linear-gradient(#c9dcf2 0 58%, transparent 58%), radial-gradient(120% 60% at 50% 100%, #ffffff, #eaf2fb)',
  water: 'linear-gradient(#c8ecff 0 38%, #9ed47d 38% 46%, #6fc3ea 46%, #3f97d3)',
  sky: 'linear-gradient(#8fd0ff, #e6f6ff 70%, #ffffff 70%)',
  split: 'linear-gradient(90deg, #a9e0ff 0 50%, #25306b 50%)',
};
const FILTER = {
  gold: 'grayscale(1) brightness(1.15) sepia(1) saturate(5) hue-rotate(2deg)', silver: 'grayscale(1) brightness(1.35)', gray: 'grayscale(1) brightness(.72)',
};
const image = (name) => {
  if (!NAMES[name]) throw new Error(`없는 이름: ${name}`);
  return `data:image/webp;base64,${readFileSync(`${assets}/${NAMES[name]}.webp`, 'base64')}`;
};

function item(text) {
  const [name, x, y, size, ...effects] = text.split(' ');
  const at = `position:absolute;left:${x}%;`;
  if (name === 'disc') return `<div style="${at}bottom:${100 - y}%;width:${size}px;height:${size}px;margin-left:${-size / 2}px;background:radial-gradient(circle at 35% 30%,#ff6a5e,#c9241f);border-radius:50% 50% 46% 46%"></div>`;
  if (name === 'vine') {
    const leaves = Array.from({ length: 9 }, (_, i) => `<img src="${image('leaf')}" style="position:absolute;width:62px;top:${i * 42 - 20}px;left:${i % 2 ? -4 : -46}px;transform:${i % 2 ? '' : 'scaleX(-1)'}">`).join('');
    return `<div style="${at}bottom:${100 - y}%;width:16px;height:360px;background:linear-gradient(90deg,#5aa83a,#3b8126);border-radius:8px">${leaves}</div>`;
  }
  if (name === 'line' || name === 'dash') return `<div style="${at}top:0;width:8px;height:${name === 'line' ? 78 : 34}%;background:repeating-linear-gradient(20deg,#e3c07a 0 8px,#b98d45 8px 14px);border-radius:4px"></div>`;
  if (!Number(size)) return '';
  const turn = effects.find((e) => /^r-?\d+$/.test(e))?.slice(1) ?? 0;
  const filter = effects.map((e) => FILTER[e]).filter(Boolean).join(' ');
  const shadow = effects.includes('mirror') ? '' : 'drop-shadow(0 4px 3px rgba(0,0,0,.22))';
  const opacity = effects.includes('mirror') ? 0.4 : effects.includes('fade') ? 0.75 : 1;
  return `<img src="${image(name)}" style="${at}bottom:${100 - y}%;width:${size}px;margin-left:${-size / 2}px;opacity:${opacity};filter:${filter} ${shadow};transform:scaleX(${effects.includes('flip') ? -1 : 1}) scaleY(${effects.includes('mirror') ? -1 : 1}) rotate(${turn}deg)">`;
}

const out = mkdtempSync(`${tmpdir()}/scenes-`);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
for (const [key, scenes] of Object.entries(SCENES)) {
  if (only && key !== only) continue;
  for (const [i, scene] of scenes.entries()) {
    const [back, ...items] = scene.split('|');
    await page.setContent(`<body style="margin:0;overflow:hidden;background:${BACK[back]};height:${H}px;position:relative">${items.map(item).join('')}</body>`);
    await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
    const png = `${out}/${key}-${i + 1}.png`;
    await page.screenshot({ path: png });
    execFileSync('convert', [png, '-strip', '-quality', '72', new URL(`../public/books/${key}-${i + 1}.webp`, import.meta.url).pathname]);
  }
}
await browser.close();
console.log(out);
