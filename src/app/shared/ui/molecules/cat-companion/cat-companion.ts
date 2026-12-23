import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { CatLines } from '../cat-mascot/cat-lines';
import { CatMascot } from '../cat-mascot/cat-mascot';
import { CatMood } from '../cat-mascot/cat-mood';
import { REACTION_MS } from './cat-banter';

/**
 * El gato con su globo de texto, asomado por detrás de la tarjeta que venga después (esa tarjeta
 * necesita `position: relative` y `z-index: 1`). Decorativo. Si lo tocan, protesta.
 */
@Component({
  selector: 'app-cat-companion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CatMascot],
  host: { 'aria-hidden': 'true' },
  styleUrl: './cat-companion.scss',
  template: `
    <app-cat-mascot [mood]="mood()" [turn]="turn()" [voice]="voice()" (poked)="complain()" />
    @for (line of [complaint() ?? text()]; track line) {
      <p class="bubble" [attr.lang]="complaint() ? null : lang()">{{ line }}</p>
    }
  `,
})
export class CatCompanion {
  readonly mood = input<CatMood>('idle');
  readonly text = input.required<string>();
  readonly lang = input<string | null>(null);
  readonly turn = input<unknown>(null);
  /** Apertura de la boca según el audio (ver `CatMascot.voice`). */
  readonly voice = input<(() => number | null) | null>(null);

  private readonly lines = inject(CatLines);
  protected readonly complaint = signal<string | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected complain(): void {
    clearTimeout(this.timer);
    this.complaint.set(this.lines.pick('poke'));
    this.timer = setTimeout(() => this.complaint.set(null), REACTION_MS);
  }
}
