-- Juego «Completa la letra»: mejor resultado de cada usuario por canción y nivel.
-- Solo agrega una tabla nueva; no toca datos existentes.

create table public.song_cloze_scores (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  song_id uuid not null references public.songs (id) on delete cascade,
  level smallint not null check (level between 1 and 4),
  best_points integer not null default 0 check (best_points >= 0),
  max_points integer not null default 0 check (max_points >= 0),
  best_stars smallint not null default 0 check (best_stars between 0 and 3),
  attempts integer not null default 1 check (attempts >= 0),
  last_played_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (owner_id, song_id, level),
  check (best_points <= max_points)
);

comment on table public.song_cloze_scores is
  'Mejor puntaje del juego Completa la letra por usuario, canción y nivel (1 a 4).';

create index song_cloze_scores_song_idx on public.song_cloze_scores (song_id);

alter table public.song_cloze_scores enable row level security;

revoke all on table public.song_cloze_scores from anon, authenticated;
grant select, insert, update, delete on table public.song_cloze_scores to authenticated;

create policy "song_cloze_scores: owner can select" on public.song_cloze_scores
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "song_cloze_scores: owner can insert" on public.song_cloze_scores
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "song_cloze_scores: owner can update" on public.song_cloze_scores
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "song_cloze_scores: owner can delete" on public.song_cloze_scores
  for delete to authenticated using ((select auth.uid()) = owner_id);
