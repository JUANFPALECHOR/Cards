import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { CatMascot } from '../cat-mascot/cat-mascot';
import { CatMood, CatPoses } from '../cat-mascot/cat-poses';

/**
 * El gato con su globo de texto, asomado por detrás de la tarjeta que venga después (esa tarjeta
 * necesita `position: relative` y `z-index: 1`). Decorativo.
 */
@Component({
  selector: 'app-cat-companion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CatMascot],
  host: { 'aria-hidden': 'true' },
  styleUrl: './cat-companion.scss',
  template: `
    <app-cat-mascot [mood]="mood()" [turn]="turn()" [still]="still()" />
    <p class="bubble" [attr.lang]="lang()">{{ text() }}</p>
  `,
})
export class CatCompanion {
  readonly mood = input<CatMood>('idle');
  readonly text = input.required<string>();
  readonly lang = input<string | null>(null);
  readonly turn = input<unknown>(null);
  readonly still = input(false, { transform: booleanAttribute });

  constructor() {
    const poses = inject(CatPoses);
    effect(() => {
      this.turn();
      untracked(() => poses.prepare(['happy', 'angry', 'talking', 'idle']));
    });
  }
}
