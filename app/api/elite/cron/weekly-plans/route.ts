import { NextResponse } from "next/server";
import { runPlanBuilder } from "@/lib/elite/auto-plan";
import { createServiceClient } from "@/lib/elite/supabase/server";
import { unlockDueWeeks } from "@/lib/elite/unlock";
import { sendTrainingReminders } from "@/lib/elite/reminders-server";
import { runClubRaces } from "@/lib/elite/club-race-server";
import { noticeClubChamps } from "@/lib/elite/free-notices-server";
import { runCrewRaceUpdates } from "@/lib/elite/crew-chat-server";
import { endDuePasses, remindSquadRounds } from "@/lib/elite/squad-pass-server";
import { remindTrialEnds } from "@/lib/elite/pro-trial-server";
import { remindLiveCalls } from "@/lib/elite/live-call-server";
import { syncClubCoverage } from "@/lib/elite/club-pass-server";
import { notifyMondayAwards } from "@/lib/elite/team-awards-server";
import { isSundayEveNY, nyHour, nyToday } from "@/lib/elite/time";

export const runtime = "nodejs";
export const maxDuration = 300;
// Never let Next prerender this at build time: a GET route handler with no
// dynamic access gets built ONCE and served from cache forever after -
// which here would mean the cron fires every hour and gets a frozen JSON
// body back without a single line of this file running. Whether the
// handler touched request headers used to depend on CRON_SECRET being set,
// so the route was only dynamic by accident. Now it's dynamic on purpose.
export const dynamic = "force-dynamic";
// force-dynamic alone does NOT stop Next caching this route's database
// reads (see lib/elite/supabase/fresh-fetch.ts). This does, for every
// fetch the route makes, whichever client makes it.
export const fetchCache = "force-no-store";

// The plan builder's heartbeat (Vercel cron, EVERY HOUR - vercel.json).
// What each hour does is decided here in NY time, not by the schedule:
//
//   Sunday before 3pm ET  - nothing. The week isn't over; building next
//                           week now would miss today's sessions/check-in.
//   Sunday 3pm ET onward  - build every player's NEXT week (Monday hold).
//   Mon-Sat, every hour   - catch-up only: anyone whose live week has no
//                           plan gets it now. Otherwise a no-op that still
//                           logs a row, which is how the dashboard knows
//                           the cron is alive at all.
//   Mon-Sat, every hour   - the reminder at a member's usual time: one
//                           push a day at most, only at their hour, never
//                           on a break, once the week is done or if they
//                           trained today (lib/elite/reminders.ts, 078).
//   Every hour            - open the weeks that are due (early Monday,
//                           New York) and, from 4:00 PM, announce them
//                           (lib/elite/unlock.ts; nobody is texted about a
//                           new week); then heal any
//                           homework whose drill got its video later and
//                           AUDIT every live week (lib/elite/health.ts),
//                           texting the coach about anything new.
//   Every hour, LAST      - the weekly club matchup (083): decide the
//                           matchups of weeks that have ended, and on
//                           Monday match the clubs for the new week. Its
//                           own step, after everything else, inside its own
//                           catch: it can never stop or slow the plan
//                           builder, and running it twice changes nothing
//                           (lib/elite/club-matchups-server.ts).
//                           Once 114 is applied it is the weekly CLUB
//                           RACE instead: 5 clubs a race, leagues up and
//                           down (lib/elite/club-race-server.ts
//                           runClubRaces, which runs the matchup exactly
//                           as before until then).
//
// Hourly + an NY-hour check makes this DST-proof: no twice-a-year
// schedule flip, the 3pm Sunday slot is 3pm in Virginia year-round.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const authed = Boolean(secret) && req.headers.get("authorization") === `Bearer ${secret}`;
  if (secret && !authed) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // Monday-held weeks whose time has come go live first, so a catch-up
  // decision below sees the real state.
  await unlockDueWeeks().catch(() => undefined);

  // The reminder at each member's usual time (claimed per player per day,
  // so a second run this hour sends nothing). Never on a Sunday.
  const reminders = await sendTrainingReminders().catch(() => ({ checked: 0, sent: 0, paused: 0 }));

  // Earned months of Strive Elite whose time is up are closed (086): the
  // account is a free account again, nothing of its own is lost.
  await endDuePasses().catch(() => ({ ended: 0 }));
  // THE CLUB PASS (118): every player on a paid club's teams has Strive
  // Pro, and a player off its teams, or a club that stopped paying, is back
  // on free (club-pass-server.ts). Nothing happens until 118 is applied.
  await syncClubCoverage().catch(() => ({ covered: 0, uncovered: 0 }));
  // THE MONDAY AWARDS (club-offer.ts): each winner hears once a week.
  await notifyMondayAwards().catch(() => ({ sent: 0 }));
  // A player whose 24 hours are running short of the level's friends hears
  // it once, 3 hours out (097; nothing is sent until that is applied).
  await remindSquadRounds().catch(() => ({ sent: 0 }));
  // The 3 free days of Strive Elite (Dec 12 2026): one reminder the day
  // before the card is charged, once per trial.
  await remindTrialEnds().catch(() => ({ sent: 0 }));
  // The Sunday live call (107): one push an hour before, once per call to
  // each member whose offer includes it. Never the Zoom link.
  await remindLiveCalls().catch(() => ({ sent: 0 }));

  // The weekly club matchup: its own step, run last, never throwing. Then
  // CHAMPS OF THE WEEK: on Monday evening (5 to 9 PM New York) the players
  // of every club that won last week hear it, once each (claimed in
  // elite_champs_notices, 090; nothing is sent until that is applied).
  const clubMatchups = async () => {
    const matchups = await runClubRaces({ authed }).catch(() => ({ status: "failed" as const }));
    const champs = await noticeClubChamps({ today: nyToday(), hour: nyHour() }).catch(() => ({ sent: 0 }));
    // the crew chats (121): a crew that passes or is passed in its race, and
    // champs of the week, as Strive's lines in the chat. Never a push.
    const crewLines = await runCrewRaceUpdates({ today: nyToday() }).catch(() => ({ posted: 0 }));
    return { ...matchups, champs: champs.sent, crewLines: crewLines.posted };
  };

  if (isSundayEveNY() && nyHour() < 15) {
    return NextResponse.json({ ok: true, skipped: "sunday before 3pm ET", reminders, matchups: await clubMatchups() });
  }

  const outcome = await runPlanBuilder({ trigger: "cron", authed });

  // Keep the run log to two months. Best-effort.
  try {
    const admin = createServiceClient();
    if (admin) {
      await admin
        .from("elite_cron_runs")
        .delete()
        .lt("ran_at", new Date(Date.now() - 60 * 864e5).toISOString());
      // The sent-text ledger (066) only has to remember today.
      await admin
        .from("elite_sms_sends")
        .delete()
        .lt("sent_at", new Date(Date.now() - 60 * 864e5).toISOString());
      // The reminder ledger (078) only has to remember today.
      await admin
        .from("elite_training_reminders")
        .delete()
        .lt("sent_at", new Date(Date.now() - 60 * 864e5).toISOString());
    }
  } catch {
    /* next run tries again */
  }

  return NextResponse.json({ ok: true, ...outcome, reminders, matchups: await clubMatchups() });
}
