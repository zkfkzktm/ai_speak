// 글자 → 자연스러운 영어 음성(mp3). Cloudflare Workers AI의 Aura 사용
import { BadRequest } from './tutor.js';
import { VOICES } from '../public/voice.js';

export const TTS_MODEL = '@cf/deepgram/aura-1';

export async function synthesize({ text, voice }, ai) {
  if (typeof text !== 'string' || !text.trim() || text.length > 400) throw new BadRequest('bad text');
  if (!VOICES.some((v) => v.id === voice && v.id !== 'device')) throw new BadRequest('bad voice');
  const res = await ai.run(TTS_MODEL, { text, speaker: voice, encoding: 'mp3' }, { returnRawResponse: true });
  if (!res.ok) throw new Error(`TTS ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return new Response(res.body, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' } });
}
