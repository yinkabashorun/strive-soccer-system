-- =====================================================================
-- 119: FIX THE KID SOCIAL GUARD (Dec 28 2026)
-- =====================================================================
-- 116's elite_kid_social_guard named every table's columns in one CASE
-- (new.a, new.requester, new.profile_id ...). PL/pgSQL checks each field
-- of NEW in that CASE, so on a table with no column "a" it raised
-- 'record "new" has no field "a"', and on elite_tracker_friends it raised
-- for "requester". From Dec 27 2026 every friend request and every accepted
-- request was refused (found from Coach Yinka's screen recording: Add
-- turned to Requested, then back to Add).
--
-- The fix reads the row as json, so a missing column is just null. Same
-- rule as before: a kid account (116) is never a friend, never in a crew,
-- never gives props or comments. APPLIED TO PROD Dec 28 2026 and tested
-- (a request inserted and rolled back).
-- =====================================================================

create or replace function public.elite_kid_social_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(new); ids uuid[]; i uuid;
begin
  ids := case tg_table_name
    when 'elite_tracker_friends' then array[(r->>'a')::uuid, (r->>'b')::uuid]
    when 'elite_tracker_friend_requests' then array[(r->>'requester')::uuid, (r->>'recipient')::uuid]
    else array[(r->>'profile_id')::uuid] end;
  foreach i in array ids loop
    if i is not null and public.elite_is_kid(i) then raise exception 'kid accounts train on their own' using errcode = 'P0001'; end if;
  end loop;
  return new;
end; $$;
