-- Música con letra sincronizada.
-- Solo agrega: dos tablas nuevas.
--
--   songs       caché compartida de canciones: letra con tiempos (por palabra, por línea o sin
--               tiempos), de dónde salió y los videos de YouTube candidatos. La escribe solo la
--               Edge Function `song-sync` (clave secreta); los usuarios autenticados solo la leen.
--   user_songs  lo de cada usuario con cada canción: desfase de la letra, video elegido a mano y
--               cuándo la escuchó (para «Escuchadas hace poco»).

-- ---------------------------------------------------------------------------------------------
-- Canciones (caché compartida)
--   lines: [{ "start": ms|null, "end": ms|null, "text": "…",
--             "words": [{ "start": ms, "end": ms, "text": "…" }] | null }]
--   sync_level: word = cada palabra tiene su tiempo; line = solo cada línea; none = sin tiempos.
--   video_candidates: [{ "id": "…", "title": "…", "channel": "…", "durationMs": n|null }]
-- ---------------------------------------------------------------------------------------------

create table public.songs (
  id uuid primary key default gen_random_uuid(),
  lrclib_id bigint unique,
  title text not null check (char_length(title) between 1 and 300),
  artist text not null check (char_length(artist) between 1 and 300),
  album text check (album is null or char_length(album) <= 300),
  duration_ms integer check (duration_ms is null or duration_ms between 1000 and 7200000),
  language text check (language is null or char_length(language) <= 10),
  sync_level text not null check (sync_level in ('word', 'line', 'none')),
  lyrics_source text not null check (char_length(lyrics_source) between 1 and 40),
  lines jsonb not null
    check (jsonb_typeof(lines) = 'array' and octet_length(lines::text) <= 400000),
  cover_url text check (cover_url is null or (char_length(cover_url) <= 500 and cover_url like 'https://%')),
  video_id text check (video_id is null or video_id ~ '^[A-Za-z0-9_-]{11}$'),
  video_candidates jsonb not null default '[]'::jsonb
    check (jsonb_typeof(video_candidates) = 'array' and octet_length(video_candidates::text) <= 8000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.songs is 'Caché compartida de canciones con letra sincronizada (la escribe la Edge Function song-sync).';

create trigger songs_set_updated_at
  before update on public.songs
  for each row execute function public.set_updated_at();

alter table public.songs enable row level security;

revoke all on table public.songs from anon, authenticated;
grant select on table public.songs to authenticated;

create policy "songs: authenticated can select" on public.songs
  for select to authenticated using (true);

-- ---------------------------------------------------------------------------------------------
-- Canciones de cada usuario
-- ---------------------------------------------------------------------------------------------

create table public.user_songs (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  song_id uuid not null references public.songs (id) on delete cascade,
  offset_ms integer not null default 0 check (offset_ms between -30000 and 30000),
  video_id text check (video_id is null or video_id ~ '^[A-Za-z0-9_-]{11}$'),
  plays integer not null default 1 check (plays >= 0),
  last_played_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (owner_id, song_id)
);

comment on table public.user_songs is 'Desfase, video elegido y última escucha de cada canción por usuario.';

create index user_songs_owner_played_idx on public.user_songs (owner_id, last_played_at desc);
create index user_songs_song_idx on public.user_songs (song_id);

alter table public.user_songs enable row level security;

revoke all on table public.user_songs from anon, authenticated;
grant select, insert, update, delete on table public.user_songs to authenticated;

create policy "user_songs: owner can select" on public.user_songs
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "user_songs: owner can insert" on public.user_songs
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "user_songs: owner can update" on public.user_songs
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "user_songs: owner can delete" on public.user_songs
  for delete to authenticated using ((select auth.uid()) = owner_id);
