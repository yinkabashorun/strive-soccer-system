-- =====================================================================
-- 118: THE CLUB PASS AND THE CLUB PRICE (Dec 27 2026)
-- =====================================================================
-- Coach Yinka: "Okay make 2 options, for the club to pay and for your
-- pick", then "Okay we'll build it". Two options for an organization (103):
--
--   CLUB PRICE (free for the club): players on its teams see Strive Pro at
--     the club price, and the club earns on each paying family. No new
--     column: it rides on the organization's partner code (099, 103).
--   CLUB PASS (the club pays): Core, Plus, Pro or Max by the month, by card.
--     Every player on its teams gets Strive Pro (never the Sunday call).
--
-- What this adds, all additive, nothing dropped:
--   elite_orgs.plan, plan_status, plan_renews_at, stripe_customer_id,
--     stripe_subscription_id, plan_started_at: the Club Pass, written only
--     by the Stripe webhook (the service role).
--   elite_players.club_covered_org: the organization whose Club Pass
--     switched this member on. Set and cleared only by the server's hourly
--     sync, so a member the club covers is told apart from one who pays.
-- Row security is already on for both tables (103, 005); no policy changes.
-- A file until Coach Yinka says apply.

alter table public.elite_orgs add column if not exists plan text;
alter table public.elite_orgs add column if not exists plan_status text;
alter table public.elite_orgs add column if not exists plan_renews_at timestamptz;
alter table public.elite_orgs add column if not exists plan_started_at timestamptz;
alter table public.elite_orgs add column if not exists stripe_customer_id text;
alter table public.elite_orgs add column if not exists stripe_subscription_id text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'elite_orgs_plan_check') then
    alter table public.elite_orgs add constraint elite_orgs_plan_check
      check (plan is null or plan in ('core', 'plus', 'pro', 'max'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'elite_orgs_plan_status_check') then
    alter table public.elite_orgs add constraint elite_orgs_plan_status_check
      check (plan_status is null or plan_status in ('active', 'trialing', 'past_due', 'canceled', 'unpaid', 'incomplete', 'incomplete_expired', 'paused'));
  end if;
end $$;

create unique index if not exists elite_orgs_stripe_subscription_idx
  on public.elite_orgs (stripe_subscription_id) where stripe_subscription_id is not null;

alter table public.elite_players add column if not exists club_covered_org uuid
  references public.elite_orgs(id) on delete set null;

create index if not exists elite_players_club_covered_idx
  on public.elite_players (club_covered_org) where club_covered_org is not null;

-- A player may never mark themselves covered (the 008 privilege guard
-- covers tier and status; this column is the server's alone).
create or replace function public.elite_players_club_covered_guard() returns trigger
language plpgsql as $$
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and new.club_covered_org is distinct from old.club_covered_org then
    raise exception 'club_covered_org is set by the server only';
  end if;
  return new;
end $$;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'elite_players_club_covered_guard') then
    create trigger elite_players_club_covered_guard before update on public.elite_players
      for each row execute function public.elite_players_club_covered_guard();
  end if;
end $$;
