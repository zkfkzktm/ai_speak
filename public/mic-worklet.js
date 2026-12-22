// 마이크 소리를 2048개씩 묶어 화면 쪽(mic.js)으로 전달
registerProcessor('capture', class extends AudioWorkletProcessor {
  constructor() { super(); this.buffer = new Float32Array(2048); this.size = 0; }
  process([input]) {
    const samples = input[0];
    if (samples) {
      for (const s of samples) {
        this.buffer[this.size++] = s;
        if (this.size === this.buffer.length) { this.port.postMessage(this.buffer.slice()); this.size = 0; }
      }
    }
    return true;
  }
});
