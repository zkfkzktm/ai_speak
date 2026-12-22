import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker, { errorCode } from '../src/worker.js';
import { buildMessages, earlyReply, parseReply } from '../src/tutor.js';
import { cleanTranscript } from '../src/stt.js';
import { checkText } from '../src/safety.js';
import { VoiceDetector, VoiceLevel } from '../public/vad.js';
import { toWav } from '../public/mic.js';
import { FIXED, LESSONS } from '../public/curriculum.js';
import { CLIPS } from '../public/clips.js';
import { BOOKS } from '../public/books.js';
import { DatabaseSync } from 'node:sqlite';
import { Family } from '../src/family.js';
import { finishStep, lessonStatus, mergeKid, monthSummary, today } from '../public/progress.js';
import files from '../dist/files.js';

const chat = { lessonId: 'w1d2', step: 2, messages: [{ role: 'ai', text: 'Who is Mia?' }, { role: 'child', text: '여자아이야' }] };
const good = '{"topic":"ok","reply":"Yes! Where is she?","said_en":"She is a girl.","reply_ko":"맞아!","hint_en":"In the park.","hint_ko":"공원에"}';

// 가짜 Workers AI. 대답을 7글자씩 나눠 실제 스트림처럼 전달
function setup(answers, options = {}) {
  const calls = [];
  const AI = {
    async run(model, input) {
      calls.push({ model, input });
      const answer = answers[Math.min(calls.length, answers.length) - 1];
      if (answer instanceof Error) throw answer;
      if (!input.stream) return answer;
      if (options.stall && calls.length === 1) return new ReadableStream({});
      const sse = answer.match(/[\s\S]{1,7}/g).map((c) => `data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`).join('') + 'data: [DONE]\n\n';
      const bytes = new TextEncoder().encode(sse);
      return new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += 50) c.enqueue(bytes.slice(i, i + 50)); c.close(); } });
    },
  };
  const env = { AI, FAMILY_CODE: '사과', LIMITER: { limit: async () => ({ success: true }) }, ...options };
  const post = (path, body, code = '사과') => worker.fetch(new Request(`https://x.dev/api/${path}`, {
    method: 'POST', body: body instanceof Uint8Array ? body : JSON.stringify(body), headers: { 'x-family-code': encodeURIComponent(code) },
  }), env);
  const lines = async (body) => (await (await post('chat', body)).text()).trim().split('\n').map((l) => JSON.parse(l));
  return { calls, post, lines };
}

test('대답을 먼저 보내고 번역과 힌트는 나중에 전달', async () => {
  const { calls, lines } = setup([good]);
  const [first, done] = await lines(chat);
  assert.deepEqual(first, { reply: 'Yes! Where is she?' });
  assert.equal(done.done, true);
  assert.equal(done.saidEn, 'She is a girl.');
  assert.match(calls[0].input.messages[0].content, /The tag says "Coco"/);
});

test('첫 글자가 늦으면 다시 요청', async () => {
  const { calls, lines } = setup([good], { stall: true });
  assert.equal((await lines(chat))[0].reply, 'Yes! Where is she?');
  assert.equal(calls.length, 2);
});

test('미완성 JSON에서 reply 꺼내기', () => {
  assert.equal(earlyReply('{"topic":"ok","reply":"Hel'), null);
  assert.equal(earlyReply('{"topic":"ok","reply":"I\\"m ok","sa'), 'I"m ok');
  assert.equal(earlyReply('{"topic":"danger","reply":"Hi"'), null);
  assert.equal(earlyReply('{"reply":"Hi"'), null);
});

test('깨진 응답은 한 번 재시도, 계속 실패하면 502', async () => {
  const a = setup(['{"reply":', good]);
  assert.equal((await a.lines(chat)).at(-1).reply, 'Yes! Where is she?');
  assert.equal(a.calls.length, 2);
  assert.equal((await setup(['{"reply":']).post('chat', chat)).status, 502);
});

test('접속 제한: 암호 틀림, 암호 미설정, 과다 요청, 무료 한도', async () => {
  const { post, calls } = setup([good]);
  assert.equal((await post('chat', chat, '포도')).status, 401);
  assert.equal((await setup([good], { FAMILY_CODE: '' }).post('chat', chat, '')).status, 503);
  assert.equal((await setup([good], { LIMITER: { limit: async () => ({ success: false }) } }).post('chat', chat)).status, 429);
  assert.equal(calls.length, 0);
  assert.equal(errorCode(new Error('4006: you have used up your daily free allocation of 10,000 neurons')), 'daily_limit');
});

test('암호 확인: 대문자와 띄어쓰기 무시', async () => {
  const { post } = setup([good], { FAMILY_CODE: 'apple1234tiger' });
  for (const code of ['apple1234tiger', 'Apple1234tiger', ' Apple 1234 Tiger ']) assert.equal((await post('check', {}, code)).status, 200, code);
  for (const code of ['', 'apple1234', 'apple1235tiger']) assert.equal((await post('check', {}, code)).status, 401, code);
});

test('화면 파일은 암호 없이 제공, 서버 파일은 비공개', async () => {
  const get = (path) => worker.fetch(new Request(`https://x.dev${path}`), {});
  for (const path of ['/', '/app.js', '/mic.js', '/mic-worklet.js', '/vad.js', '/voice.js', '/curriculum.js', '/style.css']) assert.equal((await get(path)).status, 200, path);
  assert.match((await get('/')).headers.get('content-type'), /text\/html/);
  for (const path of ['/src/worker.js', '/.dev.vars', '/constructor']) assert.equal((await get(path)).status, 404, path);
});

test('잘못된 요청 거부', async () => {
  const { post, calls } = setup([good]);
  assert.equal((await post('chat', { ...chat, step: 1 })).status, 400);
  assert.equal((await post('chat', { ...chat, messages: [] })).status, 400);
  assert.equal((await post('other', {})).status, 404);
  assert.equal(calls.length, 0);
});

test('영어 입력에는 번역 미표시', () => {
  assert.equal(parseReply('{"said_en":"I like dogs.","reply":"Me too!"}', 'I like dogs').saidEn, '');
});

test('응답 해석: 일반 문장 허용, 깨진 JSON 거부', () => {
  assert.equal(parseReply('Hello there!', 'hi').reply, 'Hello there!');
  assert.equal(parseReply('{"reply":"Hel', 'hi'), null);
  assert.equal(parseReply('', 'hi'), null);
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
const wav = async () => new Uint8Array(await toWav([new Float32Array(48000)], 48000).arrayBuffer());
const heard = (language, text) => ({ transcription_info: { language }, text });

test('음성 인식: 언어 자동 구분, 따라 읽기는 영어 고정', async () => {
  const { calls, post } = setup([heard('ko', ' 강아지 좋아해'), new Error('느린 쪽 실패'), new Error('실패'), heard('en', 'Hello!')]);
  assert.deepEqual(await (await post('listen', await wav())).json(), { text: '강아지 좋아해' });
  assert.deepEqual(await (await post('listen?lang=en', await wav())).json(), { text: 'Hello!' });
  assert.equal(calls[0].input.language, undefined);
  assert.deepEqual(new Uint8Array(Buffer.from(calls[0].input.audio, 'base64')), await wav());
  assert.equal(calls[2].input.language, 'en');
});

test('읽어주기: 음성 반환, 목록에 없는 목소리와 긴 글 거부', async () => {
  const { calls, post } = setup([new Response('mp3')]);
  const res = await post('speak', { text: 'Hello!', voice: 'luna' });
  assert.equal(res.headers.get('content-type'), 'audio/mpeg');
  assert.equal(await res.text(), 'mp3');
  assert.equal(calls[0].input.speaker, 'luna');
  for (const body of [{ text: 'Hi', voice: 'x' }, { text: 'Hi', voice: 'device' }, { text: 'a'.repeat(401), voice: 'luna' }, { voice: 'luna' }]) assert.equal((await post('speak', body)).status, 400);
  assert.equal(calls.length, 1);
  assert.equal((await setup([new Response('x', { status: 500 })]).post('speak', { text: 'Hi', voice: 'luna' })).status, 502);
});

test('다른 언어로 착각하면 한국어로 재인식', async () => {
  const { calls, post } = setup([heard('ja', 'うん'), heard('ja', 'うん'), heard('ko', '응')]);
  assert.deepEqual(await (await post('listen', await wav())).json(), { text: '응' });
  assert.equal(calls[2].input.language, 'ko');
  assert.equal((await setup([new Error('x')]).post('listen', await wav())).status, 502);
});

test('음성 요청 제한: 형식, 크기', async () => {
  const { calls, post } = setup([heard('en', 'hi')]);
  assert.equal((await post('listen', new Uint8Array(2000))).status, 400);
  assert.equal((await post('listen', new Uint8Array(1100000))).status, 400);
  assert.equal(calls.length, 0);
});

test('지어낸 문장과 무음 제거', () => {
  assert.equal(cleanTranscript({ text: '시청해주셔서 감사합니다.' }), '');
  assert.equal(cleanTranscript({ text: ' ... ' }), '');
  assert.equal(cleanTranscript({ text: 'x', segments: [{ text: 'Bye.', avg_logprob: -1.2 }] }), '');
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
  assert.deepEqual(play(d, [0.003, 1000], [0.1, 1000], [0.003, 1000], [0.1, 1000], [0.003, 2000]).map((e) => e[0]), ['start', 'pause', 'resume', 'pause', 'end']);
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
  assert.deepEqual(play(d, [0.02, 2000], [0.15, 1000], [0.02, 1200]).map((e) => e[0]), ['start', 'pause', 'end']);
});

test('말 끝 감지: 주변 말소리와 튀는 소리가 계속돼도 종료', () => {
  const d = new VoiceDetector();
  const noisy = Array.from({ length: 70 }, (_, i) => [i % 5 === 0 ? 0.09 : 0.01 + (i % 3) * 0.01, FRAME]);
  d.reset({ silenceMs: 2000 });
  play(d, ...noisy.slice(0, 25));
  d.reset({ silenceMs: 2000 });
  assert.equal(play(d, [0.15, 1200], ...noisy).at(-1)[0], 'end');
});

test('말 끝 감지: 마이크 소리가 작은 태블릿의 목소리', () => {
  const d = new VoiceDetector();
  d.reset({ silenceMs: 1500, idleMs: 8000 });
  assert.deepEqual(play(d, [0.0004, 2000], [0.004, 1500], [0.0004, 1600]).map((e) => e[0]), ['start', 'pause', 'end']);
});

test('말 끝 감지: 쉬었다가 작은 소리로 다시 말해도 끝내지 않음', () => {
  const d = new VoiceDetector();
  d.reset({ silenceMs: 3000 });
  assert.deepEqual(play(d, [0.0004, 2000], [0.15, 1000], [0.0004, 2800], [0.017, 300], [0.15, 500], [0.0004, 3100]).map((e) => e[0]), ['start', 'pause', 'resume', 'pause', 'end']);
});

test('버튼 방식: 조용해도 끝내지 않고 최대 시간에만 종료', () => {
  const d = new VoiceDetector();
  d.reset({ silenceMs: Infinity, maxMs: 25000 });
  assert.deepEqual(play(d, [0.003, 800], [0.1, 1000], [0.003, 20000]).map((e) => e[0]), ['start', 'pause']);
  assert.equal(play(d, [0.003, 5000])[0][0], 'end');
});

test('목소리 대역만 측정: 낮은 웅웅 소리 제외', () => {
  const tone = (hz) => Float32Array.from({ length: 48000 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * hz * i) / 48000));
  assert.ok(new VoiceLevel(48000).measure(tone(50)) < 0.03);
  assert.ok(new VoiceLevel(48000).measure(tone(500)) > 0.18);
});

test('WAV 변환: 16kHz, 16비트, 모노', async () => {
  const b = Buffer.from(await wav());
  assert.equal(b.toString('latin1', 0, 4), 'RIFF');
  assert.equal(b.readUInt32LE(24), 16000);
  assert.equal(b.length, 44 + 16000 * 2);
});

// ---------- 대화 제한 ----------
const say = (text) => ({ ...chat, messages: [{ role: 'child', text }] });

test('금지 표현은 AI에 보내지 않음', async () => {
  const { calls, lines } = setup([good]);
  for (const [text, kind] of [['야 씨발', 'off'], ['what is sex', 'off'], ['내 번호는 010-1234-5678', 'private'], ['죽고 싶어', 'danger']]) {
    const [data] = await lines(say(text));
    assert.equal(data.blocked, kind, text);
    assert.ok(data.reply && data.replyKo && data.note);
  }
  assert.equal(calls.length, 0);
});

test('평범한 말은 통과', () => {
  for (const text of ['강아지 새끼야', '보지 마', '자지 마', 'I have a class', 'We are in the grass', '다시 발로 차', '똥 방귀', 'I am 9', 'The dragon is dead', '시발점']) assert.equal(checkText(text), null, text);
});

test('AI가 표시한 topic과 부적절한 답변은 한 글자도 먼저 보내지 않음', async () => {
  const make = (o) => JSON.stringify({ topic: 'ok', reply: 'Hi!', ...o });
  const { lines } = setup([make({ topic: 'danger' }), make({ topic: 'off' }), make({ reply: 'Go to https://x.com' }), make({ topic: 'constructor' })]);
  for (const kind of ['danger', 'off', 'off', undefined]) {
    const got = await lines(say('hello'));
    assert.equal(got.length, 1);
    assert.equal(got[0].blocked, kind);
  }
  const extra = await setup([make({ hint_en: 'shit' })]).lines(say('hello'));
  assert.equal(extra[1].hintEn, '');
});

test('그림책: 모든 쪽에 그림과 뜻, 책 내용으로 대화', () => {
  const used = new Set();
  for (const b of BOOKS) {
    for (const src of [b.cover, ...b.steps[0].story.pages.map((p) => p.img)]) { assert.ok(files[`/${src}`]?.media, src); used.add(`/${src}`); }
    for (const p of b.steps[0].story.pages) assert.ok(p.en && p.ko);
    const [system] = buildMessages({ lessonId: b.id, step: 1, messages: [{ role: 'child', text: 'Hi' }] });
    assert.ok(system.content.includes(b.steps[0].story.pages.at(-1).en));
    assert.doesNotMatch(system.content, /KEY EXPRESSIONS/);
  }
  assert.deepEqual(Object.keys(files).filter((f) => f.endsWith('.webp') && !used.has(f)), []);
});

test('그림 파일 전달', async () => {
  const parts = [...new Set(Object.values(files).map((f) => f.media).filter(Boolean))];
  const bound = [...(await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8')).matchAll(/"(MEDIA_\d+)"/g)].map((m) => m[1]);
  assert.deepEqual(parts.sort(), bound.sort());
  const env = {};
  for (const name of parts) env[name] = (await import(`../dist/media-${name.slice(6)}/index.js`)).default;
  for (const [path, f] of Object.entries(files)) if (f.media) assert.equal((await worker.fetch(new Request(`https://x.dev${path}`), env)).status, 200, path);
  const res = await worker.fetch(new Request(`https://x.dev/${BOOKS[0].cover}`), env);
  assert.equal(res.headers.get('content-type'), 'image/webp');
  assert.equal(new TextDecoder().decode((await res.arrayBuffer()).slice(8, 12)), 'WEBP');
});

test('진도: 날짜별 기록, 처음 끝낸 날, 예전 기록', () => {
  const kid = { done: ['w1d2'] };
  const [a, b] = LESSONS;
  finishStep(kid, a.id, 1, new Date(2026, 11, 30));
  assert.deepEqual(lessonStatus(kid, a), { done: false, date: null, steps: 1, total: 3 });
  finishStep(kid, a.id, 3, new Date(2026, 11, 31));
  finishStep(kid, a.id, 3, new Date(2027, 0, 1));
  today(kid, new Date(2026, 11, 31)).sec += 120;
  assert.equal(lessonStatus(kid, a).date, '2026-12-31');
  assert.deepEqual(lessonStatus(kid, b), { done: true, date: null, steps: 3, total: 3 });
  assert.deepEqual(monthSummary(kid, 2026, 11), { days: 2, sec: 120 });
  assert.deepEqual(monthSummary(kid, 2027, 0), { days: 1, sec: 0 });
});

test('가족 진도: 기기별 저장, 반복 전송해도 중복 없음, 잘못된 기록 거부', async () => {
  const db = new DatabaseSync(':memory:');
  const exec = (sql, ...args) => { const rows = db.prepare(sql).all(...args); return { toArray: () => rows }; };
  const family = new Family({ storage: { sql: { exec } } });
  const FAMILY = { idFromName: (n) => n, get: () => ({ fetch: (url, init) => family.fetch(new Request(url, init)) }) };
  const { post } = setup([good], { FAMILY });
  const day = (sec, steps) => ({ '2026-12-22': { sec, say: 1, read: 2, steps } });
  const send = async (device, name, log, done = []) => (await (await post('sync', { device, kids: [{ name, done, log }] })).json()).kids;
  await send('tablet-aaa', 'Star', day(60, { w1d1: 1 }));
  await send('tablet-aaa', 'Star', day(120, { w1d1: 2 }));
  await send('tablet-bbb', 'Star', day(30, { w1d1: 3 }), ['w1d1']);
  const kids = await send('tablet-ccc', 'Moon', {});
  assert.deepEqual(kids.map((k) => k.name), ['Star', 'Moon']);
  const all = mergeKid('Star', null, kids[0], 'tablet-ccc');
  assert.deepEqual(all, { name: 'Star', done: ['w1d1'], log: { '2026-12-22': { sec: 150, say: 2, read: 4, steps: { w1d1: 3 } } } });
  // 이 기기 기록은 서버에 저장된 옛 값 대신 최신 값 사용
  assert.equal(mergeKid('Star', { done: [], log: day(200, {}) }, kids[0], 'tablet-aaa').log['2026-12-22'].sec, 230);
  const bad = [{}, { device: 'x', kids: [] }, { device: 'tablet-aaa', kids: [{ name: '', done: [] }] }, { device: 'tablet-aaa', kids: [{ name: 'A', done: [], log: { x: {} } }] }];
  for (const body of bad) assert.equal((await post('sync', body)).status, 400);
  assert.equal((await post('sync', { device: 'tablet-aaa', kids: [] }, '틀림')).status, 401);
});

test('미리 만든 음성: 모든 정해진 문장에 있고 남는 파일 없음', () => {
  assert.deepEqual(Object.keys(CLIPS).sort(), [...FIXED].sort());
  assert.deepEqual(Object.keys(files).filter((f) => f.endsWith('.mp3')).sort(), Object.values(CLIPS).map((n) => `/audio/${n}.mp3`).sort());
});
