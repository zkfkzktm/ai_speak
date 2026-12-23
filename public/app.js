// 화면과 음성 처리. 학습 기록은 이 기기(localStorage)에 저장하고 진도만 가족 저장소와 동기화
import { WEEK, LESSONS } from './curriculum.js';
import { BOOKS } from './books.js';
import { dayKey, finishStep, lessonStatus, mergeKid, minutes, monthSummary, today } from './progress.js';
import * as mic from './mic.js';
import * as voice from './voice.js';

const app = document.getElementById('app');

// ---------- 저장 ----------
const load = () => {
  try { return JSON.parse(localStorage.getItem('aispeak')) ?? {}; } catch { return {}; }
};
const store = { kids: [], code: '', slow: false, wait: 2, speaker: voice.DEVICE, me: '', family: [], synced: '', ...load() };
store.device ??= crypto.randomUUID();
const save = () => localStorage.setItem('aispeak', JSON.stringify(store));
let kid = null; // { name, done: [수업 id], phrases: [{ ko, en }], log: 날짜별 기록(progress.js) }
navigator.storage?.persist?.().catch(() => {}); // 기록이 자동 정리되지 않게 요청

// ---------- 화면 도우미 ----------
function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}
const button = (label, onclick, className = '') => h('button', { type: 'button', onclick, className }, label);

// 화면 이동 시 증가. 이전 화면의 늦은 응답 무시용
let screenId = 0;
function show(...children) {
  screenId++;
  onSync = () => {};
  mic.cancel();
  voice.stop();
  app.replaceChildren(...children.flat().filter(Boolean));
}

// ---------- 말하기 ----------
voice.setup({
  fetchAudio: (text, name) => request('api/speak', JSON.stringify({ text, voice: name })),
  getVoice: () => store.speaker,
});
const speak = (text, slow = store.slow) => voice.speak(text, slow);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 서버 ----------
async function request(path, body, signal, keepalive = false) {
  const signals = [AbortSignal.timeout(25000), ...(signal ? [signal] : [])];
  const res = await fetch(path, { method: 'POST', headers: { 'x-family-code': encodeURIComponent(store.code) }, body, keepalive, signal: AbortSignal.any(signals) });
  if (res.ok) return res;
  const { error } = await res.json().catch(() => ({}));
  if (error === 'family_code') codeScreen();
  throw new Error(error);
}
const api = async (...args) => (await request(...args)).json();

// AI 대답 받기. first: 먼저 읽어줄 문장, done: 번역과 힌트까지 전체
function askTutor(body, signal) {
  const first = Promise.withResolvers();
  const done = (async () => {
    const res = await request('api/chat', JSON.stringify(body), signal);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const { value, done: end } = await reader.read();
      if (end) throw new Error('ai_failed');
      buffer += value;
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        const data = JSON.parse(line);
        first.resolve(data);
        if (data.done) return data;
      }
    }
  })();
  done.catch(first.reject);
  first.promise.catch(() => {});
  return { first: first.promise, done };
}

const ERRORS = {
  no_family_code: '부모님께: 서버에 가족 암호(FAMILY_CODE)를 설정해 주세요.',
  too_fast: '조금 쉬었다가 다시 해 볼까요?',
  daily_limit: '오늘은 정말 많이 했어요! 내일 또 만나요.',
  mic_silent: '마이크 소리가 안 들어와요. 브라우저를 완전히 닫았다가 다시 열어 주세요.',
  NotAllowedError: '마이크를 허용해 주세요.',
  NotFoundError: '마이크를 찾을 수 없어요.',
  NotSupportedError: '마이크는 https 주소에서만 쓸 수 있어요.',
};
const explain = (err, fallback) => ERRORS[err.message] ?? ERRORS[err.name] ?? fallback;

// ---------- 가족 진도 동기화 ----------
let onSync = () => {}; // 다른 기기 기록이 도착하면 화면 갱신. 화면이 바뀌면 초기화
let syncing = null;
let again = false;
async function sync(keepalive = false) {
  if (!store.code) return;
  if (syncing) { again = true; return syncing.then(() => {}, () => {}); }
  // 지난 동기화 날짜부터만 전송
  const from = store.synced;
  const to = dayKey();
  const kids = store.kids.map((k) => ({ name: k.name, done: k.done, log: Object.fromEntries(Object.entries(k.log ?? {}).filter(([day]) => day >= from)) }));
  syncing = request('api/sync', JSON.stringify({ device: store.device, kids }), undefined, keepalive).then((res) => res.json());
  try {
    store.family = (await syncing).kids;
    store.synced = to;
    save();
    onSync();
  } catch { /* 다음 동기화 때 다시 전송 */ }
  syncing = null;
  if (again) { again = false; sync(); }
}

// 이 기기와 다른 기기의 아이 목록, 합친 기록
const people = () => {
  const names = [...new Set([...store.kids, ...store.family].map((k) => k.name))];
  return names.map((name) => mergeKid(name, store.kids.find((k) => k.name === name), store.family.find((k) => k.name === name), store.device));
};
const record = () => people().find((p) => p.name === kid.name);

// ---------- 공부 시간 ----------
// 수업 화면이 켜져 있고 90초 안에 말하거나 누른 경우만 계산
let studying = false;
let lastActive = 0;
const active = () => { lastActive = Date.now(); };
document.addEventListener('pointerdown', active, true);
document.addEventListener('keydown', active, true);
setInterval(() => {
  if (!studying || document.hidden || Date.now() - lastActive > 90000) return;
  today(kid).sec += 10;
  save();
}, 10000);
function count(kind) {
  active();
  today(kid)[kind]++;
  save();
}

// 손을 안 대고 대화하는 동안 화면 꺼짐 방지
let wakeLock = null;
async function keepAwake() {
  if (wakeLock && !wakeLock.released) return;
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* 지원하지 않는 기기 */ }
}
function rest() {
  studying = false;
  mic.close();
  wakeLock?.release();
  wakeLock = null;
}

// ---------- 가족 암호 ----------
// 처음 접속할 때와 부모님 화면에 들어갈 때 사용
function codeScreen({ title = '🔑 가족 암호를 입력해 주세요', note = '이 태블릿에서 처음 한 번만 입력하면 돼요. 대문자와 띄어쓰기는 상관없어요.', next = start, back } = {}) {
  rest();
  const input = h('input', { type: 'text', placeholder: '가족 암호', ariaLabel: '가족 암호', autocapitalize: 'none', autocomplete: 'off', spellcheck: false, maxLength: 60 });
  input.setAttribute('autocorrect', 'off');
  const go = h('button', { className: 'primary' }, '들어가기');
  const status = h('p', { className: 'status', role: 'alert' });
  const submit = async (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    const code = input.value.trim();
    go.disabled = true;
    status.textContent = '확인하는 중...';
    try {
      const res = await fetch('api/check', { method: 'POST', headers: { 'x-family-code': encodeURIComponent(code) } });
      if (res.ok) { store.code = code; save(); return next(); }
      const { error } = await res.json().catch(() => ({}));
      status.textContent = error === 'family_code' ? '암호가 달라요. 글자를 다시 확인해 주세요.' : ERRORS[error] ?? '잠시 뒤 다시 해 주세요.';
    } catch {
      status.textContent = '인터넷 연결을 확인해 주세요.';
    }
    go.disabled = false;
  };
  show(
    h('div', { className: 'row' }, back && button('←', back), h('h1', { className: 'grow' }, title)),
    h('form', { className: 'row type', onsubmit: submit }, input, go),
    status,
    h('p', { className: 'soft' }, note),
  );
}

// ---------- 들어가기 ----------
// 이름을 적으면 그 아이의 화면만 표시. 다른 아이 이름은 보여주지 않음
const plain = (name) => name.normalize('NFC').toLowerCase().replace(/\s+/g, '');
const findName = (name) => {
  const names = people().map((p) => p.name);
  return names.find((n) => n === name) ?? names.find((n) => plain(n) === plain(name));
};

function enter(name) {
  kid = store.kids.find((k) => k.name === name);
  if (!kid) { kid = { name, done: [], phrases: [] }; store.kids.push(kid); }
  store.me = name;
  save();
  homeScreen();
  sync();
}

function start() {
  if (store.kids.some((k) => k.name === store.me)) enter(store.me);
  else loginScreen();
}

function loginScreen(typed = '') {
  rest();
  kid = null;
  store.me = '';
  save();
  const input = h('input', { type: 'text', value: typed, placeholder: '별명 (예: Star)', maxLength: 12, ariaLabel: '별명', autocapitalize: 'none', autocomplete: 'off', spellcheck: false });
  input.setAttribute('autocorrect', 'off');
  const go = h('button', { className: 'primary' }, '들어가기');
  const status = h('p', { className: 'status', role: 'status' });
  const ready = sync(); // 다른 기기에서 만든 별명도 찾기 위해 미리 받아 둠
  const submit = async (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    const id = screenId;
    if (!findName(name)) {
      go.disabled = true;
      status.textContent = '찾는 중...';
      await Promise.race([ready, sleep(4000)]);
      if (id !== screenId) return;
    }
    const found = findName(name);
    if (found) enter(found);
    else newNameScreen(name);
  };
  show(
    h('div', { className: 'pic center-text' }, '🤖'),
    h('h1', { className: 'center-text' }, '안녕! 별명을 적어 주세요'),
    h('form', { className: 'row type', onsubmit: submit }, input, go),
    status,
    h('p', { className: 'soft' }, '진짜 이름 대신 영어 별명을 써 주세요. AI와 이야기할 때도 별명을 써요.'),
    h('div', { className: 'row' }, button('👨‍👩‍👧 부모님 화면', parentScreen)),
  );
}

// 철자를 틀려서 새 기록이 생기는 것 방지
function newNameScreen(name) {
  show(h('div', { className: 'stage card' },
    h('div', { className: 'pic' }, '👋'),
    h('h1', {}, name),
    h('p', {}, '처음 보는 별명이에요. 전에 쓰던 별명이 있으면 철자를 다시 확인해 주세요.'),
    h('div', { className: 'row center' },
      button('← 다시 쓰기', () => loginScreen(name)),
      button('새로 시작하기', () => enter(name), 'primary'))));
}

// 모든 아이의 진도. 가족 암호를 다시 확인
function parentScreen() {
  codeScreen({
    title: '👨‍👩‍👧 부모님 화면',
    note: '가족 암호를 입력하면 모든 아이의 진도를 볼 수 있어요.',
    back: () => loginScreen(),
    next: async () => {
      const id = screenId;
      await Promise.race([sync(), sleep(4000)]);
      if (id !== screenId) return;
      const [first] = people();
      if (first) progressScreen(first.name);
      else loginScreen();
    },
  });
}

// ---------- 홈 ----------
// 누르면 들려주고 바로 선택
function voiceScreen() {
  const list = h('div', { className: 'list' });
  const draw = () => {
    const item = (id) => button('', () => {
      store.speaker = id;
      save();
      draw();
      speak("Hi! I'm your English friend. What do you like?");
    }, `lesson${store.speaker === id ? ' picked' : ''}`);
    const add = (id, name, detail) => {
      const el = item(id);
      el.append(h('span', { className: 'grow' }, h('h2', {}, name), h('div', { className: 'soft' }, detail)), h('span', {}, store.speaker === id ? '✅' : '🔊'));
      return el;
    };
    list.replaceChildren(
      add(voice.DEVICE, '태블릿 기본', '태블릿 설정에서 고른 목소리'),
      ...voice.deviceVoices().map((v) => add(v.id, v.name, `태블릿에 설치됨 · ${v.lang}`)),
      ...voice.VOICES.map((v) => add(v.id, v.name, 'AI 음성 · 하루 사용량 제한')),
    );
  };
  draw();
  show(
    h('div', { className: 'row' }, button('←', homeScreen), h('h1', { className: 'grow' }, '🗣️ 목소리 고르기')),
    h('p', { className: 'soft' }, 'AI와 대화할 때 쓰는 목소리예요. 책과 따라 말하기는 항상 하트 목소리로 읽어요.'),
    list,
  );
  // 음성 목록이 늦게 준비되는 기기 대응
  const id = screenId;
  window.speechSynthesis?.addEventListener?.('voiceschanged', () => { if (id === screenId) draw(); });
}

function homeScreen() {
  rest();
  const mine = record();
  show(
    h('div', { className: 'row' },
      h('h1', { className: 'grow' }, `${kid.name}의 ${WEEK.number}주차`),
      h('span', { className: 'big' }, `⭐ ${mine.done.length}`),
      button('📊 진도', () => progressScreen(kid.name)),
      button('🗣️ 목소리', voiceScreen),
      button('나가기', () => loginScreen())),
    h('button', { className: 'lesson books', onclick: booksScreen }, h('span', { className: 'icon' }, '📚'),
      h('span', { className: 'grow' }, h('h2', {}, '그림책 읽기'), h('div', { className: 'soft' }, `${BOOKS.length}권 중 ${BOOKS.filter((b) => lessonStatus(mine, b).done).length}권 읽었어요`)), '→'),
    h('p', { className: 'soft' }, WEEK.title),
    h('div', { className: 'list' }, LESSONS.map((l) => h('button', { className: 'lesson', onclick: () => stepScreen(l, 0) },
      h('span', { className: 'icon' }, l.icon),
      h('span', { className: 'grow' }, h('div', { className: 'soft' }, `${l.day}일차`), h('h2', {}, l.title)),
      mark(mine, l)))),
  );
  onSync = homeScreen;
}

function mark(who, lesson) {
  const { done, steps, total } = lessonStatus(who, lesson);
  return done ? h('span', { className: 'icon' }, '⭐') : h('span', { className: 'soft' }, steps ? `${steps}/${total}` : '');
}

// ---------- 그림책 ----------
const LEVELS = { 1: '쉬워요', 2: '보통이에요', 3: '도전!' };
const outside = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
const license = (b) => h('p', { className: 'soft' }, ...(b.weaver
  ? [`${b.credit}. `, outside(b.link, 'Pratham Books StoryWeaver'), ' 그림책을 쉬운 영어로 고쳤어요. ', outside('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')]
  : [`${b.credit}. 쉬운 영어로 새로 썼어요. 그림: Microsoft Fluent Emoji (MIT)`]));

function booksScreen() {
  rest();
  const mine = record();
  show(
    h('div', { className: 'row' }, button('←', homeScreen), h('h1', { className: 'grow' }, '📚 그림책')),
    [1, 2, 3].map((level) => [
      h('h2', {}, `${'🌱'.repeat(level)} ${LEVELS[level]}`),
      h('div', { className: 'shelf' }, BOOKS.filter((b) => b.level === level).map((b) => h('button', { className: 'book', onclick: () => stepScreen(b, 0) },
        h('img', { src: b.cover, alt: '', loading: 'lazy' }),
        h('strong', {}, b.title), h('span', { className: 'soft' }, b.ko), mark(mine, b)))),
    ]).flat(),
    h('p', { className: 'soft' }, '작가와 출처는 책을 다 읽으면 나와요.'),
  );
}

// ---------- 진도 ----------
const WEEKDAYS = '일월화수목금토';
const shortDate = (key) => { const [, m, d] = key.split('-').map(Number); return `${m}/${d}`; };

function progressScreen(name, year = new Date().getFullYear(), month = new Date().getMonth(), picked = dayKey(), fresh = true) {
  rest();
  const list = kid ? [record()] : people(); // 아이는 자기 기록만
  const who = list.find((p) => p.name === name);
  const go = (y, m, d = picked) => progressScreen(name, y, m, d, false);
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0).getDate();
  const sum = monthSummary(who, year, month);
  const doneOf = (list) => list.filter((l) => lessonStatus(who, l).done).length;
  const tile = (value, label) => h('div', { className: 'tile' }, h('strong', {}, value), h('span', { className: 'soft' }, label));

  const days = Array.from({ length: last }, (_, i) => {
    const key = dayKey(new Date(year, month, i + 1));
    const entry = who.log?.[key];
    const cell = button('', () => go(year, month, key), `day${entry ? ' studied' : ''}${key === picked ? ' chosen' : ''}`);
    cell.append(h('b', {}, i + 1), h('small', {}, entry ? minutes(entry.sec) : ''));
    cell.ariaLabel = `${month + 1}월 ${i + 1}일 ${entry ? `공부 ${minutes(entry.sec)}` : '기록 없음'}`;
    return cell;
  });

  const [py, pm, pd] = picked.split('-').map(Number);
  const entry = who.log?.[picked];
  const studied = [...LESSONS, ...BOOKS].filter((l) => entry?.steps[l.id]);
  const titleOf = (l) => `${l.icon} ${l.book ? `그림책 「${l.ko}」` : `${l.day}일차 ${l.title}`}`;
  const line = (l) => {
    const s = lessonStatus(who, l);
    const text = s.done ? `⭐ ${s.date ? shortDate(s.date) : '완료'}` : s.steps ? `${s.steps}/${s.total} 활동` : '아직';
    return h('div', { className: 'row line' }, h('span', { className: 'grow' }, titleOf(l)), h('span', { className: s.done || s.steps ? '' : 'soft' }, text));
  };

  show(
    h('div', { className: 'row' }, button('←', () => (kid ? homeScreen() : loginScreen())), h('h1', { className: 'grow' }, '📊 진도')),
    !kid && h('div', { className: 'row' }, list.map((k) => button(`😀 ${k.name}`, () => progressScreen(k.name, year, month, picked, false), k === who ? 'picked' : ''))),
    h('div', { className: 'tiles' },
      tile(`${doneOf(LESSONS)}/${LESSONS.length}`, `${WEEK.number}주차 수업`), tile(`${doneOf(BOOKS)}/${BOOKS.length}`, '그림책'),
      tile(`${sum.days}일`, `${month + 1}월에 공부한 날`), tile(minutes(sum.sec), `${month + 1}월 공부 시간`)),
    h('div', { className: 'card' },
      h('div', { className: 'row' }, button('◀', () => go(first.getMonth() ? year : year - 1, (month + 11) % 12)),
        h('h2', { className: 'grow center-text' }, `${year}년 ${month + 1}월`), button('▶', () => go(month === 11 ? year + 1 : year, (month + 1) % 12))),
      h('div', { className: 'calendar' }, [...WEEKDAYS].map((w) => h('span', { className: 'soft' }, w)),
        Array.from({ length: first.getDay() }, () => h('span')), days)),
    h('div', { className: 'card detail' },
      h('h2', {}, `${pm}월 ${pd}일 (${WEEKDAYS[new Date(py, pm - 1, pd).getDay()]})`),
      entry
        ? [h('p', {}, `⏱️ ${minutes(entry.sec)} · 💬 대화에서 말하기 ${entry.say}번 · 🎤 따라 읽기 ${entry.read}번`),
          ...studied.map((l) => h('div', { className: 'row line' }, h('span', { className: 'grow' }, titleOf(l)),
            h('span', {}, entry.steps[l.id] >= l.steps.length ? '⭐ 끝냄' : `${entry.steps[l.id]}/${l.steps.length} 활동`)))]
        : h('p', { className: 'soft' }, '공부 기록이 없어요.')),
    h('div', { className: 'card detail' }, h('h2', {}, `${WEEK.number}주차 수업`), LESSONS.map(line)),
    h('div', { className: 'card detail' }, h('h2', {}, '그림책'), BOOKS.map(line)),
    h('p', { className: 'soft' }, '모든 기기의 기록을 합쳐서 보여요. ⭐ 옆 날짜는 처음 끝낸 날이에요.'),
  );
  if (fresh) { onSync = () => progressScreen(name, year, month, picked, false); sync(); }
}

// ---------- 수업 ----------
function stepScreen(lesson, index) {
  if (index >= lesson.steps.length) return doneScreen(lesson);
  const step = lesson.steps[index];
  studying = true;
  active();
  const next = () => { finishStep(kid, lesson.id, index + 1); save(); stepScreen(lesson, index + 1); sync(); };
  const slow = button('', () => { store.slow = !store.slow; save(); label(); });
  const label = () => { slow.textContent = store.slow ? '🐢 천천히' : '🐇 보통'; };
  label();
  const header = h('div', { className: 'row' },
    button('🏠', lesson.book ? booksScreen : homeScreen),
    h('h2', { className: 'grow' }, `${step.icon} ${step.title}`),
    h('span', { className: 'soft' }, `${index + 1} / ${lesson.steps.length}`),
    slow);
  header.firstChild.ariaLabel = '나가기';
  if (step.type === 'chat') return chatStep(header, lesson, index, step, next);
  if (step.type === 'story') return cardStep(header, step.story.pages, next);
  const review = step.withReview ? kid.phrases.slice(-5) : [];
  return cardStep(header, [...step.lines, ...review], next);
}

// 음성 인식이 숫자로 적는 경우 통일
const NUMBERS = { zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' };
const words = (s) => s.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).map((w) => w.replace(/^'+|'+$/g, '')).filter(Boolean).map((w) => NUMBERS[w] ?? w);

// 문장 카드 한 장씩 듣고 따라 읽기 (repeat, story 공용)
function cardStep(header, cards, next, i = 0) {
  const card = cards[i];
  const status = h('p', { className: 'status' });
  const sentence = h('p', { className: card.en.length > 60 ? 'big long' : 'big' }, card.en);
  const ko = h('p', { className: 'soft', hidden: true }, card.ko);
  const last = i === cards.length - 1;
  const label = '🎤 따라 읽기';
  const read = button(label, async () => {
    if (read.classList.contains('on')) return mic.flush();
    const id = screenId;
    voice.stop();
    read.classList.add('on');
    read.textContent = '🎙️ 마이크 켜는 중';
    status.textContent = '';
    try {
      await mic.open();
      if (id !== screenId) return;
      read.textContent = '👂 말해 보세요! 다 말하면 눌러요';
      // 쉬는 동안 미리 확인. 다시 말하면 버리고, 모든 단어가 들렸으면 3초를 기다리지 않고 끝냄
      let early = null;
      const audio = await mic.listen({
        silenceMs: 3000,
        idleMs: 8000,
        maxMs: 25000,
        keep: true,
        onPause: (wav) => {
          const mine = early = api('api/listen?lang=en', wav).then((d) => d.text);
          mine.then((t) => {
            const heard = new Set(words(t));
            if (mine === early && id === screenId && words(card.en).every((w) => heard.has(w))) mic.flush();
          }).catch(() => { if (mine === early) early = null; });
        },
        onResume: () => { early = null; },
        onLevel: (rms) => read.style.setProperty('--level', Math.min(1, Math.sqrt(rms) * 2.5).toFixed(2)),
      });
      if (id !== screenId) return;
      read.textContent = '🤔 확인하는 중';
      const text = audio instanceof Blob ? await (early ?? api('api/listen?lang=en', audio).then((d) => d.text)) : '';
      if (id !== screenId) return;
      if (!text || !grade(text)) status.textContent = '잘 못 들었어요. 한 번 더 말해 볼까요?';
    } catch (err) {
      if (id === screenId) status.textContent = explain(err, '연결이 잘 안 됐어요. 한 번 더 해 볼까요?');
    }
    read.classList.remove('on');
    read.textContent = label;
  }, 'mic en');
  const grade = (text) => {
    const heard = new Set(words(text));
    let hits = 0;
    const parts = card.en.split(' ').map((w) => {
      const hit = words(w).every((x) => heard.has(x));
      if (hit) hits++;
      return h('span', { className: hit ? 'hit' : 'miss' }, `${w} `);
    });
    if (!hits) return false;
    count('read');
    sentence.replaceChildren(...parts);
    status.textContent = hits / parts.length >= 0.7 ? '🎉 아주 잘했어요!' : `👍 좋아요! 이렇게 들렸어요: "${text}"`;
    return true;
  };
  // 듣는 중에 태블릿 목소리가 녹음되지 않게 취소
  const play = (slow) => { mic.cancel(); speak(card.en, slow); };
  const picture = card.pic || card.img; // 이야기 쪽
  show(header,
    h('div', { className: 'stage card' },
      card.pic && h('div', { className: 'pic' }, card.pic), card.img && h('img', { className: 'page', src: card.img, alt: '' }), sentence, ko,
      h('div', { className: 'row center' },
        button('🔊 듣기', () => play()),
        picture && button('▶️ 끝까지 듣기', () => readAll(header, cards, next, i)),
        button('🐢 천천히 듣기', () => play(true)),
        button('🇰🇷 뜻', () => { ko.hidden = !ko.hidden; })),
      status),
    h('div', { className: 'row' },
      button('←', () => cardStep(header, cards, next, i - 1)),
      read,
      button(last ? '다음 활동 →' : '다음 →', () => (last ? next() : cardStep(header, cards, next, i + 1)), 'primary')));
  const back = app.lastChild.firstChild;
  back.ariaLabel = '이전';
  back.disabled = i === 0;
  speak(card.en);
  if (!last) {
    voice.prepare(cards[i + 1].en);
    if (cards[i + 1].img) new Image().src = cards[i + 1].img;
  }
}

// 책을 지금 쪽부터 끝까지 자동으로 읽어주기
async function readAll(header, cards, next, i) {
  const back = () => { rest(); studying = true; cardStep(header, cards, next, i); };
  const image = h('img', { className: 'page', alt: '' });
  const pic = h('div', { className: 'pic' });
  const sentence = h('p', {});
  const ko = h('p', { className: 'soft' });
  const place = h('span', { className: 'soft' });
  show(header,
    h('div', { className: 'stage card' }, pic, image, sentence, ko, place),
    h('div', { className: 'row' }, button('⏸️ 멈추기', back, 'mic en')));
  const id = screenId;
  onHide = () => { if (id === screenId) back(); };
  keepAwake();
  for (;;) {
    const card = cards[i];
    pic.textContent = card.pic ?? '';
    pic.hidden = !card.pic;
    image.hidden = !card.img;
    if (card.img) image.src = card.img;
    sentence.className = `reading ${card.en.length > 60 ? 'big long' : 'big'}`;
    sentence.textContent = card.en;
    ko.textContent = card.ko;
    place.textContent = `${i + 1} / ${cards.length}`;
    if (cards[i + 1]) { voice.prepare(cards[i + 1].en); if (cards[i + 1].img) new Image().src = cards[i + 1].img; }
    active();
    await speak(card.en);
    if (id !== screenId) return;
    await sleep(1200);
    if (id !== screenId) return;
    if (i === cards.length - 1) break;
    i++;
  }
  // 다 들은 뒤 첫 쪽부터 따라 읽기 또는 다음 활동
  rest();
  studying = true;
  show(header,
    h('div', { className: 'stage card' }, h('div', { className: 'pic' }, '👏'), h('h2', {}, '끝까지 잘 들었어요!'), h('p', {}, '이제 한 쪽씩 따라 읽어 볼까요?')),
    h('div', { className: 'row' },
      button('🔁 한 번 더 듣기', () => readAll(header, cards, next, 0)),
      button('🎤 따라 읽기', () => cardStep(header, cards, next), 'mic en'),
      button('다음 활동 →', next)));
}

// 자동 대화: AI가 말함 → 듣기 → 아이가 멈추면 글자로 변환 → AI 답 → 반복
function chatStep(header, lesson, index, step, next) {
  const messages = [{ role: 'ai', text: step.opener.en }];
  let hint = step.hint;
  let turns = 0;
  let idles = 0; // 연속으로 조용했던 횟수
  let blocks = 0; // 연속으로 제한된 횟수
  let misses = 0; // 연속으로 못 알아들은 횟수
  let run = 0; // 새 동작마다 증가. 이전 동작의 늦은 결과 무시용
  let state = '';
  let id;
  const stale = (r) => r !== run || id !== screenId;

  const log = h('div', { className: 'chat', ariaLive: 'polite' });
  const note = h('p', { className: 'status' });
  const face = h('span', { className: 'face' });
  const manual = () => store.wait === 'tap';
  const stateText = h('span', {});
  const bar = h('button', { type: 'button', className: 'orb', onclick: () => mic.flush() }, face, stateText);
  const add = (el) => { log.append(el); log.scrollTop = log.scrollHeight; };

  const STATES = {
    speak: ['🤖', '듣고 있어 봐요'],
    listen: ['👂', '이제 말해 보세요! 영어도 한국말도 좋아요'],
    hear: ['🎙️', '듣고 있어요. 다 말했으면 여기를 눌러요!'],
    think: ['🤖', '음~ 그렇구나!'],
    pause: ['😴', '잠깐 쉬는 중'],
  };
  const setState = (value) => {
    if (state === value) return;
    state = value;
    [face.textContent, stateText.textContent] = STATES[value === 'listen' && manual() ? 'hear' : value];
    bar.dataset.state = value;
    bar.style.setProperty('--level', 0);
    pauseBtn.textContent = value === 'pause' ? '▶️ 계속하기' : '⏸️ 잠깐 멈춤';
    pauseBtn.classList.toggle('primary', value === 'pause');
    bar.disabled = !['listen', 'hear'].includes(value);
    hintBtn.disabled = value === 'think';
  };

  const pause = (text = '') => {
    run++;
    mic.cancel();
    voice.stop();
    note.textContent = text;
    setState('pause');
  };

  // 문장을 읽어주고 이어서 듣기
  async function say(text, slow, until) {
    const r = ++run;
    mic.cancel();
    setState('speak');
    const ready = mic.open();
    ready.catch(() => {});
    await speak(text, slow);
    if (stale(r)) return;
    try {
      await ready;
      await until?.catch(() => {}); // 번역과 힌트가 다 온 뒤 듣기
      await sleep(250); // 태블릿 소리의 울림이 녹음되지 않게
      if (!stale(r)) await hear(r);
    } catch (err) {
      if (!stale(r)) pause(explain(err, '마이크가 안 돼요. "계속하기"를 눌러 보세요.'));
    }
  }

  const ask = (text, signal) => askTutor({
    lessonId: lesson.id,
    step: index,
    messages: [...messages, { role: 'child', text }].slice(-20),
    review: kid.phrases.slice(-5).map((p) => p.en),
  }, signal);

  // 목소리 → 글자 → AI 대답을 한 번에 시작. 아이가 다시 말하면 취소
  function prepare(audio) {
    const abort = new AbortController();
    const text = api('api/listen', audio, abort.signal).then((data) => data.text);
    const chat = text.then((t) => (t && !abort.signal.aborted ? ask(t, abort.signal) : null));
    // 읽어줄 목소리도 미리 준비
    chat.then((c) => c?.first).then((d) => { if (d && !d.done && !abort.signal.aborted) voice.prepare(d.reply); }).catch(() => {});
    return { text, chat, cancel: () => abort.abort() };
  }

  async function hear(r) {
    let early = null;
    const drop = () => { early?.cancel(); early = null; };
    setState('listen');
    const listening = mic.listen({
      silenceMs: store.wait * 1000,
      manual: manual(),
      idleMs: 9000,
      onPause: (wav) => { drop(); early = prepare(wav); },
      onResume: drop,
      onLevel: (rms, speaking) => {
        setState(speaking ? 'hear' : 'listen');
        bar.style.setProperty('--level', Math.min(1, rms * 8).toFixed(2));
      },
    });
    let audio;
    try {
      audio = await listening;
    } catch (err) {
      drop();
      if (!stale(r)) pause(explain(err, '마이크가 안 돼요. "계속하기"를 눌러 보세요.'));
      return;
    }
    if (stale(r) || !audio) return drop();
    if (audio === 'idle') return quiet();
    idles = 0;
    setState('think');
    const ready = early ?? prepare(audio);
    let text;
    let chat;
    try {
      text = await ready.text;
      chat = await ready.chat;
    } catch (err) {
      if (!stale(r)) pause(explain(err, '연결이 잘 안 됐어요. "계속하기"를 눌러 다시 말해 봐요.'));
      return;
    }
    if (stale(r)) return ready.cancel();
    if (text) { misses = 0; return send(text, chat); }
    if (++misses >= 3) { misses = 0; return pause('잘 안 들려요. 조용한 곳에서 "계속하기"를 눌러 보세요.'); }
    note.textContent = '잘 못 들었어요. 한 번 더 말해 볼까요?';
    return hear(r);
  }

  // 아이가 오래 조용할 때: 힌트 → 격려 → 쉬기. AI 호출 없음
  function quiet() {
    idles++;
    if (idles === 1 && hint) return giveHint();
    if (idles <= 2) { note.textContent = '천천히 해도 돼요. 한국말로 말해도 괜찮아요!'; return say('Take your time!'); }
    idles = 0;
    pause('준비되면 "계속하기"를 눌러 주세요.');
  }

  function giveHint() {
    if (!hint) return void (note.textContent = '한국말로 말해도 괜찮아요!');
    note.textContent = `💡 ${hint.en}${hint.ko ? ` (${hint.ko})` : ''}`;
    say(`You can say: ${hint.en}`);
  }

  // 생각하는 중에는 읽어주기만 하고 진행 중인 답변 유지
  const replay = (text, slow) => (state === 'think' ? speak(text, slow) : say(text, slow));

  const aiBubble = (en, koText = '') => {
    const ko = h('p', { className: 'soft', hidden: true }, koText);
    add(h('div', { className: 'bubble ai' }, h('p', { className: 'en' }, en), ko,
      h('div', { className: 'row' },
        button('🔊 다시', () => replay(en)),
        button('🐢 천천히', () => replay(en, true)),
        button('🇰🇷 뜻', () => { ko.hidden = !ko.hidden; }))));
    return ko;
  };

  async function send(text, chat = ask(text)) {
    const r = ++run;
    mic.cancel();
    voice.stop();
    setState('think');
    note.textContent = '';
    const bubble = h('div', { className: 'bubble child' }, h('p', { className: 'en' }, text));
    add(bubble);
    const message = { role: 'child', text };
    let data;
    try {
      data = await chat.first;
    } catch (err) {
      bubble.remove();
      if (stale(r)) return;
      input.value = text;
      return pause(explain(err, '연결이 잘 안 됐어요. "보내기"를 눌러 다시 해 봐요.'));
    }
    if (stale(r)) return void bubble.remove();
    if (data.blocked) {
      // 제한된 말은 대화 기록과 내 표현에 남기지 않고, 하던 질문으로 복귀
      // 위험 신호는 잘못 들은 것일 수 있어 들린 문장 표시
      const danger = data.blocked === 'danger';
      if (!danger) bubble.firstChild.textContent = '🙊';
      aiBubble(data.reply, data.replyKo);
      note.textContent = data.note;
      if (danger || ++blocks >= 3) {
        blocks = 0;
        pause(danger ? `${data.note} (잘못 들었다면 "계속하기"를 눌러요.)` : data.note);
        speak(data.reply);
        return;
      }
      return say(`${data.reply} ${messages.at(-1).text}`);
    }
    blocks = 0;
    count('say');
    messages.push(message, { role: 'ai', text: data.reply });
    hint = null;
    const ko = aiBubble(data.reply);
    if (++turns === step.turns) {
      nextBtn.classList.add('primary');
      note.textContent = '🎉 잘했어요! 더 이야기해도 되고, 다음으로 가도 돼요.';
    }
    say(data.reply, undefined, chat.done);

    // 번역과 힌트는 AI가 말하는 동안 도착
    const rest = await chat.done.catch(() => null);
    if (!rest || id !== screenId) return;
    ko.textContent = rest.replyKo ?? '';
    hint = rest.hintEn && { en: rest.hintEn, ko: rest.hintKo };
    if (rest.saidEn) {
      message.text = rest.saidEn;
      bubble.append(h('div', { className: 'said' },
        h('p', { className: 'soft' }, '영어로는 이렇게 말해요'),
        h('p', { className: 'en' }, rest.saidEn),
        button('🔊 듣기', () => replay(rest.saidEn))));
      log.scrollTop = log.scrollHeight;
      kid.phrases = [...kid.phrases.filter((p) => p.en !== rest.saidEn), { ko: text, en: rest.saidEn }].slice(-30);
      save();
    }
  }

  const pauseBtn = button('', () => {
    if (state !== 'pause') return pause();
    note.textContent = '';
    idles = 0;
    keepAwake();
    say(messages.at(-1).text);
  });
  const hintBtn = button('💡 힌트', giveHint);
  const waitBtn = button('', () => { store.wait = { 1.5: 2, 2: 3, 3: 'tap', tap: 1.5 }[store.wait] ?? 2; save(); waitLabel(); });
  const waitLabel = () => { waitBtn.textContent = manual() ? '👆 눌러서 끝내기' : `⏱️ 자동 ${store.wait}초`; waitBtn.title = '말이 끝난 것을 아는 방법'; };
  waitLabel();
  const nextBtn = button('다음 활동 →', next);
  const input = h('input', {
    placeholder: '글자로 써도 돼요', maxLength: 300, autocomplete: 'off', ariaLabel: '글자로 말하기',
    onfocus: () => { if (state !== 'think' && state !== 'pause') pause(); },
  });
  const form = h('form', { className: 'row type grow', onsubmit: (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || state === 'think') return;
    input.value = '';
    input.blur();
    send(text);
  } }, input, h('button', {}, '보내기'));

  show(header, log, note, bar,
    h('div', { className: 'row center' }, pauseBtn, hintBtn, waitBtn, nextBtn),
    h('div', { className: 'row' }, form));
  id = screenId;
  onHide = () => { if (id === screenId && state !== 'pause') pause('준비되면 "계속하기"를 눌러 주세요.'); };
  keepAwake();
  aiBubble(step.opener.en, step.opener.ko);
  say(step.opener.en);
}

// 다른 앱으로 넘어가면 듣기 중지
let onHide = () => {};
document.addEventListener('visibilitychange', () => { if (document.hidden) { onHide(); sync(true); } });

function doneScreen(lesson) {
  rest();
  if (!kid.done.includes(lesson.id)) kid.done.push(lesson.id);
  save();
  const phrases = kid.phrases.slice(-5);
  show(h('div', { className: 'stage card' },
    h('div', { className: 'pic' }, '⭐'),
    h('h1', {}, 'Great job!'),
    h('p', {}, lesson.book ? `「${lesson.ko}」를 다 읽었어요!` : `${lesson.day}일차를 끝냈어요!`),
    lesson.book && license(lesson),
    phrases.length > 0 && h('div', { className: 'list' },
      h('p', { className: 'soft' }, '내가 말하고 싶었던 표현'),
      phrases.map((p) => button(`🔊 ${p.en}`, () => speak(p.en)))),
    button(lesson.book ? '다른 책 보기' : '처음으로', lesson.book ? booksScreen : homeScreen, 'primary')));
  speak('Great job!');
}

if (store.code) start();
else codeScreen();
