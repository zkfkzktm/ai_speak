// StoryWeaver 그림을 public/books에 webp로 변환. 그림을 바꿀 때만 실행
// 준비: ImageMagick. 원본은 https://github.com/global-asp/pb-imagebank (CC BY 4.0)
import { execFileSync } from 'node:child_process';

// 책 이름: [원본 번호, 쪽마다 쓸 그림 번호]
const BOOKS = {
  king: ['0002', [2, 3, 4, 5, 6, 7, 8]],
  rain: ['0087', [5, 6, 7, 8, 9, 10, 11, 12, 2, 3, 1]],
  deer: ['0001', [2, 3, 4, 5, 7, 8, 9, 10, 11, 12]],
  play: ['0063', [5, 4, 6, 7, 8, 9, 10, 11, 2, 3]],
  moon: ['0053', [5, 6, 7, 8, 9, 10, 11, 12, 2, 3]],
  bed: ['0123', [7, 5, 6, 8, 9, 10, 11, 12, 2, 4, 3]],
  spot: ['0137', [1, 2, 3, 4, 5, 6, 7]],
  cat: ['0140', [3, 4, 5, 6, 7, 8, 9, 10]],
};
await Promise.all(Object.entries(BOOKS).flatMap(([key, [id, pages]]) => pages.map(async (n, i) => {
  const res = await fetch(`https://raw.githubusercontent.com/global-asp/pb-imagebank/master/large/${id}/${String(n).padStart(2, '0')}.jpg`);
  if (!res.ok) throw new Error(`${id}/${n}: ${res.status}`);
  execFileSync('convert', ['jpg:-', '-resize', '840x760>', '-strip', '-quality', '62', '-define', 'webp:method=6', new URL(`../public/books/${key}-${i + 1}.webp`, import.meta.url).pathname], { input: Buffer.from(await res.arrayBuffer()) });
})));
