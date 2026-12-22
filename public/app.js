// 화면과 음성 처리. 학습 기록은 이 태블릿(localStorage)에만 저장
import { WEEK, LESSONS } from './curriculum.js';

const app = document.getElementById('app');
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

// ---------- 저장 ----------
const load = () => {
  try { return JSON.parse(localStorage.getItem('aispeak')) ?? {}; } catch { return {}; }
};
const store = { kids: [], code: '', slow: false, ...load() };
const save = () => localStorage.setItem('aispeak', JSON.stringify(store));
let kid = null; // { name, done: [수업 id], phrases: [{ ko, en }] }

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
  stopListening();
  window.speechSynthesis?.cancel();
  app.replaceChildren(...children.flat().filter(Boolean));
}

// ---------- 말하기 ----------
function speak(text, slow = store.slow) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = slow ? 0.6 : 0.85;
  const voice = synth.getVoices().find((v) => v.lang.replace('_', '-') === 'en-US');
  if (voice) u.voice = voice;
  synth.speak(u);
}

// ---------- 듣기 ----------
let recognizer = null;
function stopListening() {
  const r = recognizer;
  recognizer = null;
  r?.abort();
}

const MIC_ERRORS = {
  'not-allowed': '마이크를 허용해 주세요. (주소가 https인지도 확인)',
  'service-not-allowed': '이 브라우저에서는 음성 인식을 쓸 수 없어요.',
  'audio-capture': '마이크를 찾을 수 없어요.',
  network: '인터넷 연결을 확인해 주세요.',
};

function micButton(label, lang, status, onText) {
  const btn = button(label, () => {
    if (btn.classList.contains('on')) return recognizer?.stop();
    if (!Recognition) return void (status.textContent = '이 브라우저는 음성 인식이 안 돼요. 글자로 써 보세요.');
    stopListening();
    window.speechSynthesis?.cancel();
    const r = new Recognition();
    recognizer = r;
    let text = '';
    let error = '';
    r.lang = lang;
    r.interimResults = true;
    r.onresult = (e) => {
      text = [...e.results].map((x) => x[0].transcript).join(' ').trim();
      if (recognizer === r) status.textContent = text;
    };
    r.onerror = (e) => { error = e.error; };
    r.onend = () => {
      btn.classList.remove('on');
      btn.textContent = label;
      if (recognizer !== r) return;
      recognizer = null;
      if (text) { status.textContent = ''; onText(text); }
      else status.textContent = MIC_ERRORS[error] ?? '잘 못 들었어요. 한 번 더 말해 볼까요?';
    };
    btn.classList.add('on');
    btn.textContent = '👂 듣고 있어요';
    status.textContent = '';
    try { r.start(); } catch { r.onend(); }
  }, `mic ${lang.slice(0, 2)}`);
  return btn;
}

// ---------- 홈 ----------
function kidsScreen() {
  const input = h('input', { placeholder: '별명 (예: Star)', maxLength: 12, ariaLabel: '별명' });
  const add = (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    store.kids.push({ name, done: [], phrases: [] });
    save();
    kidsScreen();
  };
  show(
    h('h1', {}, '🤖 누가 공부할까요?'),
    h('div', { className: 'list' }, store.kids.map((k) => button(`😀 ${k.name}`, () => { kid = k; homeScreen(); }, 'lesson big'))),
    h('form', { className: 'row type', onsubmit: add }, input, h('button', {}, '추가')),
    h('p', { className: 'soft' }, '진짜 이름 대신 영어 별명을 써 주세요. AI와 이야기할 때도 별명을 써요.'),
  );
}

function homeScreen() {
  show(
    h('div', { className: 'row' },
      h('h1', { className: 'grow' }, `${kid.name}의 ${WEEK.number}주차`),
      h('span', { className: 'big' }, `⭐ ${kid.done.length}`),
      button('바꾸기', kidsScreen)),
    h('p', { className: 'soft' }, WEEK.title),
    h('div', { className: 'list' }, LESSONS.map((l) => h('button', { className: 'lesson', onclick: () => stepScreen(l, 0) },
      h('span', { className: 'icon' }, l.icon),
      h('span', { className: 'grow' }, h('div', { className: 'soft' }, `${l.day}일차`), h('h2', {}, l.title)),
      h('span', { className: 'icon' }, kid.done.includes(l.id) ? '⭐' : '')))),
  );
}

// ---------- 수업 ----------
function stepScreen(lesson, index) {
  if (index >= lesson.steps.length) return doneScreen(lesson);
  const step = lesson.steps[index];
  const next = () => stepScreen(lesson, index + 1);
  const slow = button('', () => { store.slow = !store.slow; save(); label(); });
  const label = () => { slow.textContent = store.slow ? '🐢 천천히' : '🐇 보통'; };
  label();
  const header = h('div', { className: 'row' },
    button('🏠', homeScreen),
    h('h2', { className: 'grow' }, `${step.icon} ${step.title}`),
    h('span', { className: 'soft' }, `${index + 1} / ${lesson.steps.length}`),
    slow);
  header.firstChild.ariaLabel = '홈으로';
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
  const sentence = h('p', { className: 'big' }, card.en);
  const ko = h('p', { className: 'soft', hidden: true }, card.ko);
  const last = i === cards.length - 1;
  const mic = micButton('🎤 따라 읽기', 'en-US', status, (text) => {
    const heard = new Set(words(text));
    let hits = 0;
    const parts = card.en.split(' ').map((w) => {
      const own = words(w);
      const hit = own.every((x) => heard.has(x));
      if (hit) hits++;
      return h('span', { className: hit ? 'hit' : 'miss' }, `${w} `);
    });
    sentence.replaceChildren(...parts);
    status.textContent = hits / parts.length >= 0.7 ? '🎉 아주 잘했어요!' : `👍 좋아요! 이렇게 들렸어요: "${text}"`;
  });
  show(header,
    h('div', { className: 'stage card' },
      card.pic && h('div', { className: 'pic' }, card.pic), sentence, ko,
      h('div', { className: 'row center' },
        button('🔊 듣기', () => speak(card.en)),
        button('🐢 천천히 듣기', () => speak(card.en, true)),
        button('🇰🇷 뜻', () => { ko.hidden = !ko.hidden; })),
      status),
    h('div', { className: 'row' },
      button('←', () => cardStep(header, cards, next, i - 1)),
      mic,
      button(last ? '다음 활동 →' : '다음 →', () => (last ? next() : cardStep(header, cards, next, i + 1)), 'primary')));
  const back = app.lastChild.firstChild;
  back.ariaLabel = '이전';
  back.disabled = i === 0;
  speak(card.en);
}

const CHAT_ERRORS = {
  no_api_key: '부모님께: 서버에 Ollama 키가 없어요. (.env 확인)',
  daily_limit: '오늘은 정말 많이 했어요! 내일 또 만나요.',
};

function chatStep(header, lesson, index, step, next) {
  const messages = [{ role: 'ai', text: step.opener.en }];
  let hint = step.hint;
  let turns = 0;
  let busy = false;
  let id;

  const log = h('div', { className: 'chat', ariaLive: 'polite' });
  const status = h('p', { className: 'status' });
  const nextBtn = button('다음 활동 →', next);
  const add = (el) => { log.append(el); log.scrollTop = log.scrollHeight; };

  const aiBubble = (en, koText) => {
    const ko = h('p', { className: 'soft', hidden: true }, koText);
    add(h('div', { className: 'bubble ai' }, h('p', { className: 'en' }, en), ko,
      h('div', { className: 'row' },
        button('🔊 다시', () => speak(en)),
        button('🐢 천천히', () => speak(en, true)),
        koText && button('🇰🇷 뜻', () => { ko.hidden = !ko.hidden; }))));
    speak(en);
  };

  const setBusy = (value) => {
    busy = value;
    for (const el of [enMic, koMic, hintBtn, ...form.children]) el.disabled = value;
    if (value) status.textContent = '🤖 생각하는 중...';
  };

  async function send(text) {
    if (busy) return;
    setBusy(true);
    const bubble = h('div', { className: 'bubble child' }, h('p', { className: 'en' }, text));
    add(bubble);
    messages.push({ role: 'child', text });
    try {
      const data = await callTutor({ lessonId: lesson.id, step: index, messages: messages.slice(-20), review: kid.phrases.slice(-5).map((p) => p.en) });
      if (id !== screenId) return;
      if (data.saidEn) {
        messages.at(-1).text = data.saidEn;
        bubble.append(h('div', { className: 'said' },
          h('p', { className: 'soft' }, '영어로는 이렇게 말해요'),
          h('p', { className: 'en' }, data.saidEn),
          button('🔊 듣기', () => speak(data.saidEn))));
        kid.phrases = [...kid.phrases.filter((p) => p.en !== data.saidEn), { ko: text, en: data.saidEn }].slice(-30);
        save();
      }
      messages.push({ role: 'ai', text: data.reply });
      hint = data.hintEn && { en: data.hintEn, ko: data.hintKo };
      status.textContent = '';
      aiBubble(data.reply, data.replyKo);
      if (++turns === step.turns) {
        nextBtn.classList.add('primary');
        status.textContent = '🎉 잘했어요! 더 이야기해도 되고, 다음으로 가도 돼요.';
      }
    } catch (err) {
      if (id !== screenId) return;
      messages.pop();
      bubble.remove();
      input.value = text;
      status.textContent = CHAT_ERRORS[err.message] ?? '연결이 잘 안 됐어요. "보내기"를 눌러 다시 해 봐요.';
    } finally {
      if (id === screenId) setBusy(false);
    }
  }

  const enMic = micButton('🎤 영어로 말하기', 'en-US', status, send);
  const koMic = micButton('🎤 한국말로 말하기', 'ko-KR', status, send);
  const hintBtn = button('💡 힌트', () => {
    if (!hint) return void (status.textContent = '한국말로 말해도 괜찮아요!');
    status.textContent = `💡 ${hint.en}${hint.ko ? ` (${hint.ko})` : ''}`;
    speak(hint.en);
  });
  const input = h('input', { placeholder: '글자로 써도 돼요', maxLength: 300, autocomplete: 'off', ariaLabel: '글자로 말하기' });
  const form = h('form', { className: 'row type', onsubmit: (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || busy) return;
    stopListening();
    input.value = '';
    send(text);
  } }, input, h('button', {}, '보내기'));

  show(header, log, status, h('div', { className: 'row' }, enMic, koMic), h('div', { className: 'row' }, hintBtn, h('div', { className: 'grow' }, form), nextBtn));
  id = screenId;
  aiBubble(step.opener.en, step.opener.ko);
}

async function callTutor(body) {
  for (;;) {
    const res = await fetch('api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-family-code': encodeURIComponent(store.code) },
      body: JSON.stringify(body),
    });
    if (res.ok) return res.json();
    const { error } = await res.json().catch(() => ({}));
    if (error !== 'family_code') throw new Error(error);
    const code = prompt('가족 암호를 입력해 주세요');
    if (code == null) throw new Error(error);
    store.code = code.trim();
    save();
  }
}

function doneScreen(lesson) {
  if (!kid.done.includes(lesson.id)) kid.done.push(lesson.id);
  save();
  const phrases = kid.phrases.slice(-5);
  show(h('div', { className: 'stage card' },
    h('div', { className: 'pic' }, '⭐'),
    h('h1', {}, 'Great job!'),
    h('p', {}, `${lesson.day}일차를 끝냈어요!`),
    phrases.length > 0 && h('div', { className: 'list' },
      h('p', { className: 'soft' }, '내가 말하고 싶었던 표현'),
      phrases.map((p) => button(`🔊 ${p.en}`, () => speak(p.en)))),
    button('처음으로', homeScreen, 'primary')));
  speak('Great job!');
}

kidsScreen();
