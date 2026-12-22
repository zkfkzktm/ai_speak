// 음성 → 글자. Cloudflare Workers AI의 Whisper 사용
import { BadRequest } from './tutor.js';

export const STT_MODEL = '@cf/openai/whisper-large-v3-turbo';
// Whisper가 조용한 소리에서 지어내는 대표 문장
const PHANTOMS = [/^thank(s| you) for watching/i, /시청해\s?주셔서 감사합니다/, /구독.*좋아요/, /^MBC 뉴스/, /자막.*(제공|by)/i];

export function cleanTranscript(data) {
  const segments = (data.segments ?? []).filter((s) => !(s.avg_logprob < -1.1));
  const text = (data.segments?.length ? segments.map((s) => s.text).join('') : data.text ?? '').trim();
  if (!/[\p{L}\p{N}]/u.test(text) || PHANTOMS.some((p) => p.test(text))) return '';
  return text.slice(0, 300);
}

function toBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export async function transcribe(bytes, ai, lang) {
  if (bytes.length < 1000 || String.fromCharCode(...bytes.subarray(0, 4)) !== 'RIFF') throw new BadRequest('wav required');
  const audio = toBase64(bytes);
  // 응답 시간이 들쭉날쭉해서 동시에 두 번 보내고 먼저 온 답 사용
  const once = (language) => ai.run(STT_MODEL, { audio, beam_size: 1, condition_on_previous_text: false, ...(language && { language }) });
  const request = (language) => Promise.any([once(language), once(language)]).catch((err) => { throw err.errors[0]; });
  let data = await request(lang);
  // 짧은 말을 일본어 등으로 착각한 경우 한국어로 다시 인식
  const heard = data.transcription_info?.language;
  if (!lang && heard && !['en', 'ko'].includes(heard) && cleanTranscript(data)) data = await request('ko');
  return { text: cleanTranscript(data) };
}
