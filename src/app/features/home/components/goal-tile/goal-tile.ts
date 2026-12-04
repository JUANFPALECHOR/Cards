import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { UserSettingsStore } from '../../../../core/settings/user-settings.store';
import {
  DAILY_GOAL_OPTIONS,
  DailyGoal,
  dailyGoalProgress,
  parseDailyGoal,
} from '../../domain/daily-goal';

/** Meta diaria con anillo de avance. La meta elegida se guarda en tu cuenta. */
@Component({
  selector: 'app-goal-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './goal-tile.html',
  styleUrl: './goal-tile.scss',
})
export class GoalTile {
  readonly answersToday = input.required<number>();

  protected readonly goalOptions = DAILY_GOAL_OPTIONS;
  private readonly settings = inject(UserSettingsStore);
  protected readonly goal = computed<DailyGoal>(() =>
    parseDailyGoal(this.settings.settings().dailyGoal),
  );
  protected readonly editingGoal = signal(false);
  protected readonly progress = computed(() => dailyGoalProgress(this.answersToday(), this.goal()));
  /** Circunferencia del anillo (r = 42). */
  protected readonly ringLength = 2 * Math.PI * 42;
  protected readonly ringOffset = computed(
    () => this.ringLength * (1 - this.progress().percent / 100),
  );

  protected setGoal(goal: DailyGoal): void {
    void this.settings.update({ dailyGoal: goal });
    this.editingGoal.set(false);
  }
}
