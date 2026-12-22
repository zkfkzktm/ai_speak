// public 폴더의 화면 파일을 dist/files.js 하나로 묶기. 배포와 테스트 전에 자동 실행
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript' };
const files = {};
for (const [dir, ext, type] of [['books', '.webp', 'image/webp'], ['audio', '.mp3', 'audio/mpeg']]) {
  for (const name of await readdir(new URL(`public/${dir}/`, root))) {
    if (!name.endsWith(ext)) throw new Error(`지원하지 않는 파일: ${dir}/${name}`);
    files[`/${dir}/${name}`] = { type, base64: await readFile(new URL(`public/${dir}/${name}`, root), 'base64') };
  }
}
for (const { name } of (await readdir(new URL('public/', root), { withFileTypes: true })).filter((f) => f.isFile())) {
  const type = TYPES[name.split('.').pop()];
  if (!type) throw new Error(`지원하지 않는 파일: ${name}`);
  files[name === 'index.html' ? '/' : `/${name}`] = { type: `${type}; charset=utf-8`, body: await readFile(new URL(`public/${name}`, root), 'utf8') };
}
await mkdir(new URL('dist/', root), { recursive: true });
await writeFile(new URL('dist/files.js', root), `export default ${JSON.stringify(files)};\n`);
