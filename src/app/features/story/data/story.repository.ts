import { Injectable, inject } from '@angular/core';
import { SessionService } from '../../../core/session/session.service';
import { unwrap } from '../../../core/supabase/app-error';
import { Database, Json } from '../../../core/supabase/database.types';
import { SUPABASE } from '../../../core/supabase/supabase.client';
import { SavedStory, Story, StoryGenre, StoryLevel, StoryParams, StoryWord } from '../domain/story';

type Row = Database['public']['Tables']['stories']['Row'];

/** Historias en la tabla stories (RLS: cada usuario ve solo las suyas). */
@Injectable({ providedIn: 'root' })
export class StoryRepository {
  private readonly supabase = inject(SUPABASE);
  private readonly session = inject(SessionService);

  async list(limit: number): Promise<SavedStory[]> {
    await this.session.ensure();
    const rows = unwrap(
      await this.supabase
        .from('stories')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit),
    );
    return (rows ?? []).map(fromRow);
  }

  async add(params: StoryParams, story: Story): Promise<SavedStory> {
    await this.session.ensure();
    const row = unwrap(
      await this.supabase
        .from('stories')
        .insert({
          genre: params.genre,
          level: params.level,
          hero: params.hero,
          twist: params.twist,
          words: params.words as unknown as Json[],
          story: story as unknown as { [key: string]: Json },
        })
        .select('*')
        .single(),
    );
    if (!row) throw new Error('No se guardó la historia.');
    return fromRow(row);
  }

  async remove(id: string): Promise<void> {
    await this.session.ensure();
    unwrap(await this.supabase.from('stories').delete().eq('id', id));
  }
}

function fromRow(row: Row): SavedStory {
  return {
    id: row.id,
    createdAt: row.created_at,
    params: {
      genre: row.genre as StoryGenre,
      level: row.level as StoryLevel,
      hero: row.hero,
      twist: row.twist,
      words: row.words as unknown as StoryWord[],
    },
    story: row.story as unknown as Story,
  };
}
