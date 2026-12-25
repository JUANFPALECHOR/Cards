import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { GameCat } from '../../kit/game-cat';
import { prefersCalm } from '../../kit/game-fx';
import { GameHero } from '../../kit/game-hero';
import { GameSounds } from '../../kit/game-sounds';
import { GameWorld, Scene } from '../../kit/game-world';

export interface GameStat {
  readonly label: string;
  readonly value: string | number;
}

const COUNT_UP_MS = 900;

/** Final de una partida: puntaje que sube, récord con confeti, datos y botones (proyectados). */
@Component({
  selector: 'app-game-result',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, GameHero, GameWorld],
  providers: [GameCat],
  styleUrls: ['../game-panel.scss', './game-result.scss'],
  template: `
    <app-game-world [scene]="scene()" [heat]="isNewRecord() ? 2 : 0">
      <app-game-hero stage class="hero" />
      <section aria-labelledby="result-title">
        <h1 id="result-title">{{ title() }}</h1>
        <p class="score">
          <strong aria-hidden="true">{{ shown() }}</strong>
          <span class="sr-only">{{ score() }}</span> puntos
        </p>
        @if (isNewRecord()) {
          <p class="record"><app-icon name="trophy" [size]="20" /> ¡Nuevo récord!</p>
        } @else if (best() > 0) {
          <p class="chip"><app-icon name="trophy" [size]="16" /> Récord: {{ best() }}</p>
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
    </app-game-world>
  `,
})
export class GameResult {
  readonly scene = input.required<Scene>();
  readonly title = input.required<string>();
  readonly score = input.required<number>();
  readonly best = input(0);
  readonly isNewRecord = input(false);
  readonly stats = input<readonly GameStat[]>([]);

  protected readonly shown = signal(0);
  private readonly world = viewChild.required(GameWorld);

  constructor() {
    const cat = inject(GameCat);
    const sounds = inject(GameSounds);
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const record = this.isNewRecord();
      cat.rest(record ? 'proud' : 'idle');
      cat.react(record ? 'proud' : 'happy', record ? 'gameRecord' : 'gameOver');
      sounds.play(record ? 'win' : 'lose');
      if (record) this.world().fx().confetti();
      this.world().reveal();

      if (prefersCalm()) {
        this.shown.set(this.score());
        return;
      }
      const start = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, Math.max(0, now - start) / COUNT_UP_MS);
        this.shown.set(Math.round(this.score() * (1 - (1 - progress) ** 3)));
        if (progress < 1) frame = requestAnimationFrame(step);
      };
      let frame = requestAnimationFrame(step);
      destroyRef.onDestroy(() => cancelAnimationFrame(frame));
    });
  }
}
