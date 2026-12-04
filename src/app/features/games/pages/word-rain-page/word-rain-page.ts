import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { toAppError } from '../../../../core/supabase/app-error';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { Skeleton } from '../../../../shared/ui/atoms/skeleton/skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { shuffle } from '../../../../shared/utils/random';
import { NextStepCard } from '../../../study-hub/components/next-step/next-step';
import { GameIntro } from '../../components/game-intro/game-intro';
import { GameResult, GameStat } from '../../components/game-result/game-result';
import { GameWordsService } from '../../data/game-words.service';
import { UserSettingsStore } from '../../../../core/settings/user-settings.store';
import { GameWord } from '../../domain/game-word';
import {
  RAIN_LIVES,
  matchesTranslation,
  rainPoints,
  rainSpeed,
  spawnInterval,
} from '../../domain/word-rain';

type PageStatus = 'loading' | 'ready' | 'error';
type Phase = 'intro' | 'playing' | 'over';

interface Drop {
  readonly uid: number;
  readonly word: GameWord;
  /** Posición horizontal (% del ancho). */
  readonly x: number;
  /** 0 = arriba, 1 = suelo. */
  readonly y: number;
  readonly state: 'falling' | 'caught' | 'missed';
}

const MIN_WORDS = 4;
/** Tiempo que una palabra atrapada o perdida sigue visible (animación de salida). */
const FADE_MS = 450;

/**
 * Lluvia de palabras: caen palabras en inglés y escribes su traducción antes de que toquen el
 * suelo. Cada vez caen más rápido. Al perder 3 se acaba la partida.
 */
@Component({
  selector: 'app-word-rain-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Button, Icon, Skeleton, EmptyState, GameIntro, GameResult, NextStepCard],
  templateUrl: './word-rain-page.html',
  styleUrls: ['./word-rain-page.scss', '../../components/game-review.scss'],
})
export class WordRainPage {
  /** Parámetro de consulta ?set=. */
  readonly set = input<string | undefined>(undefined);

  private readonly loader = inject(GameWordsService);
  private readonly injector = inject(Injector);
  private readonly answerInput = viewChild<ElementRef<HTMLInputElement>>('answer');

  protected readonly status = signal<PageStatus>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly words = signal<readonly GameWord[]>([]);
  protected readonly setName = signal<string | null>(null);
  protected readonly phase = signal<Phase>('intro');
  protected readonly backLink = computed(() =>
    this.set() ? ['/sets', this.set()] : ['/estudiar'],
  );
  protected readonly minWords = MIN_WORDS;
  protected readonly livesList = Array.from({ length: RAIN_LIVES });

  protected readonly drops = signal<readonly Drop[]>([]);
  protected readonly typed = signal('');
  protected readonly wrong = signal(false);
  protected readonly lives = signal(RAIN_LIVES);
  protected readonly score = signal(0);
  protected readonly caught = signal(0);
  protected readonly missedWords = signal<readonly GameWord[]>([]);
  private readonly settings = inject(UserSettingsStore);
  protected readonly best = computed(() => this.settings.gameRecords()['rain'] ?? 0);
  protected readonly newRecord = signal(false);
  protected readonly elapsed = signal(0);

  protected readonly stats = computed((): GameStat[] => [
    { label: 'Atrapadas', value: this.caught() },
    { label: 'Tiempo', value: `${Math.floor(this.elapsed())} s` },
  ]);

  private frame: number | null = null;
  private lastTime = 0;
  private sinceSpawn = 0;
  private uid = 0;
  private deck: GameWord[] = [];
  private paused = false;

  constructor() {
    effect(() => {
      this.set();
      untracked(() => void this.load());
    });
    const onVisibility = () => {
      this.paused = document.hidden;
      this.lastTime = performance.now();
    };
    document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisibility);
      this.stopLoop();
    });
  }

  protected reload(): void {
    void this.load();
  }

  protected start(): void {
    this.drops.set([]);
    this.typed.set('');
    this.lives.set(RAIN_LIVES);
    this.score.set(0);
    this.caught.set(0);
    this.elapsed.set(0);
    this.missedWords.set([]);
    this.newRecord.set(false);
    this.deck = [];
    // La primera palabra aparece enseguida.
    this.sinceSpawn = Number.POSITIVE_INFINITY;
    this.phase.set('playing');
    this.lastTime = performance.now();
    this.frame = requestAnimationFrame((time) => this.tick(time));
    afterNextRender(() => this.answerInput()?.nativeElement.focus(), { injector: this.injector });
  }

  /** Posición horizontal sin que una palabra larga se salga por la derecha. */
  protected dropLeft(drop: Drop): string {
    const width = drop.word.term.length * 0.62 + 2;
    return `min(${drop.x}%, calc(100% - ${width}em))`;
  }

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.typed.set(value);
    this.wrong.set(false);
    this.tryCatch(value);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.typed().trim() && !this.tryCatch(this.typed())) {
      this.wrong.set(true);
    }
  }

  /** Atrapa la palabra más cercana al suelo cuya traducción coincida. */
  private tryCatch(value: string): boolean {
    const target = this.drops()
      .filter(
        (drop) => drop.state === 'falling' && matchesTranslation(value, drop.word.translation),
      )
      .sort((a, b) => b.y - a.y)[0];
    if (!target) return false;
    this.score.update((score) => score + rainPoints(target.y));
    this.caught.update((count) => count + 1);
    this.setState(target.uid, 'caught');
    this.typed.set('');
    const input = this.answerInput()?.nativeElement;
    if (input) input.value = '';
    return true;
  }

  private tick(time: number): void {
    if (this.phase() !== 'playing') return;
    const dt = Math.min(0.1, (time - this.lastTime) / 1000);
    this.lastTime = time;
    if (!this.paused) this.advance(dt);
    if (this.phase() === 'playing') {
      this.frame = requestAnimationFrame((next) => this.tick(next));
    }
  }

  private advance(dt: number): void {
    const elapsed = this.elapsed() + dt;
    this.elapsed.set(elapsed);
    const speed = rainSpeed(elapsed);

    let lost = 0;
    const missed: GameWord[] = [];
    const drops = this.drops().map((drop) => {
      if (drop.state !== 'falling') return drop;
      const y = drop.y + speed * dt;
      if (y < 1) return { ...drop, y };
      lost++;
      missed.push(drop.word);
      this.scheduleRemoval(drop.uid);
      return { ...drop, y: 1, state: 'missed' as const };
    });

    this.sinceSpawn += dt * 1000;
    if (this.sinceSpawn >= spawnInterval(elapsed)) {
      this.sinceSpawn = 0;
      const word = this.nextWord(drops);
      if (word)
        drops.push({ uid: ++this.uid, word, x: 6 + Math.random() * 64, y: 0, state: 'falling' });
    }
    this.drops.set(drops);

    if (lost > 0) {
      this.missedWords.update((words) => [...words, ...missed]);
      this.lives.update((lives) => Math.max(0, lives - lost));
      if (this.lives() === 0) this.finish();
    }
  }

  /** Siguiente palabra del mazo barajado, sin repetir una que ya esté cayendo. */
  private nextWord(drops: readonly Drop[]): GameWord | null {
    const falling = new Set(drops.filter((drop) => drop.state === 'falling').map((d) => d.word.id));
    for (let attempt = 0; attempt < 2; attempt++) {
      if (this.deck.length === 0) this.deck = shuffle(this.words());
      const index = this.deck.findIndex((word) => !falling.has(word.id));
      if (index >= 0) return this.deck.splice(index, 1)[0];
      this.deck = [];
    }
    return null;
  }

  private setState(uid: number, state: Drop['state']): void {
    this.drops.update((drops) =>
      drops.map((drop) => (drop.uid === uid ? { ...drop, state } : drop)),
    );
    this.scheduleRemoval(uid);
  }

  private scheduleRemoval(uid: number): void {
    setTimeout(
      () => this.drops.update((drops) => drops.filter((drop) => drop.uid !== uid)),
      FADE_MS,
    );
  }

  private finish(): void {
    this.stopLoop();
    const { isNew } = this.settings.recordGame('rain', this.score());
    this.newRecord.set(isNew);
    this.phase.set('over');
  }

  private stopLoop(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
  }

  private async load(): Promise<void> {
    this.stopLoop();
    this.status.set('loading');
    this.error.set(null);
    this.phase.set('intro');
    try {
      const { words, setName } = await this.loader.load(this.set());
      this.words.set(words);
      this.setName.set(setName);
      this.status.set('ready');
    } catch (error) {
      this.error.set(toAppError(error).message);
      this.status.set('error');
    }
  }
}
