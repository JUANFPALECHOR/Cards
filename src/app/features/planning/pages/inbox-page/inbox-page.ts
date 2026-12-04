import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/feedback/toast.service';
import { toAppError } from '../../../../core/supabase/app-error';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { Skeleton } from '../../../../shared/ui/atoms/skeleton/skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { pluralize } from '../../../../shared/utils/text';
import { checkWrittenAnswer } from '../../../quizzes/domain/answer-checker';
import {
  LearningRepository,
  QueueEntry,
} from '../../../spaced-repetition/data/learning.repository';
import { LearningRecorder } from '../../../spaced-repetition/state/learning-recorder';
import { InboxCard, SwipeChoice } from '../../components/inbox-card/inbox-card';
import { inboxOf } from '../../domain/planning';
import { PlanningStore } from '../../state/planning.store';

type PageStatus = 'loading' | 'ready' | 'error';

interface TestState {
  readonly entry: QueueEntry;
  /** Si ya viste el significado, la prueba es al revés: escribir la palabra en inglés. */
  readonly reverse: boolean;
  readonly result: 'pending' | 'passed' | 'failed';
}

interface Action {
  readonly itemId: string;
  readonly choice: SwipeChoice;
}

const NEW_FETCH_LIMIT = 500;
/** Tarjetas visibles en el mazo (la de arriba y dos detrás). */
const STACK = 3;

/**
 * Bandeja de entrada: cada palabra nueva pasa por aquí. Deslizas a la derecha para aprenderla ya,
 * a la izquierda para dejarla para más tarde y hacia arriba si ya la sabes (con una prueba rápida).
 * Las decisiones ordenan las palabras nuevas de Repasar; nada se borra.
 */
@Component({
  selector: 'app-inbox-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Button, Icon, Skeleton, EmptyState, InboxCard],
  host: { '(document:keydown)': 'onKeydown($event)' },
  templateUrl: './inbox-page.html',
  styleUrl: './inbox-page.scss',
})
export class InboxPage {
  private readonly learning = inject(LearningRepository);
  private readonly recorder = inject(LearningRecorder);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  protected readonly planning = inject(PlanningStore);
  private readonly topCard = viewChild<InboxCard>('top');
  private readonly testInput = viewChild<ElementRef<HTMLInputElement>>('testInput');

  protected readonly status = signal<PageStatus>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly entries = signal<readonly QueueEntry[]>([]);
  /** Palabras que pasaron la prueba de «Ya la sé» en esta visita (ya no son nuevas). */
  private readonly knownIds = signal<ReadonlySet<string>>(new Set());
  protected readonly revealed = signal(false);
  protected readonly test = signal<TestState | null>(null);
  protected readonly typed = signal('');
  protected readonly history = signal<readonly Action[]>([]);
  protected readonly showLater = signal(false);

  protected readonly deck = computed(() =>
    inboxOf(
      this.entries().filter((entry) => !this.knownIds().has(entry.itemId)),
      this.planning.triage(),
    ),
  );
  protected readonly stack = computed(() => this.deck().slice(0, STACK).reverse());
  protected readonly current = computed(() => this.deck()[0] ?? null);
  protected readonly later = computed(() =>
    this.entries().filter((entry) => this.planning.triage()[entry.itemId] === 'later'),
  );
  protected readonly tally = computed(() => {
    const counts = { now: 0, later: 0, known: 0 };
    for (const action of this.history()) counts[action.choice]++;
    return counts;
  });
  protected readonly canUndo = computed(() => {
    const last = this.history().at(-1);
    return !!last && last.choice !== 'known' && !this.test();
  });

  constructor() {
    void this.load();
  }

  protected reload(): void {
    void this.load();
  }

  protected words(count: number): string {
    return pluralize(count, 'palabra', 'palabras');
  }

  /** Botones y teclado: anima la tarjeta de arriba y decide al terminar. */
  protected choose(choice: SwipeChoice): void {
    if (this.test() || !this.current()) return;
    const card = this.topCard();
    if (card) card.fling(choice);
    else this.decide(choice);
  }

  protected decide(choice: SwipeChoice): void {
    const entry = this.current();
    if (!entry) return;
    if (choice === 'known') {
      this.test.set({ entry, reverse: this.revealed(), result: 'pending' });
      this.typed.set('');
      afterNextRender(() => this.testInput()?.nativeElement.focus(), { injector: this.injector });
      return;
    }
    this.planning.decide(entry.itemId, choice);
    this.history.update((list) => [...list, { itemId: entry.itemId, choice }]);
    this.revealed.set(false);
  }

  protected undo(): void {
    const last = this.history().at(-1);
    if (!last || !this.canUndo()) return;
    this.planning.decide(last.itemId, null);
    this.history.update((list) => list.slice(0, -1));
    this.revealed.set(false);
  }

  protected onTyped(event: Event): void {
    this.typed.set((event.target as HTMLInputElement).value);
  }

  protected check(event: Event): void {
    event.preventDefault();
    const test = this.test();
    if (!test || test.result !== 'pending' || !this.typed().trim()) return;
    const accepted = test.reverse ? [test.entry.term] : [test.entry.translation];
    const passed = checkWrittenAnswer(this.typed(), accepted).outcome !== 'incorrect';
    this.test.set({ ...test, result: passed ? 'passed' : 'failed' });
    const itemId = test.entry.itemId;
    if (passed) {
      this.knownIds.update((ids) => new Set([...ids, itemId]));
      this.history.update((list) => [...list, { itemId, choice: 'known' }]);
      this.recorder
        .record({
          itemId,
          grade: 'good',
          kind: 'written',
          direction: test.reverse ? 'es_en' : 'en_es',
          source: 'quiz',
          mode: 'srs',
          known: true,
        })
        .catch((error: unknown) =>
          this.toast.error(`No se pudo guardar. ${toAppError(error).message}`),
        );
    } else {
      // No la sabía tanto: mejor aprenderla ya.
      this.planning.decide(itemId, 'now');
      this.history.update((list) => [...list, { itemId, choice: 'now' }]);
    }
  }

  protected cancelTest(): void {
    this.test.set(null);
  }

  protected closeTest(): void {
    this.test.set(null);
    this.revealed.set(false);
  }

  protected restore(itemId: string): void {
    this.planning.decide(itemId, null);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.test() || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select')) return;
    const map: Record<string, SwipeChoice> = {
      ArrowRight: 'now',
      ArrowLeft: 'later',
      ArrowUp: 'known',
    };
    const choice = map[event.key];
    if (choice) {
      event.preventDefault();
      this.choose(choice);
    } else if (event.key.toLowerCase() === 'z') {
      this.undo();
    }
  }

  private async load(): Promise<void> {
    this.status.set('loading');
    this.error.set(null);
    try {
      const candidates = await this.learning.getQueue('smart', NEW_FETCH_LIMIT);
      const fresh = candidates.filter((entry) => entry.state === null);
      fresh.forEach((entry) => this.recorder.remember(entry.itemId, null));
      if (candidates.length < NEW_FETCH_LIMIT) {
        this.planning.prune(new Set(fresh.map((entry) => entry.itemId)));
      }
      this.entries.set(fresh);
      this.status.set('ready');
    } catch (error) {
      this.error.set(toAppError(error).message);
      this.status.set('error');
    }
  }
}
