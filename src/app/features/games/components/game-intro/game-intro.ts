import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon, IconName } from '../../../../shared/ui/atoms/icon/icon';

/** Portada de un juego: qué es, cómo se juega, récord y el botón de empezar (proyectado). */
@Component({
  selector: 'app-game-intro',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  styleUrl: '../game-card.scss',
  template: `
    <section class="card" aria-labelledby="game-title">
      <span class="hero-icon" [attr.data-tone]="tone()"
        ><app-icon [name]="icon()" [size]="30"
      /></span>
      <h1 id="game-title">{{ title() }}</h1>
      @if (setName(); as name) {
        <p class="chip"><app-icon name="stack" [size]="16" /> {{ name }}</p>
      }
      <p class="lead">{{ description() }}</p>
      <ul class="rules">
        @for (rule of rules(); track rule) {
          <li>{{ rule }}</li>
        }
      </ul>
      @if (best() > 0) {
        <p class="best"><app-icon name="star" [size]="16" /> Tu récord: {{ best() }} puntos</p>
      }
      <div class="actions"><ng-content /></div>
      <p class="practice-note">Es práctica para divertirte: no cambia tu progreso.</p>
    </section>
  `,
})
export class GameIntro {
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly icon = input.required<IconName>();
  readonly tone = input<'primary' | 'success' | 'accent' | 'info'>('primary');
  readonly rules = input<readonly string[]>([]);
  readonly best = input(0);
  readonly setName = input<string | null>(null);
}
