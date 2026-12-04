import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { toAppError } from '../../../../core/supabase/app-error';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { Skeleton } from '../../../../shared/ui/atoms/skeleton/skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ProgressBar } from '../../../../shared/ui/molecules/progress-bar/progress-bar';
import { NextStepCard } from '../../../study-hub/components/next-step/next-step';
import { GameIntro } from '../../components/game-intro/game-intro';
import { GameResult, GameStat } from '../../components/game-result/game-result';
import { GameWordsService } from '../../data/game-words.service';
import { UserSettingsStore } from '../../../../core/settings/user-settings.store';
import { GameWord } from '../../domain/game-word';
import {
  TF_SECONDS,
  TfQuestion,
  canPlayTrueFalse,
  nextTfQuestion,
  tfMultiplier,
} from '../../domain/true-false';

type PageStatus = 'loading' | 'ready' | 'error';
type Phase = 'intro' | 'playing' | 'over';

const MIN_WORDS = 4;
const FEEDBACK_MS = 350;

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
    ProgressBar,
    GameIntro,
    GameResult,
    NextStepCard,
  ],
  host: { '(document:keydown)': 'onKeydown($event)' },
  templateUrl: './true-false-page.html',
  styleUrls: ['./true-false-page.scss', '../../components/game-review.scss'],
})
export class TrueFalsePage {
  /** Parámetro de consulta ?set=. */
  readonly set = input<string | undefined>(undefined);

  private readonly loader = inject(GameWordsService);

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

  private timer: ReturnType<typeof setInterval> | null = null;
  private feedbackTimeout: ReturnType<typeof setTimeout> | null = null;
  private deadline = 0;

  constructor() {
    effect(() => {
      this.set();
      untracked(() => void this.load());
    });
    inject(DestroyRef).onDestroy(() => this.stopTimers());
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
    this.phase.set('playing');
    this.deadline = performance.now() + TF_SECONDS * 1000;
    this.remainingMs.set(TF_SECONDS * 1000);
    this.timer = setInterval(() => this.tick(), 100);
  }

  protected answer(saysTrue: boolean): void {
    const question = this.question();
    if (this.phase() !== 'playing' || !question || this.feedback()) return;
    const right = saysTrue === question.isTrue;
    this.answered.update((count) => count + 1);
    if (right) {
      this.correct.update((count) => count + 1);
      this.score.update((score) => score + 10 * this.multiplier());
      this.combo.update((combo) => combo + 1);
      this.bestCombo.update((best) => Math.max(best, this.combo()));
    } else {
      this.combo.set(0);
      this.mistakes.update((list) => [...list, question]);
    }
    this.feedback.set(right ? 'right' : 'wrong');
    this.feedbackTimeout = setTimeout(() => {
      this.feedback.set(null);
      if (this.phase() === 'playing') {
        this.question.set(nextTfQuestion(this.words(), question.word));
      }
    }, FEEDBACK_MS);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.phase() !== 'playing' || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'arrowleft' || key === 'v') {
      event.preventDefault();
      this.answer(true);
    } else if (key === 'arrowright' || key === 'f') {
      event.preventDefault();
      this.answer(false);
    }
  }

  private tick(): void {
    const left = Math.max(0, this.deadline - performance.now());
    this.remainingMs.set(left);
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
