import { computed, signal } from '@angular/core';
import {
  Blank,
  BlankState,
  BlankView,
  ClozeLevel,
  checkTyped,
  correctLetters,
  levelInfo,
  normalizeWord,
  planBlanks,
  revealPrefix,
  summarize,
} from '../domain/cloze';
import { TimedLine } from '../domain/timeline';

export type ClozePhase = 'choose' | 'playing' | 'done';

const PENDING: BlankState = { status: 'pending', typed: '', hints: 0 };

/**
 * Una partida de «Completa la letra». Solo lleva el estado: la página decide cuándo pausar la
 * canción (cuando termina la línea del hueco activo).
 */
export class ClozeGame {
  readonly phase = signal<ClozePhase>('choose');
  readonly level = signal<ClozeLevel>(1);
  readonly blanks = signal<readonly Blank[]>([]);
  readonly states = signal<ReadonlyMap<string, BlankState>>(new Map());
  /** Último intento equivocado (para la animación de error). */
  readonly wrongTick = signal(0);

  /** El primer hueco sin resolver: es el que se está escribiendo. */
  readonly active = computed<Blank | null>(() => {
    const states = this.states();
    return this.blanks().find((blank) => states.get(blank.key)?.status === 'pending') ?? null;
  });
  readonly activeState = computed(() => {
    const active = this.active();
    return active ? (this.states().get(active.key) ?? PENDING) : null;
  });

  readonly views = computed<ReadonlyMap<string, BlankView>>(() => {
    const states = this.states();
    const firstLetter = levelInfo(this.level()).firstLetter;
    return new Map(
      this.blanks().map((blank) => [
        blank.key,
        { blank, state: states.get(blank.key) ?? PENDING, firstLetter },
      ]),
    );
  });

  readonly summary = computed(() => summarize(this.blanks(), this.states()));
  readonly resolved = computed(() => {
    let count = 0;
    for (const state of this.states().values()) if (state.status !== 'pending') count++;
    return count;
  });
  /** Palabras que costaron (con pista o saltadas), para repasarlas o guardarlas. */
  readonly toReview = computed(() => {
    const states = this.states();
    const seen = new Set<string>();
    return this.blanks().filter((blank) => {
      const status = states.get(blank.key)?.status;
      if ((status !== 'hinted' && status !== 'missed') || seen.has(blank.expected)) return false;
      seen.add(blank.expected);
      return true;
    });
  });

  start(
    level: ClozeLevel,
    timeline: readonly TimedLine[],
    known: ReadonlySet<string>,
    seed: number,
  ): boolean {
    const blanks = planBlanks(timeline, level, { known, seed });
    if (!blanks.length) return false;
    this.level.set(level);
    this.blanks.set(blanks);
    this.states.set(new Map(blanks.map((blank) => [blank.key, PENDING])));
    this.phase.set('playing');
    return true;
  }

  /** Lo escrito en el hueco activo. Devuelve true si con esto quedó completo. */
  type(value: string): boolean {
    const blank = this.active();
    const state = this.activeState();
    if (!blank || !state) return false;
    const result = checkTyped(value, blank);
    if (result === 'correct') {
      this.resolve(blank, {
        status: state.hints > 0 ? 'hinted' : 'correct',
        typed: '',
        hints: state.hints,
      });
      return true;
    }
    if (result === 'wrong' && normalizeWord(value).length > normalizeWord(state.typed).length) {
      this.wrongTick.update((tick) => tick + 1);
    }
    this.patch(blank, { ...state, typed: value });
    return false;
  }

  /** Revela la siguiente letra. Devuelve true si con esto se completó la palabra. */
  hint(): boolean {
    const blank = this.active();
    const state = this.activeState();
    if (!blank || !state) return false;
    const letters = correctLetters(state.typed, blank) + 1;
    const typed = revealPrefix(blank, letters);
    if (letters >= blank.expected.length) {
      this.resolve(blank, { status: 'hinted', typed: '', hints: state.hints + 1 });
      return true;
    }
    this.patch(blank, { status: 'pending', typed, hints: state.hints + 1 });
    return false;
  }

  /** Muestra la respuesta y pasa al siguiente hueco (sin puntos). */
  skip(): void {
    const blank = this.active();
    const state = this.activeState();
    if (blank && state) this.resolve(blank, { status: 'missed', typed: '', hints: state.hints });
  }

  /** Vuelve a la elección de nivel. */
  reset(): void {
    this.phase.set('choose');
    this.blanks.set([]);
    this.states.set(new Map());
  }

  private resolve(blank: Blank, state: BlankState): void {
    this.patch(blank, state);
    if (!this.active()) this.phase.set('done');
  }

  private patch(blank: Blank, state: BlankState): void {
    const next = new Map(this.states());
    next.set(blank.key, state);
    this.states.set(next);
  }
}
