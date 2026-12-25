import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Icon, IconName } from '../../../../shared/ui/atoms/icon/icon';
import { GameCat } from '../../kit/game-cat';
import { GameHero } from '../../kit/game-hero';
import { GameWorld, Scene } from '../../kit/game-world';

export interface GameRule {
  readonly icon: IconName;
  readonly text: string;
}

/** Portada de un juego: su mundo, el gato, cómo se juega, el récord y el botón (proyectado). */
@Component({
  selector: 'app-game-intro',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, GameHero, GameWorld],
  providers: [GameCat],
  styleUrls: ['../game-panel.scss', './game-intro.scss'],
  template: `
    <app-game-world [scene]="scene()">
      <app-game-hero stage class="hero" />
      <section aria-labelledby="game-title">
        <h1 id="game-title">{{ title() }}</h1>
        @if (setName(); as name) {
          <p class="chip"><app-icon name="stack" [size]="16" /> {{ name }}</p>
        }
        <p class="lead">{{ description() }}</p>
        <ul class="rules">
          @for (rule of rules(); track rule.text) {
            <li>
              <span class="rule-icon"><app-icon [name]="rule.icon" [size]="22" /></span>
              {{ rule.text }}
            </li>
          }
        </ul>
        <div class="actions"><ng-content /></div>
        @if (best() > 0) {
          <p class="best">
            <app-icon name="trophy" [size]="18" /> Tu récord: {{ best() }} puntos. ¿Lo superas?
          </p>
        }
        <p class="note">Es práctica para divertirte: no cambia tu progreso.</p>
      </section>
    </app-game-world>
  `,
})
export class GameIntro {
  readonly scene = input.required<Scene>();
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly rules = input<readonly GameRule[]>([]);
  readonly best = input(0);
  readonly setName = input<string | null>(null);

  constructor() {
    inject(GameCat).say('gameReady');
  }
}
