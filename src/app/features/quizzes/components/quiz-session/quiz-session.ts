import { letterHint, mainAnswer } from '../../../flashcards/domain/hints';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { languagesOf } from '../../../../core/models/study-direction';
import { Badge } from '../../../../shared/ui/atoms/badge/badge';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { InputControl } from '../../../../shared/ui/atoms/input/input';
import { FormField } from '../../../../shared/ui/molecules/form-field/form-field';
import { CatBanter } from '../../../../shared/ui/molecules/cat-companion/cat-banter';
import { CatCompanion } from '../../../../shared/ui/molecules/cat-companion/cat-companion';
import { ProgressBar } from '../../../../shared/ui/molecules/progress-bar/progress-bar';
import { gradeAnswer } from '../../domain/quiz-generator';
import { QuizAnswer, QuizQuestion } from '../../models/quiz';

type OptionState = 'correct' | 'wrong' | 'dimmed' | null;

const LETTERS = ['A', 'B', 'C', 'D'];

/**
 * Desarrollo del cuestionario: una pregunta a la vez, con validación inmediata.
 * Emite cada respuesta (`answered`) y la lista completa al terminar (`finished`).
 * Teclado: 1–4 eligen una opción; Enter avanza tras ver la corrección.
 */
@Component({
  selector: 'app-quiz-session',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Badge, Button, Icon, InputControl, FormField, ProgressBar, CatCompanion],
  providers: [CatBanter],
  host: { '(document:keydown)': 'onKeydown($event)' },
  styleUrl: './quiz-session.scss',
  templateUrl: './quiz-session.html',
})
export class QuizSession {
  readonly questions = input.required<readonly QuizQuestion[]>();
  readonly answered = output<QuizAnswer>();
  readonly finished = output<readonly QuizAnswer[]>();

  private readonly injector = inject(Injector);
  private readonly promptRef = viewChild<ElementRef<HTMLElement>>('prompt');
  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('answerInput');
  // #nextButton está sobre un componente (appButton): se lee el elemento DOM, no la instancia.
  private readonly nextRef = viewChild<string, ElementRef<HTMLButtonElement>>('nextButton', {
    read: ElementRef,
  });

  protected readonly letters = LETTERS;
  protected readonly index = signal(0);
  protected readonly answers = signal<readonly QuizAnswer[]>([]);
  protected readonly feedback = signal<QuizAnswer | null>(null);
  protected readonly cat = inject(CatBanter);
  /** Pistas pedidas en la pregunta actual. */
  protected readonly hintLevel = signal(0);
  protected readonly written = signal('');
  protected readonly writtenError = signal<string | null>(null);

  protected readonly total = computed(() => this.questions().length);
  protected readonly question = computed(() => this.questions()[this.index()] ?? null);
  /** Lista de un elemento: recrea la pregunta para reiniciar foco y estado visual. */
  protected readonly current = computed(() => {
    const question = this.question();
    return question ? [question] : [];
  });
  /** Escrita: primeras letras de la respuesta (1 y luego la mitad). */
  protected readonly letterHintText = computed(() => {
    const question = this.question();
    const level = this.hintLevel();
    if (!question || question.type !== 'written' || level === 0) return null;
    const longest = Math.max(
      ...mainAnswer(question.answer)
        .split(/\s+/)
        .map((w) => w.length),
    );
    return letterHint(question.answer, level === 1 ? 1 : Math.ceil(longest / 2));
  });
  /** Selección múltiple: 50/50, descarta dos opciones incorrectas. */
  protected readonly eliminated = computed(() => {
    const question = this.question();
    if (!question?.options || this.hintLevel() === 0) return new Set<string>();
    const wrong = question.options.filter((option) => !question.accepted.includes(option));
    return new Set(wrong.slice(0, Math.min(2, question.options.length - 2)));
  });
  protected readonly canHint = computed(() => {
    const question = this.question();
    if (!question || this.feedback()) return false;
    return question.type === 'written' ? this.hintLevel() < 2 : this.hintLevel() === 0;
  });

  protected readonly isLast = computed(() => this.index() >= this.total() - 1);
  protected readonly languages = computed(() => {
    const question = this.question();
    return question ? languagesOf(question.direction) : { prompt: 'en', answer: 'es' };
  });

  constructor() {
    effect(() => {
      this.questions();
      untracked(() => {
        this.index.set(0);
        this.answers.set([]);
        this.resetQuestion();
        this.cat.reset();
      });
    });
    effect(() => {
      const index = this.index();
      const total = this.total();
      untracked(() => {
        this.cat.settle();
        this.cat.ask(index === 0 ? 'first' : index === total - 1 ? 'last' : 'question');
      });
    });
  }

  protected optionState(option: string): OptionState {
    const feedback = this.feedback();
    if (!feedback) return null;
    if (option === feedback.question.answer) return 'correct';
    if (option === feedback.given) return 'wrong';
    return 'dimmed';
  }

  protected showHint(): void {
    if (!this.canHint()) return;
    this.hintLevel.update((level) => level + 1);
    this.cat.hint();
  }

  protected choose(option: string): void {
    const question = this.question();
    if (!question || this.feedback() || this.eliminated().has(option)) return;
    this.record(gradeAnswer(question, option));
  }

  protected onWrittenInput(event: Event): void {
    this.written.set((event.target as HTMLInputElement).value);
    this.writtenError.set(null);
  }

  protected submitWritten(event: Event): void {
    event.preventDefault();
    const question = this.question();
    if (!question || this.feedback()) return;
    if (!this.written().trim()) {
      this.writtenError.set('Escribe tu respuesta antes de comprobar.');
      return;
    }
    this.record(gradeAnswer(question, this.written()));
  }

  protected next(): void {
    if (!this.feedback()) return;
    if (this.isLast()) {
      this.finished.emit(this.answers());
      return;
    }
    this.index.update((index) => index + 1);
    this.resetQuestion();
    afterNextRender(
      () => {
        const question = this.question();
        if (question?.type === 'written') {
          this.inputRef()?.nativeElement.focus();
        } else {
          this.promptRef()?.nativeElement.focus();
        }
      },
      { injector: this.injector },
    );
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const question = this.question();
    if (!question || question.type !== 'multiple-choice' || this.feedback()) return;
    if ((event.target as HTMLElement | null)?.closest('input, textarea, dialog[open]')) return;

    const option = question.options?.[Number(event.key) - 1];
    if (option !== undefined) {
      event.preventDefault();
      this.choose(option);
    }
  }

  private record(graded: QuizAnswer): void {
    const answer: QuizAnswer = this.hintLevel() > 0 ? { ...graded, hinted: true } : graded;
    this.feedback.set(answer);
    this.answers.update((answers) => [...answers, answer]);
    this.answered.emit(answer);
    const { direction, prompt, answer: solution } = answer.question;
    const word = direction === 'en_es' ? prompt : solution;
    // La reacción dura mientras se ve la corrección.
    if (answer.outcome === 'incorrect') this.cat.wrong(word, { hold: true });
    else this.cat.correct(word, { hard: !!answer.hinted, hold: true });
    afterNextRender(() => this.nextRef()?.nativeElement.focus(), { injector: this.injector });
  }

  private resetQuestion(): void {
    this.feedback.set(null);
    this.hintLevel.set(0);
    this.written.set('');
    this.writtenError.set(null);
  }
}
