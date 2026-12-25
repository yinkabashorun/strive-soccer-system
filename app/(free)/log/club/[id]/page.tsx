import { notFound, redirect } from "next/navigation";
import { ClubScreen } from "@/components/elite/ClubScreen";
import { getViewer } from "@/lib/elite/session";
import { APP_URL } from "@/lib/elite/app-url";
import { nyToday } from "@/lib/elite/time";
import { clubPageFor, trackerFor } from "@/lib/elite/tracker-server";
import { clubTeamFor } from "@/lib/elite/club-teams-server";
import { clubCompetitionForViewer } from "@/lib/elite/club-race-server";
import { FREE_WEEK } from "@/lib/elite/tracker";
import { createServiceClient } from "@/lib/elite/supabase/server";
import { clubsCoachedBy, coachesLineFor } from "@/lib/elite/club-coaches-server";
import { teamBitsFor } from "@/lib/elite/official-teams-server";
import { Pinned } from "@/components/elite/OfficialSection";

export const metadata = { title: "Club · Strive Soccer" };
export const dynamic = "force-dynamic";

// One club's page (the mocks, screens 7 and 13). Only its members and the
// coaches ever get one back from the server (clubPageFor); its sessions and
// games are checked again, one by one (clubTeamFor, mayViewPlan).
export default async function ClubPage({ params }: { params: { id: string } }) {
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${FREE_WEEK}`);
  if (!(await trackerFor(viewer))) redirect("/dashboard");
  const today = nyToday();
  const page = await clubPageFor(viewer, params.id, today);
  if (!page) notFound();
  const admin = viewer.demo ? null : createServiceClient();
  const [play, competition, coachesLine, coachOf, team] = await Promise.all([
    clubTeamFor(viewer, params.id, page.club.captain),
    // the weekly race (114), or before it the weekly matchup (083): the
    // same server function the iPhone app's club page reads, so the two
    // never disagree
    clubCompetitionForViewer(viewer, { id: page.club.id, name: page.club.name, members: page.club.members.length, ended: page.club.ended }, today),
    // the club's coaches (102), told to its members; null before 102
    admin ? coachesLineFor(admin, params.id) : Promise.resolve(null),
    admin ? clubsCoachedBy(admin, viewer.profile.id) : Promise.resolve({ available: false, ids: [] as string[] }),
    // a team (103): its club and this week's pinned message; null for a crew
    page.club.isTeam ? teamBitsFor(params.id, today) : Promise.resolve(null),
  ]);
  return (
    <ClubScreen club={page.club} play={play} matchup={competition.matchup} race={competition.race} weekTotal={page.weekTotal} heroUrl={page.heroUrl} appUrl={APP_URL}
      today={today}
      coachesLine={coachesLine}
      coachView={coachOf.ids.includes(params.id)}
      pinned={team?.message ? <Pinned m={team.message} /> : null}
    />
  );
}
