import { redirect } from "next/navigation";
import { FriendsFeed } from "@/components/elite/FriendsFeed";
import { getViewer } from "@/lib/elite/session";
import { APP_URL } from "@/lib/elite/app-url";
import { nyToday } from "@/lib/elite/time";
import { teamAsksFor } from "@/lib/elite/club-teams-server";
import { clubAskFor, clubRequestsFor, feedFor, firstDaysFacts, friendAskFor, friendRequestsFor, quizDone, trackerFor, weekLogsFor } from "@/lib/elite/tracker-server";
import { firstDays } from "@/lib/elite/first-days";
import {
  FREE_HOME,
  FREE_QUIZ,
  cleanClubCode,
  cleanReferralCode,
  initialsOf,
  joinLink,
  longDayLabel,
  shortName,
  weekProgress,
} from "@/lib/elite/tracker";
import { squadFor } from "@/lib/elite/squad-pass-server";
import { squadCard } from "@/lib/elite/squad-pass";

export const metadata = { title: "Today · Strive Soccer" };
export const dynamic = "force-dynamic";

// The Friends tab (mock screens 1 and 3): who trained today, and the last
// seven days of posts from the friends this player added and from the
// player. Every friend's post is open the moment it is up (the lock came
// off Nov 30 2026).
export default async function FriendsPage({
  searchParams,
}: {
  searchParams?: { friend?: string; club?: string };
}) {
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${FREE_HOME}`);
  const tracker = await trackerFor(viewer);
  if (!tracker) redirect("/dashboard");
  // The set-up comes first: it gives the week its target and its days.
  if (!quizDone(tracker) || !tracker.target_minutes) redirect(FREE_QUIZ);

  const today = nyToday();
  const [feed, logs, friendAsk, clubAsk, requests, clubRequests, teamAsks] = await Promise.all([
    feedFor(viewer, today),
    weekLogsFor(viewer, tracker, today),
    // a teammate's link, opened while signed in: asked about once
    friendAskFor(viewer, cleanReferralCode(searchParams?.friend)),
    // a club's link, opened while signed in: asked about once
    clubAskFor(viewer, cleanClubCode(searchParams?.club)),
    // requests waiting on this player (072)
    friendRequestsFor(viewer),
    // players asking into a club this player captains (073)
    clubRequestsFor(viewer),
    // games, scores, event rosters and trained-together cards (077)
    teamAsksFor(viewer, today),
  ]);
  const week = weekProgress(logs, tracker.target_minutes, today);
  // the first-days list (first-days.ts): null once it is done or over
  const first = await firstDaysFacts(viewer.profile.id).catch(() => null);

  return (
    <FriendsFeed
      date={longDayLabel(today)}
      feed={feed}
      week={{ minutes: week.minutes, target: week.target, percent: week.percent }}
      me={{
        id: viewer.profile.id,
        initials: initialsOf(shortName(viewer.profile.full_name)),
        photo: feed.faces.find((f) => f.you)?.photo ?? null,
      }}
      friendAsk={friendAsk}
      clubAsk={clubAsk}
      requests={requests}
      clubRequests={clubRequests}
      teamAsks={teamAsks}
      inviteLink={joinLink(APP_URL, tracker.referral_code)}
      squad={await squadFor(viewer.profile.id).then(squadCard).catch(() => null)}
      firstDays={first ? firstDays({ joinedAt: tracker.created_at, friends: feed.friendCount, ...first }, Date.now()) : null}
    />
  );
}
