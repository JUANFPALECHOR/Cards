import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { ToastService } from '../../../../core/feedback/toast.service';
import { toAppError } from '../../../../core/supabase/app-error';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { Skeleton } from '../../../../shared/ui/atoms/skeleton/skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { SegmentedBar } from '../../../../shared/ui/molecules/segmented-bar/segmented-bar';
import { addDays, startOfLocalDay, toLocalDateKey } from '../../../../shared/utils/dates';
import { pluralize } from '../../../../shared/utils/text';
import { computeStreak } from '../../../progress/domain/progress-stats';
import { statusSegments, totalOf } from '../../../progress/domain/status-segments';
import { recommendNextStep } from '../../../study-hub/domain/next-step';
import { SampleSetService } from '../../../study-sets/data/sample-set.service';
import { UserSettingsStore } from '../../../../core/settings/user-settings.store';
import { StudySet } from '../../../study-sets/models/study-set';
import { HomeData, HomeRepository } from '../../data/home.repository';
import { GoalTile } from '../../components/goal-tile/goal-tile';
import { FocusCard } from '../../../planning/components/focus-card/focus-card';
import { TodayPlanCard } from '../../../planning/components/today-plan/today-plan';
import { PlanningStore } from '../../../planning/state/planning.store';
import { HomeHero } from '../../components/home-hero/home-hero';

type PageStatus = 'loading' | 'ready' | 'error';

interface ActivityDay {
  readonly key: string;
  readonly label: string;
  readonly active: boolean;
  readonly today: boolean;
}

const ACTIVITY_DAYS = 28;
const dayLabel = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * Inicio: responde «¿qué hago hoy?». Una recomendación principal, la meta diaria, la racha,
 * el último conjunto y, para quien empieza, una lista de primeros pasos.
 */
@Component({
  selector: 'app-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    Button,
    Icon,
    Skeleton,
    EmptyState,
    SegmentedBar,
    HomeHero,
    GoalTile,
    FocusCard,
    TodayPlanCard,
  ],
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  private readonly repository = inject(HomeRepository);
  private readonly sample = inject(SampleSetService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  private readonly settings = inject(UserSettingsStore);
  private readonly planning = inject(PlanningStore);

  protected readonly status = signal<PageStatus>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly data = signal<HomeData | null>(null);
  protected readonly creatingSample = signal(false);

  protected readonly today = capitalize(dayLabel.format(new Date()));
  protected readonly greeting = greetingFor(new Date());

  protected readonly totalWords = computed(() => {
    const counts = this.data()?.overview.counts;
    return counts ? totalOf(counts) : 0;
  });

  protected readonly step = computed(() => {
    const data = this.data();
    return data ? recommendNextStep(data.overview) : null;
  });

  protected readonly streak = computed(() => {
    const data = this.data();
    return data ? computeStreak(data.studyDays, new Date()) : { streak: 0, studiedToday: false };
  });

  protected readonly activity = computed((): ActivityDay[] => {
    const days = new Set(this.data()?.studyDays ?? []);
    const today = startOfLocalDay(new Date());
    return Array.from({ length: ACTIVITY_DAYS }, (_, index) => {
      const date = addDays(today, index - (ACTIVITY_DAYS - 1));
      const key = toLocalDateKey(date);
      return {
        key,
        label: dayLabel.format(date),
        active: days.has(key),
        today: index === ACTIVITY_DAYS - 1,
      };
    });
  });
  protected readonly activeDays = computed(
    () => this.activity().filter((day) => day.active).length,
  );

  protected readonly segments = computed(() => {
    const counts = this.data()?.overview.counts;
    return counts ? statusSegments(counts) : [];
  });

  /** Último conjunto abierto; si ya no existe, el más reciente. */
  protected readonly continueSet = computed((): StudySet | null => {
    const sets = this.data()?.sets ?? [];
    const last = this.settings.settings().lastSetId;
    return sets.find((set) => set.id === last) ?? sets[0] ?? null;
  });

  protected readonly checklist = computed(() => {
    const data = this.data();
    if (!data) return [];
    return [
      {
        id: 'set',
        label: 'Crea tu primer conjunto',
        hint: 'Agrupa las palabras por tema: viajes, trabajo, verbos…',
        done: data.sets.length > 0,
      },
      {
        id: 'words',
        label: 'Agrega al menos 5 palabras',
        hint: 'Usa el botón «+ Palabra»: la IA te sugiere traducción y ejemplo.',
        done: this.totalWords() >= 5,
      },
      {
        id: 'study',
        label: 'Haz tu primer repaso',
        hint: 'Responde unas tarjetas: la app aprende qué te cuesta.',
        done: data.overview.totalAnswers > 0,
      },
    ];
  });
  protected readonly checklistDone = computed(
    () => this.checklist().filter((item) => item.done).length,
  );
  protected readonly showChecklist = computed(
    () => this.checklist().length > 0 && this.checklistDone() < this.checklist().length,
  );

  constructor() {
    void this.load();
  }

  protected reload(): void {
    void this.load();
  }

  protected words(count: number): string {
    return pluralize(count, 'palabra', 'palabras');
  }

  protected async createSample(): Promise<void> {
    this.creatingSample.set(true);
    try {
      const set = await this.sample.create();
      this.toast.success('Conjunto de ejemplo creado con 8 palabras. ¡Pruébalo!');
      await this.router.navigate(['/sets', set.id]);
    } catch (error) {
      const appError = toAppError(error);
      this.toast.error(
        appError.kind === 'conflict' ? 'Ya tienes el conjunto de ejemplo.' : appError.message,
      );
    } finally {
      this.creatingSample.set(false);
    }
  }

  private async load(): Promise<void> {
    this.status.set('loading');
    this.error.set(null);
    try {
      const [data] = await Promise.all([this.repository.load(), this.planning.refresh()]);
      this.data.set(data);
      this.status.set('ready');
    } catch (error) {
      this.error.set(toAppError(error).message);
      this.status.set('error');
    }
  }
}

function greetingFor(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
}
