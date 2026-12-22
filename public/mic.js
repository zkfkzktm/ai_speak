// 마이크: 열기, 한 마디 듣기, WAV 변환. app.js에서 사용
import { VoiceDetector, VoiceLevel } from './vad.js';

const RATE = 16000; // Whisper 입력 형식
const PRE_ROLL = 10; // 말 시작 직전 소리 보관 개수. 첫 소리 잘림 방지

export function toWav(chunks, fromRate) {
  const input = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let offset = 0;
  for (const c of chunks) { input.set(c, offset); offset += c.length; }
  const ratio = Math.max(1, fromRate / RATE);
  const rate = Math.round(fromRate / ratio);
  const length = Math.floor(input.length / ratio);
  // 작은 목소리 키우기. 자동 조절(AGC)은 소음까지 키워서 사용하지 않음
  const peak = input.reduce((max, s) => Math.max(max, Math.abs(s)), 0);
  const gain = peak > 0.002 ? Math.min(40, 0.8 / peak) : 1;
  const view = new DataView(new ArrayBuffer(44 + length * 2));
  const ascii = (at, s) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  ascii(0, 'RIFF'); view.setUint32(4, 36 + length * 2, true); ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  ascii(36, 'data'); view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const from = Math.floor(i * ratio);
    const to = Math.max(from + 1, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = from; j < to; j++) sum += input[j];
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, (sum / (to - from)) * gain)) * 32767, true);
  }
  return new Blob([view], { type: 'audio/wav' });
}

const detector = new VoiceDetector();
let ctx = null;
let stream = null;
let opening = null;
let level = null;
const STUCK_MS = 2000; // 소리가 이만큼 안 들어오면 마이크를 다시 켬
let job = null; // 지금 듣는 중인 한 마디

const usable = () => stream?.getAudioTracks()[0]?.readyState === 'live';

// 버튼을 누른 순간에 호출해야 iPad에서 동작
export function open() {
  ctx?.resume();
  if (usable()) return Promise.resolve();
  opening ??= start().finally(() => { opening = null; });
  return opening;
}

async function start() {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('https 필요', 'NotSupportedError');
  release();
  const context = new AudioContext();
  ctx = context;
  level = new VoiceLevel(context.sampleRate);
  context.resume();
  const media = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
  });
  if (ctx !== context) { media.getTracks().forEach((t) => t.stop()); throw new DOMException('닫힘', 'AbortError'); }
  stream = media;
  await context.audioWorklet.addModule('mic-worklet.js');
  const node = new AudioWorkletNode(context, 'capture', { numberOfOutputs: 0 });
  node.port.onmessage = (e) => { if (ctx === context) onChunk(e.data); };
  context.createMediaStreamSource(media).connect(node);
}

export function close() {
  cancel();
  release();
}

function release() {
  stream?.getTracks().forEach((t) => t.stop());
  ctx?.close();
  stream = ctx = null;
}

function onChunk(chunk) {
  const rms = level.measure(chunk);
  if (!job) return;
  job.alive = true;
  const event = detector.push(rms, (chunk.length / ctx.sampleRate) * 1000);
  job.chunks.push(chunk);
  if (!detector.speaking && !event && !job.manual && !job.keep) job.chunks = job.chunks.slice(-PRE_ROLL);
  job.onLevel?.(rms, detector.speaking);
  if (event === 'end') finish(toWav(job.chunks, ctx.sampleRate));
  else if (event === 'pause') job.onPause?.(toWav(job.chunks, ctx.sampleRate));
  else if (event === 'resume') job.onResume?.();
  else if (event === 'idle') finish(job.keep ? toWav(job.chunks, ctx.sampleRate) : 'idle');
  else if (event === 'drop' && !job.manual && !job.keep) job.chunks = [];
}

function finish(result) {
  const done = job;
  job = null;
  clearTimeout(done?.timer);
  done?.resolve(result);
}

// 한 마디 듣기. manual: 버튼을 누를 때까지 듣기(최대 25초). keep: 목소리를 못 찾아도 녹음 전체를 반환. 반환: WAV | 'idle' | null(취소)
export function listen(options = {}) {
  cancel();
  detector.reset(options.manual ? { ...options, silenceMs: Infinity, maxMs: 25000 } : options);
  ctx?.resume();
  return new Promise((resolve, reject) => {
    job = { ...options, resolve, reject, chunks: [], alive: false };
    watch(job);
  });
}

// 다른 앱이나 소리 재생 때문에 마이크가 멈춘 경우 한 번 다시 켜기
function watch(mine, retried = false) {
  mine.timer = setTimeout(async () => {
    if (job !== mine || mine.alive) return;
    let error = new Error('mic_silent');
    if (!retried) {
      release();
      try { await open(); error = null; } catch (err) { error = err; }
    }
    if (job !== mine) return;
    if (!error) return watch(mine, true);
    job = null;
    mine.reject(error);
  }, STUCK_MS);
}

export const cancel = () => finish(null);

// "다 말했어요": 침묵을 기다리지 않고 바로 끝내기
export function flush() {
  if (job && (detector.speaking || job.manual || job.keep) && job.chunks.length) finish(toWav(job.chunks, ctx.sampleRate));
}
