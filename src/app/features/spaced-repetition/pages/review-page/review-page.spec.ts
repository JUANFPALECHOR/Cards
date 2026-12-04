import { PlanningRepository } from '../../../planning/data/planning.repository';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LearningOverview, LearningRepository, QueueEntry } from '../../data/learning.repository';
import { DEFAULT_LEARNING_CONFIG } from '../../domain/learning-config';
import { LearningState, applyAttempt } from '../../domain/learning-state';
import { LearningRecorder } from '../../state/learning-recorder';
import { ReviewPage } from './review-page';

const OVERVIEW: LearningOverview = {
  counts: { new: 1, learning: 1, difficult: 1, provisional: 0, learned: 0 },
  totalItems: 3,
  dueNow: 2,
  dueToday: 2,
  dueTomorrow: 0,
  dueWeek: 2,
  nextDueAt: null,
  totalAnswers: 5,
  correctAnswers: 2,
  hardAnswers: 0,
  masteredToday: 0,
  learnedToday: 0,
};

function state(status: LearningState['status'], failures: number): LearningState {
  const base = applyAttempt(
    null,
    { grade: 'again', kind: 'written', direction: 'en_es', at: new Date(2026, 9, 1) },
    DEFAULT_LEARNING_CONFIG,
  ).state;
  return { ...base, status, failures, difficulty: status === 'difficult' ? 60 : 20 };
}

function entry(itemId: string, term: string, value: LearningState | null): QueueEntry {
  return {
    itemId,
    setId: 'set-1',
    setName: 'Redes',
    term,
    translation: term,
    example: null,
    pronunciation: null,
    state: value,
  };
}

describe('ReviewPage', () => {
  const getOverview = vi.fn();
  const getQueue = vi.fn();
  const record = vi.fn();
  const getWords = vi.fn();

  beforeEach(() => {
    getOverview.mockReset().mockResolvedValue(OVERVIEW);
    getQueue
      .mockReset()
      .mockImplementation(async (mode: string) =>
        mode === 'smart'
          ? [
              entry('l', 'learning-word', state('learning', 1)),
              entry('d', 'difficult-word', state('difficult', 3)),
              entry('n', 'new-word', null),
            ]
          : mode === 'difficult'
            ? [entry('d', 'difficult-word', state('difficult', 3))]
            : [],
      );
    record.mockReset();
    getWords.mockReset().mockResolvedValue([
      {
        itemId: 'l',
        setName: 'Redes',
        term: 'learning-word',
        translation: 'x',
        state: state('learning', 1),
      },
      {
        itemId: 'd',
        setName: 'Redes',
        term: 'difficult-word',
        translation: 'y',
        state: state('difficult', 3),
      },
      { itemId: 'n', setName: 'Redes', term: 'new-word', translation: 'z', state: null },
    ]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: LearningRepository,
          useValue: { getOverview, getQueue, getWords, getEntries: vi.fn().mockResolvedValue([]) },
        },
        { provide: LearningRecorder, useValue: { record, remember: vi.fn() } },
        {
          provide: PlanningRepository,
          useValue: {
            triage: vi.fn().mockResolvedValue({}),
            startedSince: vi.fn().mockResolvedValue(0),
            decide: vi.fn(),
          },
        },
      ],
    });
  });

  async function render(mode?: string, empezar?: string) {
    const fixture = TestBed.createComponent(ReviewPage);
    if (mode) fixture.componentRef.setInput('mode', mode);
    if (empezar) fixture.componentRef.setInput('empezar', empezar);
    await fixture.whenStable();
    // La carga empieza en un effect (cuando ya se conoce el modo de la URL): esperar a que termine.
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('muestra el selector de modo con sus contadores (las estadísticas viven en Progreso)', async () => {
    const { element } = await render();
    const labels = [
      ...element.querySelectorAll('.setup > app-segmented-control .option-label'),
    ].map((label) => label.textContent?.trim());

    expect(labels).toEqual(['Repaso inteligente', 'Mis dificultades', 'Aprendidas']);
    expect(element.textContent).toContain('2 pendientes');
    expect(element.querySelector('app-review-stats')).toBeNull();
    expect(element.textContent).toContain('3 tarjetas por orden de prioridad');
    expect(getQueue).toHaveBeenCalledWith('smart', 500);
  });

  it('?mode=difficult abre «Mis dificultades»', async () => {
    const { element } = await render('difficult');

    expect(getQueue).toHaveBeenCalledWith('difficult', 500);
    expect(element.textContent).toContain('1 tarjeta por orden de prioridad');
    expect(element.textContent).toContain('Solo las palabras que más te cuestan');
  });

  it('?empezar=1 arranca la sesión directamente', async () => {
    const { element } = await render('difficult', '1');

    expect(getQueue).toHaveBeenLastCalledWith('difficult', 500);
    expect(element.querySelector('app-flashcard-session')).not.toBeNull();
  });

  it('muestra un único consejo del día', async () => {
    const { element } = await render();
    expect(element.querySelector('#daily-tip-title')?.textContent).toBe('Consejo del día');
    expect(element.querySelectorAll('.tip h3')).toHaveLength(1);
  });

  it('15 · sin palabras aprendidas explica cómo se consiguen', async () => {
    const { element } = await render('learned');
    expect(element.textContent).toContain('Aún no tienes palabras aprendidas');
  });

  it('las respuestas de Repasar se registran como autoevaluación en modo srs', async () => {
    record.mockResolvedValue({
      state: state('learning', 1),
      previousStatus: 'difficult',
      evidence: 'independent',
    });
    const { fixture, element } = await render('difficult');
    const click = async (text: string) => {
      [...element.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!.click();
      await fixture.whenStable();
    };

    await click('Empezar');
    expect(element.querySelector('app-review-companion')).toBeNull();
    await click('Mostrar respuesta');
    await click('Me costó');

    expect(record).toHaveBeenCalledWith({
      itemId: 'd',
      grade: 'hard',
      kind: 'self_assessment',
      direction: 'en_es',
      source: 'flashcard',
      mode: 'srs',
    });
  });
});
