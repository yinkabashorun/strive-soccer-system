import type { AppFreeFeed, AppFreeWeek } from "@shared/app-contract";
import { seedDay } from "@shared/voice";
import { fetchFeedNow, fetchWeekNow, freeKeys } from "./api/free";
import { queryClient } from "./api/queryClient";
import { postedView, type PostedView, type StandRow } from "./social-view";

// WHAT THE MOMENT AFTER A POST SHOWS (src/PostedMoment.tsx), read from the
// server's own numbers. The rules are src/social-view.ts postedView.
//
// boardNow(): the friends board as this phone last read it, taken BEFORE the
// post is sent, so a friend passed by this post can be named.
// postedNow(): the feed and the week read again now, with the post in them.
// Either read failing (weak signal the moment after a post) falls back to
// what the phone already holds: the moment still shows, with the minutes the
// server counted and one of the lines that needs no board.
export function boardNow(): readonly StandRow[] | null {
  return queryClient.getQueryData<AppFreeWeek>(freeKeys.week)?.board ?? null;
}

export async function postedNow(o: { minutes: number; counted: boolean; before: readonly StandRow[] | null }): Promise<PostedView> {
  const [feed, week] = await Promise.all([
    fetchFeedNow().catch(() => queryClient.getQueryData<AppFreeFeed>(freeKeys.feed)),
    fetchWeekNow().catch(() => undefined),
  ]);
  return postedView({
    minutes: o.minutes,
    counted: o.counted,
    before: o.before,
    after: week?.board ?? null,
    weekMinutes: feed?.week.minutes ?? o.minutes,
    target: feed?.week.target ?? 0,
    friendsToday: feed?.friendsToday ?? 0,
    day: seedDay(),
  });
}
