/** Small sounds, made on the spot: nothing to download. All of them soft. */
import { keep } from '../../lib/keep';

export const soundsOn = () => keep.get('sounds') !== 'off';

export class Sounds {
  private context?: AudioContext;
  private out?: GainNode;
  private hiss?: AudioBuffer;

  /** Opens the sound on the first tap (browsers want that), and stays silent when it is switched off. */
  private get stage(): { on: AudioContext; out: AudioNode } | undefined {
    if (!soundsOn()) return undefined;
    try {
      this.context ??= new AudioContext();
      if (this.context.state === 'suspended') void this.context.resume();
      if (!this.out) {
        this.out = this.context.createGain();
        this.out.gain.value = 0.5;
        const soft = this.context.createDynamicsCompressor();
        this.out.connect(soft).connect(this.context.destination);
      }
      return { on: this.context, out: this.out };
    } catch {
      return undefined; // no sound on this device
    }
  }

  private voice(type: OscillatorType, from: number, to: number, loud: number, attack: number, decay: number, wait: number) {
    const stage = this.stage;
    if (!stage) return;
    const { on, out } = stage;
    const start = on.currentTime + wait + 0.005;
    const [tone, gain] = [on.createOscillator(), on.createGain()];
    tone.type = type;
    tone.frequency.setValueAtTime(from, start);
    if (to !== from) tone.frequency.exponentialRampToValueAtTime(to, start + attack + decay);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(loud, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
    tone.connect(gain).connect(out);
    tone.start(start);
    tone.stop(start + attack + decay + 0.05);
  }

  private noise(low: number, high: number, loud: number, attack: number, decay: number, wait: number, sharp = 0.8) {
    const stage = this.stage;
    if (!stage) return;
    const { on, out } = stage;
    if (!this.hiss) {
      this.hiss = on.createBuffer(1, on.sampleRate, on.sampleRate);
      const data = this.hiss.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const start = on.currentTime + wait + 0.005;
    const [source, band, gain] = [on.createBufferSource(), on.createBiquadFilter(), on.createGain()];
    source.buffer = this.hiss;
    source.loop = true;
    band.type = 'bandpass';
    band.Q.value = sharp;
    band.frequency.setValueAtTime(low, start);
    band.frequency.exponentialRampToValueAtTime(high, start + attack + decay);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(loud, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
    source.connect(band).connect(gain).connect(out);
    source.start(start, Math.random() * 0.8);
    source.stop(start + attack + decay + 0.05);
  }

  /** A singing bowl or a small bell. Frequencies in hertz, times in seconds. */
  bell(pitch = 528, { loud = 0.18, decay = 3.2, wait = 0 } = {}) {
    [1, 2.01, 2.76, 5.4].forEach((k, n) => this.voice('sine', pitch * k, pitch * k, loud / (1 + n * 1.7), 0.006, decay / (1 + n * 0.8), wait));
  }

  /** One tooth of a music box. */
  pluck(pitch: number, { loud = 0.14, decay = 1.1, wait = 0 } = {}) {
    this.voice('sine', pitch, pitch, loud, 0.003, decay, wait);
    this.voice('sine', pitch * 3.01, pitch * 3.01, loud * 0.28, 0.002, decay * 0.35, wait);
    this.voice('triangle', pitch * 2, pitch * 2, loud * 0.12, 0.002, decay * 0.5, wait);
  }

  /** Wood on wood; higher for something smaller. */
  knock(pitch = 420, { loud = 0.22, wait = 0 } = {}) {
    this.voice('sine', pitch, pitch * 0.7, loud, 0.002, 0.07, wait);
    this.voice('triangle', pitch * 2.6, pitch * 2, loud * 0.35, 0.001, 0.035, wait);
    this.noise(pitch * 5, pitch * 3, loud * 0.35, 0.001, 0.02, wait, 1.4);
  }

  /** Something large and soft lands. */
  thud(pitch = 90, { loud = 0.4, wait = 0 } = {}) {
    this.voice('sine', pitch, pitch * 0.5, loud, 0.004, 0.22, wait);
    this.noise(260, 120, loud * 0.4, 0.003, 0.09, wait);
  }

  /** Air: a puff, a wing, a page. */
  puff({ low = 900, high = 3200, loud = 0.09, attack = 0.03, decay = 0.35, wait = 0 } = {}) {
    this.noise(low, high, loud, attack, decay, wait);
  }

  /** An owl, once. */
  hoot(pitch = 340, { loud = 0.16, wait = 0 } = {}) {
    this.voice('sine', pitch * 0.94, pitch, loud, 0.06, 0.2, wait);
    this.voice('sine', pitch, pitch * 0.92, loud, 0.09, 0.5, wait + 0.34);
    this.noise(pitch * 2, pitch * 1.6, loud * 0.1, 0.05, 0.4, wait + 0.34, 3);
  }

  /** Small metal things against each other. */
  jingle({ count = 7, loud = 0.05, wait = 0 } = {}) {
    for (let n = 0; n < count; n++) {
      const pitch = 2600 + Math.random() * 3800;
      this.voice('sine', pitch, pitch * 0.995, loud * (0.5 + Math.random()), 0.001, 0.12 + Math.random() * 0.25, wait + n * 0.055 + Math.random() * 0.03);
    }
  }

  dispose() {
    void this.context?.close().catch(() => {});
    this.context = this.out = undefined;
  }
}
