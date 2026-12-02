// audio.js — synthesized WebAudio sounds, no audio files: an engine
// hum whose pitch follows speed, a skid noise, a pickup blip and a
// countdown beep, plus a quiet background music loop (A minor bassline
// + plucked arpeggio) that shares the mute switch with the SFX.
// Everything is created lazily on first user gesture.

export function makeAudio() {
  const a = {
    ctx: null,
    muted: false,
    music: null, // {gain, timer, step, nextTime} while the loop runs
    engineOsc: null,
    engineGain: null,
    skidNode: null,
    skidGain: null,
    ensure() {
      if (this.ctx) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.engineOsc = this.ctx.createOscillator();
        this.engineOsc.type = 'sawtooth';
        this.engineOsc.frequency.value = 60;
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 900;
        this.engineOsc.connect(filt).connect(this.engineGain).connect(this.ctx.destination);
        this.engineOsc.start();
        // Skid: looped noise buffer through a bandpass.
        const len = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.skidNode = this.ctx.createBufferSource();
        this.skidNode.buffer = buf;
        this.skidNode.loop = true;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 900;
        this.skidGain = this.ctx.createGain();
        this.skidGain.gain.value = 0;
        this.skidNode.connect(bp).connect(this.skidGain).connect(this.ctx.destination);
        this.skidNode.start();
      } catch (e) { /* audio is optional */ }
    },
    resume() {
      this.ensure();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      this.startMusic();
    },
    // Music loop: 4 bars in A minor, 8th notes at 112 BPM.
    // Bass plays the root on beats 1 and 3 of each bar; the arp cycles
    // the chord tones. Scheduled ~0.35 s ahead on a 120 ms timer so
    // it keeps time without drift. Quiet on purpose (gain 0.05).
    startMusic() {
      if (!this.ctx || this.music) return;
      const gain = this.ctx.createGain();
      gain.gain.value = this.muted ? 0 : 0.05;
      gain.connect(this.ctx.destination);
      const m = { gain, step: 0, nextTime: this.ctx.currentTime + 0.1, timer: null };
      const STEP = 60 / 112 / 2; // one 8th note
      const BASS = [110.0, 87.31, 130.81, 98.0]; // A2 F2 C3 G2, one per bar
      const ARP = [
        [220.0, 261.63, 329.63, 392.0], // Am
        [174.61, 220.0, 261.63, 349.23], // F
        [196.0, 246.94, 293.66, 392.0], // G
        [164.81, 196.0, 246.94, 329.63], // E
      ];
      const note = (freq, t, dur, type, vol) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g).connect(gain);
        o.start(t); o.stop(t + dur + 0.05);
      };
      m.timer = setInterval(() => {
        if (!this.ctx) return;
        while (m.nextTime < this.ctx.currentTime + 0.35) {
          const bar = Math.floor(m.step / 8) % 4;
          const s = m.step % 8;
          if (s === 0 || s === 4) note(BASS[bar], m.nextTime, STEP * 3.5, 'triangle', 0.5);
          note(ARP[bar][m.step % 4], m.nextTime, STEP * 1.8, 'sine', 0.22);
          m.nextTime += STEP;
          m.step++;
        }
      }, 120);
      this.music = m;
    },
    stopMusic() {
      if (!this.music) return;
      clearInterval(this.music.timer);
      try { this.music.gain.disconnect(); } catch (e) { /* already gone */ }
      this.music = null;
    },
    setEngine(speedNorm, racing) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      this.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedNorm * 0.06 : 0, t, 0.08);
      this.engineOsc.frequency.setTargetAtTime(55 + speedNorm * 165, t, 0.06);
    },
    setSkid(on) {
      if (!this.ctx || this.muted) return;
      this.skidGain.gain.setTargetAtTime(on ? 0.05 : 0, this.ctx.currentTime, 0.05);
    },
    blip(freq = 880, dur = 0.12, type = 'sine', vol = 0.12) {
      if (!this.ctx || this.muted) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      o.connect(g).connect(this.ctx.destination);
      o.start(); o.stop(this.ctx.currentTime + dur);
    },
    beep(final) {
      this.blip(final ? 1320 : 660, final ? 0.4 : 0.18, 'square', 0.1);
    },
    toggleMute() {
      this.muted = !this.muted;
      if (this.ctx && this.engineGain) {
        this.engineGain.gain.value = 0;
        if (this.skidGain) this.skidGain.gain.value = 0;
      }
      // The music loop shares the mute switch with the SFX.
      if (this.music) this.music.gain.gain.value = this.muted ? 0 : 0.05;
      return this.muted;
    },
  };
  return a;
}
