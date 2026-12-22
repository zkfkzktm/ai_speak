// Cloudflare Worker: 접속 암호 확인 후 AI 호출. 화면 파일은 dist/files.js에서 제공
import { streamTutor, BadRequest } from './tutor.js';
import { transcribe } from './stt.js';
import { synthesize } from './tts.js';
import { Family, cleanSync } from './family.js';
import files from '../dist/files.js';

const MAX_JSON = 32 * 1024;
const MAX_SYNC = 512 * 1024;
const MAX_AUDIO = 1024 * 1024; // 16kHz WAV 약 32초

const json = (status, body) => Response.json(body, { status });

// 태블릿 자판이 바꾸는 대문자와 띄어쓰기는 무시
const normalize = (s) => s.normalize('NFC').toLowerCase().replace(/\s+/g, '');

async function sameText(a, b) {
  const hash = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalize(s))));
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  return x.reduce((diff, v, i) => diff | (v ^ y[i]), 0) === 0;
}

async function readBody(request, max) {
  if (Number(request.headers.get('content-length')) > max) throw new BadRequest('body too large');
  const body = new Uint8Array(await request.arrayBuffer());
  if (body.length > max) throw new BadRequest('body too large');
  return body;
}

// 무료 한도(하루 10,000 neurons) 초과 구분
export const errorCode = (err) => (/4006|daily free allocation|neurons/i.test(err.message) ? 'daily_limit' : 'ai_failed');

async function handle(request, env) {
  const { pathname, searchParams } = new URL(request.url);
  if (request.method === 'GET' && Object.hasOwn(files, pathname)) {
    const { type, body, base64 } = files[pathname];
    const content = base64 ? Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)) : body;
    return new Response(content, { headers: { 'content-type': type, 'cache-control': base64 ? 'public, max-age=604800' : 'no-cache', 'x-content-type-options': 'nosniff' } });
  }
  if (request.method !== 'POST' || !['/api/check', '/api/chat', '/api/listen', '/api/speak', '/api/sync'].includes(pathname)) return json(404, { error: 'not_found' });
  if (!env.FAMILY_CODE) return json(503, { error: 'no_family_code' });
  const { success } = await env.LIMITER.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' });
  if (!success) return json(429, { error: 'too_fast' });
  const code = decodeURIComponent(request.headers.get('x-family-code') ?? '');
  if (!await sameText(code, env.FAMILY_CODE)) return json(401, { error: 'family_code' });

  if (pathname === '/api/check') return json(200, { ok: true });

  if (pathname === '/api/listen') {
    const audio = await readBody(request, MAX_AUDIO);
    return json(200, await transcribe(audio, env.AI, searchParams.get('lang') === 'en' ? 'en' : undefined));
  }

  let body;
  const raw = await readBody(request, pathname === '/api/sync' ? MAX_SYNC : MAX_JSON);
  try { body = JSON.parse(new TextDecoder().decode(raw)) ?? {}; } catch { throw new BadRequest('invalid json'); }
  if (pathname === '/api/speak') return synthesize(body, env.AI);

  if (pathname === '/api/sync') {
    const family = env.FAMILY.get(env.FAMILY.idFromName('family'));
    return json(200, await (await family.fetch('https://family/', { method: 'POST', body: JSON.stringify(cleanSync(body)) })).json());
  }

  // 첫 결과 전에 실패하면 일반 오류로 응답
  const events = streamTutor(body, env.AI);
  let next = await events.next();
  const encoder = new TextEncoder();
  return new Response(new ReadableStream({
    async pull(controller) {
      if (next.done) return controller.close();
      controller.enqueue(encoder.encode(`${JSON.stringify(next.value)}\n`));
      next = await events.next();
    },
    cancel: () => events.return(),
  }), { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } });
}

export { Family };

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (err) {
      if (err instanceof BadRequest || err instanceof URIError) return json(400, { error: 'bad_request' });
      console.error(err.message);
      const error = errorCode(err);
      return json(error === 'daily_limit' ? 429 : 502, { error });
    }
  },
};
