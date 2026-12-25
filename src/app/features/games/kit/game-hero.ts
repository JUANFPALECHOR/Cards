import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { CatMascot } from '../../../shared/ui/molecules/cat-mascot/cat-mascot';
import { GameCat } from './game-cat';

/** El gato en el escenario, con su globo de texto. Tamaño: `--hero`. */
@Component({
  selector: 'app-game-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CatMascot],
  host: { 'aria-hidden': 'true', '[attr.data-bubble]': 'bubble()' },
  styles: `
    :host {
      position: relative;
      display: block;
      width: var(--hero, 10rem);
    }
    app-cat-mascot {
      --cat-width: var(--hero, 10rem);
      display: block;
    }
    p {
      position: absolute;
      top: 12%;
      left: 92%;
      z-index: 8;
      width: max-content;
      max-width: min(11rem, 40vw);
      padding: var(--space-2) var(--space-3);
      border-radius: 1rem 1rem 1rem 0.2rem;
      background: #fff;
      color: #1d1238;
      font-size: var(--font-size-sm);
      font-weight: var(--font-weight-semibold);
      line-height: 1.25;
      pointer-events: none;
      transform-origin: 0 100%;
      animation: say 3.2s var(--ease-out) forwards;
    }
    :host([data-bubble='top']) p {
      top: auto;
      bottom: 96%;
      left: 30%;
    }
    @media (max-width: 39.99rem) {
      /* El gato va centrado: el globo se pega al borde derecho del escenario. */
      :host([data-bubble='side']) p {
        top: var(--bubble-top, -4%);
        right: calc((var(--hero, 10rem) - 100vw + 5rem) / 2);
        left: auto;
        max-width: 9.5rem;
        border-radius: 1rem 1rem 0.2rem 1rem;
      }
      :host([data-bubble='beside']) p {
        max-width: 8.25rem;
      }
      :host([data-bubble='top']) p {
        left: 0;
        max-width: 9.5rem;
      }
    }
    @keyframes say {
      from {
        opacity: 0;
        transform: scale(0.5);
      }
      6% {
        opacity: 1;
        transform: scale(1.06);
      }
      9%,
      92% {
        opacity: 1;
        transform: none;
      }
      to {
        opacity: 0;
      }
    }
  `,
  template: `
    <app-cat-mascot [mood]="cat.mood()" [turn]="cat.turn()" />
    @for (line of [cat.text()]; track line) {
      @if (line) {
        <p>{{ line }}</p>
      }
    }
  `,
})
export class GameHero {
  /** `side`: en pantallas angostas, gato centrado; `beside`: siempre al lado; `top`: encima. */
  readonly bubble = input<'side' | 'beside' | 'top'>('side');
  protected readonly cat = inject(GameCat);
}
