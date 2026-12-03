import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { currentTimeZone } from '../../../../shared/utils/dates';
import {
  LearningOverview,
  LearningRepository,
} from '../../../spaced-repetition/data/learning.repository';
import { NextStep, recommendNextStep } from '../../domain/next-step';

/**
 * «Siguiente paso recomendado» al final de cada sesión (y en Inicio). Si recibe `overview` lo usa;
 * si no, lo carga. Si la carga falla no muestra nada: es una ayuda, no un bloqueo.
 */
@Component({
  selector: 'app-next-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Button, Icon],
  styleUrl: './next-step.scss',
  template: `
    @if (step(); as s) {
      <section class="next" [attr.data-kind]="s.kind" aria-labelledby="next-step-title">
        <span class="icon"><app-icon [name]="s.icon" [size]="22" /></span>
        <div class="text">
          <p class="eyebrow">Siguiente paso recomendado</p>
          <h2 id="next-step-title" class="title">{{ s.title }}</h2>
          <p class="description">{{ s.description }}</p>
        </div>
        <a
          appButton
          class="action"
          [routerLink]="s.link"
          [queryParams]="s.queryParams"
          (click)="chosen.emit(s)"
        >
          {{ s.action }} <app-icon name="chevron-right" [size]="18" />
        </a>
      </section>
    }
  `,
})
export class NextStepCard {
  /** Resumen ya cargado por la página (evita una segunda consulta). */
  readonly overview = input<LearningOverview | null>(null);
  /** Lo que se acaba de terminar, para no recomendar lo mismo si ya no queda nada. */
  readonly after = input<NextStep['kind'] | null>(null);
  /** Se emite al pulsar la acción (útil si el destino es la misma página y hay que reiniciarla). */
  readonly chosen = output<NextStep>();

  private readonly learning = inject(LearningRepository);
  private readonly loaded = signal<LearningOverview | null>(null);

  protected readonly step = computed(() => {
    const overview = this.overview() ?? this.loaded();
    return overview ? recommendNextStep(overview, this.after()) : null;
  });

  constructor() {
    // Pequeña espera: deja que se guarden las últimas respuestas de la sesión antes de leer.
    setTimeout(() => {
      if (this.overview()) return;
      this.learning.getOverview(currentTimeZone()).then(
        (overview) => this.loaded.set(overview),
        () => undefined,
      );
    }, 400);
  }
}
