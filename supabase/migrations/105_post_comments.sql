-- =====================================================================
-- 105: COMMENTS ON POSTS (Dec 10 2026)
-- =====================================================================
-- Coach Yinka: "And allow comments" (right after "Make all posts public").
--
-- elite_log_comments: a comment on a training post. Anyone who may see the
-- post may comment (the feed's rule, or an open profile), never across a
-- block. 1 to 300 characters. The commenter deletes their own; the post's
-- owner deletes any on their post; a coach removes one from the queue at
-- /coach/free (removed_at). Gone with the post or the account (cascade).
--
-- elite_comment_reports: a comment reported by a player (App Review 1.2).
-- It is hidden from the reporter at once and waits for a coach.
--
-- Written only by our server with the service client: row security on,
-- one coach-read policy each, no player policies. Additive, no DROP, no
-- existing row changes. UNTIL THIS IS APPLIED comments are hidden, every
-- count reads 0 and posting says to try again later
-- (lib/elite/comments-server.ts fails soft).

create table if not exists public.elite_log_comments (
  id          uuid primary key default gen_random_uuid(),
  log_id      uuid not null references public.elite_training_logs(id) on delete cascade,
  profile_id  uuid not null references public.elite_profiles(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 300),
  created_at  timestamptz not null default now(),
  removed_at  timestamptz,
  removed_by  uuid references public.elite_profiles(id) on delete set null
);

create index if not exists elite_log_comments_log_idx
  on public.elite_log_comments (log_id, created_at);

create index if not exists elite_log_comments_author_idx
  on public.elite_log_comments (profile_id, created_at);

alter table public.elite_log_comments enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_log_comments' and policyname = 'elite_log_comments_coach_read') then
    create policy elite_log_comments_coach_read on public.elite_log_comments
      for select using (public.elite_is_coach());
  end if;
end $$;

create table if not exists public.elite_comment_reports (
  id          uuid primary key default gen_random_uuid(),
  comment_id  uuid not null references public.elite_log_comments(id) on delete cascade,
  reporter_id uuid not null references public.elite_profiles(id) on delete cascade,
  reason      text not null,
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.elite_profiles(id) on delete set null,
  action      text check (action is null or action in ('removed', 'none')),
  unique (comment_id, reporter_id)
);

create index if not exists elite_comment_reports_open_idx
  on public.elite_comment_reports (created_at)
  where resolved_at is null;

create index if not exists elite_comment_reports_reporter_idx
  on public.elite_comment_reports (reporter_id);

alter table public.elite_comment_reports enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_comment_reports' and policyname = 'elite_comment_reports_coach_read') then
    create policy elite_comment_reports_coach_read on public.elite_comment_reports
      for select using (public.elite_is_coach());
  end if;
end $$;
