import { promoteKnownWord } from './known-word';
import { DEFAULT_LEARNING_CONFIG as config } from './learning-config';
import { applyAttempt } from './learning-state';

const at = new Date(2026, 11, 4, 15, 30);

describe('«Ya la sé» (Bandeja)', () => {
  it('una nueva escrita bien pasa a «Casi aprendida» y se comprueba mañana', () => {
    const { state } = applyAttempt(
      null,
      { grade: 'good', kind: 'written', direction: 'en_es', at },
      config,
    );
    expect(state.status).toBe('learning');
    const known = promoteKnownWord(state, at, config);
    expect(known.status).toBe('provisional');
    expect(known.mastery).toBeGreaterThanOrEqual(config.provisional.minMastery);
    expect(known.provisionalAt).toEqual(at);
    expect(known.dueAt).toEqual(new Date(2026, 11, 5));
    // Para quedar aprendida aún necesita retención en días distintos.
    expect(known.retentionPoints).toBe(0);
    expect(known.attempts).toBe(1);
  });

  it('un acierto de retención otro día la mantiene en camino a aprendida', () => {
    const first = applyAttempt(
      null,
      { grade: 'good', kind: 'written', direction: 'en_es', at },
      config,
    );
    const known = promoteKnownWord(first.state, at, config);
    const tomorrow = new Date(2026, 11, 5, 16);
    const next = applyAttempt(
      known,
      { grade: 'good', kind: 'self_assessment', direction: 'en_es', at: tomorrow },
      config,
    );
    expect(next.state.status).toBe('provisional');
    expect(next.state.retentionPoints).toBeGreaterThan(0);
  });
});
