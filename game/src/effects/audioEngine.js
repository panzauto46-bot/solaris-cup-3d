// Pure Web Audio API procedural sound synthesizer for match kicks, whistles, clangs, and crowd swell.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.crowdGain = null;
    this.crowdFilter = null;
    this.crowdSwell = 0.14;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.setupCrowdBed();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.setTargetAtTime(muted ? 0 : this.crowdSwell * 0.12, this.ctx.currentTime, 0.08);
    }
  }

  setupCrowdBed() {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.8;
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 540;
    filter.Q.value = 0.7;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.02;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    source.start();

    this.crowdFilter = filter;
    this.crowdGain = gain;
  }

  updateCrowdExcitement(level) {
    this.crowdSwell = Math.max(0.12, Math.min(1.0, level));
    if (!this.ctx || !this.crowdGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.crowdGain.gain.setTargetAtTime(this.crowdSwell * 0.16, t, 0.12);
    this.crowdFilter.frequency.setTargetAtTime(420 + this.crowdSwell * 760, t, 0.14);
  }

  playKick(power = 0.5) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const startFreq = 125 + power * 65;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.11);
    gain.gain.setValueAtTime(0.18 + power * 0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  playPass() {
    this.playKick(0.28);
  }

  playPostClang() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    [620, 945].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  playWhistle(kind = 'single') {
    if (this.muted || !this.ctx) return;
    const blasts = kind === 'fulltime' ? [0, 0.24, 0.5] : kind === 'halftime' ? [0, 0.24] : [0];
    blasts.forEach((offset, idx) => {
      const dur = kind === 'fulltime' && idx === 2 ? 0.46 : 0.18;
      const t = this.ctx.currentTime + offset;
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2820, t);
      lfo.frequency.setValueAtTime(38, t);
      lfoGain.gain.setValueAtTime(85, t);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      lfo.start(t);
      osc.stop(t + dur + 0.02);
      lfo.stop(t + dur + 0.02);
    });
  }

  playGoalRoar() {
    this.updateCrowdExcitement(1.0);
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    [220, 330, 440].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t + i * 0.05);
      gain.gain.setValueAtTime(0.05, t + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65 + i * 0.06);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t + i * 0.05);
      osc.stop(t + 0.72 + i * 0.06);
    });
  }
}
