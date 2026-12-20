// Edge Function `song-sync`: busca canciones y prepara su letra sincronizada con un video de
// YouTube. Cada canción se procesa una sola vez y queda en la tabla `songs` (caché compartida).
//   · search  → resultados de LRCLIB (gratis, sin cuota de YouTube).
//   · load    → letra con tiempos (por palabra si alguna fuente los tiene) + videos candidatos.
//   · videos  → vuelve a buscar videos de una canción ya guardada.
// Secreto opcional YOUTUBE_API_KEY (YouTube Data API); sin él se lee la página de resultados.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { parse as parseYaml } from 'jsr:@std/yaml@1';
import { type SongStore, type StoredSong, createHandler } from './handler.ts';
import { createRateLimiter, readConfig } from './logic.ts';

const config = readConfig((name) => Deno.env.get(name));
const youtubeKey = (Deno.env.get('YOUTUBE_API_KEY') ?? '').trim();
const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const publishableKey = projectKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
const secretKey = projectKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');

// Solo booleanos: nunca se registran valores de claves.
console.log(
  JSON.stringify({
    event: 'boot',
    youtubeKeyPresent: youtubeKey.length > 0,
    supabaseSecretKeyPresent: secretKey.length > 0,
    supabasePublishableKeyPresent: publishableKey.length > 0,
  }),
);

const admin = secretKey
  ? createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

const COLUMNS =
  'id, lrclib_id, title, artist, album, duration_ms, language, sync_level, lyrics_source, lines, cover_url, video_id, video_candidates';

// deno-lint-ignore no-explicit-any
function fromRow(row: any): StoredSong {
  return {
    id: row.id,
    lrclibId: row.lrclib_id,
    title: row.title,
    artist: row.artist,
    album: row.album,
    durationMs: row.duration_ms,
    language: row.language,
    syncLevel: row.sync_level,
    lyricsSource: row.lyrics_source,
    lines: row.lines ?? [],
    coverUrl: row.cover_url,
    videoId: row.video_id,
    videoCandidates: row.video_candidates ?? [],
  };
}

const store: SongStore | null = admin
  ? {
      async findByLrclibId(id) {
        const { data, error } = await admin
          .from('songs')
          .select(COLUMNS)
          .eq('lrclib_id', id)
          .maybeSingle();
        if (error) throw error;
        return data ? fromRow(data) : null;
      },
      async findById(id) {
        const { data, error } = await admin
          .from('songs')
          .select(COLUMNS)
          .eq('id', id)
          .maybeSingle();
        if (error) throw error;
        return data ? fromRow(data) : null;
      },
      async save(song) {
        const { data, error } = await admin
          .from('songs')
          .upsert(
            {
              lrclib_id: song.lrclibId,
              title: song.title,
              artist: song.artist,
              album: song.album,
              duration_ms: song.durationMs,
              language: song.language,
              sync_level: song.syncLevel,
              lyrics_source: song.lyricsSource,
              lines: song.lines,
              cover_url: song.coverUrl,
              video_id: song.videoId,
              video_candidates: song.videoCandidates,
            },
            { onConflict: 'lrclib_id' },
          )
          .select(COLUMNS)
          .single();
        if (error) throw error;
        return fromRow(data);
      },
      async updateVideos(id, candidates) {
        const { error } = await admin
          .from('songs')
          .update({ video_candidates: candidates, video_id: candidates[0]?.id ?? null })
          .eq('id', id);
        if (error) throw error;
      },
    }
  : null;

/** Cliente que actúa como el usuario (solo para validar su sesión). */
function userClient(authorization: string) {
  return createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

Deno.serve(
  createHandler({
    config,
    youtubeKey,
    authenticate: async (authorization) => {
      if (!publishableKey) return null;
      const { data, error } = await userClient(authorization).auth.getUser(authorization.slice(7));
      const user = data?.user;
      return error || !user ? null : { id: user.id, isAnonymous: !!user.is_anonymous };
    },
    store,
    allow: createRateLimiter(config.perMinuteLimit),
    fetch: (input, init) => fetch(input, init),
    parseYaml: (text) => parseYaml(text),
    log: (entry) => console.log(JSON.stringify({ event: 'song-sync', ...entry })),
  }),
);

function projectKey(jsonName: string, legacyName: string): string {
  const keys = Deno.env.get(jsonName);
  if (keys) {
    try {
      const value = (JSON.parse(keys) as Record<string, string>)['default'];
      if (value) return value;
    } catch {
      // Formato inesperado: se usa la variable heredada.
    }
  }
  return Deno.env.get(legacyName) ?? '';
}
