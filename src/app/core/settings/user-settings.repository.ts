import { Injectable, inject } from '@angular/core';
import { SessionService } from '../session/session.service';
import { unwrap } from '../supabase/app-error';
import { Database, Json } from '../supabase/database.types';
import { SUPABASE } from '../supabase/supabase.client';
import { DEFAULT_USER_SETTINGS, GameId, UserSettings } from './user-settings';

type Row = Database['public']['Tables']['user_settings']['Row'];
type Update = Database['public']['Tables']['user_settings']['Update'];

/** Lectura y escritura de user_settings (una fila por usuario, protegida por RLS). */
@Injectable({ providedIn: 'root' })
export class UserSettingsRepository {
  private readonly supabase = inject(SUPABASE);
  private readonly session = inject(SessionService);

  async load(): Promise<UserSettings> {
    await this.session.ensure();
    const row = unwrap(await this.supabase.from('user_settings').select('*').maybeSingle());
    return row ? fromRow(row) : DEFAULT_USER_SETTINGS;
  }

  /** Guarda solo los campos indicados; crea la fila si aún no existe. */
  async save(patch: Partial<UserSettings>): Promise<void> {
    const ownerId = await this.session.ensure();
    unwrap(
      await this.supabase
        .from('user_settings')
        .upsert({ owner_id: ownerId, ...toColumns(patch) }, { onConflict: 'owner_id' }),
    );
  }
}

function fromRow(row: Row): UserSettings {
  const records = (row.game_records ?? {}) as Record<string, unknown>;
  const gameRecords: Partial<Record<GameId, number>> = {};
  for (const game of ['hangman', 'rain', 'true-false', 'match'] as const) {
    const value = records[game];
    if (typeof value === 'number' && Number.isFinite(value)) gameRecords[game] = value;
  }
  return {
    theme: row.theme === 'light' || row.theme === 'dark' ? row.theme : null,
    dailyGoal: row.daily_goal,
    newWordsOrder: (['mixed', 'oldest', 'newest', 'random'] as const).includes(
      row.new_words_order as UserSettings['newWordsOrder'],
    )
      ? (row.new_words_order as UserSettings['newWordsOrder'])
      : 'mixed',
    dailyNew: row.daily_new,
    lastSetId: row.last_set_id,
    focusSetId: row.focus_set_id,
    focusUntil: row.focus_until,
    planDate: row.plan_date,
    planItemIds: row.plan_item_ids ?? [],
    planLabel: row.plan_label,
    gameRecords,
  };
}

function toColumns(patch: Partial<UserSettings>): Update {
  const columns: Update = {};
  if ('theme' in patch) columns.theme = patch.theme;
  if ('dailyGoal' in patch) columns.daily_goal = patch.dailyGoal;
  if ('newWordsOrder' in patch) columns.new_words_order = patch.newWordsOrder;
  if ('dailyNew' in patch) columns.daily_new = patch.dailyNew;
  if ('lastSetId' in patch) columns.last_set_id = patch.lastSetId;
  if ('focusSetId' in patch) columns.focus_set_id = patch.focusSetId;
  if ('focusUntil' in patch) columns.focus_until = patch.focusUntil;
  if ('planDate' in patch) columns.plan_date = patch.planDate;
  if ('planItemIds' in patch) columns.plan_item_ids = [...(patch.planItemIds ?? [])];
  if ('planLabel' in patch) columns.plan_label = patch.planLabel;
  if ('gameRecords' in patch)
    columns.game_records = { ...(patch.gameRecords ?? {}) } as { [key: string]: Json };
  return columns;
}
