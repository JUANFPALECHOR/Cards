import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  output,
  signal,
} from '@angular/core';
import { GameSounds } from './game-sounds';

export const COUNT_MS = 620;
const STEPS = ['3', '2', '1', '¡YA!'];

/** Cuenta regresiva sobre el escenario; `done` se emite al decir «¡YA!». */
@Component({
  selector: 'app-game-countdown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'status' },
  styles: `
    :host {
      position: absolute;
      inset: 0;
      z-index: 30;
      display: grid;
      place-items: center;
      background: rgb(10 6 30 / 0.45);
      pointer-events: none;
    }
    span {
      font-size: clamp(6rem, 24vw, 11rem);
      font-weight: 700;
      font-style: italic;
      line-height: 1;
      color: #fff;
      text-shadow:
        0 6px 0 var(--w-accent, #ff5fa2),
        0 18px 40px rgb(0 0 0 / 0.5);
      animation: slam 520ms cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    @keyframes slam {
      from {
        opacity: 0;
        transform: scale(2.4) rotate(-10deg);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      span {
        animation: none;
      }
    }
  `,
  template: `
    @for (label of [steps[step()]]; track label) {
      <span>{{ label }}</span>
    }
  `,
})
export class GameCountdown {
  readonly done = output<void>();
  protected readonly steps = STEPS;
  protected readonly step = signal(0);

  constructor() {
    const sounds = inject(GameSounds);
    sounds.play('count');
    const timer = setInterval(() => {
      if (this.step() === STEPS.length - 1) {
        clearInterval(timer);
        return;
      }
      this.step.update((step) => step + 1);
      const last = this.step() === STEPS.length - 1;
      sounds.play(last ? 'go' : 'count');
      if (last) setTimeout(() => !stopped && this.done.emit(), COUNT_MS * 0.7);
    }, COUNT_MS);
    let stopped = false;
    inject(DestroyRef).onDestroy(() => {
      stopped = true;
      clearInterval(timer);
    });
  }
}
