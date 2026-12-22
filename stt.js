// 음성 → 글자. Groq 등 OpenAI 호환 Whisper 서버 사용. server.js에서 호출
import { BadRequest } from './tutor.js';

const LANGS = { english: 'en', en: 'en', korean: 'ko', ko: 'ko' };
// Whisper가 조용한 소리에서 지어내는 대표 문장
const PHANTOMS = [/^thank(s| you) for watching/i, /시청해\s?주셔서 감사합니다/, /구독.*좋아요/, /^MBC 뉴스/, /자막.*(제공|by)/i];

export function cleanTranscript(data) {
  const segments = (data.segments ?? []).filter((s) => !(s.no_speech_prob > 0.6 && s.avg_logprob < -0.8));
  const text = (data.segments?.length ? segments.map((s) => s.text).join('') : data.text ?? '').trim();
  if (!/[\p{L}\p{N}]/u.test(text) || PHANTOMS.some((p) => p.test(text))) return '';
  return text.slice(0, 300);
}

export async function transcribe(audio, { apiKey, model, baseUrl, lang, timeoutMs = 15000 }) {
  if (audio.length < 1000 || audio.toString('latin1', 0, 4) !== 'RIFF') throw new BadRequest('wav required');
  const request = async (language) => {
    const form = new FormData();
    form.set('file', new Blob([audio], { type: 'audio/wav' }), 'speech.wav');
    form.set('model', model);
    form.set('response_format', 'verbose_json');
    form.set('temperature', '0');
    if (language) form.set('language', language);
    const res = await fetch(`${baseUrl}/audio/transcriptions`, {
      method: 'POST', headers: { authorization: `Bearer ${apiKey}` }, body: form, signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`STT ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res.json();
  };
  let data = await request(lang);
  let text = cleanTranscript(data);
  // 짧은 말을 일본어 등으로 착각한 경우 한국어로 다시 인식
  if (!lang && text && data.language && !LANGS[data.language.toLowerCase()]) {
    data = await request('ko');
    text = cleanTranscript(data);
  }
  return { text };
}
