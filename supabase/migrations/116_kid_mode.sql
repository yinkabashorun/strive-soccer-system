-- KID MODE (Coach Yinka, Dec 27 2026: "we need to make training hyper
-- accessible to kids under 13"; his pick: "Kid mode, parent signs up").
--
-- A player under 13 gets a free account that a PARENT makes: the parent's
-- name, the parent's email (the login) and a password, and one required box
-- ("I am this player's parent or legal guardian ..."). The player's first
-- name and last initial are all that is kept for the player.
--
-- A kid account trains on its own and is never among other players: no
-- friends, no friend requests, no clubs, no props, no comments, never in
-- search, suggestions or a leaderboard, never featured on Instagram, and its
-- photos are seen by the account alone (lib/elite/kid-mode.ts). The server
-- refuses every social route for it; this migration makes the database
-- refuse the same rows, so no code path, present or future, can put a kid
-- among other players.
--
-- Additive. Every account that exists reads kid = false and nothing about
-- it changes. Before this is applied the code treats every account as not
-- a kid and keeps refusing anyone under 13, exactly as before.

-- 1) the flag and the parent's name, on the free account
alter table public.elite_trackers
  add column if not exists kid boolean not null default false,
  add column if not exists parent_name text;

do $$ begin
  alter table public.elite_trackers
    add constraint elite_trackers_parent_name_check
    check (parent_name is null or char_length(parent_name) between 2 and 80);
exception when duplicate_object then null; end $$;

-- a kid account always has the parent who made it
do $$ begin
  alter table public.elite_trackers
    add constraint elite_trackers_kid_parent_check
    check (not kid or parent_name is not null);
exception when duplicate_object then null; end $$;

-- 2) the parent's agreement is recorded as its own kind (elite_consents,
-- 068): the parent's typed name in guardian_name, source 'kid_parent'.
alter table public.elite_consents drop constraint if exists elite_consents_source_check;
alter table public.elite_consents
  add constraint elite_consents_source_check check (source in ('signup', 'in_app', 'kid_parent'));

-- 3) is this profile a kid account? security definer so a trigger on any
-- table can ask, whoever writes the row.
create or replace function public.elite_is_kid(p uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select t.kid from public.elite_trackers t where t.profile_id = p), false);
$$;

-- 4) a kid profile is never findable, never featured on Instagram and
-- always private. Set on every write of the profile row, so a settings
-- switch can never turn one of them on.
create or replace function public.elite_kid_profile_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.elite_is_kid(new.id) then
    new.discoverable := false;
    new.feature_instagram := false;
    new.private_account := true;
  end if;
  return new;
end;
$$;

drop trigger if exists elite_kid_profile_guard on public.elite_profiles;
create trigger elite_kid_profile_guard
  before insert or update on public.elite_profiles
  for each row execute function public.elite_kid_profile_guard();

-- the moment an account is marked a kid, its profile is put the same way
create or replace function public.elite_kid_tracker_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kid then
    update public.elite_profiles
      set discoverable = false, feature_instagram = false, private_account = true
      where id = new.profile_id;
  end if;
  return new;
end;
$$;

drop trigger if exists elite_kid_tracker_sync on public.elite_trackers;
create trigger elite_kid_tracker_sync
  after insert or update of kid on public.elite_trackers
  for each row execute function public.elite_kid_tracker_sync();

-- 5) no social row ever names a kid account, on either side
create or replace function public.elite_kid_social_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ids uuid[];
  i uuid;
begin
  ids := case tg_table_name
    when 'elite_tracker_friends' then array[new.a, new.b]
    when 'elite_tracker_friend_requests' then array[new.requester, new.recipient]
    when 'elite_tracker_club_members' then array[new.profile_id]
    when 'elite_tracker_club_requests' then array[new.profile_id]
    when 'elite_log_props' then array[new.profile_id]
    when 'elite_log_comments' then array[new.profile_id]
    when 'elite_club_coaches' then array[new.profile_id]
    else array[]::uuid[]
  end;
  foreach i in array ids loop
    if public.elite_is_kid(i) then
      raise exception 'kid accounts train on their own' using errcode = 'P0001';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists elite_kid_social_guard on public.elite_tracker_friends;
create trigger elite_kid_social_guard before insert on public.elite_tracker_friends
  for each row execute function public.elite_kid_social_guard();
drop trigger if exists elite_kid_social_guard on public.elite_tracker_friend_requests;
create trigger elite_kid_social_guard before insert on public.elite_tracker_friend_requests
  for each row execute function public.elite_kid_social_guard();
drop trigger if exists elite_kid_social_guard on public.elite_tracker_club_members;
create trigger elite_kid_social_guard before insert on public.elite_tracker_club_members
  for each row execute function public.elite_kid_social_guard();
drop trigger if exists elite_kid_social_guard on public.elite_tracker_club_requests;
create trigger elite_kid_social_guard before insert on public.elite_tracker_club_requests
  for each row execute function public.elite_kid_social_guard();
drop trigger if exists elite_kid_social_guard on public.elite_log_props;
create trigger elite_kid_social_guard before insert on public.elite_log_props
  for each row execute function public.elite_kid_social_guard();
drop trigger if exists elite_kid_social_guard on public.elite_log_comments;
create trigger elite_kid_social_guard before insert on public.elite_log_comments
  for each row execute function public.elite_kid_social_guard();
drop trigger if exists elite_kid_social_guard on public.elite_club_coaches;
create trigger elite_kid_social_guard before insert on public.elite_club_coaches
  for each row execute function public.elite_kid_social_guard();

-- 6) a kid's posts are for the account alone: every post a kid makes is
-- stored for friends only (which a kid never has), on top of the private
-- profile above, so no reader that looks at the audience can open one.
create or replace function public.elite_kid_post_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.elite_is_kid(new.profile_id) then
    new.audience := 'friends';
  end if;
  return new;
end;
$$;

drop trigger if exists elite_kid_post_guard on public.elite_training_logs;
create trigger elite_kid_post_guard
  before insert or update on public.elite_training_logs
  for each row execute function public.elite_kid_post_guard();

comment on column public.elite_trackers.kid is
  'A player under 13 whose parent made the account (116). Trains alone: no friends, clubs, props, comments, search, boards or Instagram.';
comment on column public.elite_trackers.parent_name is
  'The name the parent typed when making a kid account (116); also on the consent record.';
