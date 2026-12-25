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
  viewChildren,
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
import { GameHero } from '../../kit/game-hero';
import { GameHud } from '../../kit/game-hud';
import { GameSounds } from '../../kit/game-sounds';
import { GameWorld } from '../../kit/game-world';
import { GameWordsService } from '../../data/game-words.service';
import { UserSettingsStore } from '../../../../core/settings/user-settings.store';
import { GameWord } from '../../domain/game-word';
import {
  HANGMAN_HINTS,
  HANGMAN_LIVES,
  HANGMAN_ROUNDS,
  HangmanRound,
  guessLetter,
  hangmanPoints,
  isHangmanWord,
  letterKey,
  maskWord,
  rescueBonus,
  revealLetter,
  roundStatus,
  startRound,
} from '../../domain/hangman';

type PageStatus = 'loading' | 'ready' | 'error';
type Phase = 'intro' | 'playing' | 'over';

const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((row) => [...row]);
const MIN_WORDS = 3;
const BALLOONS = ['#ff4d6d', '#ffd23f', '#4cc9f0', '#7ae582', '#b388ff', '#ff8a3d'];
/** Lo que tarda en caer al agua. */
const FALL_MS = 420;
/** Y lo que tarda en salir a flote, empapado. */
const SURFACE_MS = 900;

/**
 * Ahorcado: ves la traducción y adivinas la palabra en inglés. El gato cuelga de seis globos sobre
 * el mar; cada fallo revienta uno y lo acerca al tiburón.
 */
@Component({
  selector: 'app-hangman-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    Button,
    Icon,
    Skeleton,
    EmptyState,
    GameIntro,
    GameResult,
    GameHero,
    GameHud,
    GameWorld,
    NextStepCard,
  ],
  providers: [GameCat],
  host: { '(document:keydown)': 'onKeydown($event)' },
  templateUrl: './hangman-page.html',
  styleUrls: [
    '../../kit/controls.scss',
    './hangman-page.scss',
    './keyboard.scss',
    '../../components/game-review.scss',
  ],
})
export class HangmanPage {
  /** Parámetro de consulta ?set=. */
  readonly set = input<string | undefined>(undefined);

  private readonly loader = inject(GameWordsService);
  private readonly injector = inject(Injector);

  protected readonly status = signal<PageStatus>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly words = signal<readonly GameWord[]>([]);
  protected readonly setName = signal<string | null>(null);
  protected readonly phase = signal<Phase>('intro');
  protected readonly backLink = computed(() =>
    this.set() ? ['/sets', this.set()] : ['/estudiar'],
  );

  protected readonly lives = HANGMAN_LIVES;
  protected readonly balloons = BALLOONS;
  protected readonly minWords = MIN_WORDS;
  protected readonly keyRows = KEY_ROWS;
  private readonly settings = inject(UserSettingsStore);
  protected readonly best = computed(() => this.settings.gameRecords()['hangman'] ?? 0);
  protected readonly newRecord = signal(false);

  private readonly cat = inject(GameCat);
  private readonly sounds = inject(GameSounds);
  private readonly world = viewChild(GameWorld);
  private readonly rig = viewChild<ElementRef<HTMLElement>>('rig');
  private readonly slots = viewChildren<ElementRef<HTMLElement>>('slot');
  private readonly balloonRefs = viewChildren<ElementRef<Element>>('balloon');
  private fall: ReturnType<typeof setTimeout> | undefined;

  private deck: GameWord[] = [];
  protected readonly roundIndex = signal(0);
  protected readonly totalRounds = signal(0);
  protected readonly word = signal<GameWord | null>(null);
  protected readonly round = signal<HangmanRound>(startRound(''));
  protected readonly score = signal(0);
  protected readonly lastPoints = signal(0);
  /** Veces seguidas que lo salvaste. */
  protected readonly streak = signal(0);
  protected readonly hints = signal(HANGMAN_HINTS);
  protected readonly results = signal<readonly { word: GameWord; won: boolean }[]>([]);

  protected readonly mask = computed(() => maskWord(this.round()));
  /** Casillas agrupadas por palabra, para que un salto de línea no parta ninguna. */
  protected readonly groups = computed(() => {
    const groups: { char: string | null; index: number }[][] = [[]];
    this.mask().forEach((char, index) => {
      if (char === ' ') groups.push([]);
      else groups[groups.length - 1].push({ char, index });
    });
    return groups;
  });
  protected readonly letters = computed(() => [...this.round().target]);
  protected readonly roundState = computed(() => roundStatus(this.round()));
  protected readonly livesLeft = computed(() => HANGMAN_LIVES - this.round().misses);
  protected readonly wins = computed(() => this.results().filter((result) => result.won).length);
  protected readonly missed = computed(() =>
    this.results()
      .filter((result) => !result.won)
      .map((result) => result.word),
  );
  protected readonly stats = computed((): GameStat[] => [
    { label: 'Adivinadas', value: `${this.wins()} / ${this.results().length}` },
    { label: 'Falladas', value: this.missed().length },
  ]);

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.fall));
    effect(() => {
      this.set();
      untracked(() => void this.load());
    });
  }

  protected reload(): void {
    void this.load();
  }

  protected start(): void {
    this.deck = shuffle(this.words()).slice(0, HANGMAN_ROUNDS);
    this.totalRounds.set(this.deck.length);
    this.score.set(0);
    this.results.set([]);
    this.streak.set(0);
    this.hints.set(HANGMAN_HINTS);
    this.cat.quiet();
    this.newRecord.set(false);
    this.roundIndex.set(0);
    this.startCurrent();
    this.phase.set('playing');
    afterNextRender(() => this.world()?.reveal(), { injector: this.injector });
  }

  protected keyState(letter: string): 'hit' | 'miss' | null {
    const round = this.round();
    if (!round.guessed.has(letter)) return null;
    return [...round.target].some((char) => letterKey(char) === letter) ? 'hit' : 'miss';
  }

  protected guess(letter: string): void {
    if (this.phase() !== 'playing' || this.roundState() !== 'playing') return;
    const before = this.round();
    const after = guessLetter(before, letter);
    if (after === before) return;
    // Antes de actualizar: el globo que revienta todavía está en su lugar.
    if (after.misses > before.misses) this.popBalloon();
    this.play(after);
  }

  /** Destapa una letra. */
  protected hint(): void {
    if (this.hints() === 0 || this.roundState() !== 'playing') return;
    this.hints.update((hints) => hints - 1);
    this.sounds.play('power');
    this.play(revealLetter(this.round()));
  }

  private play(after: HangmanRound): void {
    const before = this.round();
    this.round.set(after);
    const state = this.roundState();
    const hit = after.misses === before.misses;
    if (hit) this.sparkle(before, after);
    this.cat.rest(this.livesLeft() <= 2 ? 'scared' : 'idle');
    if (state === 'playing') {
      if (hit) {
        this.sounds.play('hit', after.guessed.size - after.misses);
        this.cat.react('happy', 'rescueHit');
      } else if (this.livesLeft() === 1) {
        this.cat.react('scared');
        this.cat.say('rescueLast');
      } else {
        this.cat.react('hurt', 'rescuePop');
      }
      return;
    }
    if (state === 'won') this.save();
    else this.sink();
    this.results.update((results) => [...results, { word: this.word()!, won: state === 'won' }]);
  }

  private save(): void {
    this.streak.update((streak) => streak + 1);
    const points = hangmanPoints(this.round().misses) + rescueBonus(this.streak());
    this.lastPoints.set(points);
    this.score.update((score) => score + points);
    this.sounds.play('win');
    this.cat.rest('happy');
    this.cat.react('proud');
    this.cat.say('rescueSaved');
    const world = this.world();
    const rig = this.rig()?.nativeElement;
    if (!world || !rig) return;
    world.fx().confetti(90);
    world.fx().text(world.fx().pointOf(rig, 0.5, 0.08), `+${points}`, '#ffe45c', 46);
  }

  private sink(): void {
    this.streak.set(0);
    this.cat.rest('angry');
    this.cat.react('scared');
    this.fall = setTimeout(() => {
      const world = this.world();
      const rig = this.rig()?.nativeElement;
      if (!world || !rig) return;
      this.sounds.play('splash');
      world.shake(10);
      const at = { ...world.fx().pointOf(rig, 0.5, 0), y: 0 };
      const stage = rig.parentElement!;
      at.y = world.fx().pointOf(stage, 0.5, 0.86).y;
      for (const spread of [1.2, 2.2]) {
        world.fx().burst(at, {
          colors: ['#fff', '#bdeaff', '#5cc8f5'],
          count: 46,
          speed: 620,
          size: 11,
          gravity: 1100,
          life: 1.1,
          angle: -Math.PI / 2,
          spread,
        });
      }
      world.fx().ring(at, '#fff', 150);
      this.fall = setTimeout(() => this.cat.say('rescueFell'), SURFACE_MS);
    }, FALL_MS);
  }

  private popBalloon(): void {
    this.sounds.play('pop');
    const world = this.world();
    const index = this.livesLeft() - 1;
    const balloon = this.balloonRefs()[index]?.nativeElement;
    if (!world || !balloon) return;
    world.fx().boom(world.fx().pointOf(balloon), [BALLOONS[index], '#fff'], 1.1);
    world.shake(6);
  }

  /** Chispas en las casillas que se acaban de destapar. */
  private sparkle(before: HangmanRound, after: HangmanRound): void {
    const world = this.world();
    if (!world) return;
    const hidden = maskWord(before);
    const letters = hidden.map((char, i) =>
      char === null && maskWord(after)[i] !== null ? i : -1,
    );
    for (const slot of this.slots()) {
      const element = slot.nativeElement;
      if (!letters.includes(Number(element.dataset['index']))) continue;
      world.fx().burst(world.fx().pointOf(element), {
        colors: ['#ffe45c', '#7ae582', '#fff'],
        count: 12,
        speed: 260,
        shape: 'star',
      });
    }
  }

  protected next(): void {
    if (this.roundState() === 'playing') return;
    clearTimeout(this.fall);
    if (this.roundIndex() + 1 >= this.totalRounds()) {
      const { isNew } = this.settings.recordGame('hangman', this.score());
      this.newRecord.set(isNew);
      this.phase.set('over');
      return;
    }
    this.roundIndex.update((index) => index + 1);
    this.startCurrent();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.phase() !== 'playing' || event.ctrlKey || event.metaKey || event.altKey) return;
    if ((event.target as HTMLElement | null)?.closest('input, textarea, dialog[open]')) return;
    if (event.key === 'Enter' && this.roundState() !== 'playing') {
      event.preventDefault();
      this.next();
      return;
    }
    const letter = letterKey(event.key);
    if (letter && event.key.length === 1) {
      event.preventDefault();
      this.guess(letter);
    }
  }

  private startCurrent(): void {
    const word = this.deck[this.roundIndex()];
    this.word.set(word);
    this.round.set(startRound(word.term));
    this.lastPoints.set(0);
    this.cat.rest('idle');
    this.cat.say('rescueStart');
  }

  private async load(): Promise<void> {
    this.status.set('loading');
    this.error.set(null);
    this.phase.set('intro');
    try {
      const { words, setName } = await this.loader.load(this.set());
      this.words.set(words.filter((word) => isHangmanWord(word.term)));
      this.setName.set(setName);
      this.status.set('ready');
    } catch (error) {
      this.error.set(toAppError(error).message);
      this.status.set('error');
    }
  }
}
