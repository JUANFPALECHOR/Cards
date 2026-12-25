import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Icon } from '../../../shared/ui/atoms/icon/icon';
import { GameSounds } from './game-sounds';

/** Marcador sobre el escenario: vidas, lo que proyecte el juego, puntos y sonido. */
@Component({
  selector: 'app-game-hud',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  styleUrl: './game-hud.scss',
  template: `
    @if (maxLives() > 0) {
      <span class="pill lives" role="img" [attr.aria-label]="lives() + ' vidas'">
        @for (life of hearts(); track $index) {
          <app-icon name="heart" filled [size]="18" [class.is-lost]="$index >= lives()" />
        }
      </span>
    }
    <ng-content />
    <span class="space"></span>
    <span class="pill score">
      <app-icon name="star" filled [size]="16" />
      <span class="sr-only">Puntos</span>
      @for (value of [score()]; track value) {
        <strong>{{ value }}</strong>
      }
    </span>
    <button
      type="button"
      class="pill sound"
      [class.is-muted]="sounds.muted()"
      [attr.aria-pressed]="sounds.muted()"
      aria-label="Silenciar el juego"
      (click)="sounds.toggle()"
    >
      <app-icon name="volume" [size]="18" />
    </button>
  `,
})
export class GameHud {
  readonly score = input.required<number>();
  readonly lives = input(0);
  readonly maxLives = input(0);
  protected readonly hearts = computed(() => Array.from({ length: this.maxLives() }));
  protected readonly sounds = inject(GameSounds);
}
