import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/feedback/toast.service';
import { toAppError } from '../../../../core/supabase/app-error';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { Skeleton } from '../../../../shared/ui/atoms/skeleton/skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { PageHeader } from '../../../../shared/ui/molecules/page-header/page-header';
import { SegmentedBar } from '../../../../shared/ui/molecules/segmented-bar/segmented-bar';
import { StatTile } from '../../../../shared/ui/molecules/stat-tile/stat-tile';
import { pluralize } from '../../../../shared/utils/text';
import { computeAchievements } from '../../../home/domain/achievements';
import {
  ReviewStats,
  WordGroup,
} from '../../../spaced-repetition/components/review-stats/review-stats';
import { WordGroupSheet } from '../../../spaced-repetition/components/word-group-sheet/word-group-sheet';
import { LearningRepository, WordEntry } from '../../../spaced-repetition/data/learning.repository';
import { difficultyReasons } from '../../../spaced-repetition/domain/learning-state';
import { ReviewMode } from '../../../spaced-repetition/domain/review-queue';
import { Achievements } from '../../components/achievements/achievements';
import { ProgressCriteria } from '../../components/progress-criteria/progress-criteria';
import { ProgressTabs } from '../../components/progress-tabs/progress-tabs';
import { ProgressData, ProgressRepository } from '../../data/progress.repository';
import { buildProgressSummary } from '../../domain/progress-stats';
import { statusSegments } from '../../domain/status-segments';

type PageStatus = 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-progress-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    Button,
    Icon,
    Skeleton,
    EmptyState,
    PageHeader,
    SegmentedBar,
    StatTile,
    ProgressCriteria,
    ProgressTabs,
    ReviewStats,
    WordGroupSheet,
    Achievements,
  ],
  templateUrl: './progress-page.html',
  styleUrl: './progress-page.scss',
})
export class ProgressPage {
  private readonly repository = inject(ProgressRepository);
  private readonly learning = inject(LearningRepository);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  /** Lista abierta desde un grupo (Pendientes, Difíciles, Dominadas). */
  protected readonly sheet = signal<WordGroup | null>(null);
  protected readonly sheetWords = signal<readonly WordEntry[] | null>(null);

  protected readonly status = signal<PageStatus>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly data = signal<ProgressData | null>(null);
  protected readonly skeletons = [1, 2];

  protected readonly summary = computed(() => {
    const data = this.data();
    return data ? buildProgressSummary(data, new Date()) : null;
  });
  protected readonly segments = computed(() => {
    const summary = this.summary();
    return summary ? statusSegments(summary.counts) : [];
  });

  protected readonly achievements = computed(() => {
    const summary = this.summary();
    if (!summary) return [];
    return computeAchievements({
      learned: summary.counts.learned,
      mastered: summary.counts.learned + summary.counts.provisional,
      totalWords: summary.total,
      totalAnswers: summary.totalAnswers,
      streak: summary.streak,
    });
  });

  protected readonly isEmpty = computed(() => {
    const summary = this.summary();
    return !!summary && summary.total === 0 && summary.totalAnswers === 0;
  });

  protected readonly accuracyValue = computed(() => {
    const accuracy = this.summary()?.accuracy;
    return accuracy === null || accuracy === undefined ? '—' : `${accuracy}%`;
  });

  protected readonly accuracyCaption = computed(() => {
    const summary = this.summary();
    if (!summary || summary.totalAnswers === 0) return 'Aún no has respondido ninguna tarjeta';
    const base = `${summary.correctAnswers} de ${pluralize(summary.totalAnswers, 'respuesta', 'respuestas')}`;
    return summary.hardAnswers > 0 ? `${base} · ${summary.hardAnswers} con dificultad` : base;
  });

  protected readonly streakCaption = computed(() => {
    const summary = this.summary();
    if (!summary || summary.streak === 0) return 'Estudia hoy para empezar una racha';
    const days = summary.streak === 1 ? 'día seguido' : 'días seguidos';
    return summary.studiedToday
      ? `${days} · hoy ya estudiaste`
      : `${days} · estudia hoy para mantenerla`;
  });

  constructor() {
    void this.load();
  }

  protected reload(): void {
    void this.load();
  }

  protected openSheet(group: WordGroup): void {
    this.sheet.set(group);
    if (this.sheetWords()) return;
    this.learning.getWords().then(
      (words) => this.sheetWords.set(words),
      (error: unknown) => {
        this.sheet.set(null);
        this.toast.error(toAppError(error).message);
      },
    );
  }

  /** Desde la lista: abre Repasar en ese modo y empieza directamente. */
  protected practice(mode: ReviewMode): void {
    this.sheet.set(null);
    void this.router.navigate(['/review'], { queryParams: { mode, empezar: 1 } });
  }

  protected words(count: number): string {
    return pluralize(count, 'palabra', 'palabras');
  }

  protected reasonOf(word: ProgressData['attention'][number]): string {
    return difficultyReasons(word.state)[0] ?? 'Ha tenido errores últimamente.';
  }

  private async load(): Promise<void> {
    this.sheetWords.set(null);
    this.status.set('loading');
    this.error.set(null);
    try {
      this.data.set(await this.repository.getProgress());
      this.status.set('ready');
    } catch (error) {
      this.error.set(toAppError(error).message);
      this.status.set('error');
    }
  }
}
