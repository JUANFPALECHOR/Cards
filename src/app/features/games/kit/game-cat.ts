import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import {
  CatLine,
  CatLineDetails,
  CatLines,
} from '../../../shared/ui/molecules/cat-mascot/cat-lines';
import { CatMood } from '../../../shared/ui/molecules/cat-mascot/cat-mood';

const REACTION_MS = 1700;
/** Con el juego en marcha, no cambia de frase más seguido que esto: no daría tiempo de leerla. */
const TALK_EVERY_MS = 1600;

/** El gato dentro de una partida: reacciona a cada jugada y comenta de vez en cuando. */
@Injectable()
export class GameCat {
  private readonly lines = inject(CatLines);
  private readonly turns = signal(0);
  private readonly current = signal<CatMood | null>(null);
  private readonly resting = signal<CatMood>('idle');
  private spokeAt = Number.NEGATIVE_INFINITY;
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly mood = computed<CatMood>(() => this.current() ?? this.resting());
  readonly turn = this.turns.asReadonly();
  readonly text = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  /** Reacciona y, si se le da un tema, lo comenta: los golpes siempre; lo demás, si no acaba de hablar. */
  react(mood: CatMood, line?: CatLine, details?: CatLineDetails): void {
    clearTimeout(this.timer);
    this.current.set(mood);
    this.turns.update((turn) => turn + 1);
    this.timer = setTimeout(() => this.current.set(null), REACTION_MS);
    const silent = performance.now() - this.spokeAt > TALK_EVERY_MS;
    if (line && (silent || mood === 'hurt')) this.say(line, details);
  }

  say(line: CatLine, details?: CatLineDetails): void {
    this.spokeAt = performance.now();
    this.text.set(this.lines.pick(line, details));
  }

  /** Ánimo mientras no reacciona. */
  rest(mood: CatMood): void {
    this.resting.set(mood);
  }

  quiet(): void {
    clearTimeout(this.timer);
    this.current.set(null);
    this.text.set('');
  }
}
