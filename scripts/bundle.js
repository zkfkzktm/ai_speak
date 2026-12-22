// public 폴더 묶기. 배포와 테스트 전에 자동 실행
// 화면 파일은 dist/files.js, 그림과 음성은 Worker 크기 제한(3MB) 때문에 dist/media-번호로 분리
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript' };
const LIMIT = 1_800_000;
const files = {};
const media = [{}];
let size = 0;
for (const [dir, ext, type] of [['books', '.webp', 'image/webp'], ['audio', '.mp3', 'audio/mpeg']]) {
  for (const name of await readdir(new URL(`public/${dir}/`, root))) {
    if (!name.endsWith(ext)) throw new Error(`지원하지 않는 파일: ${dir}/${name}`);
    const data = await readFile(new URL(`public/${dir}/${name}`, root));
    if (size + data.length > LIMIT) { media.push({}); size = 0; }
    size += data.length;
    media.at(-1)[`/${dir}/${name}`] = { type, base64: data.toString('base64') };
    files[`/${dir}/${name}`] = { type, media: `MEDIA_${media.length}` };
  }
}
for (const { name } of (await readdir(new URL('public/', root), { withFileTypes: true })).filter((f) => f.isFile())) {
  const type = TYPES[name.split('.').pop()];
  if (!type) throw new Error(`지원하지 않는 파일: ${name}`);
  files[name === 'index.html' ? '/' : `/${name}`] = { type: `${type}; charset=utf-8`, body: await readFile(new URL(`public/${name}`, root), 'utf8') };
}
await mkdir(new URL('dist/', root), { recursive: true });
await writeFile(new URL('dist/files.js', root), `export default ${JSON.stringify(files)};\n`);

for (const [i, part] of media.entries()) {
  const dir = new URL(`dist/media-${i + 1}/`, root);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL('files.js', dir), `export default ${JSON.stringify(part)};\n`);
  await writeFile(new URL('index.js', dir), "import files from './files.js';\nimport { serve } from '../../src/media.js';\nexport default serve(files);\n");
  await writeFile(new URL('wrangler.json', dir), JSON.stringify({
    name: `ai-speak-media-${i + 1}`, main: 'index.js', compatibility_date: '2026-12-01', workers_dev: false, preview_urls: false, send_metrics: false,
  }));
}
