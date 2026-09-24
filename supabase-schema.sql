-- FlickMatch Database Schema
-- Run this in your Supabase SQL editor

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Sessions
create table if not exists sessions (
  id uuid primary key default uuid_generate_v4(),
  code varchar(8) unique not null,
  status text not null default 'waiting'
    check (status in (
      'waiting',
      'preferences_a_submitted',
      'preferences_b_submitted',
      'preferences_both_submitted',
      'generating_titles',
      'swiping',
      'matched',
      'no_match_round2',
      'completed'
    )),
  round int not null default 1,
  created_at timestamptz not null default now()
);

-- Partner preferences
create table if not exists partner_preferences (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid not null references sessions(id) on delete cascade,
  partner char(1) not null check (partner in ('A', 'B')),
  moods text[] not null default '{}',
  mood_description text,
  languages text[] not null default '{}',
  content_type text not null check (content_type in ('movies_only', 'include_series')),
  min_rating numeric not null default 7,
  era text[] not null default '{}',
  submitted_at timestamptz not null default now(),
  unique(session_id, partner)
);

-- Title pool
create table if not exists session_titles (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid not null references sessions(id) on delete cascade,
  round int not null default 1,
  tmdb_id bigint not null,
  media_type text not null check (media_type in ('movie', 'tv')),
  title text not null,
  year int,
  imdb_id text,
  imdb_rating numeric,
  tmdb_rating numeric,
  runtime int,
  synopsis text,
  poster_url text,
  genres text[] default '{}',
  order_a int default 0,
  order_b int default 0,
  unique(session_id, round, tmdb_id)
);

-- Swipes
create table if not exists swipes (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid not null references sessions(id) on delete cascade,
  partner char(1) not null check (partner in ('A', 'B')),
  tmdb_id bigint not null,
  liked boolean not null,
  swiped_at timestamptz not null default now(),
  unique(session_id, partner, tmdb_id)
);

-- Matches
create table if not exists matches (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid not null references sessions(id) on delete cascade,
  tmdb_id bigint not null,
  title text not null,
  ott_data jsonb default '[]',
  found_at timestamptz not null default now(),
  rating_a int check (rating_a between 1 and 5),
  rating_b int check (rating_b between 1 and 5)
);

-- Indexes
create index if not exists idx_sessions_code on sessions(code);
create index if not exists idx_partner_prefs_session on partner_preferences(session_id);
create index if not exists idx_session_titles_session_round on session_titles(session_id, round);
create index if not exists idx_swipes_session_partner on swipes(session_id, partner);
create index if not exists idx_swipes_lookup on swipes(session_id, tmdb_id, liked);
create index if not exists idx_matches_session on matches(session_id);

-- Enable Realtime
alter table sessions replica identity full;
alter table partner_preferences replica identity full;
alter table swipes replica identity full;
alter table matches replica identity full;

-- RLS Policies (open for simplicity — use auth for production)
alter table sessions enable row level security;
alter table partner_preferences enable row level security;
alter table session_titles enable row level security;
alter table swipes enable row level security;
alter table matches enable row level security;

-- Allow all operations (public sessions — everyone with the code can participate)
create policy "Public read sessions" on sessions for select using (true);
create policy "Public insert sessions" on sessions for insert with check (true);
create policy "Public update sessions" on sessions for update using (true);

create policy "Public read prefs" on partner_preferences for select using (true);
create policy "Public insert prefs" on partner_preferences for insert with check (true);
create policy "Public update prefs" on partner_preferences for update using (true);

create policy "Public read titles" on session_titles for select using (true);
create policy "Public insert titles" on session_titles for insert with check (true);

create policy "Public read swipes" on swipes for select using (true);
create policy "Public insert swipes" on swipes for insert with check (true);
create policy "Public update swipes" on swipes for update using (true);

create policy "Public read matches" on matches for select using (true);
create policy "Public insert matches" on matches for insert with check (true);
create policy "Public update matches" on matches for update using (true);

-- Add tables to realtime publication
begin;
  -- Drop from publication if already there to avoid error
  alter publication supabase_realtime add table sessions;
  alter publication supabase_realtime add table swipes;
  alter publication supabase_realtime add table matches;
commit;
