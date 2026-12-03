import { DEFAULT_DAILY_GOAL, dailyGoalProgress, parseDailyGoal } from './daily-goal';

describe('daily goal', () => {
  it('acepta solo las metas ofrecidas', () => {
    expect(parseDailyGoal(30)).toBe(30);
    expect(parseDailyGoal(7)).toBe(DEFAULT_DAILY_GOAL);
    expect(parseDailyGoal(null)).toBe(DEFAULT_DAILY_GOAL);
  });

  it('calcula lo que falta y no pasa del 100 %', () => {
    expect(dailyGoalProgress(5, 20)).toEqual({
      goal: 20,
      done: 5,
      remaining: 15,
      percent: 25,
      reached: false,
    });
    expect(dailyGoalProgress(25, 20)).toMatchObject({ remaining: 0, percent: 100, reached: true });
  });
});
