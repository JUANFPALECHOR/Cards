import { Injectable, inject } from '@angular/core';
import { SessionService } from '../../../core/session/session.service';
import { unwrap } from '../../../core/supabase/app-error';
import { SUPABASE } from '../../../core/supabase/supabase.client';
import { TriageDecision, TriageMap } from '../domain/planning';

/** Decisiones de la Bandeja (vocabulary_items.inbox_decision) y palabras empezadas hoy. */
@Injectable({ providedIn: 'root' })
export class PlanningRepository {
  private readonly supabase = inject(SUPABASE);
  private readonly session = inject(SessionService);

  async triage(): Promise<TriageMap> {
    await this.session.ensure();
    const rows = unwrap(
      await this.supabase
        .from('vocabulary_items')
        .select('id, inbox_decision')
        .not('inbox_decision', 'is', null),
    );
    const map: Record<string, TriageDecision> = {};
    for (const row of rows ?? []) {
      if (row.inbox_decision === 'now' || row.inbox_decision === 'later') {
        map[row.id] = row.inbox_decision;
      }
    }
    return map;
  }

  async decide(itemId: string, decision: TriageDecision | null): Promise<void> {
    await this.session.ensure();
    unwrap(
      await this.supabase
        .from('vocabulary_items')
        .update({
          inbox_decision: decision,
          inbox_decided_at: decision ? new Date().toISOString() : null,
        })
        .eq('id', itemId),
    );
  }

  /** Palabras que empezaste a aprender desde `since` (su primer intento creó review_states). */
  async startedSince(since: Date): Promise<number> {
    await this.session.ensure();
    const { count, error } = await this.supabase
      .from('review_states')
      .select('item_id', { count: 'exact', head: true })
      .gte('created_at', since.toISOString());
    if (error) throw error;
    return count ?? 0;
  }
}
