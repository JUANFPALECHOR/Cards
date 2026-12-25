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
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { toAppError } from '../../../../core/supabase/app-error';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { Skeleton } from '../../../../shared/ui/atoms/skeleton/skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { UserSettingsStore } from '../../../../core/settings/user-settings.store';
import { GameIntro } from '../../../games/components/game-intro/game-intro';
import { GameResult, GameStat } from '../../../games/components/game-result/game-result';
import { GameCat } from '../../../games/kit/game-cat';
import { GameCountdown } from '../../../games/kit/game-countdown';
import { GameHero } from '../../../games/kit/game-hero';
import { GameHud } from '../../../games/kit/game-hud';
import { GameSounds } from '../../../games/kit/game-sounds';
import { GameWorld } from '../../../games/kit/game-world';
import { MonsterArt, MonsterState } from '../../components/monster/monster';
import { monsterFor } from '../../domain/monsters';
import { MatchBoard, Selection, Side } from '../../components/match-board/match-board';
import { NextStepCard } from '../../../study-hub/components/next-step/next-step';
import { LearningRepository } from '../../../spaced-repetition/data/learning.repository';
import {
  Board,
  ERROR_PENALTY_POINTS,
  ERROR_PENALTY_SECONDS,
  MIN_PAIRS,
  MatchPair,
  POINTS_PER_SECOND_LEFT,
  PairDeck,
  checkpointFor,
  damageFor,
  isBoardCleared,
  lockPair,
  playablePairs,
  pointsFor,
  waveSizes,
} from '../../domain/match-game';

type PageStatus = 'loading' | 'ready' | 'error';
type Phase = 'intro' | 'playing' | 'cleared' | 'over';

const WRONG_FEEDBACK_MS = 450;
const MONSTER_MS = 480;
/** Lo que tarda en caer el monstruo antes de mostrar el resumen. */
const DEFEAT_MS = 1000;
/** Pausa entre una tanda y la siguiente. */
const WAVE_MS = 550;
const HURRY_SECONDS = 10;

/**
 * Emparejar: un duelo. Cada pareja lanza un golpe al monstruo y cada error le da turno a él. Es práctica de velocidad: no registra
 * intentos en el aprendizaje (emparejar por descarte no demuestra que recuerdes la palabra).
 */
@Component({
  selector: 'app-match-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    RouterLink,
    Button,
    Icon,
    Skeleton,
    EmptyState,
    GameIntro,
    GameResult,
    GameCountdown,
    GameHero,
    GameHud,
    GameWorld,
    MonsterArt,
    MatchBoard,
    NextStepCard,
  ],
  providers: [GameCat],
  templateUrl: './match-page.html',
  styleUrls: ['../../../games/kit/controls.scss', './match-page.scss'],
})
export class MatchPage {
  /** Parámetro de consulta ?set=: juega solo con las palabras de ese conjunto. */
  readonly set = input<string | undefined>(undefined);

  private readonly learning = inject(LearningRepository);
  protected readonly setName = signal<string | null>(null);
  protected readonly backLink = computed(() =>
    this.set() ? ['/sets', this.set()] : ['/estudiar'],
  );
  protected readonly backLabel = computed(() => this.setName() ?? 'Estudiar');

  protected readonly status = signal<PageStatus>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly pairs = signal<readonly MatchPair[]>([]);
  protected readonly minPairs = MIN_PAIRS;
  protected readonly penalty = { seconds: ERROR_PENALTY_SECONDS, points: ERROR_PENALTY_POINTS };

  protected readonly phase = signal<Phase>('intro');
  protected readonly level = signal(1);
  protected readonly checkpoint = computed(() => checkpointFor(this.level(), this.pairs().length));
  private readonly waves = computed(() => waveSizes(this.checkpoint().target));
  protected readonly wave = signal(0);
  /** Parejas del duelo que faltan por resolver. */
  protected readonly pairsLeft = computed(() => {
    const later = this.waves().slice(this.wave() + 1);
    const here = this.board()?.terms.filter((tile) => !tile.done).length ?? 0;
    return later.reduce((sum, size) => sum + size, here);
  });
  protected readonly nextCheckpoint = computed(() =>
    checkpointFor(this.level() + 1, this.pairs().length),
  );
  protected readonly board = signal<Board | null>(null);
  protected readonly selected = signal<Selection>({});
  protected readonly wrong = signal<Selection | null>(null);

  protected readonly matched = signal(0);
  protected readonly totalMatched = signal(0);
  protected readonly errors = signal(0);
  protected readonly score = signal(0);
  protected readonly combo = signal(0);
  protected readonly lastBonus = signal(0);
  protected readonly remainingMs = signal(0);

  protected readonly secondsLeft = computed(() => Math.ceil(this.remainingMs() / 1000));
  protected readonly counting = signal(false);
  protected readonly monster = computed(() => monsterFor(this.level()));
  protected readonly nextMonster = computed(() => monsterFor(this.level() + 1));
  protected readonly monsterState = signal<MonsterState>('idle');
  protected readonly monsterTurn = signal(0);
  protected readonly health = computed(() =>
    Math.max(0, 1 - this.matched() / this.checkpoint().target),
  );
  protected readonly timeFraction = computed(() =>
    Math.min(1, this.remainingMs() / (this.checkpoint().seconds * 1000)),
  );
  private readonly settings = inject(UserSettingsStore);
  protected readonly best = computed(() => this.settings.gameRecords()['match'] ?? 0);
  protected readonly newRecord = signal(false);
  private readonly bestCombo = signal(0);
  protected readonly stats = computed((): GameStat[] => [
    { label: 'Monstruos vencidos', value: this.level() - 1 },
    { label: 'Parejas', value: this.totalMatched() },
    { label: 'Mejor racha', value: this.bestCombo() },
    { label: 'Precisión', value: `${this.accuracy()}%` },
  ]);

  protected readonly timeLabel = computed(() => formatClock(this.secondsLeft()));
  protected readonly lowTime = computed(() => this.secondsLeft() <= 10);
  protected readonly accuracy = computed(() => {
    const attempts = this.totalMatched() + this.errors();
    return attempts === 0 ? 0 : Math.round((100 * this.totalMatched()) / attempts);
  });

  private readonly cat = inject(GameCat);
  private readonly sounds = inject(GameSounds);
  private readonly injector = inject(Injector);
  private readonly world = viewChild(GameWorld);
  private readonly boardRef = viewChild(MatchBoard);
  private readonly hero = viewChild('hero', { read: ElementRef });
  private readonly foe = viewChild('foe', { read: ElementRef });
  private monsterTimeout: ReturnType<typeof setTimeout> | undefined;
  private waveTimeout: ReturnType<typeof setTimeout> | undefined;
  private defeatTimeout: ReturnType<typeof setTimeout> | undefined;
  private lastSecond = 0;

  private deck: PairDeck | null = null;
  private deadline = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private pausedLeft: number | null = null;
  private wrongTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      this.set();
      untracked(() => void this.load());
    });
    // Si la pestaña o la app pasan a segundo plano, el reloj se detiene.
    const onVisibility = () => (document.hidden ? this.pause() : this.resume());
    document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisibility);
      this.stopTimer();
      if (this.wrongTimeout) clearTimeout(this.wrongTimeout);
      clearTimeout(this.monsterTimeout);
      clearTimeout(this.defeatTimeout);
      clearTimeout(this.waveTimeout);
    });
  }

  protected reload(): void {
    void this.load();
  }

  protected formatClock(seconds: number): string {
    return formatClock(seconds);
  }

  protected startGame(): void {
    this.deck = new PairDeck(this.pairs());
    this.level.set(1);
    this.totalMatched.set(0);
    this.errors.set(0);
    this.score.set(0);
    this.bestCombo.set(0);
    this.newRecord.set(false);
    this.cat.quiet();
    this.startCheckpoint();
  }

  protected continueGame(): void {
    this.level.update((level) => level + 1);
    this.startCheckpoint();
  }

  protected pick(side: Side, index: number): void {
    if (this.phase() !== 'playing' || this.counting() || this.health() === 0) return;
    const current = this.selected();
    const next = { ...current, [side]: current[side] === index ? undefined : index };
    if (next.term === undefined || next.translation === undefined) {
      this.sounds.play('pick');
      this.selected.set(next);
      return;
    }
    this.selected.set({});
    this.evaluate(next.term, next.translation);
  }

  private evaluate(termIndex: number, translationIndex: number): void {
    const board = this.board()!;
    if (board.terms[termIndex].pair.id === board.translations[translationIndex].pair.id) {
      const combo = this.combo() + 1;
      const points = pointsFor(combo);
      const damage = damageFor(combo);
      this.strike([termIndex, translationIndex], damage, points);
      this.combo.set(combo);
      this.bestCombo.update((best) => Math.max(best, combo));
      this.score.update((score) => score + points);
      this.matched.update((count) => count + damage);
      this.totalMatched.update((count) => count + 1);
      this.board.set(lockPair(board, termIndex, translationIndex));
      this.sounds.play('hit', combo);
      this.cat.react(damage > 1 ? 'laser' : 'attack');
      if (combo % 5 === 0) this.cat.say('gameCombo', { count: combo });
      else if (combo % 3 === 1) this.cat.say('gameHit');
      if (this.health() === 0) this.clearCheckpoint();
      else if (isBoardCleared(this.board()!)) this.nextWave();
      return;
    }
    this.errors.update((count) => count + 1);
    this.combo.set(0);
    this.score.update((score) => Math.max(0, score - ERROR_PENALTY_POINTS));
    this.wrong.set({ term: termIndex, translation: translationIndex });
    if (this.wrongTimeout) clearTimeout(this.wrongTimeout);
    this.wrongTimeout = setTimeout(() => this.wrong.set(null), WRONG_FEEDBACK_MS);
    this.sounds.play('miss');
    this.counterattack();
    this.deadline -= ERROR_PENALTY_SECONDS * 1000;
    this.tick();
  }

  /** Lanza un proyectil desde cada ficha; el súper golpe suma los rayos del gato. */
  private strike(tiles: readonly [number, number], damage: number, points: number): void {
    const world = this.world();
    const foe = this.foe()?.nativeElement as Element | undefined;
    const elements = this.boardRef()?.tileElements(tiles[0], tiles[1]) ?? [];
    if (!world || !foe) return;
    const fx = world.fx();
    const target = fx.pointOf(foe, 0.5, 0.5);
    const land = () => {
      this.animateMonster('hurt');
      this.sounds.play(damage > 1 ? 'boom' : 'punch', this.combo());
      const colors = damage > 1 ? ['#ff2f6d', '#ffd23f', '#fff'] : ['#ffd23f', '#ff8a3d', '#fff'];
      fx.boom(target, colors, damage > 1 ? 1.7 : 1);
      fx.text({ x: target.x, y: target.y - 34 }, damage > 1 ? `¡Súper! +${points}` : `+${points}`);
      world.shake(damage > 1 ? 14 : 5);
    };
    const hero = this.hero()?.nativeElement as Element | undefined;
    if (damage > 1 && hero) {
      this.sounds.play('laser');
      for (const eye of [0.37, 0.63]) {
        fx.beam(fx.pointOf(hero, eye, 0.3), target, '#ff2f6d', 14);
      }
    }
    elements.forEach((element, i) => {
      const from = fx.pointOf(element);
      fx.burst(from, { colors: ['#58d68d', '#fff'], count: 14, speed: 260, shape: 'star' });
      fx.comet(from, target, i === 0 ? '#ffd23f' : '#4cc9f0', i === 0 ? land : () => undefined);
    });
  }

  private counterattack(): void {
    this.animateMonster('attack');
    const world = this.world();
    const foe = this.foe()?.nativeElement as Element | undefined;
    const hero = this.hero()?.nativeElement as Element | undefined;
    if (!world || !foe || !hero) return;
    const fx = world.fx();
    const target = fx.pointOf(hero, 0.5, 0.45);
    fx.comet(fx.pointOf(foe, 0.5, 0.65), target, this.monster().color, () => {
      this.cat.react('hurt', 'gameMiss');
      this.sounds.play('punch');
      fx.boom(target, [this.monster().color, '#fff'], 0.9);
      fx.text({ x: target.x, y: target.y - 20 }, `-${ERROR_PENALTY_SECONDS} s`, '#ff8fa3');
      world.shake(10);
    });
  }

  private animateMonster(state: MonsterState): void {
    if (this.monsterState() === 'dead') return;
    clearTimeout(this.monsterTimeout);
    this.monsterState.set(state);
    this.monsterTurn.update((turn) => turn + 1);
    this.monsterTimeout = setTimeout(() => this.monsterState.set('idle'), MONSTER_MS);
  }

  private startCheckpoint(): void {
    clearTimeout(this.monsterTimeout);
    clearTimeout(this.waveTimeout);
    this.deck!.begin();
    this.wave.set(0);
    this.board.set(this.deck!.deal(this.waves()[0]));
    this.selected.set({});
    this.wrong.set(null);
    this.matched.set(0);
    this.combo.set(0);
    this.monsterState.set('idle');
    this.cat.rest('idle');
    this.remainingMs.set(this.checkpoint().seconds * 1000);
    this.counting.set(true);
    this.phase.set('playing');
    afterNextRender(() => this.world()?.reveal(), { injector: this.injector });
  }

  /** Resuelta la tanda, llega la siguiente completa. */
  private nextWave(): void {
    this.waveTimeout = setTimeout(() => {
      if (this.phase() !== 'playing') return;
      this.wave.update((wave) => wave + 1);
      this.board.set(this.deck!.deal(this.waves()[this.wave()]));
      this.sounds.play('swipe');
    }, WAVE_MS);
  }

  protected launch(): void {
    this.counting.set(false);
    this.lastSecond = Number.POSITIVE_INFINITY;
    this.startTimer(this.checkpoint().seconds * 1000);
  }

  private clearCheckpoint(): void {
    this.stopTimer();
    const bonus = this.secondsLeft() * POINTS_PER_SECOND_LEFT;
    this.lastBonus.set(bonus);
    this.score.update((score) => score + bonus);
    // Primero llega el último golpe; luego cae.
    this.defeatTimeout = setTimeout(() => {
      clearTimeout(this.monsterTimeout);
      this.monsterState.set('dead');
      this.sounds.play('win');
      this.cat.rest('proud');
      this.cat.react('proud');
      this.cat.say('bossDown');
      this.world()?.fx().confetti(110);
      this.defeatTimeout = setTimeout(() => this.phase.set('cleared'), DEFEAT_MS);
    }, MONSTER_MS);
  }

  private startTimer(ms: number): void {
    this.stopTimer();
    this.pausedLeft = null;
    this.deadline = performance.now() + ms;
    this.tick();
    this.timer = setInterval(() => this.tick(), 100);
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private tick(): void {
    const left = Math.max(0, this.deadline - performance.now());
    this.remainingMs.set(left);
    const second = this.secondsLeft();
    if (second < this.lastSecond && second <= HURRY_SECONDS && second > 0) {
      this.sounds.play('tick');
      if (second === HURRY_SECONDS) {
        this.cat.say('gameHurry');
        this.cat.rest('scared');
      }
    }
    this.lastSecond = second;
    if (left === 0 && this.phase() === 'playing') {
      this.stopTimer();
      this.selected.set({});
      this.newRecord.set(this.settings.recordGame('match', this.score()).isNew);
      this.phase.set('over');
    }
  }

  private pause(): void {
    if (this.phase() !== 'playing' || !this.timer) return;
    this.pausedLeft = Math.max(0, this.deadline - performance.now());
    this.stopTimer();
  }

  private resume(): void {
    if (this.phase() !== 'playing' || this.pausedLeft === null) return;
    this.startTimer(this.pausedLeft);
  }

  private async load(): Promise<void> {
    this.status.set('loading');
    this.error.set(null);
    try {
      const setId = this.set();
      const all = await this.learning.getWords();
      const words = setId ? all.filter((word) => word.setId === setId) : all;
      this.setName.set(setId ? (words[0]?.setName ?? null) : null);
      this.stopTimer();
      clearTimeout(this.defeatTimeout);
      clearTimeout(this.waveTimeout);
      this.phase.set('intro');
      this.pairs.set(
        playablePairs(
          words.map((word) => ({
            id: word.itemId,
            term: word.term,
            translation: word.translation,
          })),
        ),
      );
      this.status.set('ready');
    } catch (error) {
      this.error.set(toAppError(error).message);
      this.status.set('error');
    }
  }
}

function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
