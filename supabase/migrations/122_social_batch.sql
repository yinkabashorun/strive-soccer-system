-- =====================================================================
-- 122: THE SOCIAL BATCH (Coach Yinka, Dec 28 2026)
-- =====================================================================
-- Seven things for the free app's Friends side. Two need no table
-- (training now reads elite_training_clocks, 089; the monthly recap reads
-- elite_training_logs), and a mention in a comment is worked out from the
-- comment's own words when it is read. The rest:
--
--   1) VIDEO POSTS: elite_training_logs.video_path, a clip of up to 15
--      seconds in the player's own folder of the private tracker-posts
--      bucket. photo_path stays the post's still, so every reader that
--      knows photos keeps working.
--   2) PINNED POSTS: elite_post_pins, up to 3 of a player's own posts
--      shown first on their profile. Held to 3, and to the player's own
--      posts, by a trigger.
--   3) SHARE A POST TO YOUR CREW: elite_crew_shared_posts, one row per
--      post shared into one crew. The crew chat (built on its own branch)
--      reads these through lib/elite/social-batch-server.ts
--      crewSharedPostsFor; nothing else does. Gone with the post, the
--      crew or the account (cascade).
--   4) TRAINED TOGETHER WITH FRIENDS: elite_trained_together.friend_tag.
--      The table (077) holds a clubmate's "add it to your week" card; a
--      row with friend_tag true is a FRIEND tagged on a timed post: the
--      post shows on their profile too ("with Marcus"), the time stays
--      the poster's alone, and answer 'declined' is the friend taking
--      themselves off.
--
-- Written only by our server with the service client: row security on,
-- one coach-read policy per new table, no player policies. Additive, no
-- DROP, no existing row changes. UNTIL THIS IS APPLIED every new read
-- falls back: no video, no pins, no shares, no friend tags (the routes say
-- the feature is not ready yet).
-- =====================================================================

-- 1) Video posts --------------------------------------------------------
alter table public.elite_training_logs add column if not exists video_path text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'elite_training_logs_video_path_shape') then
    alter table public.elite_training_logs add constraint elite_training_logs_video_path_shape check (
      video_path is null or (
        video_path ~ '^[0-9a-f-]{36}/video-[0-9a-f-]{36}\.(mp4|mov)$'
        and split_part(video_path, '/', 1) = profile_id::text
        and photo_path is not null
      )
    );
  end if;
end $$;

-- 2) Pinned posts -------------------------------------------------------
create table if not exists public.elite_post_pins (
  profile_id uuid not null references public.elite_trackers(profile_id) on delete cascade,
  log_id     uuid not null references public.elite_training_logs(id) on delete cascade,
  pinned_at  timestamptz not null default now(),
  primary key (profile_id, log_id)
);

alter table public.elite_post_pins enable row level security;

create or replace function public.elite_post_pins_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('pins:' || new.profile_id::text));
  if not exists (
    select 1 from public.elite_training_logs l
     where l.id = new.log_id and l.profile_id = new.profile_id and l.photo_path is not null and l.removed_at is null
  ) then
    raise exception 'pin_not_yours' using errcode = 'P0001';
  end if;
  if (select count(*) from public.elite_post_pins where profile_id = new.profile_id) >= 3 then
    raise exception 'pins_full' using errcode = 'P0001';
  end if;
  return new;
end $$;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'elite_post_pins_guard_trg') then
    create trigger elite_post_pins_guard_trg
      before insert on public.elite_post_pins
      for each row execute function public.elite_post_pins_guard();
  end if;
end $$;

-- 3) Posts shared into a crew --------------------------------------------
-- profile_id is the one who shared it (named so 116's kid guard reads it).
create table if not exists public.elite_crew_shared_posts (
  id         uuid primary key default gen_random_uuid(),
  club_id    uuid not null references public.elite_tracker_clubs(id) on delete cascade,
  log_id     uuid not null references public.elite_training_logs(id) on delete cascade,
  profile_id uuid not null references public.elite_trackers(profile_id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (club_id, log_id)
);

create index if not exists elite_crew_shared_posts_club_idx
  on public.elite_crew_shared_posts (club_id, created_at desc);

alter table public.elite_crew_shared_posts enable row level security;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'elite_crew_shared_posts_kid_trg') then
    create trigger elite_crew_shared_posts_kid_trg
      before insert or update on public.elite_crew_shared_posts
      for each row execute function elite_kid_social_guard();
  end if;
end $$;

-- 4) Friends tagged on a timed post ---------------------------------------
alter table public.elite_trained_together add column if not exists friend_tag boolean not null default false;

create index if not exists elite_trained_together_friend_idx
  on public.elite_trained_together (tagged) where friend_tag;

revoke all on function public.elite_post_pins_guard() from public, anon, authenticated;

-- Coach reads, the same as every free table (069).
do $$
declare
  t text;
begin
  foreach t in array array['elite_post_pins', 'elite_crew_shared_posts'] loop
    if not exists (select 1 from pg_policies where schemaname = 'public'
        and tablename = t and policyname = t || '_coach_read') then
      execute format('create policy %I on public.%I for select using (public.elite_is_coach())', t || '_coach_read', t);
    end if;
  end loop;
end $$;
