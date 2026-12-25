import { Injectable, signal } from '@angular/core';

export type GameSound =
  | 'hit'
  | 'miss'
  | 'pop'
  | 'laser'
  | 'boom'
  | 'splash'
  | 'punch'
  | 'swipe'
  | 'pick'
  | 'power'
  | 'tick'
  | 'count'
  | 'go'
  | 'win'
  | 'lose';

/**
 * Sonidos de los juegos, sintetizados en el momento (no hay archivos que descargar). El silencio
 * dura la visita: nada se guarda en el navegador.
 */
@Injectable({ providedIn: 'root' })
export class GameSounds {
  readonly muted = signal(false);
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  toggle(): void {
    this.muted.update((muted) => !muted);
  }

  /** `step` sube el tono: cada acierto seguido suena más agudo. */
  play(sound: GameSound, step = 0): void {
    if (this.muted() || typeof AudioContext === 'undefined') return;
    try {
      this.perform(sound, Math.min(12, step));
    } catch {
      // Un navegador sin audio disponible no debe interrumpir la partida.
    }
  }

  private perform(sound: GameSound, step: number): void {
    const up = 2 ** ((step * 2) / 12);
    switch (sound) {
      case 'hit':
        this.tone('triangle', 523 * up, 523 * up, 0.09);
        this.tone('triangle', 784 * up, 784 * up, 0.14, 0.06);
        break;
      case 'pick':
        this.tone('sine', 660, 740, 0.06, 0, 0.5);
        break;
      case 'miss':
        this.tone('sawtooth', 210, 95, 0.24, 0, 0.55);
        break;
      case 'pop':
        this.hiss(0.09, 2600, 1.1);
        this.tone('square', 480, 120, 0.09, 0, 0.5);
        break;
      case 'laser':
        this.tone('sawtooth', 1700 * up ** 0.4, 240, 0.17, 0, 0.5);
        this.tone('square', 2300, 380, 0.12, 0, 0.22);
        break;
      case 'boom':
        this.hiss(0.4, 700, 1.3);
        this.tone('sine', 150, 42, 0.32, 0, 1.1);
        break;
      case 'splash':
        this.hiss(0.55, 1500, 1);
        this.hiss(0.35, 3200, 0.5, 0.1);
        break;
      case 'punch':
        this.hiss(0.08, 1100, 1);
        this.tone('square', 190 * up ** 0.3, 60, 0.12, 0, 0.7);
        break;
      case 'swipe':
        this.hiss(0.13, 4200, 0.35);
        break;
      case 'power':
        [523, 659, 784, 1047].forEach((note, i) =>
          this.tone('square', note, note, 0.1, i * 0.055, 0.35),
        );
        break;
      case 'tick':
        this.tone('square', 980, 980, 0.035, 0, 0.3);
        break;
      case 'count':
        this.tone('square', 440, 440, 0.13, 0, 0.4);
        break;
      case 'go':
        this.tone('square', 880, 880, 0.32, 0, 0.45);
        break;
      case 'win':
        [523, 659, 784, 1047, 1319].forEach((note, i) =>
          this.tone('triangle', note, note, i === 4 ? 0.42 : 0.13, i * 0.1),
        );
        break;
      case 'lose':
        [392, 349, 311, 233].forEach((note, i) =>
          this.tone('triangle', note, i === 3 ? note * 0.8 : note, i === 3 ? 0.5 : 0.16, i * 0.15),
        );
    }
  }

  private output(): { context: AudioContext; master: GainNode } {
    if (!this.context || !this.master) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') void this.context.resume();
    return { context: this.context, master: this.master };
  }

  private envelope(volume: number, start: number, seconds: number): GainNode {
    const { context, master } = this.output();
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    gain.connect(master);
    return gain;
  }

  private tone(
    type: OscillatorType,
    from: number,
    to: number,
    seconds: number,
    delay = 0,
    volume = 0.8,
  ): void {
    const { context } = this.output();
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + seconds);
    oscillator.connect(this.envelope(volume, start, seconds));
    oscillator.start(start);
    oscillator.stop(start + seconds);
  }

  /** Ruido filtrado: explosiones, chapuzones y roces. */
  private hiss(seconds: number, cutoff: number, volume: number, delay = 0): void {
    const { context } = this.output();
    if (!this.noise) {
      this.noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const start = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    source.connect(filter).connect(this.envelope(volume, start, seconds));
    source.start(start);
    source.stop(start + seconds);
  }
}
