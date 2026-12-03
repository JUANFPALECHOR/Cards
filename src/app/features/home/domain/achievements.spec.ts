import { computeAchievements } from './achievements';

describe('computeAchievements', () => {
  it('desbloquea según los datos reales y muestra el avance del resto', () => {
    const items = computeAchievements({
      learned: 30,
      mastered: 40,
      totalWords: 50,
      totalAnswers: 50,
      streak: 4,
    });
    const byId = Object.fromEntries(items.map((item) => [item.id, item]));

    expect(byId['words-10'].unlocked).toBe(true);
    expect(byId['learned-25'].unlocked).toBe(true);
    expect(byId['streak-3'].unlocked).toBe(true);
    expect(byId['streak-7']).toMatchObject({ unlocked: false, progress: 57 });
    expect(byId['answers-100']).toMatchObject({ unlocked: false, progress: 50 });
  });
});
