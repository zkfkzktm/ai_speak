import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApp } from '../server.js';
import { buildMessages, parseReply } from '../tutor.js';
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
