-- Preferencias, plan del día, Bandeja e historias en la base de datos (nada en el navegador).
-- Solo agrega: dos tablas nuevas y dos columnas nuevas en vocabulary_items.

-- ---------------------------------------------------------------------------------------------
-- Ajustes por usuario (una fila por usuario, se crea al guardar el primer ajuste).
--   theme            tema elegido (null = el del sistema)
--   daily_goal       meta de respuestas por día
--   new_words_order  orden de las palabras nuevas en Repasar
--   daily_new        palabras nuevas por día en el repaso inteligente
--   last_set_id      último conjunto abierto («Continuar donde quedaste»)
--   focus_set_id     conjunto de la semana (sus nuevas van primero) hasta focus_until
--   plan_*           plan de hoy: palabras elegidas para plan_date
--   game_records     récord por juego: {"hangman": 120, ...}
-- ---------------------------------------------------------------------------------------------

create table public.user_settings (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  theme text check (theme in ('light', 'dark')),
  daily_goal smallint check (daily_goal between 1 and 500),
  new_words_order text not null default 'mixed'
    check (new_words_order in ('mixed', 'oldest', 'newest', 'random')),
  daily_new smallint not null default 15 check (daily_new between 1 and 100),
  last_set_id uuid,
  focus_set_id uuid,
  focus_until timestamptz,
  plan_date date,
  plan_item_ids uuid[] not null default '{}' check (cardinality(plan_item_ids) <= 30),
  plan_label text check (plan_label is null or char_length(plan_label) <= 100),
  game_records jsonb not null default '{}'::jsonb check (jsonb_typeof(game_records) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (last_set_id, owner_id) references public.study_sets (id, owner_id)
    on delete set null (last_set_id),
  foreign key (focus_set_id, owner_id) references public.study_sets (id, owner_id)
    on delete set null (focus_set_id)
);

comment on table public.user_settings is 'Preferencias del usuario: tema, metas, plan de hoy, enfoque y récords.';

create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

alter table public.user_settings enable row level security;

revoke all on table public.user_settings from anon, authenticated;
grant select, insert, update on table public.user_settings to authenticated;

create policy "user_settings: owner can select" on public.user_settings
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "user_settings: owner can insert" on public.user_settings
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "user_settings: owner can update" on public.user_settings
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

-- ---------------------------------------------------------------------------------------------
-- Bandeja: decisión sobre una palabra nueva (now = aprender ya, later = más tarde, null = sin revisar).
-- ---------------------------------------------------------------------------------------------

alter table public.vocabulary_items
  add column inbox_decision text check (inbox_decision in ('now', 'later')),
  add column inbox_decided_at timestamptz;

create index vocabulary_items_owner_inbox_idx on public.vocabulary_items (owner_id)
  where inbox_decision is not null;

-- ---------------------------------------------------------------------------------------------
-- Historias con tus palabras (escritas por la IA). Releerlas no vuelve a llamar a la IA.
-- ---------------------------------------------------------------------------------------------

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  genre text not null check (
    genre in ('mystery', 'scifi', 'comedy', 'romance', 'horror', 'adventure', 'fantasy', 'telenovela')
  ),
  level text not null check (level in ('easy', 'medium', 'hard')),
  hero text check (hero is null or char_length(hero) <= 40),
  twist boolean not null default false,
  words jsonb not null check (jsonb_typeof(words) = 'array' and octet_length(words::text) <= 8000),
  story jsonb not null check (jsonb_typeof(story) = 'object' and octet_length(story::text) <= 40000),
  best_stars smallint check (best_stars between 1 and 3),
  created_at timestamptz not null default now()
);

comment on table public.stories is 'Historias generadas con las palabras del usuario.';

create index stories_owner_created_idx on public.stories (owner_id, created_at desc);

alter table public.stories enable row level security;

revoke all on table public.stories from anon, authenticated;
grant select, insert, update, delete on table public.stories to authenticated;

create policy "stories: owner can select" on public.stories
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "stories: owner can insert" on public.stories
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "stories: owner can update" on public.stories
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "stories: owner can delete" on public.stories
  for delete to authenticated using ((select auth.uid()) = owner_id);
