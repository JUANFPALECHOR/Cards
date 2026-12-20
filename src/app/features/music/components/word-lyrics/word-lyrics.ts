import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { BlankView, correctLetters, normalizeWord, splitToken, wordKey } from '../../domain/cloze';

/** Una línea dividida en palabras (de la línea de tiempo o de la letra sin tiempos). */
export interface WordLine {
  readonly index: number;
  readonly words: readonly string[];
  readonly gap: boolean;
}

export interface WordSelection {
  readonly line: number;
  readonly from: number;
  readonly to: number;
}

interface Piece {
  readonly key: string;
  readonly index: number;
  readonly lead: string;
  readonly core: string;
  readonly trail: string;
  readonly known: boolean;
}

/**
 * Letra palabra por palabra, en dos modos:
 *   · pick: cada palabra es un botón para elegirla y guardarla (las que ya guardaste se marcan).
 *   · game: algunas palabras son huecos que se van llenando con lo que escribes.
 */
@Component({
  selector: 'app-word-lyrics',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './word-lyrics.html',
  styleUrl: './word-lyrics.scss',
  host: { '[attr.data-mode]': 'mode()' },
})
export class WordLyrics {
  readonly lines = input.required<readonly WordLine[]>();
  readonly mode = input.required<'pick' | 'game'>();
  /** Línea que suena ahora (-1 antes de empezar o si la letra no tiene tiempos). */
  readonly current = input(-1);
  readonly follow = input(true);
  readonly selection = input<WordSelection | null>(null);
  /** Términos de una palabra del vocabulario del usuario, normalizados. */
  readonly known = input<ReadonlySet<string>>(new Set());
  readonly blanks = input<ReadonlyMap<string, BlankView>>(new Map());
  readonly activeKey = input<string | null>(null);

  readonly wordPick = output<{ line: number; word: number }>();
  readonly manualScroll = output<void>();

  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

  protected readonly rows = computed(() => {
    const known = this.known();
    return this.lines().map((line) => ({
      ...line,
      pieces: line.words.map((text, index): Piece => {
        const { lead, core, trail } = splitToken(text);
        return {
          key: wordKey(line.index, index),
          index,
          lead,
          core,
          trail,
          known: !!core && known.has(normalizeWord(core)),
        };
      }),
    }));
  });

  constructor() {
    effect(() => {
      const index = this.current();
      if (!this.follow() || index < 0) return;
      untracked(() => this.scrollTo(index));
    });
    // En el juego, el hueco activo siempre a la vista.
    effect(() => {
      const key = this.activeKey();
      if (!key || !this.follow()) return;
      untracked(() => this.scrollTo(Number(key.split(':')[0])));
    });
  }

  protected selected(line: number, word: number): boolean {
    const selection = this.selection();
    return !!selection && selection.line === line && word >= selection.from && word <= selection.to;
  }

  /** Parte bien escrita y parte equivocada de un hueco pendiente. */
  protected typedParts(view: BlankView): { good: string; bad: string } {
    const typed = view.state.typed;
    const good = correctLetters(typed, view.blank);
    let count = 0;
    let cut = 0;
    for (const char of typed) {
      if (count >= good) break;
      cut += char.length;
      if (normalizeWord(char)) count++;
    }
    return { good: typed.slice(0, cut), bad: typed.slice(cut) };
  }

  protected state(index: number): 'past' | 'current' | 'future' {
    const current = this.current();
    if (current < 0) return 'future';
    return index === current ? 'current' : index < current ? 'past' : 'future';
  }

  protected onUserScroll(): void {
    if (this.follow()) this.manualScroll.emit();
  }

  private scrollTo(index: number): void {
    const scroller = this.scroller().nativeElement;
    const line = scroller.querySelector<HTMLElement>(`[data-line="${index}"]`);
    if (!line) return;
    const top = line.offsetTop - scroller.clientHeight * 0.38 + line.offsetHeight / 2;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
  }
}
