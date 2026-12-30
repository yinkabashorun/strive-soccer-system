-- 123: which ad a Strive Elite trial came from (Coach Yinka, Dec 30 2026:
-- "save these metrics, build the tracking"; $1,500 test, 10 creatives).
--
--   elite_ad_visits   one row per visitor to /pro and per ad: the ad's id,
--                     name and campaign off the link, then when that visitor
--                     started the sign-up, made the account, opened the
--                     checkout, started the free days and first paid.
--
-- The id is random and sits in the visitor's own cookie. No name, email,
-- phone, age, address or device is stored here; profile_id is set only once
-- that visitor makes an account, and goes when the account does.
--
-- WHO READS IT: the coaches (/coach/ads). Only the server writes.
-- Additive only: one new table, nothing dropped, no existing row touched.

create table if not exists public.elite_ad_visits (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source text check (source is null or char_length(source) <= 60),
  campaign text check (campaign is null or char_length(campaign) <= 160),
  ad_name text check (ad_name is null or char_length(ad_name) <= 160),
  ad_id text check (ad_id is null or ad_id ~ '^[0-9]{1,30}$'),
  profile_id uuid references public.elite_profiles(id) on delete set null,
  signup_at timestamptz,
  account_at timestamptz,
  checkout_at timestamptz,
  trial_at timestamptz,
  paid_at timestamptz,
  paid_cents integer check (paid_cents is null or paid_cents > 0)
);

create index if not exists elite_ad_visits_when on public.elite_ad_visits(created_at);
-- an account belongs to one visit
create unique index if not exists elite_ad_visits_profile on public.elite_ad_visits(profile_id) where profile_id is not null;

alter table public.elite_ad_visits enable row level security;

create policy elite_ad_visits_coach_read on public.elite_ad_visits
  for select using (public.elite_is_coach());
