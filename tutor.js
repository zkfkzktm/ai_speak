// AI 선생님: 지시문 생성, Ollama 호출, 응답 해석. server.js에서 사용
import { WEEK, findStep } from './public/curriculum.js';

const HISTORY = 20; // AI에 전달할 최근 메시지 수. 비용 절감용
const MAX_TEXT = 300;
const HANGUL = /[ㄱ-ㅎㅏ-ㅣ가-힣]/;

export class BadRequest extends Error {}

export function systemPrompt(step, review = []) {
  const story = step.story
    ? `\nSTORY "${step.story.title}":\n${step.story.pages.map((p) => p.en).join('\n')}\n`
    : '';
  const reviewLine = review.length
    ? `\nThe child wanted to say these before. Give a natural chance to use one if it fits:\n${review.map((r) => `- ${r}`).join('\n')}\n`
    : '';
  return `You are a warm, playful English conversation partner for a Korean elementary school child who can only say simple English sentences.

ACTIVITY: ${step.goal}
KEY EXPRESSIONS: ${WEEK.words.join(' / ')}
${story}${reviewLine}
HOW TO TALK
- 1 or 2 very short sentences, under 15 words in total. Easy words only. Ask exactly one question at a time.
- React to what the child said first, then continue. Never repeat a question that was already answered.
- Never say the child is wrong. Repeat it naturally in correct English ("I like apple" -> "Oh, you like apples!").
- The text comes from speech recognition and may contain odd words. Guess the likely meaning; if impossible, ask again with two choices.
- If the child is stuck, offer two choices ("Red or blue?").

KOREAN INPUT
- The child may speak Korean or mix Korean and English. Put a natural, very easy English version of what the child said in "said_en", as the child would say it, and continue the conversation as if the child had said that in English.
- If the child spoke only English, "said_en" is "".
- Speech recognition sometimes writes English words in Hangul ("아이 라이크 독스" = "I like dogs"). Read those as English and put the English sentence in "said_en".
- "reply" is always English only.

SAFETY
- Only topics suitable for young children. Gently change the subject otherwise.
- Never ask for a full name, address, school, phone number, passwords or photos.
- If the child seems hurt, scared or in danger, kindly tell them to talk to a parent or another trusted adult right away.

Answer with ONLY one JSON object, no markdown:
{"said_en": "", "reply": "your English reply", "reply_ko": "Korean translation of reply, friendly 반말", "hint_en": "one easy sentence the child could answer with", "hint_ko": "Korean meaning of hint_en"}`;
}

export function buildMessages({ lessonId, step: index, messages, review }) {
  const step = findStep(lessonId, index);
  if (step?.type !== 'chat') throw new BadRequest('unknown chat step');
  if (!Array.isArray(messages) || !messages.length) throw new BadRequest('messages required');
  const clean = messages.slice(-HISTORY).map((m) => {
    if (typeof m?.text !== 'string' || !m.text.trim() || !['child', 'ai'].includes(m.role)) throw new BadRequest('bad message');
    return { role: m.role, text: m.text.trim().slice(0, MAX_TEXT) };
  });
  if (clean.at(-1).role !== 'child') throw new BadRequest('last message must be from child');
  const words = (Array.isArray(review) ? review : [])
    .filter((r) => typeof r === 'string').slice(0, 5).map((r) => r.replace(/\s+/g, ' ').slice(0, 100));

  const chat = clean.map((m) => (m.role === 'child'
    ? { role: 'user', content: m.text }
    : { role: 'assistant', content: JSON.stringify({ reply: m.text }) }));
  // 대화가 user로 시작하지 않으면 일부 모델이 거부
  if (chat[0].role === 'assistant') chat.unshift({ role: 'user', content: '(The activity continues.)' });
  return [{ role: 'system', content: systemPrompt(step, words) }, ...chat];
}

export function parseReply(content, childText) {
  const text = String(content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  let data;
  const start = text.indexOf('{');
  if (start >= 0) {
    try { data = JSON.parse(text.slice(start, text.lastIndexOf('}') + 1)); } catch { /* 아래에서 처리 */ }
  }
  // JSON 형식을 어기고 문장만 보낸 경우 그대로 사용
  if (!data && text && start < 0 && !text.startsWith('```')) data = { reply: text };
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const reply = str(data?.reply);
  if (!reply) return null;
  const saidEn = str(data.said_en);
  return {
    reply,
    replyKo: str(data.reply_ko),
    hintEn: str(data.hint_en),
    hintKo: str(data.hint_ko),
    saidEn: HANGUL.test(childText) && !HANGUL.test(saidEn) ? saidEn : '',
  };
}

export async function askTutor(body, { apiKey, model, baseUrl, timeoutMs = 25000 }) {
  const messages = buildMessages(body);
  const childText = messages.at(-1).content;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, stream: false, think: false, options: { temperature: 0.7, num_predict: 400 } }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`Ollama ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const parsed = parseReply((await res.json()).message?.content, childText);
    if (parsed) return parsed;
  }
  throw new Error('Ollama returned an unreadable reply twice');
}
