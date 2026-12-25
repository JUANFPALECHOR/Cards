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
import { GameCat } from '../../kit/game-cat';
import { GameCountdown } from '../../kit/game-countdown';
import { GameHero } from '../../kit/game-hero';
import { GameHud } from '../../kit/game-hud';
import { GameSounds } from '../../kit/game-sounds';
import { GameWorld } from '../../kit/game-world';
import { GameWordsService } from '../../data/game-words.service';
import { UserSettingsStore } from '../../../../core/settings/user-settings.store';
import { GameWord } from '../../domain/game-word';
import {
  DropKind,
  EMPTY_SKY_MS,
  FREEZE_FACTOR,
  FREEZE_SECONDS,
  RAIN_LIVES,
  dropKind,
  matchesTranslation,
  rainLevel,
  rainMultiplier,
  rainPoints,
  rainSpeed,
  shortMeaning,
  spawnInterval,
  typingFactor,
} from '../../domain/word-rain';

type PageStatus = 'loading' | 'ready' | 'error';
type Phase = 'intro' | 'playing' | 'over';

interface Drop {
  readonly uid: number;
  readonly word: GameWord;
  readonly kind: DropKind;
  /** Más lenta si su respuesta es larga. */
  readonly pace: number;
  /** Posición horizontal (% del ancho). */
  readonly x: number;
  /** 0 = arriba, 1 = suelo. */
  readonly y: number;
  readonly state: 'falling' | 'caught' | 'missed';
}

const MIN_WORDS = 4;
/** Tiempo que una palabra atrapada o perdida sigue visible (animación de salida). */
const FADE_MS = 450;
const DROP_COLORS: Readonly<Record<DropKind, readonly string[]>> = {
  word: ['#ff9a3d', '#ffd23f', '#ff3d7f'],
  freeze: ['#7fe9ff', '#fff', '#3ab5ff'],
  bomb: ['#ff5a36', '#ffd23f', '#fff'],
  heart: ['#ff4f79', '#ffb3c6', '#fff'],
};

/**
 * Lluvia de palabras: caen meteoritos con palabras en inglés; al escribir la traducción, el gato los
 * destruye con sus rayos. Algunos traen un poder: hielo, bomba o corazón. Cada vez caen más rápido. Al perder 3 se acaba la partida.
 */
@Component({
  selector: 'app-word-rain-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    Button,
    Icon,
    Skeleton,
    EmptyState,
    GameIntro,
    GameResult,
    NextStepCard,
    GameCountdown,
    GameHero,
    GameHud,
    GameWorld,
  ],
  providers: [GameCat],
  templateUrl: './word-rain-page.html',
  styleUrls: [
    '../../kit/controls.scss',
    './word-rain-page.scss',
    '../../components/game-review.scss',
  ],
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
  protected readonly maxLives = RAIN_LIVES;

  protected readonly drops = signal<readonly Drop[]>([]);
  protected readonly typed = signal('');
  protected readonly wrong = signal(false);
  protected readonly lives = signal(RAIN_LIVES);
  protected readonly score = signal(0);
  protected readonly caught = signal(0);
  protected readonly combo = signal(0);
  protected readonly multiplier = computed(() => rainMultiplier(this.combo()));
  protected readonly level = computed(() => rainLevel(this.caught()));
  protected readonly counting = signal(false);
  /** Segundos de hielo que quedan. */
  protected readonly frozen = signal(0);
  protected readonly missedWords = signal<readonly GameWord[]>([]);
  private readonly settings = inject(UserSettingsStore);
  protected readonly best = computed(() => this.settings.gameRecords()['rain'] ?? 0);
  protected readonly newRecord = signal(false);
  protected readonly elapsed = signal(0);

  protected readonly stats = computed((): GameStat[] => [
    { label: 'Atrapadas', value: this.caught() },
    { label: 'Nivel', value: this.level() },
    { label: 'Mejor racha', value: this.bestCombo },
  ]);

  private readonly cat = inject(GameCat);
  private readonly sounds = inject(GameSounds);
  private readonly world = viewChild(GameWorld);
  private readonly sky = viewChild<ElementRef<HTMLElement>>('sky');
  private readonly hero = viewChild('hero', { read: ElementRef });
  private bestCombo = 0;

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
    this.combo.set(0);
    this.bestCombo = 0;
    this.frozen.set(0);
    this.uid = 0;
    this.cat.quiet();
    this.cat.rest('idle');
    this.elapsed.set(0);
    this.missedWords.set([]);
    this.newRecord.set(false);
    this.deck = [];
    // La primera palabra aparece enseguida.
    this.sinceSpawn = Number.POSITIVE_INFINITY;
    this.counting.set(true);
    this.phase.set('playing');
    afterNextRender(
      () => {
        this.answerInput()?.nativeElement.focus({ preventScroll: true });
        this.world()?.reveal();
      },
      { injector: this.injector },
    );
  }

  protected launch(): void {
    this.counting.set(false);
    this.lastTime = performance.now();
    this.frame = requestAnimationFrame((time) => this.tick(time));
  }

  /** Posición horizontal sin que una palabra larga se salga por la derecha. */
  protected dropLeft(drop: Drop): string {
    const width = drop.word.term.length * 0.66 + (drop.kind === 'word' ? 2.4 : 4);
    return `max(0px, min(${drop.x}%, calc(100% - ${width}em)))`;
  }

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.typed.set(value);
    this.wrong.set(false);
    this.tryCatch(value);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.counting() || !this.typed().trim() || this.tryCatch(this.typed())) return;
    this.wrong.set(true);
    this.sounds.play('miss');
  }

  /** Dispara a la palabra más cercana al suelo cuya traducción coincida. */
  private tryCatch(value: string): boolean {
    const target = this.drops()
      .filter(
        (drop) => drop.state === 'falling' && matchesTranslation(value, drop.word.translation),
      )
      .sort((a, b) => b.y - a.y)[0];
    if (!target) return false;
    this.typed.set('');
    const input = this.answerInput()?.nativeElement;
    if (input) input.value = '';

    const level = this.level();
    this.sounds.play('laser', this.combo());
    this.destroy(target, true);
    if (target.kind !== 'word') this.power(target.kind);
    this.combo.update((combo) => combo + 1);
    this.bestCombo = Math.max(this.bestCombo, this.combo());

    const combo = this.combo();
    this.cat.react('laser');
    if (combo % 5 === 0) this.cat.say('gameCombo', { count: combo });
    else if (this.level() > level) this.cat.say('gameLevel');
    else if (combo % 3 === 1) this.cat.say('gameHit');
    if (this.level() > level) this.sounds.play('power');
    return true;
  }

  /** Suma los puntos y la hace estallar; con `beam`, los rayos salen de los ojos del gato. */
  private destroy(drop: Drop, beam: boolean): void {
    const points = rainPoints(drop.y) * this.multiplier();
    this.score.update((score) => score + points);
    this.caught.update((count) => count + 1);
    const fx = this.world()?.fx();
    const element = this.sky()?.nativeElement.querySelector(`[data-uid="${drop.uid}"]`);
    if (fx && element) {
      const at = fx.pointOf(element);
      const hero = this.hero()?.nativeElement as Element | undefined;
      if (beam && hero) {
        for (const eye of [0.37, 0.63]) fx.beam(fx.pointOf(hero, eye, 0.3), at, '#ff2f6d');
      }
      fx.boom(at, DROP_COLORS[drop.kind], drop.kind === 'word' ? 1 : 1.5);
      fx.text(at, `+${points}`);
    }
    this.setState(drop.uid, 'caught');
  }

  private power(kind: DropKind): void {
    this.sounds.play('power');
    if (kind === 'freeze') this.frozen.set(FREEZE_SECONDS);
    if (kind === 'heart') this.lives.update((lives) => Math.min(RAIN_LIVES, lives + 1));
    if (kind === 'bomb') {
      this.sounds.play('boom');
      this.world()?.shake(14);
      for (const drop of this.drops()) if (drop.state === 'falling') this.destroy(drop, false);
      // Que no quede el cielo vacío.
      this.sinceSpawn = Number.POSITIVE_INFINITY;
    }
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
    this.frozen.update((left) => Math.max(0, left - dt));
    const speed = rainSpeed(elapsed) * (this.frozen() > 0 ? FREEZE_FACTOR : 1);

    let lost = 0;
    const missed: GameWord[] = [];
    const drops = this.drops().map((drop) => {
      if (drop.state !== 'falling') return drop;
      const y = drop.y + speed * drop.pace * dt;
      if (y < 1) return { ...drop, y };
      lost++;
      missed.push(drop.word);
      this.crash(drop);
      this.scheduleRemoval(drop.uid);
      return { ...drop, y: 1, state: 'missed' as const };
    });

    this.sinceSpawn += dt * 1000;
    const empty = drops.every((drop) => drop.state !== 'falling');
    if (this.sinceSpawn >= (empty ? EMPTY_SKY_MS : spawnInterval(elapsed))) {
      this.sinceSpawn = 0;
      const word = this.nextWord(drops);
      if (word) {
        drops.push({
          uid: ++this.uid,
          word,
          kind: dropKind(this.uid, this.lives()),
          pace: typingFactor(word.translation),
          x: 3 + Math.random() * 80,
          y: 0,
          state: 'falling',
        });
      }
    }
    this.drops.set(drops);

    if (lost > 0) {
      this.missedWords.update((words) => [...words, ...missed]);
      this.lives.update((lives) => Math.max(0, lives - lost));
      this.combo.set(0);
      this.sounds.play('boom');
      this.world()?.shake(12);
      this.cat.react('hurt', 'gameMiss');
      this.cat.rest(this.lives() === 1 ? 'scared' : 'idle');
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

  private crash(drop: Drop): void {
    const fx = this.world()?.fx();
    const element = this.sky()?.nativeElement.querySelector(`[data-uid="${drop.uid}"]`);
    if (!fx || !element) return;
    const at = fx.pointOf(element);
    fx.boom(at, ['#ff5a36', '#5b4a8a', '#2a1a5e'], 1.4);
    fx.text(at, shortMeaning(drop.word.translation), '#ff9db4', 22);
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
