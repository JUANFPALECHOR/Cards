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
import { NextStepCard } from '../../../study-hub/components/next-step/next-step';
import { GameIntro } from '../../components/game-intro/game-intro';
import { GameResult, GameStat } from '../../components/game-result/game-result';
import { GameCat } from '../../kit/game-cat';
import { GameCountdown } from '../../kit/game-countdown';
import { GameHero } from '../../kit/game-hero';
import { GameHud } from '../../kit/game-hud';
import { GameSounds } from '../../kit/game-sounds';
import { GameWorld } from '../../kit/game-world';
import { Point } from '../../kit/particles';
import { GameWordsService } from '../../data/game-words.service';
import { UserSettingsStore } from '../../../../core/settings/user-settings.store';
import { GameWord } from '../../domain/game-word';
import {
  TF_SECONDS,
  TfQuestion,
  canPlayTrueFalse,
  nextTfQuestion,
  tfMultiplier,
  tfTimeBonus,
} from '../../domain/true-false';

type PageStatus = 'loading' | 'ready' | 'error';
type Phase = 'intro' | 'playing' | 'over';

const MIN_WORDS = 4;
/** Tras un acierto la carta sale volando; tras un fallo se queda para leer la corrección. */
const RIGHT_MS = 330;
const WRONG_MS = 1300;
/** Arrastre (px) a partir del cual cuenta como respuesta. */
const SWIPE = 85;
const HURRY_SECONDS = 10;

/** Verdadero o falso contra el reloj: ¿la traducción que ves es la correcta? */
@Component({
  selector: 'app-true-false-page',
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
  host: { '(document:keydown)': 'onKeydown($event)' },
  templateUrl: './true-false-page.html',
  styleUrls: [
    '../../kit/controls.scss',
    './true-false-page.scss',
    '../../components/game-review.scss',
  ],
})
export class TrueFalsePage {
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
  protected readonly minWords = MIN_WORDS;
  protected readonly seconds = TF_SECONDS;
  protected readonly playable = computed(
    () => this.words().length >= MIN_WORDS && canPlayTrueFalse(this.words()),
  );

  protected readonly question = signal<TfQuestion | null>(null);
  protected readonly feedback = signal<'right' | 'wrong' | null>(null);
  protected readonly score = signal(0);
  protected readonly combo = signal(0);
  protected readonly bestCombo = signal(0);
  protected readonly answered = signal(0);
  protected readonly correct = signal(0);
  protected readonly mistakes = signal<readonly TfQuestion[]>([]);
  protected readonly remainingMs = signal(TF_SECONDS * 1000);
  private readonly settings = inject(UserSettingsStore);
  protected readonly best = computed(() => this.settings.gameRecords()['true-false'] ?? 0);
  protected readonly newRecord = signal(false);

  protected readonly secondsLeft = computed(() => Math.ceil(this.remainingMs() / 1000));
  protected readonly multiplier = computed(() => tfMultiplier(this.combo()));
  protected readonly stats = computed((): GameStat[] => [
    {
      label: 'Aciertos',
      value: `${this.correct()} / ${this.answered()}`,
    },
    { label: 'Mejor racha', value: this.bestCombo() },
  ]);

  /** Cambia con cada carta: hace que entre la nueva. */
  protected readonly turn = signal(0);
  protected readonly drag = signal(0);
  protected readonly dragging = signal(false);
  /** Lado por el que sale la carta. */
  protected readonly exit = signal<'left' | 'right' | null>(null);
  protected readonly counting = signal(false);
  protected readonly timeLeft = computed(() =>
    Math.min(1, this.remainingMs() / (TF_SECONDS * 1000)),
  );
  protected readonly hurry = computed(() => this.secondsLeft() <= HURRY_SECONDS);

  private readonly cat = inject(GameCat);
  private readonly sounds = inject(GameSounds);
  private readonly world = viewChild(GameWorld);
  private readonly card = viewChild<ElementRef<HTMLElement>>('card');
  private readonly clock = viewChild<ElementRef<HTMLElement>>('clock');
  private dragFrom = 0;
  private lastSecond = 0;

  private timer: ReturnType<typeof setInterval> | null = null;
  private feedbackTimeout: ReturnType<typeof setTimeout> | null = null;
  private deadline = 0;

  constructor() {
    effect(() => {
      this.set();
      untracked(() => void this.load());
    });
    // En segundo plano el reloj se detiene.
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) hiddenAt = performance.now();
      else if (hiddenAt) this.deadline += performance.now() - hiddenAt;
    };
    document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisibility);
      this.stopTimers();
    });
  }

  protected reload(): void {
    void this.load();
  }

  protected start(): void {
    this.score.set(0);
    this.combo.set(0);
    this.bestCombo.set(0);
    this.answered.set(0);
    this.correct.set(0);
    this.mistakes.set([]);
    this.newRecord.set(false);
    this.feedback.set(null);
    this.question.set(nextTfQuestion(this.words(), null));
    this.exit.set(null);
    this.drag.set(0);
    this.dragging.set(false);
    this.remainingMs.set(TF_SECONDS * 1000);
    this.cat.quiet();
    this.cat.rest('idle');
    this.counting.set(true);
    this.phase.set('playing');
    afterNextRender(() => this.world()?.reveal(), { injector: this.injector });
  }

  protected launch(): void {
    this.counting.set(false);
    this.lastSecond = TF_SECONDS;
    this.deadline = performance.now() + TF_SECONDS * 1000;
    this.timer = setInterval(() => this.tick(), 100);
  }

  protected answer(saysTrue: boolean): void {
    const question = this.question();
    if (this.phase() !== 'playing' || !question || this.feedback() || this.counting()) return;
    const right = saysTrue === question.isTrue;
    this.answered.update((count) => count + 1);
    const at = this.cardCenter();
    const fx = this.world()?.fx();
    if (right) {
      const points = 10 * this.multiplier();
      this.correct.update((count) => count + 1);
      this.score.update((score) => score + points);
      this.combo.update((combo) => combo + 1);
      const combo = this.combo();
      this.bestCombo.update((best) => Math.max(best, combo));
      this.exit.set(saysTrue ? 'right' : 'left');
      this.sounds.play('swipe');
      this.sounds.play('hit', combo);
      this.cat.react(combo % 5 === 0 ? 'proud' : 'happy');
      if (combo % 5 === 0) this.cat.say('gameCombo', { count: combo });
      else if (combo % 3 === 1) this.cat.say('gameHit');
      if (at) {
        const colors = this.multiplier() > 1 ? ['#ffd23f', '#ff7a1a', '#fff'] : ['#58d68d', '#fff'];
        fx?.boom(at, colors, this.multiplier() * 0.35 + 0.6);
        fx?.text(at, `+${points}`, '#ffe45c', 34 + this.multiplier() * 4);
      }
      this.addTime(tfTimeBonus(combo));
    } else {
      this.combo.set(0);
      this.mistakes.update((list) => [...list, question]);
      this.sounds.play('miss');
      this.cat.react('hurt', 'gameMiss');
      this.world()?.shake(10);
    }
    this.drag.set(0);
    this.feedback.set(right ? 'right' : 'wrong');
    this.feedbackTimeout = setTimeout(
      () => {
        this.feedback.set(null);
        this.exit.set(null);
        if (this.phase() !== 'playing') return;
        this.question.set(nextTfQuestion(this.words(), question.word));
        this.turn.update((turn) => turn + 1);
      },
      right ? RIGHT_MS : WRONG_MS,
    );
  }

  // ---------- Arrastrar la carta: derecha = verdadero, izquierda = falso ----------
  protected grab(event: PointerEvent): void {
    if (this.feedback() || this.counting() || event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.dragFrom = event.clientX;
    this.dragging.set(true);
  }

  protected move(event: PointerEvent): void {
    if (this.dragging()) this.drag.set(event.clientX - this.dragFrom);
  }

  protected release(cancelled = false): void {
    if (!this.dragging()) return;
    this.dragging.set(false);
    const drag = this.drag();
    if (!cancelled && Math.abs(drag) >= SWIPE) this.answer(drag > 0);
    else this.drag.set(0);
  }

  private cardCenter(): Point | null {
    const card = this.card()?.nativeElement;
    return card ? (this.world()?.fx().pointOf(card) ?? null) : null;
  }

  private addTime(seconds: number): void {
    if (seconds === 0) return;
    this.deadline += seconds * 1000;
    this.sounds.play('power');
    const clock = this.clock()?.nativeElement;
    const fx = this.world()?.fx();
    if (clock && fx) {
      const at = fx.pointOf(clock);
      fx.text({ x: at.x, y: at.y + 60 }, `+${seconds} s`, '#7ff5c0', 32);
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.phase() !== 'playing' || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'arrowright' || key === 'v') {
      event.preventDefault();
      this.answer(true);
    } else if (key === 'arrowleft' || key === 'f') {
      event.preventDefault();
      this.answer(false);
    }
  }

  private tick(): void {
    if (document.hidden) return;
    const left = Math.max(0, this.deadline - performance.now());
    this.remainingMs.set(left);
    const second = this.secondsLeft();
    if (second < this.lastSecond && second <= HURRY_SECONDS && second > 0) {
      this.sounds.play('tick');
      if (second === HURRY_SECONDS) this.cat.say('gameHurry');
    }
    this.lastSecond = second;
    if (left === 0) this.finish();
  }

  private finish(): void {
    this.stopTimers();
    this.feedback.set(null);
    const { isNew } = this.settings.recordGame('true-false', this.score());
    this.newRecord.set(isNew);
    this.phase.set('over');
  }

  private stopTimers(): void {
    if (this.timer) clearInterval(this.timer);
    if (this.feedbackTimeout) clearTimeout(this.feedbackTimeout);
    this.timer = null;
    this.feedbackTimeout = null;
  }

  private async load(): Promise<void> {
    this.stopTimers();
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
