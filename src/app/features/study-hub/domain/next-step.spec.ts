import { LearningOverview } from '../../spaced-repetition/data/learning.repository';
import { recommendNextStep } from './next-step';

function overview(counts: Partial<LearningOverview['counts']>, dueNow = 0): LearningOverview {
  return {
    counts: { new: 0, learning: 0, difficult: 0, provisional: 0, learned: 0, ...counts },
    totalItems: 0,
    dueNow,
    dueToday: dueNow,
    dueTomorrow: 0,
    dueWeek: dueNow,
    nextDueAt: null,
    totalAnswers: 0,
    correctAnswers: 0,
    hardAnswers: 0,
    masteredToday: 0,
    learnedToday: 0,
  };
}

describe('recommendNextStep', () => {
  it('sin palabras propone agregar vocabulario', () => {
    expect(recommendNextStep(overview({})).kind).toBe('add-words');
  });

  it('lo pendiente va antes que lo difícil y lo nuevo', () => {
    const step = recommendNextStep(overview({ learning: 3, difficult: 2, new: 4 }, 3));
    expect(step.kind).toBe('due');
    expect(step.title).toBe('3 palabras pendientes de repaso');
    expect(step.link).toBe('/review');
  });

  it('sin pendientes recomienda las difíciles con ?mode=difficult', () => {
    const step = recommendNextStep(overview({ difficult: 1, learned: 5 }));
    expect(step.kind).toBe('difficult');
    expect(step.queryParams).toEqual({ mode: 'difficult' });
  });

  it('no repite lo que se acaba de terminar', () => {
    const step = recommendNextStep(overview({ difficult: 1, new: 2, learned: 5 }), 'difficult');
    expect(step.kind).toBe('new');
  });

  it('al día y con vocabulario suficiente propone jugar; después del juego, ver el progreso', () => {
    const counts = { learned: 10 };
    expect(recommendNextStep(overview(counts)).kind).toBe('play');
    expect(recommendNextStep(overview(counts), 'play').kind).toBe('done');
  });

  it('al día con pocas palabras propone agregar más', () => {
    expect(recommendNextStep(overview({ learned: 2 })).kind).toBe('add-words');
  });
});
