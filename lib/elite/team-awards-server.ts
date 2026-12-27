// THE MONDAY AWARDS on the server (Dec 27 2026; the rule is
// club-offer.ts mondayAwards): last week's winners on each team, counted
// from the team's own rows, for its players only (never its coach).
//
// The one push a winner gets: Monday from 5 PM New York (the champs
// window, club-matchups.ts champsDue), at most one a winner a week, claimed
// in elite_champs_notices with the team (090), so a player whose team also
// won its week hears only once. Quiet hours hold (free-notices-server's
// own rule, through notifyProfile).
import { createServiceClient } from "./supabase/server";
import { notifyProfile } from "./notify";
import { teamAwardNotice } from "./notices";
import { entriesOf, namesOf } from "./tracker-server";
import { champsDue, lastMonday, matchupMonday } from "./club-matchups";
import { weekOf } from "./tracker";
import { nyHour, nyToday } from "./time";
import { awardPlayersFrom, mondayAwards, type Award } from "./club-offer";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;

// Last week's awards on one team, or [] (none earned, or a table not there).
export async function teamAwardsFor(admin: Admin, teamId: string, today: string): Promise<Award[]> {
  const monday = lastMonday(matchupMonday(today));
  const sunday = weekOf(monday).sunday;
  const { data: m } = await admin.from("elite_tracker_club_members").select("profile_id").eq("club_id", teamId);
  const members = ((m as { profile_id: string }[] | null) ?? []).map((r) => r.profile_id);
  if (!members.length) return [];
  const [logs, names] = await Promise.all([entriesOf(admin, members, monday, sunday), namesOf(admin, members)]);
  // the coach's drills that week (117); before 117 there are none
  const { data: d, error } = await admin.from("elite_team_drills").select("id").eq("team_id", teamId).eq("week_monday", monday).is("removed_at", null);
  const drillIds = error ? [] : ((d as { id: string }[] | null) ?? []).map((r) => r.id);
  const doneBy = new Map<string, number>();
  if (drillIds.length) {
    const { data: done } = await admin.from("elite_team_drill_done").select("profile_id").in("team_drill_id", drillIds);
    for (const r of (done as { profile_id: string }[] | null) ?? []) doneBy.set(r.profile_id, (doneBy.get(r.profile_id) ?? 0) + 1);
  }
  const players = awardPlayersFrom({ logs: logs as never, members, names, monday, sunday, drillCount: drillIds.length, doneBy });
  return mondayAwards(players, drillIds.length > 0);
}

export async function notifyMondayAwards(): Promise<{ sent: number }> {
  const today = nyToday();
  if (!champsDue({ today, hour: nyHour() })) return { sent: 0 };
  const admin = createServiceClient();
  if (!admin) return { sent: 0 };
  const { data: teams, error } = await admin.from("elite_tracker_clubs").select("id, name").eq("club_type", "team").is("archived_at", null);
  if (error) return { sent: 0 }; // 103 not applied
  const week = lastMonday(matchupMonday(today));
  let sent = 0;
  for (const t of (teams as { id: string; name: string }[] | null) ?? []) {
    const awards = await teamAwardsFor(admin, t.id, today).catch(() => []);
    const told = new Set<string>();
    for (const a of awards) {
      for (const w of a.winners) {
        if (told.has(w.id)) continue; // one push a winner a week
        told.add(w.id);
        const { error: claimed } = await admin.from("elite_champs_notices").insert({ week_monday: week, club_id: t.id, profile_id: w.id });
        if (claimed) continue; // already told this week (or 090 not applied)
        const res = await notifyProfile(w.id, teamAwardNotice({ team: t.name, teamId: t.id, award: a.title, line: a.line, weekMonday: week, profileId: w.id })).catch(() => ({ pushed: 0 }));
        if (res.pushed > 0) sent++;
      }
    }
  }
  return { sent };
}
