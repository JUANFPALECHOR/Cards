import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  StudyDirection,
  answerOf,
  languagesOf,
  promptOf,
} from '../../../../core/models/study-direction';
import { Badge } from '../../../../shared/ui/atoms/badge/badge';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { ProgressBar } from '../../../../shared/ui/molecules/progress-bar/progress-bar';
import { CatBanter } from '../../../../shared/ui/molecules/cat-companion/cat-banter';
import { CatCompanion } from '../../../../shared/ui/molecules/cat-companion/cat-companion';
import { CatMood } from '../../../../shared/ui/molecules/cat-mascot/cat-mood';
import {
  PronunciationPlayer,
  pronunciationKey,
} from '../../../pronunciation/state/pronunciation-player';
import { AttemptGrade } from '../../../spaced-repetition/domain/learning-state';
import {
  SessionSummary,
  StudySession,
  answerCurrent,
  currentEntry,
  isFinished,
  startSession,
  summarize,
} from '../../domain/study-session';
import { StudyCard } from '../../models/study-card';
import { MnemonicHelper } from '../../../vocabulary/components/mnemonic-helper/mnemonic-helper';
import { hintsFor } from '../../domain/hints';
import { Flashcard } from '../flashcard/flashcard';

export interface CardAnswer {
  readonly card: StudyCard;
  readonly grade: AttemptGrade;
}

const LANGUAGE_LABELS = { en: 'Inglés', es: 'Español' } as const;

const GRADE_KEYS: Record<string, AttemptGrade | undefined> = {
  '1': 'again',
  ArrowLeft: 'again',
  '2': 'hard',
  ArrowDown: 'hard',
  '3': 'good',
  ArrowRight: 'good',
};

/**
 * Sesión de flashcards: muestra la tarjeta actual, la autoevaluación y el avance.
 * Girar la tarjeta no cuenta como acierto: hay que elegir «No la sabía», «Me costó» o «La sabía».
 * No persiste nada: emite cada primer intento (`answered`) y el resumen final (`finished`).
 *
 * Teclado: Espacio/Enter gira · 1 o ← = No la sabía · 2 o ↓ = Me costó · 3 o → = La sabía ·
 * P = pista. Con pista, «La sabía» se registra como «Me costó» (la recordó, pero con ayuda).
 */
@Component({
  selector: 'app-flashcard-session',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Badge, Button, Icon, ProgressBar, CatCompanion, Flashcard, MnemonicHelper],
  providers: [CatBanter],
  host: { '(document:keydown)': 'onKeydown($event)' },
  styleUrl: './flashcard-session.scss',
  templateUrl: './flashcard-session.html',
})
export class FlashcardSession {
  readonly cards = input.required<readonly StudyCard[]>();
  readonly direction = input.required<StudyDirection>();
  /** Muestra el conjunto de origen en cada tarjeta (Repasar mezcla conjuntos). */
  readonly showSetName = input(false, { transform: booleanAttribute });

  readonly answered = output<CardAnswer>();
  readonly finished = output<SessionSummary>();

  private readonly injector = inject(Injector);
  private readonly cardRef = viewChild(Flashcard);

  protected readonly session = signal<StudySession<StudyCard>>(startSession([]));
  protected readonly flipped = signal(false);
  protected readonly instant = signal(false);
  /** Pistas reveladas en la tarjeta actual. */
  protected readonly hintLevel = signal(0);
  protected readonly hints = computed(() => {
    const entry = this.entry();
    return entry ? hintsFor(entry.card, this.direction()) : [];
  });
  protected readonly shownHints = computed(() => this.hints().slice(0, this.hintLevel()));
  protected readonly canHint = computed(() => this.hintLevel() < this.hints().length);

  protected readonly entry = computed(() => currentEntry(this.session()));
  /** Se usa como lista de un elemento para recrear la tarjeta (siempre por su cara frontal). */
  protected readonly current = computed(() => {
    const entry = this.entry();
    return entry ? [{ key: this.session().position, entry }] : [];
  });
  protected readonly position = computed(() => this.session().position);
  protected readonly total = computed(() => this.session().entries.length);
  protected readonly languages = computed(() => languagesOf(this.direction()));
  protected readonly labels = computed(() => ({
    prompt: LANGUAGE_LABELS[this.languages().prompt],
    answer: LANGUAGE_LABELS[this.languages().answer],
  }));

  private readonly player = inject(PronunciationPlayer);
  protected readonly cat = inject(CatBanter);
  /** La boca sigue el volumen de la palabra que suena. */
  protected readonly voice = () => this.player.mouthLevel();
  /** Suena la palabra de la tarjeta actual. */
  protected readonly talking = computed(() => {
    const card = this.entry()?.card;
    const state = this.player.state();
    return (
      !!card && state?.phase === 'playing' && state.key === pronunciationKey(card.id, card.term)
    );
  });
  protected readonly mood = computed<CatMood>(() =>
    this.talking() ? 'talking' : this.cat.mood(),
  );
  protected readonly bubble = computed(() =>
    this.talking() ? this.entry()!.card.term : this.cat.text(),
  );

  constructor() {
    effect(() => {
      const cards = this.cards();
      untracked(() => {
        this.session.set(startSession(cards));
        this.flipped.set(false);
        this.hintLevel.set(0);
        this.cat.reset();
      });
    });
    // El gato comenta cada tarjeta y, al girarla, pregunta cómo te fue.
    effect(() => {
      const entry = this.entry();
      const flipped = this.flipped();
      if (!entry) return;
      untracked(() => {
        if (flipped) this.cat.rest('revealed');
        else if (entry.retry) this.cat.ask('retry');
        else if (this.position() === 0) this.cat.ask('first');
        else this.cat.ask(this.position() === this.total() - 1 ? 'last' : 'question');
      });
    });
  }

  protected promptOf(card: StudyCard): string {
    return promptOf(card, this.direction());
  }

  protected answerOf(card: StudyCard): string {
    return answerOf(card, this.direction());
  }

  protected toggle(fromKeyboard: boolean): void {
    this.instant.set(fromKeyboard);
    this.flipped.update((value) => !value);
  }

  protected reveal(event: MouseEvent): void {
    this.instant.set(event.detail === 0);
    this.flipped.set(true);
    this.focusCard();
  }

  protected showHint(): void {
    if (this.flipped() || !this.canHint()) return;
    this.hintLevel.update((level) => level + 1);
    this.cat.hint();
  }

  protected answer(chosen: AttemptGrade): void {
    const entry = this.entry();
    if (!entry || !this.flipped()) return;
    // Con ayuda no cuenta como «La sabía»: se registra como «Me costó».
    const grade: AttemptGrade = chosen === 'good' && this.hintLevel() > 0 ? 'hard' : chosen;

    if (!entry.retry) {
      this.answered.emit({ card: entry.card, grade });
    }

    const next = answerCurrent(this.session(), grade);
    this.session.set(next);
    this.flipped.set(false);
    this.instant.set(false);
    this.hintLevel.set(0);
    if (grade === 'again') this.cat.wrong(entry.card.term);
    else this.cat.correct(entry.card.term, { hard: grade === 'hard' });

    if (isFinished(next)) {
      this.finished.emit(summarize(next.results));
    } else {
      this.focusCard();
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, dialog[open]')) return;

    const isActivation = event.key === ' ' || event.key === 'Enter';
    // Sobre un botón o enlace, Espacio/Enter ya los activa el navegador.
    if (isActivation && target?.closest('button, a')) return;

    if (isActivation) {
      event.preventDefault();
      this.toggle(true);
      return;
    }
    if (!this.flipped() && (event.key === 'p' || event.key === 'P')) {
      event.preventDefault();
      this.showHint();
      return;
    }
    const grade = this.flipped() ? GRADE_KEYS[event.key] : undefined;
    if (grade) {
      event.preventDefault();
      this.answer(grade);
    }
  }

  private focusCard(): void {
    afterNextRender(() => this.cardRef()?.focus(), { injector: this.injector });
  }
}
