import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { toAppError } from '../../../../core/supabase/app-error';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { ModeCard, StudyMode } from '../../components/mode-card/mode-card';
import { Skeleton } from '../../../../shared/ui/atoms/skeleton/skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { currentTimeZone } from '../../../../shared/utils/dates';
import { pluralize } from '../../../../shared/utils/text';
import { BOARD_SIZE } from '../../../match-game/domain/match-game';
import { totalOf } from '../../../progress/domain/status-segments';
import {
  LearningOverview,
  LearningRepository,
} from '../../../spaced-repetition/data/learning.repository';
import { StudySetsRepository } from '../../../study-sets/data/study-sets.repository';
import { StudySet } from '../../../study-sets/models/study-set';
import { ALL_WORDS_ID } from '../../../vocabulary/data/study-material.service';

type PageStatus = 'loading' | 'ready' | 'error';

/**
 * Estudiar: un único lanzador para todos los modos.
 *   · Recomendado: Repaso inteligente y Mis dificultades (siempre con todo el vocabulario: el
 *     algoritmo decide qué toca).
 *   · Practicar a tu manera: eliges las palabras (todas o un conjunto) y el modo.
 * `?set=<id>` preselecciona un conjunto.
 */
@Component({
  selector: 'app-study-hub-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Button, ModeCard, Icon, Skeleton, EmptyState],
  templateUrl: './study-hub-page.html',
  styleUrl: './study-hub-page.scss',
})
export class StudyHubPage {
  /** Parámetro de consulta ?set=. */
  readonly set = input<string | undefined>(undefined);

  private readonly learning = inject(LearningRepository);
  private readonly studySets = inject(StudySetsRepository);

  protected readonly status = signal<PageStatus>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly overview = signal<LearningOverview | null>(null);
  protected readonly sets = signal<readonly StudySet[]>([]);
  protected readonly scope = linkedSignal<string>(() => this.set() ?? ALL_WORDS_ID);

  protected readonly allId = ALL_WORDS_ID;
  protected readonly totalWords = computed(() => {
    const counts = this.overview()?.counts;
    return counts ? totalOf(counts) : 0;
  });

  protected readonly selectedSet = computed(
    () => this.sets().find((set) => set.id === this.scope()) ?? null,
  );
  protected readonly scopeWords = computed(
    () => this.selectedSet()?.wordCount ?? this.totalWords(),
  );
  protected readonly scopeName = computed(() => this.selectedSet()?.name ?? 'Todo mi vocabulario');

  protected readonly recommended = computed((): StudyMode[] => {
    const overview = this.overview();
    const due = overview?.dueNow ?? 0;
    const difficult = overview?.counts.difficult ?? 0;
    const fresh = overview?.counts.new ?? 0;
    return [
      {
        id: 'smart',
        title: 'Repaso inteligente',
        description:
          'Te muestra cada palabra cuando conviene: primero las que toca repasar y las difíciles, con algunas nuevas.',
        icon: 'brain',
        link: '/review',
        queryParams: null,
        disabledReason: null,
        badge:
          due > 0
            ? pluralize(due, 'pendiente', 'pendientes')
            : fresh > 0
              ? pluralize(fresh, 'nueva', 'nuevas')
              : 'Al día',
        tone: 'primary',
      },
      {
        id: 'difficult',
        title: 'Mis dificultades',
        description:
          'Solo las palabras que más te cuestan, para reforzarlas hasta que salgan solas.',
        icon: 'target',
        link: '/review',
        queryParams: { mode: 'difficult' },
        disabledReason: difficult === 0 ? 'No tienes palabras difíciles. ¡Bien!' : null,
        badge: pluralize(difficult, 'difícil', 'difíciles'),
        tone: 'danger',
      },
    ];
  });

  protected readonly practiceModes = computed((): StudyMode[] => {
    const set = this.selectedSet();
    const words = this.scopeWords();
    const noWords = words === 0 ? 'No hay palabras en esta selección.' : null;
    return [
      {
        id: 'flashcards',
        title: 'Flashcards',
        description:
          'Gira la tarjeta y di si la sabías. ¿Te atascas? Pide una pista antes de rendirte.',
        icon: 'cards',
        link: set ? ['/sets', set.id, 'flashcards'] : '/estudiar/flashcards',
        queryParams: null,
        disabledReason: noWords,
        badge: pluralize(words, 'tarjeta', 'tarjetas'),
        tone: 'info',
      },
      {
        id: 'quiz',
        title: 'Cuestionario',
        description: 'Elige o escribe la traducción. Escribir la respuesta cuenta más.',
        icon: 'quiz',
        link: set ? ['/sets', set.id, 'quiz'] : '/estudiar/cuestionario',
        queryParams: null,
        disabledReason: noWords,
        badge: null,
        tone: 'accent',
      },
    ];
  });

  /** Juegos rápidos: práctica divertida que no cambia el progreso. */
  protected readonly games = computed((): StudyMode[] => {
    const set = this.selectedSet();
    const words = this.scopeWords();
    const queryParams = set ? { set: set.id } : null;
    const needs = (min: number) =>
      words < min ? `Necesitas al menos ${min} palabras (hay ${words}).` : null;
    return [
      {
        id: 'match',
        title: 'Emparejar',
        description: 'Une cada palabra con su traducción contra el reloj.',
        icon: 'bolt',
        link: '/estudiar/emparejar',
        queryParams,
        disabledReason: needs(BOARD_SIZE),
        badge: 'Reloj',
        tone: 'success',
      },
      {
        id: 'hangman',
        title: 'Ahorcado',
        description: 'Ves la traducción y adivinas la palabra en inglés letra a letra.',
        icon: 'target',
        link: '/estudiar/ahorcado',
        queryParams,
        disabledReason: needs(3),
        badge: 'Letras',
        tone: 'accent',
      },
      {
        id: 'rain',
        title: 'Lluvia de palabras',
        description: 'Escribe la traducción antes de que la palabra toque el suelo.',
        icon: 'sparkles',
        link: '/estudiar/lluvia',
        queryParams,
        disabledReason: needs(4),
        badge: 'Escribir',
        tone: 'info',
      },
      {
        id: 'true-false',
        title: 'Verdadero o falso',
        description: '¿Es la traducción correcta? Todas las que puedas en un minuto.',
        icon: 'check-circle',
        link: '/estudiar/verdadero-falso',
        queryParams,
        disabledReason: needs(4),
        badge: '1 minuto',
        tone: 'primary',
      },
    ];
  });

  constructor() {
    void this.load();
  }

  protected reload(): void {
    void this.load();
  }

  protected selectScope(id: string): void {
    this.scope.set(id);
  }

  protected words(count: number): string {
    return pluralize(count, 'palabra', 'palabras');
  }

  private async load(): Promise<void> {
    this.status.set('loading');
    this.error.set(null);
    try {
      const [overview, sets] = await Promise.all([
        this.learning.getOverview(currentTimeZone()),
        this.studySets.list(),
      ]);
      this.overview.set(overview);
      this.sets.set(sets);
      // Un ?set= que ya no existe vuelve a «todo».
      if (this.scope() !== ALL_WORDS_ID && !sets.some((set) => set.id === this.scope())) {
        this.scope.set(ALL_WORDS_ID);
      }
      this.status.set('ready');
    } catch (error) {
      this.error.set(toAppError(error).message);
      this.status.set('error');
    }
  }
}
