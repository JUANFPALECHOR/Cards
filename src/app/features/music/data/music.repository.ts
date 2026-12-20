import { Injectable, inject } from '@angular/core';
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { SessionService } from '../../../core/session/session.service';
import { AppError, AppErrorKind, unwrap } from '../../../core/supabase/app-error';
import { SUPABASE } from '../../../core/supabase/supabase.client';
import {
  OFFSET_LIMIT_MS,
  RecentSong,
  Song,
  SongPreferences,
  SongSearchResult,
  SyncLevel,
  VideoCandidate,
} from '../domain/song';
import { ClozeLevel, ClozeSummary } from '../domain/cloze';

/** Mejor resultado de un nivel de «Completa la letra». */
export interface ClozeRecord {
  readonly level: ClozeLevel;
  readonly bestPoints: number;
  readonly maxPoints: number;
  readonly bestStars: number;
  readonly attempts: number;
}

/** Códigos de error de la Edge Function `song-sync`. */
const ERROR_KINDS: Readonly<Record<string, AppErrorKind>> = {
  unauthorized: 'session',
  forbidden: 'session',
  'rate-limited': 'rate-limited',
  'not-found': 'music-not-found',
  instrumental: 'music-instrumental',
  'not-configured': 'music-config',
  'provider-error': 'music-unavailable',
};

const SYNC_LEVELS: readonly SyncLevel[] = ['word', 'line', 'none'];
const asSync = (value: unknown): SyncLevel =>
  SYNC_LEVELS.includes(value as SyncLevel) ? (value as SyncLevel) : 'none';

/**
 * Música con letra: búsqueda y carga a través de la Edge Function `song-sync` (que habla con
 * LRCLIB, LRCMux y YouTube y guarda cada canción una sola vez en `songs`), y los ajustes de cada
 * usuario en `user_songs` (RLS: solo los suyos).
 */
@Injectable({ providedIn: 'root' })
export class MusicRepository {
  private readonly supabase = inject(SUPABASE);
  private readonly session = inject(SessionService);

  async search(query: string): Promise<SongSearchResult[]> {
    const data = await this.invoke<{ results?: unknown }>({ action: 'search', query });
    return Array.isArray(data.results) ? data.results.flatMap(toSearchResult) : [];
  }

  async load(lrclibId: number): Promise<Song> {
    const data = await this.invoke<{ song?: unknown }>({ action: 'load', lrclibId });
    const song = toSong(data.song);
    if (!song) throw new AppError('music-unavailable');
    return song;
  }

  /** Vuelve a buscar videos de una canción (p. ej. si ninguno se deja insertar). */
  async refreshVideos(songId: string): Promise<VideoCandidate[]> {
    const data = await this.invoke<{ candidates?: unknown }>({ action: 'videos', songId });
    return Array.isArray(data.candidates) ? data.candidates.flatMap(toCandidate) : [];
  }

  /** Ajustes del usuario para la canción; registra además una escucha más. */
  async open(songId: string): Promise<SongPreferences> {
    const ownerId = await this.session.ensure();
    const existing = unwrap(
      await this.supabase
        .from('user_songs')
        .select('offset_ms, video_id, plays')
        .eq('song_id', songId)
        .maybeSingle(),
    );
    const now = new Date().toISOString();
    if (existing) {
      unwrap(
        await this.supabase
          .from('user_songs')
          .update({ plays: existing.plays + 1, last_played_at: now })
          .eq('song_id', songId)
          .eq('owner_id', ownerId),
      );
      return { offsetMs: existing.offset_ms, videoId: existing.video_id };
    }
    unwrap(
      await this.supabase.from('user_songs').upsert(
        { song_id: songId, owner_id: ownerId, last_played_at: now },
        {
          onConflict: 'owner_id,song_id',
        },
      ),
    );
    return { offsetMs: 0, videoId: null };
  }

  async savePreferences(songId: string, preferences: Partial<SongPreferences>): Promise<void> {
    const ownerId = await this.session.ensure();
    const patch: { offset_ms?: number; video_id?: string | null } = {};
    if (preferences.offsetMs !== undefined) {
      patch.offset_ms = Math.max(
        -OFFSET_LIMIT_MS,
        Math.min(OFFSET_LIMIT_MS, Math.round(preferences.offsetMs)),
      );
    }
    if (preferences.videoId !== undefined) patch.video_id = preferences.videoId;
    unwrap(
      await this.supabase
        .from('user_songs')
        .update(patch)
        .eq('song_id', songId)
        .eq('owner_id', ownerId),
    );
  }

  async recent(limit = 12): Promise<RecentSong[]> {
    await this.session.ensure();
    const rows = unwrap(
      await this.supabase
        .from('user_songs')
        .select('song_id, last_played_at, songs(lrclib_id, title, artist, cover_url, sync_level)')
        .order('last_played_at', { ascending: false })
        .limit(limit),
    );
    return (rows ?? []).flatMap((row) => {
      const song = row.songs;
      if (!song) return [];
      return [
        {
          songId: row.song_id,
          lrclibId: song.lrclib_id,
          title: song.title,
          artist: song.artist,
          coverUrl: song.cover_url,
          syncLevel: asSync(song.sync_level),
          lastPlayedAt: row.last_played_at,
        },
      ];
    });
  }

  async forget(songId: string): Promise<void> {
    await this.session.ensure();
    unwrap(await this.supabase.from('user_songs').delete().eq('song_id', songId));
  }

  /** Mejores resultados del juego en una canción, por nivel. */
  async clozeRecords(songId: string): Promise<ClozeRecord[]> {
    await this.session.ensure();
    const rows = unwrap(
      await this.supabase
        .from('song_cloze_scores')
        .select('level, best_points, max_points, best_stars, attempts')
        .eq('song_id', songId),
    );
    return (rows ?? []).map(toClozeRecord);
  }

  /** Guarda una partida: conserva el mejor resultado y suma un intento. */
  async saveCloze(
    songId: string,
    level: ClozeLevel,
    summary: ClozeSummary,
  ): Promise<{ record: ClozeRecord; improved: boolean }> {
    const ownerId = await this.session.ensure();
    const previous = unwrap(
      await this.supabase
        .from('song_cloze_scores')
        .select('level, best_points, max_points, best_stars, attempts')
        .eq('song_id', songId)
        .eq('level', level)
        .maybeSingle(),
    );
    const improved = !previous || summary.points > previous.best_points;
    const row = {
      owner_id: ownerId,
      song_id: songId,
      level,
      best_points: improved ? summary.points : previous.best_points,
      max_points: improved ? summary.maxPoints : previous.max_points,
      best_stars: Math.max(summary.stars, previous?.best_stars ?? 0),
      attempts: (previous?.attempts ?? 0) + 1,
      last_played_at: new Date().toISOString(),
    };
    const saved = unwrap(
      await this.supabase
        .from('song_cloze_scores')
        .upsert(row, { onConflict: 'owner_id,song_id,level' })
        .select('level, best_points, max_points, best_stars, attempts')
        .single(),
    );
    if (!saved) throw new AppError('unknown');
    return { record: toClozeRecord(saved), improved };
  }

  /**
   * Qué videos permiten insertarse fuera de YouTube. oEmbed responde 401 cuando el dueño lo
   * desactivó; si no hay respuesta (red, bloqueador) se da por bueno para no descartar de más.
   */
  async embeddable(ids: readonly string[]): Promise<ReadonlyMap<string, boolean>> {
    const checks = ids.map(async (id): Promise<[string, boolean]> => {
      try {
        const url = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
        const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${url}`, {
          signal: AbortSignal.timeout(3500),
        });
        return [id, ![401, 403, 404].includes(response.status)];
      } catch {
        return [id, true];
      }
    });
    return new Map(await Promise.all(checks));
  }

  private async invoke<T>(body: Record<string, unknown>): Promise<T> {
    await this.session.ensure();
    const { data, error } = await this.supabase.functions.invoke<T>('song-sync', { body });
    if (error) throw new AppError(await errorKind(error), undefined, error);
    if (!data) throw new AppError('music-unavailable');
    return data;
  }
}

async function errorKind(error: unknown): Promise<AppErrorKind> {
  if (error instanceof FunctionsFetchError) return 'network';
  if (!(error instanceof FunctionsHttpError)) return 'music-unavailable';
  const response = error.context as Response;
  const body = (await response
    .clone()
    .json()
    .catch(() => null)) as { error?: unknown } | null;
  if (typeof body?.error === 'string') return ERROR_KINDS[body.error] ?? 'music-unavailable';
  if (response.status === 401) return 'session';
  // 404 de la plataforma: la función todavía no está desplegada.
  return response.status === 404 ? 'music-config' : 'music-unavailable';
}

function toSearchResult(value: unknown): SongSearchResult[] {
  const r = (value ?? {}) as Record<string, unknown>;
  if (typeof r['lrclibId'] !== 'number' || typeof r['title'] !== 'string') return [];
  return [
    {
      lrclibId: r['lrclibId'],
      title: r['title'],
      artist: typeof r['artist'] === 'string' ? r['artist'] : '',
      album: typeof r['album'] === 'string' ? r['album'] : null,
      durationMs: typeof r['durationMs'] === 'number' ? r['durationMs'] : null,
      sync: asSync(r['sync']),
    },
  ];
}

function toCandidate(value: unknown): VideoCandidate[] {
  const c = (value ?? {}) as Record<string, unknown>;
  if (typeof c['id'] !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(c['id'])) return [];
  return [
    {
      id: c['id'],
      title: typeof c['title'] === 'string' ? c['title'] : '',
      channel: typeof c['channel'] === 'string' ? c['channel'] : '',
      durationMs: typeof c['durationMs'] === 'number' ? c['durationMs'] : null,
    },
  ];
}

export function toSong(value: unknown): Song | null {
  const s = (value ?? {}) as Record<string, unknown>;
  if (typeof s['id'] !== 'string' || typeof s['title'] !== 'string' || !Array.isArray(s['lines'])) {
    return null;
  }
  return {
    id: s['id'],
    lrclibId: typeof s['lrclibId'] === 'number' ? s['lrclibId'] : null,
    title: s['title'],
    artist: typeof s['artist'] === 'string' ? s['artist'] : '',
    album: typeof s['album'] === 'string' ? s['album'] : null,
    durationMs: typeof s['durationMs'] === 'number' ? s['durationMs'] : null,
    language: typeof s['language'] === 'string' ? s['language'] : null,
    syncLevel: asSync(s['syncLevel']),
    lyricsSource: typeof s['lyricsSource'] === 'string' ? s['lyricsSource'] : 'lrclib',
    lines: s['lines'] as Song['lines'],
    coverUrl: typeof s['coverUrl'] === 'string' ? s['coverUrl'] : null,
    videoId: typeof s['videoId'] === 'string' ? s['videoId'] : null,
    videoCandidates: Array.isArray(s['videoCandidates'])
      ? s['videoCandidates'].flatMap(toCandidate)
      : [],
  };
}

function toClozeRecord(row: {
  level: number;
  best_points: number;
  max_points: number;
  best_stars: number;
  attempts: number;
}): ClozeRecord {
  return {
    level: Math.min(4, Math.max(1, row.level)) as ClozeLevel,
    bestPoints: row.best_points,
    maxPoints: row.max_points,
    bestStars: row.best_stars,
    attempts: row.attempts,
  };
}
