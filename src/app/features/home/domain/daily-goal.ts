/** Meta diaria: número de respuestas (flashcards, cuestionarios y repasos) por día. */
export const DAILY_GOAL_OPTIONS = [10, 20, 30, 50] as const;
export type DailyGoal = (typeof DAILY_GOAL_OPTIONS)[number];
export const DEFAULT_DAILY_GOAL: DailyGoal = 20;
export const DAILY_GOAL_PREF = 'daily-goal';

export function parseDailyGoal(value: unknown): DailyGoal {
  return DAILY_GOAL_OPTIONS.includes(value as DailyGoal)
    ? (value as DailyGoal)
    : DEFAULT_DAILY_GOAL;
}

export interface DailyGoalProgress {
  readonly goal: number;
  readonly done: number;
  readonly remaining: number;
  readonly percent: number;
  readonly reached: boolean;
}

export function dailyGoalProgress(answersToday: number, goal: number): DailyGoalProgress {
  const done = Math.max(0, answersToday);
  return {
    goal,
    done,
    remaining: Math.max(0, goal - done),
    percent: goal > 0 ? Math.min(100, Math.round((done / goal) * 100)) : 0,
    reached: done >= goal,
  };
}
