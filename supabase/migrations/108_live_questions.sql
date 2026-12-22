-- 108: questions for the Sunday live call (Coach Yinka, Dec 22 2026: "I
-- think they submit questions in the app and i ask the guest the questions
-- on the call"). Members whose offer includes the call (lib/elite/tiers.ts
-- "liveCall") ask from the moment a call is added until it ends; the most
-- wanted go first; Coach Yinka asks the guest the chosen ones live.
--
--   elite_live_questions         one row per question: the call, the
--                                member who asked, the words (1 to 200
--                                characters), hidden by a coach, asked on
--                                the call. Up to 3 a member a call (the
--                                trigger below).
--   elite_live_question_votes    "I want to know too": one a member a
--                                question.
--   elite_live_question_reports  a member reported a question: hidden for
--                                them at once, flagged on the coach page.
--
-- WHO READS IT: the coaches, here (the coach page /coach/calls). Members
-- never read these tables: the server reads them with the service client
-- after it has checked the member's offer includes the call, and hands each
-- member only what that member may see (lib/elite/live-questions-server.ts:
-- never a question from someone blocked either way, never one the member
-- reported, a hidden one only to its writer). No member policy, on purpose.
--
-- Additive only: three new tables, one trigger, nothing dropped, no
-- existing row touched. UNTIL THIS IS APPLIED the card shows no question
-- row and asking says questions aren't ready yet (the server fails soft).

create table if not exists public.elite_live_questions (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.elite_live_calls(id) on delete cascade,
  player_id uuid not null references public.elite_players(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 200),
  hidden boolean not null default false,
  asked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists elite_live_questions_call_idx
  on public.elite_live_questions (call_id, created_at);

create index if not exists elite_live_questions_player_idx
  on public.elite_live_questions (player_id, call_id);

-- Up to 3 questions a member a call, held by the database whatever the
-- caller. The lock makes two requests at the same moment count one after
-- the other.
create or replace function public.elite_live_questions_cap()
returns trigger
language plpgsql
as $$
begin
  perform pg_advisory_xact_lock(hashtext('live_q:' || new.call_id::text || ':' || new.player_id::text));
  if (select count(*) from public.elite_live_questions
      where call_id = new.call_id and player_id = new.player_id) >= 3 then
    raise exception 'live_question_cap' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger elite_live_questions_cap
  before insert on public.elite_live_questions
  for each row execute function public.elite_live_questions_cap();

create table if not exists public.elite_live_question_votes (
  question_id uuid not null references public.elite_live_questions(id) on delete cascade,
  player_id uuid not null references public.elite_players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (question_id, player_id)
);

create table if not exists public.elite_live_question_reports (
  question_id uuid not null references public.elite_live_questions(id) on delete cascade,
  player_id uuid not null references public.elite_players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (question_id, player_id)
);

create index if not exists elite_live_question_reports_player_idx
  on public.elite_live_question_reports (player_id);

alter table public.elite_live_questions enable row level security;
alter table public.elite_live_question_votes enable row level security;
alter table public.elite_live_question_reports enable row level security;

create policy elite_live_questions_coach_all on public.elite_live_questions
  for all using (public.elite_is_coach()) with check (public.elite_is_coach());
create policy elite_live_question_votes_coach_all on public.elite_live_question_votes
  for all using (public.elite_is_coach()) with check (public.elite_is_coach());
create policy elite_live_question_reports_coach_all on public.elite_live_question_reports
  for all using (public.elite_is_coach()) with check (public.elite_is_coach());
