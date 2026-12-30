// KID MODE (116, lib/elite/kid-mode.ts): what a kid account's own screens
// read, and whether the database can hold a kid account yet. Server only.
//
// Everything here is the kid's OWN training: this week, the days, all time
// and the photos they took in the app. Nothing about any other player is
// read, and nothing of the kid is read for anyone else.
import { createServiceClient } from "./supabase/server";
import { kidColumnsMissingError, noteKidColumnsMissing } from "./kid-columns";
import { auraLogsOf, getWeekLogs, profileFor, type Tracker } from "./tracker-server";
import { allTimeMinutes, dayLabel, shortName, weekLabel, weekProgress, weekStrip } from "./tracker";
import { KID_PRO_BODY, KID_PRO_BUTTON, KID_PRO_TITLE } from "./kid-mode";
import { PRO_PRICE_LINE } from "./pro";
import type { AppKidHome } from "./app-contract";
import type { Viewer } from "./session";

// Can the database hold a kid account? False until 116 is applied: the
// kid columns on elite_trackers. Until then anyone under 13 is refused with
// the line they see today, and nothing about kid mode is offered.
export async function kidModeReady(): Promise<boolean> {
  const admin = createServiceClient();
  if (!admin) return false;
  const { error } = await admin.from("elite_trackers").select("kid, parent_name").limit(1);
  if (error && kidColumnsMissingError(error)) noteKidColumnsMissing();
  return !error;
}

// The kid's Train, Week and You in one read.
export async function kidHomeFor(viewer: Viewer, tracker: Tracker, today: string, pro: boolean): Promise<AppKidHome> {
  const admin = createServiceClient();
  const [logs, all, me] = await Promise.all([
    getWeekLogs(viewer.profile.id, today),
    admin ? auraLogsOf(admin, viewer.profile.id) : Promise.resolve([]),
    // their own photos, by the profile's own rule: the owner sees every one
    profileFor(viewer, viewer.profile.id, today).catch(() => null),
  ]);
  const target = tracker.target_minutes ?? 0;
  const week = weekProgress(logs, target, today);
  return {
    name: shortName(viewer.profile.full_name),
    label: weekLabel(today),
    minutes: week.minutes,
    target,
    percent: week.percent,
    strip: weekStrip(logs, tracker.plan_days, today).map((d) => ({
      day: d.day,
      letter: d.letter,
      trained: d.trained,
      planned: d.planned,
      today: d.today,
      minutes: d.minutes,
    })),
    entries: logs
      .filter((l) => l.kind === "training")
      .map((l) => ({ id: l.id, day: l.trained_on, label: dayLabel(l.trained_on), minutes: l.minutes, photo: Boolean(l.photo) })),
    allMinutes: allTimeMinutes(all),
    posts: (me?.posts ?? []).map((p) => ({ id: p.id, day: p.day, at: p.at, minutes: p.minutes, photoUrl: p.photoUrl })),
    // the one quiet card on Week, until Strive Elite is on
    pro: pro ? null : { title: KID_PRO_TITLE, body: KID_PRO_BODY, button: KID_PRO_BUTTON, price: PRO_PRICE_LINE },
  };
}
