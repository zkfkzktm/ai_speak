// 읽어주기: AI 음성 우선, 안 되면 태블릿 기본 음성. 한 번 만든 음성은 태블릿에 저장해 재사용
export const VOICES = [
  { id: 'luna', name: '루나' },
  { id: 'asteria', name: '아스테리아' },
  { id: 'stella', name: '스텔라' },
  { id: 'orion', name: '오리온' },
  { id: 'arcas', name: '아르카스' },
  { id: 'device', name: '태블릿 기본' },
];
const DAILY_CHARS = 2500; // 태블릿당 하루 새 음성 글자 수. 무료 한도를 대화 몫으로 남기기 위함
const CACHE = 'aispeak-voice-1';
const WAIT_MS = 3500; // 이보다 늦으면 기본 음성 사용
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';

let fetchAudio = null; // (text, voice) => Response
let getVoice = () => 'device';
let player = null;
let current = 0;
let finish = () => {};
const pending = new Map();

export function setup(options) {
  ({ fetchAudio, getVoice } = options);
  player = new Audio();
  // iPad는 화면을 누른 순간 한 번 재생해야 이후 자동 재생 가능
  document.addEventListener('click', () => {
    if (player.src) return;
    player.src = SILENCE;
    player.play().catch(() => {});
  }, { capture: true, once: true });
}

function spend(chars) {
  const today = new Date().toDateString();
  let used = {};
  try { used = JSON.parse(localStorage.getItem('aispeak-voice')) ?? {}; } catch { /* 새로 시작 */ }
  const total = (used.day === today ? used.chars : 0) + chars;
  if (total > DAILY_CHARS) return false;
  localStorage.setItem('aispeak-voice', JSON.stringify({ day: today, chars: total }));
  return true;
}

async function load(text, voice) {
  const key = `/voice/${voice}?${encodeURIComponent(text)}`;
  const cache = await globalThis.caches?.open(CACHE).catch(() => null);
  const saved = await cache?.match(key);
  if (saved) return saved.blob();
  if (!spend(text.length)) return null;
  const blob = await (await fetchAudio(text, voice)).blob();
  await cache?.put(key, new Response(blob)).catch(() => {});
  return blob;
}

// 미리 만들기. 같은 문장을 동시에 두 번 요청하지 않음
export function prepare(text) {
  const voice = getVoice();
  if (voice === 'device' || !text) return Promise.resolve(null);
  const key = `${voice}|${text}`;
  if (!pending.has(key)) {
    pending.set(key, load(text, voice).catch(() => null).finally(() => pending.delete(key)));
  }
  return pending.get(key);
}

export function stop() {
  current++;
  player?.pause();
  window.speechSynthesis?.cancel();
  finish();
}

// 다 읽으면 완료되는 Promise 반환. 끝 신호가 안 오는 기기는 예상 시간으로 처리
export async function speak(text, slow = false) {
  stop();
  const id = current;
  const late = new Promise((resolve) => setTimeout(resolve, WAIT_MS, null));
  const blob = await Promise.race([prepare(text), late]);
  if (id !== current) return;
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, 3000 + text.length * (slow ? 170 : 120));
    finish = () => { clearTimeout(timer); resolve(); };
    if (blob) playClip(blob, slow).catch(() => { if (id === current) playDevice(text, slow); });
    else playDevice(text, slow);
  });
}

function playClip(blob, slow) {
  const url = URL.createObjectURL(blob);
  const done = finish;
  player.src = url;
  player.preservesPitch = true;
  player.playbackRate = slow ? 0.7 : 0.92;
  player.onended = () => { URL.revokeObjectURL(url); done(); };
  return player.play();
}

function playDevice(text, slow) {
  const synth = window.speechSynthesis;
  if (!synth) return finish();
  const u = new SpeechSynthesisUtterance(text);
  u.onend = u.onerror = finish;
  u.lang = 'en-US';
  u.rate = slow ? 0.6 : 0.85;
  // 기본 음성 중에서도 자연스러운 것 우선
  const voices = synth.getVoices().filter((v) => v.lang.replace('_', '-') === 'en-US');
  u.voice = voices.find((v) => /natural|enhanced|premium|google/i.test(v.name)) ?? voices[0] ?? null;
  synth.speak(u);
}
