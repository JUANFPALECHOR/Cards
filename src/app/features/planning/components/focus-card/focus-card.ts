import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from '../../../../shared/ui/atoms/button/button';
import { Icon } from '../../../../shared/ui/atoms/icon/icon';
import { SegmentedBar } from '../../../../shared/ui/molecules/segmented-bar/segmented-bar';
import { pluralize } from '../../../../shared/utils/text';
import { statusSegments } from '../../../progress/domain/status-segments';
import { WordEntry } from '../../../spaced-repetition/data/learning.repository';
import {
  LEARNING_STATUSES,
  LearningStatus,
  learningStatusOf,
} from '../../../spaced-repetition/domain/learning-state';
import { focusDaysLeft } from '../../domain/planning';
import { PlanningStore } from '../../state/planning.store';

/** Conjunto de la semana: su avance y cuántos días quedan. Solo aparece si hay uno activo. */
@Component({
  selector: 'app-focus-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Button, Icon, SegmentedBar],
  templateUrl: './focus-card.html',
  styleUrl: './focus-card.scss',
})
export class FocusCard {
  readonly words = input.required<readonly WordEntry[]>();

  protected readonly planning = inject(PlanningStore);

  protected readonly view = computed(() => {
    const focus = this.planning.focus();
    if (!focus) return null;
    const counts = Object.fromEntries(LEARNING_STATUSES.map((status) => [status, 0])) as Record<
      LearningStatus,
      number
    >;
    for (const word of this.words()) {
      if (word.setId === focus.setId) counts[learningStatusOf(word.state)]++;
    }
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
    const mastered = counts.provisional + counts.learned;
    const left = focusDaysLeft(focus, new Date());
    const name = this.words().find((word) => word.setId === focus.setId)?.setName ?? 'Tu conjunto';
    return {
      focus,
      name,
      total,
      mastered,
      segments: statusSegments(counts),
      daysLabel: left <= 1 ? 'Último día' : `Quedan ${pluralize(left, 'día', 'días')}`,
    };
  });
}
