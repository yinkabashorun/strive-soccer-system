-- 107: the Sunday live call (Coach Yinka, Dec 22 2026: "Sunday 7pm, $49 for
-- new members"; first call Sun Jan 10 2027). Every Sunday at 7 PM New York
-- a live Zoom, Coach Yinka hosting with a guest, for paying members (Strive
-- Pro, and the Strive Elite families with lifetime access).
--
--   elite_live_calls   one row per call: when, the Zoom link, the guest and
--                      the line under their name ("Syracuse"), an optional
--                      guest photo on our own site, and the replay link,
--                      added after the call.
--
-- WHO READS IT: the coaches, here (the coach page /coach/calls). Members
-- never read the table: the server reads it with the service client after
-- it has checked the member's offer includes the call (lib/elite/tiers.ts
-- "liveCall", lib/elite/live-call-data.ts), and it hands the Zoom link out
-- only inside the join window. A free player is sent the guest's name and
-- never the link. No member read policy, on purpose.
--
-- Additive only: one new table, nothing dropped, no existing row touched.

create table if not exists public.elite_live_calls (
  id uuid primary key default gen_random_uuid(),
  scheduled_at timestamptz not null,
  zoom_url text not null default ''
    check (zoom_url = '' or zoom_url ~ '^https://[^\s]+$'),
  guest_name text not null default ''
    check (char_length(guest_name) <= 80),
  guest_line text not null default ''
    check (char_length(guest_line) <= 80),
  -- only a picture on our own site (public/), never another host
  guest_photo_url text
    check (guest_photo_url is null or guest_photo_url ~ '^/[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*\.(jpg|jpeg|png|webp)$'),
  replay_url text
    check (replay_url is null or replay_url ~ '^https://[^\s]+$'),
  created_by uuid references public.elite_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- one call at a time
create unique index if not exists elite_live_calls_when on public.elite_live_calls(scheduled_at);

alter table public.elite_live_calls enable row level security;

create policy elite_live_calls_coach_all on public.elite_live_calls
  for all using (public.elite_is_coach()) with check (public.elite_is_coach());
