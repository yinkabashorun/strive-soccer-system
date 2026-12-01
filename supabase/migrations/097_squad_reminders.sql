-- =====================================================================
-- 097: THE 5-DAY REMINDERS (Dec 1 2026)
-- =====================================================================
-- Coach Yinka: "5 friends in 5 days. and make it firm deadline", then
-- "yes add those notifications". While a player's 5 days are running and
-- they are short of five friends, they hear at most TWO pushes per round:
--
--   day   once 24 hours or less are left
--   last  once 3 hours or less are left
--
-- Each is claimed here first (one row per player, round and stage), so the
-- hourly job can never send the same one twice. A round is named by the
-- instant it opened (the first friend's count, elite_squad_counts.counted_at),
-- which is how lib/elite/squad-pass.ts names rounds.
--
-- Only the server writes. Coaches can read. Additive; nothing existing changes.

create table if not exists public.elite_squad_reminders (
  profile_id  uuid not null references public.elite_profiles(id) on delete cascade,
  round_start timestamptz not null,
  stage       text not null check (stage in ('day', 'last')),
  sent_at     timestamptz not null default now(),
  primary key (profile_id, round_start, stage)
);

alter table public.elite_squad_reminders enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'elite_squad_reminders' and policyname = 'squad reminders: coach read'
  ) then
    create policy "squad reminders: coach read" on public.elite_squad_reminders
      for select using (public.elite_is_coach());
  end if;
end
$$;
