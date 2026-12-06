// ============================================================
// 程序化 BGM：马戏团 / 卡通风格的循环配乐
// 全部用 Web Audio API 合成，没有任何外部音频文件
// ============================================================

const midiToFreq = m => 440 * Math.pow(2, (m - 69) / 12);

// 8 小节 × 16 个十六分音符 = 128 步
const STEPS_PER_BAR = 16;
const BAR_COUNT = 8;
const TOTAL_STEPS = STEPS_PER_BAR * BAR_COUNT;

// 旋律（MIDI 编号，null = 休止）
const LEAD = [
  // 1 (C)
  [79, null, 76, null, 72, null, null, null, 74, 76, 77, 79, null, null, null, null],
  // 2 (C)
  [79, null, 76, null, 72, null, null, null, 71, null, 69, null, null, null, null, null],
  // 3 (F)
  [77, null, 74, null, 72, null, null, null, 74, 76, 77, 79, null, null, null, null],
  // 4 (F)
  [81, null, 79, null, 77, null, null, null, 74, null, 72, null, null, null, null, null],
  // 5 (G)
  [79, null, 79, null, 76, null, 76, null, 74, null, 74, null, 72, null, null, null],
  // 6 (G)
  [74, 76, 77, 79, null, null, null, null, 81, null, null, null, null, null, null, null],
  // 7 (C)
  [84, null, 79, null, 76, null, 79, null, 84, null, null, null, null, null, null, null],
  // 8 (C)
  [76, null, 72, null, 67, null, null, null, null, null, null, null, null, null, null, null],
];

// 低音 oom-pah：每小节 4 拍，[根音, 五度, 根音, 五度]
const BASS_BY_BAR = [
  [48, 55, 48, 55], // C
  [48, 55, 48, 55], // C
  [53, 60, 53, 60], // F
  [53, 60, 53, 60], // F
  [55, 62, 55, 62], // G
  [55, 62, 55, 62], // G
  [48, 55, 48, 55], // C
  [48, 55, 48, 55], // C
];

export class BGM {
  constructor({ tempo = 138 } = {}) {
    this.tempo = tempo;
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.timer = null;
    this.playing = false;
    this.muted = false;
    this.userDisabled = false;
    this.step = 0;
    this.nextTime = 0;
    this.onStateChange = null;

    this.lookahead = 0.12;   // 提前排程窗口（秒）
    this.interval = 25;      // 调度器轮询间隔（毫秒）
  }

  get stepDur() {
    return 60 / this.tempo / 4; // 十六分音符时长
  }

  _ensureCtx() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(this.ctx.destination);

    // 预生成白噪声（踩镲用）
    const len = Math.floor(this.ctx.sampleRate * 0.25);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    // 主音量加一点混响感（用延迟做简易空间）
    const delay = this.ctx.createDelay(0.4);
    delay.delayTime.value = 0.14;
    const fb = this.ctx.createGain();
    fb.gain.value = 0.16;
    const wet = this.ctx.createGain();
    wet.gain.value = 0.18;
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(wet);
    wet.connect(this.master);
    this.send = delay;
  }

  // 一个音符：osc + 包络
  _note(freq, time, dur, { type = 'square', gain = 0.12, attack = 0.008, release = 0.06, detune = 0 } = {}) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;

    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur + release);

    osc.connect(g);
    g.connect(this.master);
    g.connect(this.send);
    osc.start(time);
    osc.stop(time + dur + release + 0.02);
  }

  _hat(time, gain = 0.05) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.master);
    src.start(time);
    src.stop(time + 0.07);
  }

  // 滑稽滑音：boing
  _boing(time) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, time);
    osc.frequency.exponentialRampToValueAtTime(160, time + 0.22);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.13, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.3);
    osc.connect(g);
    g.connect(this.master);
    g.connect(this.send);
    osc.start(time);
    osc.stop(time + 0.34);
  }

  _scheduleStep(step, time) {
    const bar = Math.floor(step / STEPS_PER_BAR);
    const inBar = step % STEPS_PER_BAR;

    // 旋律
    const n = LEAD[bar][inBar];
    if (n != null) {
      this._note(midiToFreq(n), time, this.stepDur * 0.85, {
        type: 'square', gain: 0.085, release: 0.05,
      });
      // 高八度轻微叠加，增加卡通亮感
      this._note(midiToFreq(n + 12), time, this.stepDur * 0.5, {
        type: 'triangle', gain: 0.02,
      });
    }

    // 低音（每拍 = 每 4 步）
    if (inBar % 4 === 0) {
      const beat = inBar / 4;
      const bn = BASS_BY_BAR[bar][beat];
      this._note(midiToFreq(bn), time, this.stepDur * 1.9, {
        type: 'triangle', gain: 0.16, attack: 0.012, release: 0.1,
      });
      // oom-pah 的 "pah"（反拍）
      this._note(midiToFreq(bn + 12), time + this.stepDur * 1.5, this.stepDur * 0.5, {
        type: 'triangle', gain: 0.05,
      });
    }

    // 踩镲（八分音符）
    if (inBar % 2 === 0) {
      this._hat(time, inBar % 4 === 0 ? 0.055 : 0.03);
    }

    // 每 4 小节来一个 boing（滑稽点缀）
    if (step % (STEPS_PER_BAR * 4) === STEPS_PER_BAR * 4 - 1) {
      this._boing(time);
    }
  }

  _tick = () => {
    if (!this.playing) return;
    const ctx = this.ctx;
    while (this.nextTime < ctx.currentTime + this.lookahead) {
      this._scheduleStep(this.step, this.nextTime);
      this.nextTime += this.stepDur;
      this.step = (this.step + 1) % TOTAL_STEPS;
    }
  };

  async start() {
    this._ensureCtx();
    if (this.ctx.state === 'suspended') {
      // 不阻塞：无用户手势时 resume() 会一直 pending
      this.ctx.resume().catch(() => {});
      await new Promise(r => setTimeout(r, 40));
    }
    // 仍然没跑起来说明被自动播放策略拦了，交给调用方等手势重试
    if (this.ctx.state !== 'running') return false;
    if (this.playing) return true;

    this.playing = true;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.06;

    // 淡入，避免突兀
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    this.master.gain.exponentialRampToValueAtTime(this.muted ? 0.0001 : 0.5, this.ctx.currentTime + 0.8);

    this.timer = setInterval(this._tick, this.interval);
    this._emit();
    return true;
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    this.timer = null;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(this.master.gain.value, now);
      this.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    }
    this._emit();
  }

  toggle() {
    if (this.playing) { this.stop(); return false; }
    return this.start();
  }

  _emit() {
    if (this.onStateChange) this.onStateChange(this.playing);
  }
}
