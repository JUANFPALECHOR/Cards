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
import { SegmentedBar } from '../../../../shared/ui/molecules/segmented-bar/segmented-bar';
import { formatDueDay } from '../../../../shared/utils/dates';
import { toPercent } from '../../../../shared/utils/numbers';
import { pluralize } from '../../../../shared/utils/text';
import { countStatuses, statusSegments } from '../../../progress/domain/status-segments';
import {
  LEARNING_STATUS_LABELS,
  LEARNING_STATUSES,
  difficultyReasons,
} from '../../../spaced-repetition/domain/learning-state';
import { VocabularyRepository } from '../../../vocabulary/data/vocabulary.repository';
import { VocabularyItem } from '../../../vocabulary/models/vocabulary-item';

/** Pestaña «Avance» del conjunto: estado de sus palabras y las que más cuestan. */
@Component({
  selector: 'app-set-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Button, Icon, Skeleton, EmptyState, SegmentedBar],
  styleUrl: './set-progress.scss',
  template: `
    @switch (status()) {
      @case ('loading') {
        <app-skeleton height="12rem" radius="var(--radius-xl)" />
      }
      @case ('error') {
        <app-empty-state
          tone="danger"
          icon="alert"
          title="No pudimos cargar el avance"
          [description]="error()"
        >
          <button appButton variant="secondary" type="button" (click)="reload()">Reintentar</button>
        </app-empty-state>
      }
      @case ('ready') {
        @if (items().length === 0) {
          <app-empty-state
            icon="chart"
            title="Aún no hay avance"
            description="Agrega palabras a este conjunto y estúdialas para ver aquí cómo vas."
            [level]="3"
          />
        } @else {
          <section class="card" aria-labelledby="set-progress-title">
            <div class="head">
              <h2 id="set-progress-title" class="title">
                {{ learnedPercent() }}% <span>aprendido</span>
              </h2>
              <p class="meta">{{ nextLabel() }}</p>
            </div>
            <app-segmented-bar label="Palabras del conjunto por estado" [segments]="segments()" />
            <ul class="legend">
              @for (row of legend(); track row.status) {
                <li>
                  <span
                    class="dot"
                    [style.background]="'var(--color-status-' + row.status + ')'"
                  ></span>
                  <span class="legend-label">{{ row.label }}</span>
                  <strong>{{ row.count }}</strong>
                </li>
              }
            </ul>
          </section>

          @if (hardest().length > 0) {
            <section class="card" aria-labelledby="hardest-title">
              <h2 id="hardest-title" class="subtitle">
                <app-icon name="alert" [size]="18" /> Las que más te cuestan
              </h2>
              <ul class="words">
                @for (item of hardest(); track item.id) {
                  <li>
                    <p>
                      <span class="term" lang="en">{{ item.term }}</span> · {{ item.translation }}
                    </p>
                    <p class="reason">{{ reasonOf(item) }}</p>
                  </li>
                }
              </ul>
              <a appButton size="sm" variant="secondary" [routerLink]="['/sets', setId(), 'quiz']">
                Practicarlas con un cuestionario
              </a>
            </section>
          }
        }
      }
    }
  `,
})
export class SetProgress {
  readonly setId = input.required<string>();

  private readonly vocabulary = inject(VocabularyRepository);
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly items = signal<readonly VocabularyItem[]>([]);

  private readonly counts = computed(() => countStatuses(this.items().map((item) => item.status)));
  protected readonly segments = computed(() => statusSegments(this.counts()));
  protected readonly learnedPercent = computed(() =>
    toPercent(this.counts().learned, this.items().length),
  );
  protected readonly legend = computed(() =>
    [...LEARNING_STATUSES].reverse().map((status) => ({
      status,
      label: LEARNING_STATUS_LABELS[status],
      count: this.counts()[status],
    })),
  );
  protected readonly nextLabel = computed(() => {
    const now = Date.now();
    const due = this.items().filter(
      (item) => item.learning && item.learning.dueAt.getTime() <= now,
    );
    if (due.length > 0)
      return `${pluralize(due.length, 'palabra pendiente', 'palabras pendientes')} de repaso`;
    const next = this.items()
      .map((item) => item.learning?.dueAt)
      .filter((date): date is Date => !!date)
      .sort((a, b) => a.getTime() - b.getTime())[0];
    return next ? `Próximo repaso: ${formatDueDay(next)}` : 'Aún sin repasos programados';
  });
  protected readonly hardest = computed(() =>
    this.items()
      .filter(
        (item) => item.learning && (item.status === 'difficult' || item.learning.difficulty >= 30),
      )
      .sort((a, b) => (b.learning?.difficulty ?? 0) - (a.learning?.difficulty ?? 0))
      .slice(0, 5),
  );

  constructor() {
    effect(() => {
      const id = this.setId();
      untracked(() => void this.load(id));
    });
  }

  protected reload(): void {
    void this.load(this.setId());
  }

  protected reasonOf(item: VocabularyItem): string {
    return item.learning ? (difficultyReasons(item.learning)[0] ?? '') : '';
  }

  private async load(id: string): Promise<void> {
    this.status.set('loading');
    try {
      this.items.set(await this.vocabulary.listBySet(id));
      this.status.set('ready');
    } catch (error) {
      this.error.set(toAppError(error).message);
      this.status.set('error');
    }
  }
}
