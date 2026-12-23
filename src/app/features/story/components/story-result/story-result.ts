import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CatMascot } from '../../../../shared/ui/molecules/cat-mascot/cat-mascot';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { GenreInfo, StoryWord } from '../../domain/story';

/** Pieza de confeti (posición, retraso y color aleatorios pero fijos). */
interface Confetti {
  readonly left: number;
  readonly delay: number;
  readonly color: string;
  readonly rotate: number;
}

const COLORS = ['#f59e0b', '#ef4444', '#10b981', '#3b82f6', '#a855f7', '#ec4899'];

/** Final: estrellas, puntos, confeti y qué palabras te costaron. */
@Component({
  selector: 'app-story-result',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CatMascot, Icon],
  templateUrl: './story-result.html',
  styleUrl: './story-result.scss',
  host: { '[style.--a]': 'genre().colors[0]', '[style.--b]': 'genre().colors[1]' },
})
export class StoryResult {
  readonly genre = input.required<GenreInfo>();
  readonly title = input.required<string>();
  readonly stars = input.required<number>();
  readonly points = input.required<number>();
  readonly quizRight = input.required<number>();
  readonly quizTotal = input.required<number>();
  readonly results = input.required<readonly { word: StoryWord; firstTry: boolean }[]>();

  readonly again = output<void>();
  readonly reread = output<void>();
  readonly retry = output<void>();

  protected readonly starList = [1, 2, 3];
  protected readonly firstTry = computed(() => this.results().filter((r) => r.firstTry).length);
  protected readonly headline = computed(
    () => ['¡Buen intento!', '¡Muy bien!', '¡Leyenda total!'][this.stars() - 1] ?? '¡Listo!',
  );
  protected readonly confetti: readonly Confetti[] = Array.from({ length: 36 }, (_, index) => ({
    left: Math.random() * 100,
    delay: Math.random() * 0.9,
    color: COLORS[index % COLORS.length],
    rotate: Math.random() * 360,
  }));
}
