-- 109: SUNDAY LIVE, WATCHED IN THE APP (Coach Yinka, Dec 22 2026: "YES live
-- in app"). Coach Yinka and the guest talk on Zoom or StreamYard, which sends
-- the call out over RTMP to Mux; the iPhone app plays it. Everything here is
-- written by the server only (the Mux webhook, the members' routes) with the
-- service client after its own checks; members never read these tables.
--
--   elite_live_calls      + went_live_at        the stream first went live
--                         + ended_at            the stream went idle (cleared
--                                               if it comes back)
--                         + replay_playback_id  the recording's signed
--                                               playback id, from Mux
--   elite_live_presence   who is watching: one row a member a call, its
--                         time moved on by a heartbeat every 30 seconds
--   elite_live_reactions  the fire button: a count a call per 10 seconds
--   elite_live_react()    adds taps to a bucket in one statement
--
-- The stream itself (its id, playback id and stream key) is one row of the
-- coach-only settings table from 069 (key "live_stream"). No new table for it.
--
-- Additive only: three columns, two tables, one function, nothing dropped,
-- no existing row touched. UNTIL THIS IS APPLIED the app shows the call as
-- today (the Zoom card): the server reads the new columns fail-soft.

alter table public.elite_live_calls
  add column if not exists went_live_at timestamptz,
  add column if not exists ended_at timestamptz,
  add column if not exists replay_playback_id text
    check (replay_playback_id is null or replay_playback_id ~ '^[A-Za-z0-9]{1,100}$');

create table if not exists public.elite_live_presence (
  call_id uuid not null references public.elite_live_calls(id) on delete cascade,
  player_id uuid not null references public.elite_players(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (call_id, player_id)
);

create index if not exists elite_live_presence_seen_idx
  on public.elite_live_presence (call_id, seen_at);

create table if not exists public.elite_live_reactions (
  call_id uuid not null references public.elite_live_calls(id) on delete cascade,
  -- seconds since 1970 divided by 10
  bucket bigint not null,
  count integer not null default 0 check (count >= 0),
  primary key (call_id, bucket)
);

create or replace function public.elite_live_react(p_call uuid, p_bucket bigint, p_n integer)
returns void
language sql
as $$
  insert into public.elite_live_reactions (call_id, bucket, count)
  values (p_call, p_bucket, greatest(0, least(p_n, 20)))
  on conflict (call_id, bucket)
  do update set count = public.elite_live_reactions.count + excluded.count;
$$;

-- only the server calls it (the service role); nobody signed in or out can
revoke execute on function public.elite_live_react(uuid, bigint, integer) from public, anon, authenticated;
grant execute on function public.elite_live_react(uuid, bigint, integer) to service_role;

alter table public.elite_live_presence enable row level security;
alter table public.elite_live_reactions enable row level security;

create policy elite_live_presence_coach_all on public.elite_live_presence
  for all using (public.elite_is_coach()) with check (public.elite_is_coach());
create policy elite_live_reactions_coach_all on public.elite_live_reactions
  for all using (public.elite_is_coach()) with check (public.elite_is_coach());
