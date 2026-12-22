import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApp } from '../server.js';
import { buildMessages, parseReply } from '../tutor.js';
import { cleanTranscript } from '../stt.js';
import { VoiceDetector } from '../public/vad.js';
import { toWav } from '../public/mic.js';
import { checkText } from '../safety.js';
import { LESSONS } from '../public/curriculum.js';

const listen = (server, t) => new Promise((ok) => {
  server.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${server.address().port}`));
  t.after(() => { server.closeAllConnections(); server.close(); });
});
const chat = { lessonId: 'w1d2', step: 2, messages: [{ role: 'ai', text: 'Who is Mia?' }, { role: 'child', text: '여자아이야' }] };

async function setup(t, answers, options = {}) {
  const calls = [];
  const ollama = createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    calls.push({ auth: req.headers.authorization, body: JSON.parse(raw) });
    const content = answers[Math.min(calls.length, answers.length) - 1];
    res.writeHead(content === 500 ? 500 : 200).end(JSON.stringify({ message: { content } }));
  });
  const baseUrl = await listen(ollama, t);
  const url = await listen(createApp({ apiKey: 'secret', baseUrl, ...options }), t);
  const post = (body, headers = {}) => fetch(`${url}/api/chat`, { method: 'POST', body: JSON.stringify(body), headers });
  return { calls, post, url };
}
const good = '```json\n{"said_en":"She is a girl.","reply":"Yes! Where is she?","reply_ko":"맞아!","hint_en":"In the park.","hint_ko":"공원에"}\n```';

test('한국어 입력: 번역과 답변을 함께 반환', async (t) => {
  const { calls, post } = await setup(t, [good]);
  const res = await post(chat);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.saidEn, 'She is a girl.');
  assert.equal(data.reply, 'Yes! Where is she?');
  assert.equal(calls[0].auth, 'Bearer secret');
  assert.equal(calls[0].body.think, false);
  assert.match(calls[0].body.messages[0].content, /The tag says "Coco"/);
});

test('영어 입력에는 번역 미표시', () => {
  assert.equal(parseReply('{"said_en":"I like dogs.","reply":"Me too!"}', 'I like dogs').saidEn, '');
});

test('응답 해석: 일반 문장 허용, 깨진 JSON 거부', () => {
  assert.equal(parseReply('Hello there!', 'hi').reply, 'Hello there!');
  assert.equal(parseReply('{"reply":"Hel', 'hi'), null);
  assert.equal(parseReply('', 'hi'), null);
});

test('깨진 응답은 한 번 재시도, 계속 실패하면 502', async (t) => {
  const a = await setup(t, ['{"reply":', good]);
  assert.equal((await a.post(chat)).status, 200);
  assert.equal(a.calls.length, 2);
  const b = await setup(t, [500]);
  assert.equal((await b.post(chat)).status, 502);
});

test('가족 암호, 하루 제한, 잘못된 요청', async (t) => {
  const { post, calls } = await setup(t, [good], { familyCode: '사과', dailyLimit: 1 });
  const headers = { 'x-family-code': encodeURIComponent('사과') };
  assert.equal((await post(chat)).status, 401);
  assert.equal((await post(chat, headers)).status, 200);
  assert.equal((await post(chat, headers)).status, 429);
  assert.equal(calls.length, 1);
  const other = await setup(t, [good]);
  assert.equal((await other.post({ ...chat, step: 1 })).status, 400);
  assert.equal((await other.post({ ...chat, messages: [] })).status, 400);
  assert.equal(other.calls.length, 0);
});

test('서버 파일은 외부에 비공개', async (t) => {
  const { url } = await setup(t, [good]);
  assert.equal((await fetch(`${url}/`)).status, 200);
  assert.equal((await fetch(`${url}/.env`)).status, 404);
  assert.equal((await fetch(`${url}/tutor.js`)).status, 404);
});

test('긴 대화는 최근 20개만 전달', () => {
  const messages = Array.from({ length: 61 }, (_, i) => ({ role: i % 2 ? 'ai' : 'child', text: `m${i}` }));
  const out = buildMessages({ ...chat, messages });
  assert.ok(out.length <= 22);
  assert.equal(out[1].role, 'user');
  assert.equal(out.at(-1).content, 'm60');
});

test('커리큘럼: 5일, 모든 대화 단계에 시작 문장', () => {
  assert.equal(LESSONS.length, 5);
  for (const s of LESSONS.flatMap((l) => l.steps)) if (s.type === 'chat') assert.ok(s.opener.en && s.opener.ko && s.hint.en && s.goal && s.turns);
});

// ---------- 음성 ----------
const wav = async () => Buffer.from(await toWav([new Float32Array(48000)], 48000).arrayBuffer());
async function setupStt(t, answers, options = {}) {
  const calls = [];
  const groq = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const form = await new Response(Buffer.concat(chunks), { headers: { 'content-type': req.headers['content-type'] } }).formData();
    calls.push({ url: req.url, auth: req.headers.authorization, form });
    res.end(JSON.stringify(answers[calls.length - 1]));
  });
  const baseUrl = await listen(groq, t);
  const url = await listen(createApp({ stt: { apiKey: 'groq', baseUrl }, ...options }), t);
  return { calls, post: (body, q = '') => fetch(`${url}/api/listen${q}`, { method: 'POST', body }) };
}

test('음성 인식: 언어 자동 구분, 따라 읽기는 영어 고정', async (t) => {
  const { calls, post } = await setupStt(t, [{ language: 'Korean', text: ' 강아지 좋아해' }, { language: 'English', text: 'Hello!' }]);
  assert.deepEqual(await (await post(await wav())).json(), { text: '강아지 좋아해' });
  assert.deepEqual(await (await post(await wav(), '?lang=en')).json(), { text: 'Hello!' });
  assert.equal(calls[0].url, '/audio/transcriptions');
  assert.equal(calls[0].auth, 'Bearer groq');
  assert.equal(calls[0].form.get('language'), null);
  assert.equal(calls[0].form.get('file').size, (await wav()).length);
  assert.equal(calls[1].form.get('language'), 'en');
});

test('다른 언어로 착각하면 한국어로 재인식', async (t) => {
  const { calls, post } = await setupStt(t, [{ language: 'japanese', text: 'うん' }, { language: 'korean', text: '응' }]);
  assert.deepEqual(await (await post(await wav())).json(), { text: '응' });
  assert.equal(calls[1].form.get('language'), 'ko');
});

test('음성 요청 제한: 형식, 크기, 하루 횟수, 키 없음', async (t) => {
  const a = await setupStt(t, [{ text: 'hi' }, { text: 'hi' }], { dailyLimit: 1 });
  assert.equal((await a.post(Buffer.alloc(2000))).status, 400);
  assert.equal((await a.post(Buffer.alloc(1100000))).status, 400);
  assert.equal((await a.post(await wav())).status, 200);
  assert.equal((await a.post(await wav())).status, 429);
  const b = await setupStt(t, [], { stt: {} });
  assert.equal((await b.post(await wav())).status, 503);
});

test('지어낸 문장과 무음 제거', () => {
  assert.equal(cleanTranscript({ text: '시청해주셔서 감사합니다.' }), '');
  assert.equal(cleanTranscript({ text: ' ... ' }), '');
  assert.equal(cleanTranscript({ text: 'x', segments: [{ text: 'Bye.', no_speech_prob: 0.9, avg_logprob: -1.2 }] }), '');
  assert.equal(cleanTranscript({ text: 'Thank you.' }), 'Thank you.');
});

const FRAME = 40;
const play = (d, ...parts) => {
  const events = [];
  let at = 0;
  for (const [rms, ms] of parts) for (let i = 0; i < ms; i += FRAME) { at += FRAME; const e = d.push(rms, FRAME); if (e) events.push([e, at]); }
  return events;
};

test('말 끝 감지: 중간에 1초 쉬어도 한 마디, 2초 조용하면 종료', () => {
  const d = new VoiceDetector();
  d.reset({ silenceMs: 2000 });
  assert.deepEqual(play(d, [0.003, 1000], [0.1, 1000], [0.003, 1000], [0.1, 1000], [0.003, 2000]).map((e) => e[0]), ['start', 'end']);
});

test('말 끝 감지: 짧은 잡음 무시, 오래 조용하면 idle', () => {
  const d = new VoiceDetector();
  d.reset({ silenceMs: 1000, idleMs: 5000 });
  assert.deepEqual(play(d, [0.1, 120], [0.003, 1000]).map((e) => e[0]), ['start', 'drop']);
  assert.equal(play(d, [0.003, 5000])[0][0], 'idle');
});

test('말 끝 감지: 계속되는 소음에 적응한 뒤 목소리만 감지', () => {
  const d = new VoiceDetector();
  d.reset({ silenceMs: 1000 });
  play(d, [0.02, 8000]);
  assert.equal(d.speaking, false);
  assert.deepEqual(play(d, [0.02, 2000], [0.15, 1000], [0.02, 1200]).map((e) => e[0]), ['start', 'end']);
});

test('WAV 변환: 16kHz, 16비트, 모노', async () => {
  const b = await wav();
  assert.equal(b.toString('latin1', 0, 4), 'RIFF');
  assert.equal(b.readUInt32LE(24), 16000);
  assert.equal(b.length, 44 + 16000 * 2);
});

// ---------- 대화 제한 ----------
const say = (text) => ({ ...chat, messages: [{ role: 'child', text }] });

test('금지 표현은 AI에 보내지 않음', async (t) => {
  const { calls, post } = await setup(t, [good]);
  for (const [text, kind] of [['야 씨발', 'off'], ['what is sex', 'off'], ['내 번호는 010-1234-5678', 'private'], ['죽고 싶어', 'danger']]) {
    const data = await (await post(say(text))).json();
    assert.equal(data.blocked, kind, text);
    assert.ok(data.reply && data.replyKo && data.note);
  }
  assert.equal(calls.length, 0);
});

test('평범한 말은 통과', () => {
  for (const text of ['강아지 새끼야', '보지 마', '자지 마', 'I have a class', 'We are in the grass', '다시 발로 차', '똥 방귀', 'I am 9', 'The dragon is dead', '시발점']) assert.equal(checkText(text), null, text);
});

test('AI가 표시한 topic과 부적절한 답변 교체', async (t) => {
  const make = (o) => JSON.stringify({ topic: 'ok', reply: 'Hi!', ...o });
  const { post } = await setup(t, [make({ topic: 'danger' }), make({ topic: 'off' }), make({ reply: 'Go to https://x.com' }), make({ hint_en: 'shit' }), make({ topic: 'constructor' })]);
  const got = [];
  for (let i = 0; i < 5; i++) got.push((await (await post(say('hello'))).json()).blocked);
  assert.deepEqual(got, ['danger', 'off', 'off', 'off', undefined]);
});
