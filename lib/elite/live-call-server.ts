// THE ONE PUSH BEFORE THE SUNDAY LIVE CALL (107; Coach Yinka, Dec 22 2026).
// From the hourly job: an hour before a call (6 PM for the 7 PM call), every
// member whose offer includes the call (tiers.ts "liveCall") and who is not
// on a break hears "Live at 7 with <guest>" / "Your Sunday call starts in an
// hour." once. The bell row's key is the call (notices.ts liveCallNotice),
// so a second run, a retry or two instances send nothing more. Never between
// 9:30 PM and 7:00 AM New York. Under the "Your week" switch. Never the Zoom
// link: the card in the app has it.
import { createServiceClient } from "./supabase/server";
import { featureOn } from "./tiers";
import { withoutPlayersOnBreak } from "./health";
import { liveCallNotice } from "./notices";
import { notifyPlayer } from "./notify";
import { isQuietTime, nyClock } from "./free-notices";
import { LIVE_REMIND_FROM_MINUTES, LIVE_REMIND_TO_MINUTES, liveReminderDue, liveReminderFacts, type LiveCallRow } from "./live-call";

export async function remindLiveCalls(at: Date = new Date()): Promise<{ sent: number }> {
  const db = createServiceClient();
  if (!db) return { sent: 0 };
  if (isQuietTime(nyClock(at))) return { sent: 0 };
  const from = new Date(at.getTime() + LIVE_REMIND_FROM_MINUTES * 60_000).toISOString();
  const to = new Date(at.getTime() + LIVE_REMIND_TO_MINUTES * 60_000).toISOString();
  const { data: calls, error } = await db
    .from("elite_live_calls")
    .select("id, scheduled_at, guest_name")
    .gte("scheduled_at", from)
    .lte("scheduled_at", to)
    .limit(5);
  if (error || !calls || calls.length === 0) return { sent: 0 }; // 107 not applied, or nothing due
  const due = (calls as Pick<LiveCallRow, "id" | "scheduled_at" | "guest_name">[]).filter((c) => liveReminderDue(c.scheduled_at, at.getTime()));
  if (due.length === 0) return { sent: 0 };

  const { data: players } = await db
    .from("elite_players")
    .select("id, tier")
    .in("subscription_status", ["active", "trialing"]);
  const members = await withoutPlayersOnBreak(
    db,
    ((players as { id: string; tier?: string | null }[] | null) ?? []).filter((p) => featureOn(p.tier, "liveCall"))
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
