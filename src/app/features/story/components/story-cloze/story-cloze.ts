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
import { shuffle } from '../../../../shared/utils/random';
import {
  Blank,
  GenreInfo,
  Story,
  StoryWord,
  blanksOf,
  segmentsOf,
  spanishSegments,
} from '../../domain/story';

export interface ClozeResult {
  /** Por palabra: ¿la acertaste a la primera? */
  readonly results: readonly { readonly word: StoryWord; readonly firstTry: boolean }[];
  readonly bestCombo: number;
}

interface Chip {
  readonly id: number;
  readonly word: StoryWord;
}

/**
 * El reto: la historia vuelve con tus palabras escondidas y las devuelves a su sitio desde un
 * banco de fichas. Racha de aciertos, temblor al fallar y pista en español si te atascas.
 */
@Component({
  selector: 'app-story-cloze',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './story-cloze.html',
  styleUrls: ['./story-cloze.scss', './story-cloze-hint.scss'],
  host: { '[style.--a]': 'genre().colors[0]', '[style.--b]': 'genre().colors[1]' },
})
export class StoryCloze {
  readonly story = input.required<Story>();
  readonly words = input.required<readonly StoryWord[]>();
  readonly genre = input.required<GenreInfo>();
  readonly finished = output<ClozeResult>();

  protected readonly blanks = computed(() => blanksOf(this.story(), this.words()));
  protected readonly paragraphs = computed(() =>
    this.story().paragraphs.map((paragraph) => segmentsOf(paragraph.en, this.words())),
  );
  /** Traducciones con el equivalente de cada palabra (para la pista). */
  protected readonly translations = computed(() =>
    this.story().paragraphs.map((paragraph) => spanishSegments(paragraph.es, this.words())),
  );
  protected readonly chips = signal<readonly Chip[]>([]);
  protected readonly solved = signal<ReadonlySet<number>>(new Set());
  protected readonly failed = signal<ReadonlySet<number>>(new Set());
  protected readonly selected = signal(0);
  protected readonly wrongChip = signal<number | null>(null);
  protected readonly justSolved = signal<number | null>(null);
  protected readonly combo = signal(0);
  protected readonly bestCombo = signal(0);
  protected readonly hintFor = signal<number | null>(null);

  protected readonly complete = computed(
    () => this.blanks().length > 0 && this.solved().size === this.blanks().length,
  );
  protected readonly percent = computed(() =>
    this.blanks().length ? Math.round((100 * this.solved().size) / this.blanks().length) : 0,
  );
  protected readonly activeBlank = computed(() => this.blanks()[this.selected()] ?? null);

  constructor() {
    effect(() => {
      const blanks = this.blanks();
      const words = this.words();
      untracked(() => this.reset(blanks, words));
    });
  }

  /** Hueco de un trozo de párrafo, o null si no es la primera aparición de su palabra. */
  protected blankAt(paragraph: number, segment: number): Blank | null {
    return (
      this.blanks().find((item) => item.paragraph === paragraph && item.segment === segment) ?? null
    );
  }

  protected isSolvedWord(word: StoryWord): boolean {
    const blank = this.blanks().find((item) => item.word.itemId === word.itemId);
    return blank ? this.solved().has(blank.id) : true;
  }

  protected select(blank: Blank): void {
    if (!this.solved().has(blank.id)) this.selected.set(blank.id);
  }

  protected pick(chip: Chip): void {
    const blank = this.activeBlank();
    if (!blank || this.solved().has(blank.id)) return;
    if (chip.word.itemId === blank.word.itemId) {
      this.solved.update((set) => new Set([...set, blank.id]));
      this.chips.update((chips) => chips.filter((item) => item.id !== chip.id));
      this.justSolved.set(blank.id);
      this.combo.update((combo) => combo + 1);
      this.bestCombo.update((best) => Math.max(best, this.combo()));
      this.hintFor.set(null);
      const next = this.blanks().find((item) => !this.solved().has(item.id));
      if (next) this.selected.set(next.id);
    } else {
      this.failed.update((set) => new Set([...set, blank.id]));
      this.combo.set(0);
      this.wrongChip.set(chip.id);
      setTimeout(() => this.wrongChip.set(null), 450);
    }
  }

  protected toggleHint(): void {
    const blank = this.activeBlank();
    if (!blank) return;
    this.hintFor.update((current) => (current === blank.paragraph ? null : blank.paragraph));
  }

  protected finish(): void {
    this.finished.emit({
      results: this.blanks().map((blank) => ({
        word: blank.word,
        firstTry: !this.failed().has(blank.id),
      })),
      bestCombo: this.bestCombo(),
    });
  }

  private reset(blanks: readonly Blank[], words: readonly StoryWord[]): void {
    const used = new Set(blanks.map((blank) => blank.word.itemId));
    // Fichas trampa: palabras elegidas que la historia no usó (máximo 2).
    const decoys = words.filter((word) => !used.has(word.itemId)).slice(0, 2);
    this.chips.set(
      shuffle([...blanks.map((blank) => blank.word), ...decoys]).map((word, id) => ({ id, word })),
    );
    this.solved.set(new Set());
    this.failed.set(new Set());
    this.selected.set(0);
    this.combo.set(0);
    this.bestCombo.set(0);
  }
}
