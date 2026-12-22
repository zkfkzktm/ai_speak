// 말의 시작과 끝 감지. 소리 크기(rms)만 사용하므로 브라우저 없이 테스트 가능
const FLOOR_WINDOW_MS = 3000; // 최근 3초의 가장 조용한 값 = 주변 소음
const START_MS = 100;
const MIN_SPEECH_MS = 200;
const PAUSE_MS = 600; // 이만큼 조용하면 글자 변환을 미리 시작
const MAX_MS = 20000;

export class VoiceDetector {
  constructor() {
    this.levels = [{ rms: 0.004, ms: FLOOR_WINDOW_MS }];
    this.reset();
  }

  reset({ silenceMs = 2000, idleMs = Infinity } = {}) {
    Object.assign(this, { silenceMs, idleMs, speaking: false, paused: false, voiced: 0, quiet: 0, resumed: 0, total: 0, waited: 0 });
  }

  // 반환: 'start' | 'pause'(말을 멈춘 듯함) | 'resume'(다시 말함) | 'end' | 'drop'(짧은 잡음) | 'idle'(오래 조용함) | null
  push(rms, ms) {
    this.levels.push({ rms, ms });
    let sum = this.levels.reduce((a, l) => a + l.ms, 0);
    while (sum - this.levels[0].ms >= FLOOR_WINDOW_MS) sum -= this.levels.shift().ms;
    const floor = Math.min(...this.levels.map((l) => l.rms));
    const loud = rms > Math.min(0.08, Math.max(0.012, floor * 3));

    if (!this.speaking) {
      this.waited += ms;
      this.voiced = loud ? this.voiced + ms : 0;
      if (this.voiced >= START_MS) {
        Object.assign(this, { speaking: true, paused: false, quiet: 0, total: this.voiced });
        return 'start';
      }
      return this.waited >= this.idleMs && !loud ? 'idle' : null;
    }
    this.total += ms;
    if (loud) { this.voiced += ms; this.quiet = 0; this.resumed += ms; } else this.quiet += ms;
    const enough = this.voiced >= MIN_SPEECH_MS;
    if (this.quiet < this.silenceMs && this.total < MAX_MS) {
      if (!this.paused && enough && this.quiet >= PAUSE_MS) {
        Object.assign(this, { paused: true, resumed: 0 });
        return 'pause';
      }
      if (this.paused && this.resumed >= START_MS) {
        this.paused = false;
        return 'resume';
      }
      return null;
    }
    Object.assign(this, { speaking: false, voiced: 0 });
    return enough ? 'end' : 'drop';
  }
}
