-- =====================================================================
-- 098: A CLUB HOLDS 30 (Dec 1 2026)
-- =====================================================================
-- Coach Yinka: "let a club have 30". The join guard from 071 is replaced
-- in place with the same function and one number changed (20 to 30); the
-- lock, the ban check and the 3-clubs-a-player rule are unchanged. It must
-- match CLUB_CAP in lib/elite/tracker.ts (tests/tracker-clubs.test.ts).
-- No table, row or trigger changes.

create or replace function public.elite_tracker_club_join_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('club:' || new.club_id::text));
  perform pg_advisory_xact_lock(hashtext('player-clubs:' || new.profile_id::text));
  if exists (select 1 from public.elite_tracker_club_bans
             where club_id = new.club_id and profile_id = new.profile_id) then
    raise exception 'club_removed';
  end if;
  if (select count(*) from public.elite_tracker_club_members where profile_id = new.profile_id) >= 3 then
    raise exception 'club_too_many';
  end if;
  if (select count(*) from public.elite_tracker_club_members where club_id = new.club_id) >= 30 then
    raise exception 'club_full';
  end if;
  return new;
end $$;
