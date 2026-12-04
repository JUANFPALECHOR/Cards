import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/feedback/toast.service';
import { StudyDirection } from '../../../../core/models/study-direction';
import { toAppError } from '../../../../core/supabase/app-error';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { Skeleton } from '../../../../shared/ui/atoms/skeleton/skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import {
  SegmentOption,
  SegmentedControl,
} from '../../../../shared/ui/molecules/segmented-control/segmented-control';
import { currentTimeZone, formatDueDay } from '../../../../shared/utils/dates';
import { pluralize } from '../../../../shared/utils/text';
import {
  CardAnswer,
  FlashcardSession,
} from '../../../flashcards/components/flashcard-session/flashcard-session';
import { SessionSummary } from '../../../flashcards/components/session-summary/session-summary';
import { StudySetup } from '../../../flashcards/components/study-setup/study-setup';
import { SessionSummary as Summary } from '../../../flashcards/domain/study-session';
import { StudyCard } from '../../../flashcards/models/study-card';
import { ReviewCompanion } from '../../components/review-companion/review-companion';
import { NextStep } from '../../../study-hub/domain/next-step';
import { NextStepCard } from '../../../study-hub/components/next-step/next-step';
import { NewWordsSettings } from '../../../planning/components/new-words-settings/new-words-settings';
import { PLAN_WARM_UP, inboxOf, orderNewWords } from '../../../planning/domain/planning';
import { PlanningStore } from '../../../planning/state/planning.store';
import { LearningOverview, LearningRepository, QueueEntry } from '../../data/learning.repository';
import { MAX_DIFFICULT_CARDS, MAX_REVIEW_CARDS } from '../../domain/learning-config';
import {
  ReviewMode,
  buildDifficultQueue,
  buildLearnedQueue,
  buildPlanQueue,
  buildSmartQueue,
} from '../../domain/review-queue';
import { LearningRecorder } from '../../state/learning-recorder';
import { SessionGains } from '../../state/session-gains';

type PageStatus = 'loading' | 'ready' | 'error';
type Phase = 'setup' | 'session' | 'summary';
/** Los modos de la base de datos más «Mi plan de hoy» (las palabras que elegiste). */
type PageMode = ReviewMode | 'plan';

const MODES: readonly PageMode[] = ['plan', 'smart', 'difficult', 'learned'];
/** Se piden todas las nuevas: el orden y el límite diario los decide el planificador. */
const NEW_FETCH_LIMIT = 500;

/**
 * Repasar, con tres modos:
 *   · Repaso inteligente (recomendado): pendientes por prioridad, difíciles primero, y palabras nuevas.
 *   · Mis dificultades: solo las palabras que más cuestan, se puedan o no repasar todavía.
 *   · Aprendidas: palabras con retención comprobada.
 * Todas las respuestas actualizan el aprendizaje (mode = srs). `?mode=difficult` abre ese modo y
 * `?empezar=1` arranca la sesión en cuanto carga (p. ej. desde las listas de Progreso).
 * Las estadísticas viven en Progreso: esta pantalla es solo para estudiar.
 */
@Component({
  selector: 'app-review-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    Button,
    Icon,
    Skeleton,
    EmptyState,
    ReviewCompanion,
    SegmentedControl,
    FlashcardSession,
    NextStepCard,
    NewWordsSettings,
    SessionSummary,
    StudySetup,
  ],
  templateUrl: './review-page.html',
  styleUrl: './review-page.scss',
})
export class ReviewPage {
  /** Parámetro de consulta ?mode= (smart | difficult | learned). */
  readonly mode = input<string | undefined>(undefined);
  /** Parámetro de consulta ?empezar=1: empieza la sesión sin pasar por la configuración. */
  readonly empezar = input<string | undefined>(undefined);

  private readonly learning = inject(LearningRepository);
  private readonly recorder = inject(LearningRecorder);
  private readonly toast = inject(ToastService);
  protected readonly planning = inject(PlanningStore);

  protected readonly status = signal<PageStatus>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly overview = signal<LearningOverview | null>(null);
  protected readonly candidates = signal<readonly QueueEntry[]>([]);
  /** Sin ?mode=, si hay un plan para hoy se abre ese modo. */
  protected readonly selectedMode = linkedSignal<PageMode>(() =>
    parseMode(this.mode(), this.planning.plan() !== null),
  );
  /** Modo de los candidatos cargados (evita mostrar una cola de otro modo mientras carga). */
  private readonly loadedMode = signal<PageMode | null>(null);
  /** Palabras del plan de hoy con su estado (solo en el modo plan). */
  private readonly planned = signal<readonly QueueEntry[]>([]);
  /** Palabras nuevas de la sesión actual (cuentan para el límite diario al responderlas). */
  private sessionNew = new Set<string>();

  protected readonly phase = signal<Phase>('setup');
  protected readonly direction = signal<StudyDirection>('en_es');
  protected readonly cards = signal<readonly StudyCard[]>([]);
  protected readonly summary = signal<Summary | null>(null);
  protected readonly gains = new SessionGains();
  /** Lo que se acaba de practicar, para que el siguiente paso no recomiende lo mismo. */
  protected readonly finishedKind = computed((): NextStep['kind'] =>
    this.selectedMode() === 'difficult' ? 'difficult' : 'new',
  );
  /** Modo que debe empezar en cuanto su cola termine de cargar. */
  private pendingStart: PageMode | null = null;

  /** Nuevas en el orden del planificador (plan, «Aprender ya», enfoque y tu preferencia). */
  private readonly orderedFresh = computed(() =>
    orderNewWords(
      this.candidates().filter((entry) => entry.state === null),
      {
        prefs: this.planning.prefs(),
        triage: this.planning.triage(),
        focusSetId: this.planning.focus()?.setId ?? null,
        planIds: this.planning.planIds(),
        seed: this.planning.today(),
      },
    ),
  );
  /** Nuevas esperando turno (sin las que dejaste para más tarde). */
  protected readonly waitingNew = computed(() => this.orderedFresh().length);
  protected readonly inboxCount = computed(
    () =>
      inboxOf(
        this.candidates().filter((entry) => entry.state === null),
        this.planning.triage(),
      ).length,
  );

  protected readonly queue = computed(() => {
    const candidates = this.candidates();
    switch (this.loadedMode()) {
      case 'smart':
        return buildSmartQueue(
          [...candidates.filter((entry) => entry.state !== null), ...this.orderedFresh()],
          new Date(),
          { maxCards: MAX_REVIEW_CARDS, newLimit: this.planning.allowance() },
        );
      case 'plan':
        return buildPlanQueue(this.planned(), candidates, new Date(), PLAN_WARM_UP);
      case 'difficult':
        return buildDifficultQueue(candidates, MAX_DIFFICULT_CARDS);
      case 'learned':
        return buildLearnedQueue(candidates, MAX_REVIEW_CARDS);
      default:
        return [];
    }
  });
  protected readonly queueLoading = computed(() => this.loadedMode() !== this.selectedMode());
  protected readonly newInQueue = computed(
    () => this.queue().filter((entry) => entry.state === null).length,
  );

  protected readonly modeNote = computed(() => {
    switch (this.selectedMode()) {
      case 'plan': {
        const warm = this.queue().length - this.planned().length;
        const intro =
          warm > 0
            ? `Calientas con ${pluralize(warm, 'pendiente urgente', 'pendientes urgentes')} y luego vienen`
            : 'Vienen';
        return `${intro} las ${this.planned().length} palabras que elegiste para hoy, estén o no pendientes.`;
      }
      case 'smart': {
        const fresh = this.newInQueue();
        const extra = fresh > 0 ? `, intercaladas con ${pluralize(fresh, 'nueva', 'nuevas')}` : '';
        return `Primero las difíciles y las que toca repasar${extra}. Tus respuestas deciden cuándo vuelve cada palabra.`;
      }
      case 'difficult':
        return 'Solo las palabras que más te cuestan. Practicarlas mejora su dominio, pero quedan aprendidas solo cuando las recuerdas en días distintos.';
      case 'learned':
        return 'Palabras con retención comprobada. Acertarlas mantiene o amplía su intervalo; si fallas una, vuelve a aprendizaje.';
    }
  });

  protected readonly totalItems = computed(() => {
    const counts = this.overview()?.counts;
    return counts ? Object.values(counts).reduce((sum, value) => sum + value, 0) : 0;
  });
  protected readonly nextDueLabel = computed(() => {
    const overview = this.overview();
    if (!overview) return null;
    if (overview.dueNow > 0) return 'Ahora';
    return overview.nextDueAt ? capitalize(formatDueDay(overview.nextDueAt)) : 'Sin programar';
  });

  protected readonly modeOptions = computed((): SegmentOption<PageMode>[] => {
    const overview = this.overview();
    const counts = overview?.counts;
    const plan = this.planning.plan();
    const planOption: SegmentOption<PageMode>[] = plan
      ? [
          {
            value: 'plan',
            label: 'Mi plan de hoy',
            icon: 'star',
            description: `${plan.label} · ${pluralize(plan.itemIds.length, 'palabra', 'palabras')}`,
          },
        ]
      : [];
    return [
      ...planOption,
      {
        value: 'smart',
        label: 'Repaso inteligente',
        icon: 'brain',
        description: `Recomendado · ${pluralize(overview?.dueNow ?? 0, 'pendiente', 'pendientes')}`,
      },
      {
        value: 'difficult',
        label: 'Mis dificultades',
        icon: 'target',
        description: pluralize(counts?.difficult ?? 0, 'palabra difícil', 'palabras difíciles'),
      },
      {
        value: 'learned',
        label: 'Aprendidas',
        icon: 'check-circle',
        tone: 'success',
        description: pluralize(counts?.learned ?? 0, 'palabra', 'palabras'),
      },
    ];
  });

  private saveErrorShown = false;
  private autostarted = false;
  private request = 0;

  constructor() {
    // El modo puede llegar por la URL después de crear el componente: se carga cuando ya se conoce.
    let firstLoad = true;
    effect(() => {
      const mode = this.selectedMode();
      untracked(() => {
        if (firstLoad) {
          firstLoad = false;
          void this.load();
        } else if (mode !== this.loadedMode()) {
          void this.loadQueue(mode);
        }
      });
    });
  }

  protected reload(): void {
    void this.load();
  }

  protected selectMode(mode: PageMode): void {
    this.selectedMode.set(mode);
  }

  /** El siguiente paso lleva a esta misma pantalla: se recarga para buscar más repasos. */
  protected onNextStep(step: NextStep): void {
    if (step.link !== '/review') return;
    const mode = parseMode(step.queryParams?.['mode'], false);
    if (mode === this.selectedMode()) this.reload();
  }

  protected start(): void {
    this.sessionNew = new Set(
      this.queue()
        .filter((entry) => entry.state === null)
        .map((entry) => entry.itemId),
    );
    this.cards.set(
      this.queue().map((entry) => ({
        id: entry.itemId,
        term: entry.term,
        translation: entry.translation,
        example: entry.example,
        pronunciation: entry.pronunciation,
        setName: entry.setName,
      })),
    );
    this.summary.set(null);
    this.gains.reset();
    this.saveErrorShown = false;
    this.phase.set('session');
  }

  protected onAnswered({ card, grade }: CardAnswer): void {
    if (this.sessionNew.delete(card.id)) this.planning.markIntroduced(card.id);
    this.recorder
      .record({
        itemId: card.id,
        grade,
        kind: 'self_assessment',
        direction: this.direction(),
        source: 'flashcard',
        mode: 'srs',
      })
      .then((outcome) => this.gains.track(card.id, outcome))
      .catch((error: unknown) => {
        if (this.saveErrorShown) return;
        this.saveErrorShown = true;
        this.toast.error(`No se pudo guardar tu repaso. ${toAppError(error).message}`);
      });
  }

  protected onFinished(summary: Summary): void {
    this.summary.set(summary);
    this.phase.set('summary');
  }

  private async load(): Promise<void> {
    // ?empezar=1 solo vale para la primera carga; «Buscar más repasos» vuelve a la configuración.
    if (this.empezar() && !this.autostarted) {
      this.autostarted = true;
      this.pendingStart = this.selectedMode();
    }
    this.status.set('loading');
    this.phase.set('setup');
    this.error.set(null);
    try {
      const [overview] = await Promise.all([
        this.learning.getOverview(currentTimeZone()),
        this.loadQueue(this.selectedMode(), true),
      ]);
      this.overview.set(overview);
      this.status.set('ready');
    } catch (error) {
      this.error.set(toAppError(error).message);
      this.status.set('error');
    }
  }

  /** Carga los candidatos del modo; con `rethrow` el error lo gestiona la carga completa. */
  private async loadQueue(mode: PageMode, rethrow = false): Promise<void> {
    const request = ++this.request;
    this.phase.set('setup');
    try {
      const [candidates, planned] = await Promise.all([
        this.learning.getQueue(mode === 'plan' ? 'smart' : mode, NEW_FETCH_LIMIT),
        mode === 'plan' ? this.learning.getEntries(this.planning.planIds()) : Promise.resolve([]),
      ]);
      if (request !== this.request) return;
      [...candidates, ...planned].forEach((entry) =>
        this.recorder.remember(entry.itemId, entry.state),
      );
      if (mode !== 'difficult' && mode !== 'learned' && candidates.length < NEW_FETCH_LIMIT) {
        this.planning.prune(
          new Set(candidates.filter((entry) => entry.state === null).map((entry) => entry.itemId)),
        );
      }
      this.candidates.set(candidates);
      this.planned.set(planned);
      this.loadedMode.set(mode);
      if (this.pendingStart === mode) {
        this.pendingStart = null;
        if (this.queue().length > 0) this.start();
      }
    } catch (error) {
      if (rethrow) throw error;
      if (request !== this.request) return;
      this.pendingStart = null;
      this.toast.error(toAppError(error).message);
      this.selectedMode.set(this.loadedMode() ?? 'smart');
    }
  }
}

function parseMode(value: string | undefined, hasPlan: boolean): PageMode {
  if (value === 'plan') return hasPlan ? 'plan' : 'smart';
  if (MODES.includes(value as PageMode)) return value as PageMode;
  return hasPlan ? 'plan' : 'smart';
}

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
}
