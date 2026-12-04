import {
  ChangeDetectionStrategy,
  Component,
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
import { shuffle } from '../../../../shared/utils/random';
import { NextStepCard } from '../../../study-hub/components/next-step/next-step';
import { GameIntro } from '../../components/game-intro/game-intro';
import { GameResult, GameStat } from '../../components/game-result/game-result';
import { GameWordsService } from '../../data/game-words.service';
import { UserSettingsStore } from '../../../../core/settings/user-settings.store';
import { GameWord } from '../../domain/game-word';
import {
  HANGMAN_LIVES,
  HANGMAN_ROUNDS,
  HangmanRound,
  guessLetter,
  hangmanPoints,
  isHangmanWord,
  letterKey,
  maskWord,
  roundStatus,
  startRound,
} from '../../domain/hangman';

type PageStatus = 'loading' | 'ready' | 'error';
type Phase = 'intro' | 'playing' | 'over';

const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((row) => [...row]);
const MIN_WORDS = 3;

/** Ahorcado con el vocabulario del usuario: ves la traducción y adivinas la palabra en inglés. */
@Component({
  selector: 'app-hangman-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Button, Icon, Skeleton, EmptyState, GameIntro, GameResult, NextStepCard],
  host: { '(document:keydown)': 'onKeydown($event)' },
  templateUrl: './hangman-page.html',
  styleUrls: ['./hangman-page.scss', '../../components/game-review.scss'],
})
export class HangmanPage {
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

  protected readonly lives = HANGMAN_LIVES;
  protected readonly livesList = Array.from({ length: HANGMAN_LIVES });
  protected readonly minWords = MIN_WORDS;
  protected readonly keyRows = KEY_ROWS;
  private readonly settings = inject(UserSettingsStore);
  protected readonly best = computed(() => this.settings.gameRecords()['hangman'] ?? 0);
  protected readonly newRecord = signal(false);

  private deck: GameWord[] = [];
  protected readonly roundIndex = signal(0);
  protected readonly totalRounds = signal(0);
  protected readonly word = signal<GameWord | null>(null);
  protected readonly round = signal<HangmanRound>(startRound(''));
  protected readonly score = signal(0);
  protected readonly lastPoints = signal(0);
  protected readonly results = signal<readonly { word: GameWord; won: boolean }[]>([]);

  protected readonly mask = computed(() => maskWord(this.round()));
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
    this.newRecord.set(false);
    this.roundIndex.set(0);
    this.startCurrent();
    this.phase.set('playing');
  }

  protected keyState(letter: string): 'hit' | 'miss' | null {
    const round = this.round();
    if (!round.guessed.has(letter)) return null;
    return [...round.target].some((char) => letterKey(char) === letter) ? 'hit' : 'miss';
  }

  protected guess(letter: string): void {
    if (this.phase() !== 'playing' || this.roundState() !== 'playing') return;
    this.round.update((round) => guessLetter(round, letter));
    const state = this.roundState();
    if (state === 'playing') return;
    const won = state === 'won';
    const points = won ? hangmanPoints(this.round().misses) : 0;
    this.lastPoints.set(points);
    this.score.update((score) => score + points);
    this.results.update((results) => [...results, { word: this.word()!, won }]);
  }

  protected next(): void {
    if (this.roundState() === 'playing') return;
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
