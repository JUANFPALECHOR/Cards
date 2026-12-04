import { Injectable, inject } from '@angular/core';
import { SessionService } from '../../../core/session/session.service';
import { unwrap } from '../../../core/supabase/app-error';
import { SUPABASE } from '../../../core/supabase/supabase.client';
import { currentTimeZone, startOfLocalDay } from '../../../shared/utils/dates';
import {
  LearningOverview,
  LearningRepository,
  WordEntry,
} from '../../spaced-repetition/data/learning.repository';
import { StudySetsRepository } from '../../study-sets/data/study-sets.repository';
import { StudySet } from '../../study-sets/models/study-set';

export interface HomeData {
  readonly overview: LearningOverview;
  readonly studyDays: readonly string[];
  /** Respuestas registradas hoy (hora local): flashcards, cuestionarios y repasos. */
  readonly answersToday: number;
  readonly sets: readonly StudySet[];
  /** Todas las palabras con su estado (plan de hoy, Bandeja y enfoque). */
  readonly words: readonly WordEntry[];
}

/** Datos de Inicio: todo sale de las tablas reales del usuario, nada se guarda aparte. */
@Injectable({ providedIn: 'root' })
export class HomeRepository {
  private readonly supabase = inject(SUPABASE);
  private readonly session = inject(SessionService);
  private readonly learning = inject(LearningRepository);
  private readonly studySets = inject(StudySetsRepository);

  async load(): Promise<HomeData> {
    await this.session.ensure();
    const timeZone = currentTimeZone();
    const [overview, studyDays, answersToday, sets, words] = await Promise.all([
      this.learning.getOverview(timeZone),
      this.supabase
        .rpc('get_study_days', { p_time_zone: timeZone })
        .then((response) => (unwrap(response) ?? []).map((row) => row.study_day)),
      this.countAnswersSince(startOfLocalDay(new Date())),
      this.studySets.list(),
      this.learning.getWords(),
    ]);
    return { overview, studyDays, answersToday, sets, words };
  }

  private async countAnswersSince(since: Date): Promise<number> {
    const { count, error } = await this.supabase
      .from('review_events')
      .select('id', { count: 'exact', head: true })
      .gte('reviewed_at', since.toISOString());
    if (error) throw error;
    return count ?? 0;
  }
}
