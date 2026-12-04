import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { GenreInfo, StoryQuestion } from '../../domain/story';

/** Tres preguntas de comprensión sobre la trama, una a la vez. */
@Component({
  selector: 'app-story-quiz',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './story-quiz.html',
  styleUrl: './story-quiz.scss',
  host: { '[style.--a]': 'genre().colors[0]', '[style.--b]': 'genre().colors[1]' },
})
export class StoryQuiz {
  readonly questions = input.required<readonly StoryQuestion[]>();
  readonly genre = input.required<GenreInfo>();
  /** Respuestas correctas. */
  readonly finished = output<number>();

  protected readonly index = signal(0);
  protected readonly chosen = signal<number | null>(null);
  protected readonly right = signal(0);
  protected readonly current = computed(() => this.questions()[this.index()] ?? null);
  protected readonly last = computed(() => this.index() >= this.questions().length - 1);

  protected choose(option: number): void {
    const question = this.current();
    if (!question || this.chosen() !== null) return;
    this.chosen.set(option);
    if (option === question.answer) this.right.update((value) => value + 1);
  }

  protected next(): void {
    if (this.last()) {
      this.finished.emit(this.right());
      return;
    }
    this.index.update((value) => value + 1);
    this.chosen.set(null);
  }
}
