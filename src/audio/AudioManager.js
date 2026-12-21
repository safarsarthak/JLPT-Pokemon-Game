import { Howl, Howler } from 'howler';

/**
 * A small audio layer. Engine and tyre sounds are synthesized so the
 * prototype runs without external audio files. Impact variations are
 * generated with short noise bursts. Replace these with recorded assets
 * during the art/audio production phase.
 */
export class AudioManager {
  constructor() {
    this.unlocked = false;
    this.muted = false;
    this.context = null;
    this.master = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.squealOsc = null;
    this.squealGain = null;
    this.lastImpact = 0;
  }

  unlock() {
    if (this.unlocked) {
      if (this.context?.state === 'suspended') this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.context.destination);

    this.engineFilter = this.context.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = this.context.createGain();
    this.engineGain.gain.value = 0.0001;
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    this.engineOsc = this.context.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 48;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc.start();

    this.engineOsc2 = this.context.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 24;
    const secondGain = this.context.createGain();
    secondGain.gain.value = 0.18;
    this.engineOsc2.connect(secondGain);
    secondGain.connect(this.engineFilter);
    this.engineOsc2.start();

    this.squealOsc = this.context.createOscillator();
    this.squealOsc.type = 'sawtooth';
    this.squealOsc.frequency.value = 950;
    this.squealGain = this.context.createGain();
    this.squealGain.gain.value = 0.0001;
    this.squealOsc.connect(this.squealGain);
    this.squealGain.connect(this.master);
    this.squealOsc.start();

    this.unlocked = true;
  }

  update({ speed, throttle, steering, handbrake, grounded }) {
    if (!this.unlocked || !this.context) return;
    const now = this.context.currentTime;
    const speed01 = Math.min(Math.abs(speed) / 18, 1);
    const rpm = 42 + speed01 * 115 + throttle * 34;
    this.engineOsc.frequency.setTargetAtTime(rpm, now, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 0.49, now, 0.1);
    this.engineFilter.frequency.setTargetAtTime(320 + speed01 * 1500 + throttle * 600, now, 0.12);
    const engineVolume = grounded ? 0.035 + speed01 * 0.09 + throttle * 0.025 : 0.045;
    this.engineGain.gain.setTargetAtTime(engineVolume, now, 0.12);

    const slip = Math.max(0, Math.abs(steering) * speed01 - 0.28);
    const squeal = handbrake ? speed01 * 0.11 : slip * 0.16;
    this.squealGain.gain.setTargetAtTime(squeal, now, 0.06);
    this.squealOsc.frequency.setTargetAtTime(720 + speed01 * 500, now, 0.08);
  }

  impact(intensity = 3) {
    if (!this.unlocked || !this.context || this.muted) return;
    const now = this.context.currentTime;
    if (now - this.lastImpact < 0.09) return;
    this.lastImpact = now;
    const strength = Math.min(1, Math.max(0.08, intensity / 13));
    const length = 0.12 + strength * 0.18;
    const buffer = this.context.createBuffer(1, Math.floor(this.context.sampleRate * length), this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500 + strength * 2300;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12 + strength * 0.28, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now);
    source.stop(now + length);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.context.currentTime, 0.04);
    }
    Howler.mute(this.muted);
    return this.muted;
  }

  destroy() {
    this.engineOsc?.stop();
    this.engineOsc2?.stop();
    this.squealOsc?.stop();
    this.context?.close();
  }
}
