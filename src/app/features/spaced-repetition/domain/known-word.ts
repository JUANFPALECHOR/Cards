import { addDays, startOfLocalDay } from '../../../shared/utils/dates';
import { LearningConfig } from './learning-config';
import { LearningState } from './learning-state';

/**
 * «Ya la sé» (Bandeja): la palabra era nueva y la escribiste bien sin verla. No hace falta
 * aprenderla desde cero: pasa a «Casi aprendida» y la primera comprobación de retención es mañana.
 * Para quedar «Aprendida» tendrá que superar las mismas comprobaciones en días distintos que
 * cualquier otra palabra: no se salta ningún requisito de retención.
 *
 * `state` es el resultado normal del acierto escrito (applyAttempt): se conserva todo su historial.
 */
export function promoteKnownWord(
  state: LearningState,
  at: Date,
  config: LearningConfig,
): LearningState {
  if (state.status === 'provisional' || state.status === 'learned') return state;
  const days = config.schedule.firstReviewDays;
  return {
    ...state,
    status: 'provisional',
    mastery: Math.max(state.mastery, config.provisional.minMastery),
    streakPoints: Math.max(state.streakPoints, config.provisional.minStreakPoints),
    streakStartedAt: state.streakStartedAt ?? at,
    difficulty: 0,
    provisionalAt: at,
    intervalMinutes: days * 1440,
    dueAt: addDays(startOfLocalDay(at), days),
  };
}
