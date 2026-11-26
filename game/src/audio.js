// Arunika Skies — sound, synthesised. One job: every sound the game makes
// comes from WebAudio oscillators and filtered noise, so the game ships no
// audio files at all. Engine drone follows RPM, wind follows speed.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.windSrc = null;
    this.windGain = null;
    this.windFilter = null;
    this.muted = false;
    this.started = false;
  }

  start() {
    if (this.started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);

      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 52;
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineOsc2.frequency.value = 26;
      const engineFilter = this.ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc1.connect(engineFilter);
      this.engineOsc2.connect(engineFilter);
      engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc1.start();
      this.engineOsc2.start();

      const noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      this.windSrc = this.ctx.createBufferSource();
      this.windSrc.buffer = noiseBuf;
      this.windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 480;
      this.windFilter.Q.value = 0.6;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      this.windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.master);
      this.windSrc.start();
      this.started = true;
    } catch {
      this.started = false;
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  // Called every frame: rpm 0..1, speedKts, onGround.
  update(rpm, speedKts, onGround) {
    if (!this.started || !this.ctx) return;
    const t = this.ctx.currentTime;
    const rpmHz = 46 + rpm * 78;
    this.engineOsc1.frequency.setTargetAtTime(rpmHz, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(rpmHz / 2, t, 0.08);
    const eng = onGround ? 0.05 + rpm * 0.1 : 0.05 + rpm * 0.16;
    this.engineGain.gain.setTargetAtTime(eng, t, 0.1);
    const wind = Math.min(1, speedKts / 185) * 0.14;
    this.windGain.gain.setTargetAtTime(wind, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(320 + speedKts * 3.2, t, 0.15);
  }

  _tone(freq, dur, type, gain, when = 0) {
    if (!this.started) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  _noiseBurst(dur, gain, freq) {
    if (!this.started) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  chime() {
    this._tone(880, 0.22, 'sine', 0.22);
    this._tone(1318, 0.3, 'sine', 0.18, 0.09);
  }

  thud() {
    this._noiseBurst(0.25, 0.5, 300);
    this._tone(70, 0.3, 'sine', 0.5);
  }

  crash() {
    this._noiseBurst(0.7, 0.7, 900);
    this._tone(55, 0.6, 'sawtooth', 0.3);
  }

  click() {
    this._tone(660, 0.07, 'square', 0.1);
  }

  alarm() {
    this._tone(520, 0.16, 'square', 0.12);
    this._tone(520, 0.16, 'square', 0.12, 0.22);
  }

  fanfare() {
    this._tone(523, 0.18, 'sine', 0.2);
    this._tone(659, 0.18, 'sine', 0.2, 0.14);
    this._tone(784, 0.32, 'sine', 0.22, 0.28);
  }
}
