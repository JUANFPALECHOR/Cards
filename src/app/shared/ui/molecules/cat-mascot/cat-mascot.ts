import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
} from '@angular/core';

export type CatMood = 'idle' | 'talking' | 'happy' | 'angry';

let nextId = 0;

/**
 * Mascota animada (SVG + CSS). Siempre respira y parpadea; `mood` cambia la cara y el gesto.
 * Decorativa: queda fuera del árbol de accesibilidad y nunca es la única señal de un estado.
 * El dibujo vive solo aquí: para cambiarlo (p. ej. por uno de Rive) basta con mantener las entradas.
 */
@Component({
  selector: 'app-cat-mascot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[attr.data-mood]': 'mood()',
    '[attr.data-still]': 'still() ? "" : null',
  },
  styleUrl: './cat-mascot.scss',
  templateUrl: './cat-mascot.html',
})
export class CatMascot {
  readonly mood = input<CatMood>('idle');
  /** Cambia de cara sin gesto (acciones de teclado). */
  readonly still = input(false, { transform: booleanAttribute });

  private readonly id = `cat-${nextId++}`;
  protected readonly leftEye = `${this.id}-left`;
  protected readonly rightEye = `${this.id}-right`;
  protected readonly leftClip = `url(#${this.leftEye})`;
  protected readonly rightClip = `url(#${this.rightEye})`;
  protected readonly eyesOpen = computed(() => this.mood() !== 'happy');
}
