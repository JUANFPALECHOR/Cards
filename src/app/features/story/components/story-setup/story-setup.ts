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
import { RouterLink } from '@angular/router';
import { Icon, IconName } from '../../../../shared/ui/atoms/icon/icon';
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
const RANDOM_WORDS = 6;
const STATUS_ORDER = { difficult: 0, learning: 1, new: 2, provisional: 3, learned: 4 } as const;

/** Elegir género, palabras, nivel y protagonista antes de que la IA escriba la historia. */
@Component({
  selector: 'app-story-setup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './story-setup.html',
  styleUrls: ['./story-setup.scss', './story-setup-fields.scss'],
})
export class StorySetup {
  readonly words = input.required<readonly WordEntry[]>();
  /** Palabras con las que empieza (el plan de hoy o las que más cuestan). */
  readonly preselected = input<readonly string[]>([]);
  /** Motivo por el que falló el último intento. */
  readonly error = input<string | null>(null);
  readonly create = output<StoryParams>();

  protected readonly genres = GENRES;
  protected readonly levels = LEVELS;
  protected readonly levelIcons: Record<StoryLevel, IconName> = {
    easy: 'feather',
    medium: 'chart',
    hard: 'trophy',
  };
  protected readonly min = STORY_MIN_WORDS;
  protected readonly max = STORY_MAX_WORDS;

  protected readonly genre = signal<StoryGenre>('mystery');
  protected readonly level = signal<StoryLevel>('easy');
  protected readonly hero = signal('');
  protected readonly twist = signal(true);
  protected readonly query = signal('');
  /** El buscador tiene el foco: se muestran las sugerencias. */
  protected readonly finding = signal(false);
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

  /** Al azar: otro género, un nivel y 6 palabras. */
  protected surprise(): void {
    this.genre.set(pick(GENRES.filter((genre) => genre.id !== this.genre())).id);
    this.level.set(pick(LEVELS).id);
    this.chosen.set(shuffle(this.words().map((word) => word.itemId)).slice(0, RANDOM_WORDS));
  }

  protected onFinderBlur(event: FocusEvent): void {
    const finder = event.currentTarget as HTMLElement;
    if (!finder.contains(event.relatedTarget as Node | null)) this.finding.set(false);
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

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function key(text: string): string {
  return stripAccents(text.toLocaleLowerCase('es').trim());
}
