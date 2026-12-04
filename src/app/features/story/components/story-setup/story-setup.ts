import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { stripAccents } from '../../../../shared/utils/text';
import { WordEntry } from '../../../spaced-repetition/data/learning.repository';
import { learningStatusOf } from '../../../spaced-repetition/domain/learning-state';
import {
  GENRES,
  LEVELS,
  STORY_MAX_WORDS,
  STORY_MIN_WORDS,
  StoryGenre,
  StoryLevel,
  StoryParams,
  StoryWord,
} from '../../domain/story';

/** Sugerencias visibles debajo de las elegidas. */
const SUGGESTIONS = 24;
const STATUS_ORDER = { difficult: 0, learning: 1, new: 2, provisional: 3, learned: 4 } as const;

/** Elegir género, palabras, nivel y protagonista antes de que la IA escriba la historia. */
@Component({
  selector: 'app-story-setup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './story-setup.html',
  styleUrl: './story-setup.scss',
})
export class StorySetup {
  readonly words = input.required<readonly WordEntry[]>();
  /** Palabras con las que empieza (el plan de hoy o las que más cuestan). */
  readonly preselected = input<readonly string[]>([]);
  readonly create = output<StoryParams>();

  protected readonly genres = GENRES;
  protected readonly levels = LEVELS;
  protected readonly min = STORY_MIN_WORDS;
  protected readonly max = STORY_MAX_WORDS;

  protected readonly genre = signal<StoryGenre>('mystery');
  protected readonly level = signal<StoryLevel>('easy');
  protected readonly hero = signal('');
  protected readonly twist = signal(true);
  protected readonly query = signal('');
  protected readonly chosen = signal<readonly string[]>([]);

  private readonly byId = computed(() => new Map(this.words().map((word) => [word.itemId, word])));
  protected readonly chosenWords = computed(() =>
    this.chosen()
      .map((id) => this.byId().get(id))
      .filter((word): word is WordEntry => word !== undefined),
  );
  protected readonly suggestions = computed(() => {
    const chosen = new Set(this.chosen());
    const query = key(this.query());
    return this.words()
      .filter((word) => !chosen.has(word.itemId))
      .filter(
        (word) => !query || key(word.term).includes(query) || key(word.translation).includes(query),
      )
      .map((word, index) => ({ word, index, rank: STATUS_ORDER[learningStatusOf(word.state)] }))
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .slice(0, SUGGESTIONS)
      .map(({ word }) => word);
  });
  protected readonly ready = computed(() => this.chosen().length >= STORY_MIN_WORDS);
  protected readonly full = computed(() => this.chosen().length >= STORY_MAX_WORDS);
  protected readonly selectedGenre = computed(
    () => GENRES.find((genre) => genre.id === this.genre()) ?? GENRES[0],
  );

  constructor() {
    effect(() => {
      const preselected = this.preselected();
      const words = this.words();
      untracked(() => {
        const valid = preselected.filter((id) => words.some((word) => word.itemId === id));
        this.chosen.set(valid.length ? valid.slice(0, STORY_MAX_WORDS) : defaultPick(words));
      });
    });
  }

  protected add(id: string): void {
    if (!this.full()) this.chosen.update((ids) => [...ids, id]);
  }

  protected remove(id: string): void {
    this.chosen.update((ids) => ids.filter((item) => item !== id));
  }

  protected surpriseGenre(): void {
    const others = GENRES.filter((genre) => genre.id !== this.genre());
    this.genre.set(others[Math.floor(Math.random() * others.length)].id);
  }

  protected onQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected onHero(event: Event): void {
    this.hero.set((event.target as HTMLInputElement).value.slice(0, 40));
  }

  protected submit(): void {
    if (!this.ready()) return;
    const words: StoryWord[] = this.chosenWords().map(({ itemId, term, translation }) => ({
      itemId,
      term,
      translation,
    }));
    const hero = this.hero().trim();
    this.create.emit({
      words,
      genre: this.genre(),
      level: this.level(),
      hero: /^[\p{L}][\p{L} '’-]*$/u.test(hero) ? hero : null,
      twist: this.twist(),
    });
  }
}

/** Sin plan: las que más cuestan y algunas nuevas (6 en total). */
function defaultPick(words: readonly WordEntry[]): string[] {
  return words
    .map((word, index) => ({ word, index, rank: STATUS_ORDER[learningStatusOf(word.state)] }))
    .filter(({ rank }) => rank <= 2)
    .sort((a, b) => a.rank - b.rank || b.index - a.index)
    .slice(0, 6)
    .map(({ word }) => word.itemId);
}

function key(text: string): string {
  return stripAccents(text.toLocaleLowerCase('es').trim());
}
