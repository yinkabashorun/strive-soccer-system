// THE FIRST SUNDAY GUEST on the sales page (Jan 1 2027, Coach Yinka: "add
// our first sunday guest below, Tom Adewumi. #1 freshman goal scorer in
// division 1 Soccer"). Checked the same day against Marquette's releases:
// 10 goals, tied for the most of any NCAA freshman and alone at the top in
// goals per game (0.71); first Marquette freshman named First Team
// All-BIG EAST; the only freshman on the Hermann Trophy midseason list.
// `photo` is a picture on our own site (sent by Coach Yinka Jan 1 2027).
export const FIRST_GUEST: {
  name: string;
  claim: string;
  facts: string[];
  photo: string | null;
  startsAt: string;
  when: string;
  line: string;
} = {
  name: "Tom Adewumi",
  claim: "The #1 freshman goal scorer in Division I soccer",
  facts: ["10 goals for Marquette as a freshman", "First Team All-BIG EAST", "Hermann Trophy watch list"],
  photo: "/pro/tom-adewumi.jpg",
  startsAt: "2027-01-10T19:00:00-05:00",
  when: "Sunday, January 10 at 7 PM ET",
  line: "Your player sends in a question. Coach Yinka asks it live.",
};

// Off the page by itself an hour after the call starts: a guest who has
// been and gone is never sold as the next one.
export function guestShows(now: Date, startsAt: string = FIRST_GUEST.startsAt): boolean {
  return now.getTime() < new Date(startsAt).getTime() + 60 * 60_000;
}

// "9 days 5 hours 12 min", then "Live now".
export function untilCall(now: Date, startsAt: string = FIRST_GUEST.startsAt): { days: number; hours: number; minutes: number } | null {
  const ms = new Date(startsAt).getTime() - now.getTime();
  if (ms <= 0) return null;
  const m = Math.floor(ms / 60_000);
  return { days: Math.floor(m / 1440), hours: Math.floor((m % 1440) / 60), minutes: m % 60 };
}
