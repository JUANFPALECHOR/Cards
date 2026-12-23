import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CatMascot } from '../cat-mascot/cat-mascot';
import { CatMood } from '../cat-mascot/cat-mood';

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
    <app-cat-mascot [mood]="mood()" [turn]="turn()" [voice]="voice()" />
    <p class="bubble" [attr.lang]="lang()">{{ text() }}</p>
  `,
})
export class CatCompanion {
  readonly mood = input<CatMood>('idle');
  readonly text = input.required<string>();
  readonly lang = input<string | null>(null);
  readonly turn = input<unknown>(null);
  /** Apertura de la boca según el audio (ver `CatMascot.voice`). */
  readonly voice = input<(() => number | null) | null>(null);
}
