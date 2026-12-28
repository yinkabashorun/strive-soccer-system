// THE ONE PUSH BEFORE THE SUNDAY LIVE CALL (107; Coach Yinka, Dec 22 2026).
// From the hourly job: an hour before a call (6 PM for the 7 PM call), every
// member whose offer includes the call (tiers.ts "liveCall") and who is not
// on a break hears "Live at 7 with <guest>" / "Your Sunday call starts in an
// hour." once. The bell row's key is the call (notices.ts liveCallNotice),
// so a second run, a retry or two instances send nothing more. Never between
// 9:30 PM and 7:00 AM New York. Under the "Your week" switch. Never the Zoom
// link: the card in the app has it.
import { createServiceClient } from "./supabase/server";
import { liveCallOn } from "./tiers";
import { withoutPlayersOnBreak } from "./health";
import { liveCallNotice } from "./notices";
import { notifyPlayer } from "./notify";
import { isQuietTime, nyClock } from "./free-notices";
import { LIVE_REMIND_FROM_MINUTES, LIVE_REMIND_TO_MINUTES, callShown, liveReminderDue, liveReminderFacts, type LiveCallRow } from "./live-call";

export async function remindLiveCalls(at: Date = new Date()): Promise<{ sent: number }> {
  const db = createServiceClient();
  if (!db) return { sent: 0 };
  if (isQuietTime(nyClock(at))) return { sent: 0 };
  const from = new Date(at.getTime() + LIVE_REMIND_FROM_MINUTES * 60_000).toISOString();
  const to = new Date(at.getTime() + LIVE_REMIND_TO_MINUTES * 60_000).toISOString();
  const { data: calls, error } = await db
    .from("elite_live_calls")
    .select("id, scheduled_at, guest_name, guest_photo_url")
    .gte("scheduled_at", from)
    .lte("scheduled_at", to)
    .limit(5);
  if (error || !calls || calls.length === 0) return { sent: 0 }; // 107 not applied, or nothing due
  // no guest photo: nobody is told about the call (callShown, Dec 27 2026)
  const due = (calls as Pick<LiveCallRow, "id" | "scheduled_at" | "guest_name" | "guest_photo_url">[]).filter((c) => callShown(c) && liveReminderDue(c.scheduled_at, at.getTime()));
  if (due.length === 0) return { sent: 0 };

  // club_covered_org (118): a member a club's Club Pass switched on is not
  // told about the Sunday call. Before 118 the column is not there.
  let read = await db.from("elite_players").select("id, tier, club_covered_org").in("subscription_status", ["active", "trialing"]);
  if (read.error) read = (await db.from("elite_players").select("id, tier").in("subscription_status", ["active", "trialing"])) as typeof read;
  const players = read.data;
  const members = await withoutPlayersOnBreak(
    db,
    ((players as { id: string; tier?: string | null; club_covered_org?: string | null }[] | null) ?? []).filter((p) => liveCallOn(p))
  );

  let sent = 0;
  for (const call of due) {
    const notice = liveCallNotice(liveReminderFacts(call));
    for (const p of members) {
      const res = await notifyPlayer(p.id, notice, { db }).catch(() => null);
      if (res && res.bell !== "already" && res.bell !== "failed") sent++;
    }
  }
  return { sent };
}
