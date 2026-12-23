import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { CatLine, CatLineDetails, CatLines } from '../cat-mascot/cat-lines';
import { CatMood } from '../cat-mascot/cat-mood';

/** Cuánto dura en el globo la reacción a una respuesta. */
export const REACTION_MS = 2600;
/** Cuánto espera en silencio antes de apurar. */
export const PATIENCE_MS = 18_000;
/** Cada cuántos aciertos seguidos presume. */
const STREAK_STEP = 3;

interface Reaction {
  readonly mood: CatMood;
  readonly text: string;
}

/**
 * La conversación del gato durante una sesión de estudio: qué dice y con qué ánimo. Recuerda los
 * aciertos y fallos seguidos para presumir o dar ánimo. Se provee en cada sesión.
 */
@Injectable()
export class CatBanter {
  private readonly lines = inject(CatLines);
  private readonly resting = signal('');
  private readonly reaction = signal<Reaction | null>(null);
  private readonly turns = signal(0);
  private hits = 0;
  private misses = 0;
  private reactionTimer: ReturnType<typeof setTimeout> | undefined;
  private patienceTimer: ReturnType<typeof setTimeout> | undefined;

  readonly mood = computed<CatMood>(() => this.reaction()?.mood ?? 'idle');
  readonly text = computed(() => this.reaction()?.text ?? this.resting());
  /** Cambia con cada reacción: repite el gesto aunque el ánimo sea el mismo. */
  readonly turn = this.turns.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.reactionTimer);
      clearTimeout(this.patienceTimer);
    });
  }

  /** Empieza una sesión nueva. */
  reset(): void {
    this.hits = 0;
    this.misses = 0;
    this.settle();
  }

  /** Olvida la reacción en curso. */
  settle(): void {
    clearTimeout(this.reactionTimer);
    this.reaction.set(null);
  }

  /** Presenta una pregunta; si pasa mucho rato sin respuesta, la apura una vez. */
  ask(kind: 'first' | 'question' | 'retry' | 'last'): void {
    this.rest(kind);
    this.patienceTimer = setTimeout(() => this.react('waiting', 'waiting'), PATIENCE_MS);
  }

  /** Dice algo mientras espera, sin apurar. */
  rest(kind: CatLine): void {
    clearTimeout(this.patienceTimer);
    this.resting.set(this.lines.pick(kind));
  }

  /** `hold`: la reacción se queda hasta que se llame a `settle`. */
  correct(word: string, { hard = false, hold = false } = {}): void {
    this.hits++;
    this.misses = 0;
    if (hard) this.react('relieved', 'hard', { word }, hold);
    else if (this.hits % STREAK_STEP === 0) {
      this.react('proud', 'streak', { count: this.hits }, hold);
    } else this.react('happy', 'good', { word }, hold);
  }

  wrong(word: string, { hold = false } = {}): void {
    this.hits = 0;
    this.misses++;
    // Tras varios fallos seguidos no hace pataleta: da ánimo.
    if (this.misses >= 3) this.react('relieved', 'slump', {}, hold);
    else this.react('angry', 'again', { word }, hold);
  }

  hint(): void {
    this.react('idea', 'hint');
  }

  private react(mood: CatMood, kind: CatLine, details: CatLineDetails = {}, hold = false): void {
    clearTimeout(this.reactionTimer);
    clearTimeout(this.patienceTimer);
    this.reaction.set({ mood, text: this.lines.pick(kind, details) });
    this.turns.update((turn) => turn + 1);
    if (!hold) this.reactionTimer = setTimeout(() => this.reaction.set(null), REACTION_MS);
  }
}
