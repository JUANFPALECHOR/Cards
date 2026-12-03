import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { readPref, writePref } from '../../../../shared/utils/local-prefs';
import {
  DAILY_GOAL_OPTIONS,
  DAILY_GOAL_PREF,
  DailyGoal,
  dailyGoalProgress,
  parseDailyGoal,
} from '../../domain/daily-goal';

/** Meta diaria con anillo de avance. La meta elegida se recuerda en este navegador. */
@Component({
  selector: 'app-goal-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './goal-tile.html',
  styleUrl: './goal-tile.scss',
})
export class GoalTile {
  readonly answersToday = input.required<number>();

  protected readonly goalOptions = DAILY_GOAL_OPTIONS;
  protected readonly goal = signal<DailyGoal>(parseDailyGoal(readPref(DAILY_GOAL_PREF, null)));
  protected readonly editingGoal = signal(false);
  protected readonly progress = computed(() => dailyGoalProgress(this.answersToday(), this.goal()));
  /** Circunferencia del anillo (r = 42). */
  protected readonly ringLength = 2 * Math.PI * 42;
  protected readonly ringOffset = computed(
    () => this.ringLength * (1 - this.progress().percent / 100),
  );

  protected setGoal(goal: DailyGoal): void {
    this.goal.set(goal);
    writePref(DAILY_GOAL_PREF, goal);
    this.editingGoal.set(false);
  }
}
