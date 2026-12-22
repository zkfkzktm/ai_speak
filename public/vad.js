// 말의 시작과 끝 감지. 브라우저 없이 테스트 가능
const WINDOW_MS = 3000; // 최근 3초에서 주변 소음 추정
const START_MS = 100;
const KEEP_MS = 160; // 이보다 짧게 튀는 소리는 말로 보지 않음
const MIN_SPEECH_MS = 200;
const PAUSE_MS = 600; // 이만큼 조용하면 글자 변환을 미리 시작
const QUIET = 0.0015; // 마이크 소리가 작은 태블릿 기준

// 사람 목소리 대역(200~3400Hz)의 크기만 측정. 에어컨, 자동차 같은 낮은 소리 제외
export class VoiceLevel {
  constructor(rate) {
    this.filters = [[200, true], [3400, false]].map(([hz, high]) => {
      const w = (2 * Math.PI * hz) / rate;
      const cos = Math.cos(w);
      const alpha = Math.sin(w) / Math.SQRT2;
      const a0 = 1 + alpha;
      const b1 = high ? -(1 + cos) : 1 - cos;
      return { b0: Math.abs(b1) / 2 / a0, b1: b1 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0, x1: 0, x2: 0, y1: 0, y2: 0 };
    });
  }

  measure(samples) {
    let sum = 0;
    for (let x of samples) {
      for (const f of this.filters) {
        const y = f.b0 * x + f.b1 * f.x1 + f.b0 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2;
        f.x2 = f.x1; f.x1 = x; f.y2 = f.y1; f.y1 = y;
        x = y;
      }
      sum += x * x;
    }
    return Math.sqrt(sum / samples.length);
  }
}

export class VoiceDetector {
  constructor() {
    this.levels = [];
    this.reset();
  }

  reset({ silenceMs = 2000, idleMs = Infinity, maxMs = 15000 } = {}) {
    Object.assign(this, { silenceMs, idleMs, maxMs, speaking: false, paused: false, voiced: 0, streak: 0, quiet: 0, resumed: 0, total: 0, waited: 0, voice: 0 });
  }

  // 최근 3초 중 조용한 쪽 20% 지점. 기록이 짧으면 조용하다고 가정
  noise() {
    const sorted = this.levels.map((l) => l.rms).sort((a, b) => a - b);
    const time = this.levels.reduce((a, l) => a + l.ms, 0);
    return time < 700 ? Math.min(QUIET, sorted[0]) : sorted[Math.floor(sorted.length * 0.2)];
  }

  // 반환: 'start' | 'pause'(말을 멈춘 듯함) | 'resume'(다시 말함) | 'end' | 'drop'(짧은 잡음) | 'idle'(오래 조용함) | null
  push(rms, ms) {
    this.levels.push({ rms, ms });
    while (this.levels.length > WINDOW_MS / ms) this.levels.shift();
    // 아이 목소리보다 훨씬 작은 소리는 주변 소리로 판단
    const noise = this.noise();
    let limit = Math.max(QUIET, noise * 2.5);
    if (this.speaking) {
      // 말소리는 크기가 계속 변함. 거의 일정하면 선풍기 같은 소음으로 판단
      const steady = noise > this.voice * 0.6;
      limit = steady ? this.voice * 1.5 : Math.max(QUIET, Math.min(noise * 2.5, this.voice * 0.7), Math.min(noise * 10, this.voice * 0.3)); // 조용한 곳에서는 작은 말소리도 인정
    }
    const loud = rms > limit;
    this.streak = loud ? this.streak + ms : 0;

    if (!this.speaking) {
      this.waited += ms;
      if (this.streak >= START_MS) {
        Object.assign(this, { speaking: true, paused: false, quiet: 0, voiced: this.streak, total: this.streak, voice: rms });
        return 'start';
      }
      return this.waited >= this.idleMs && !loud ? 'idle' : null;
    }

    this.total += ms;
    if (loud) {
      this.voiced += ms;
      this.voice += (rms - this.voice) * (rms > this.voice ? 0.3 : 0.02);
    }
    if (this.streak >= KEEP_MS) { this.quiet = 0; this.resumed += ms; } else this.quiet += ms;
    const enough = this.voiced >= MIN_SPEECH_MS;
    // 소리가 막 다시 나기 시작했으면 말인지 확인될 때까지 끝내지 않음
    if ((this.quiet < this.silenceMs || this.streak > 0) && this.total < this.maxMs) {
      if (!this.paused && enough && this.quiet >= PAUSE_MS) {
        Object.assign(this, { paused: true, resumed: 0 });
        return 'pause';
      }
      if (this.paused && this.resumed > 0) {
        this.paused = false;
        return 'resume';
      }
      return null;
    }
    Object.assign(this, { speaking: false, voiced: 0, streak: 0, voice: 0 });
    return enough ? 'end' : 'drop';
  }
}
