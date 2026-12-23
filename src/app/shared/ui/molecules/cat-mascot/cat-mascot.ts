import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
} from '@angular/core';
import { CatMood, CatPoses } from './cat-poses';

/**
 * Mascota: una pose al azar para cada ánimo, con movimiento propio (respira, salta, se sacude…).
 * Decorativa: queda fuera del árbol de accesibilidad y nunca es la única señal de un estado.
 */
@Component({
  selector: 'app-cat-mascot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[attr.data-mood]': 'mood()',
    '[attr.data-still]': 'still() ? "" : null',
    '[attr.data-framed]': 'framed() ? "" : null',
  },
  styleUrl: './cat-mascot.scss',
  template: `
    @for (pose of current(); track pose) {
      <span class="gesture">
        <img [src]="pose.url" width="480" height="480" alt="" draggable="false" decoding="async" />
      </span>
    }
  `,
})
export class CatMascot {
  readonly mood = input<CatMood>('idle');
  /** Al cambiar, elige otra pose aunque el ánimo sea el mismo (p. ej. la tarjeta siguiente). */
  readonly turn = input<unknown>(null);
  /** Cambia de pose sin gesto (acciones de teclado). */
  readonly still = input(false, { transform: booleanAttribute });
  /** Sobre un círculo de color que recorta el borde inferior del dibujo. */
  readonly framed = input(false, { transform: booleanAttribute });

  private readonly poses = inject(CatPoses);
  /** Lista de un elemento: recrear la imagen reinicia el gesto en cada reacción. */
  protected readonly current = computed(() => {
    this.turn();
    return [{ url: this.poses.pose(this.mood()) }];
  });
}
