import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon, IconName } from '../../../../shared/ui/atoms/icon/icon';

export interface GameStat {
  readonly label: string;
  readonly value: string | number;
}

/** Final de partida: puntos, récord, estadísticas, acciones y (opcional) las palabras a repasar. */
@Component({
  selector: 'app-game-result',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  styleUrl: '../game-card.scss',
  template: `
    <section class="card" aria-labelledby="result-title" role="status">
      <span class="hero-icon" [attr.data-tone]="tone()"
        ><app-icon [name]="icon()" [size]="30"
      /></span>
      <h1 id="result-title">{{ title() }}</h1>
      <p class="score">
        <strong>{{ score() }}</strong> puntos
      </p>
      @if (isNewRecord()) {
        <p class="record"><app-icon name="trophy" [size]="18" /> ¡Nuevo récord!</p>
      } @else if (best() > 0) {
        <p class="best"><app-icon name="star" [size]="16" /> Tu récord: {{ best() }} puntos</p>
      }
      <dl class="stats">
        @for (stat of stats(); track stat.label) {
          <div>
            <dt>{{ stat.label }}</dt>
            <dd>{{ stat.value }}</dd>
          </div>
        }
      </dl>
      <div class="actions"><ng-content /></div>
      <ng-content select="[review]" />
    </section>
  `,
})
export class GameResult {
  readonly title = input.required<string>();
  readonly icon = input<IconName>('star');
  readonly tone = input<'primary' | 'success' | 'accent' | 'info'>('success');
  readonly score = input.required<number>();
  readonly best = input(0);
  readonly isNewRecord = input(false);
  readonly stats = input<readonly GameStat[]>([]);
}
