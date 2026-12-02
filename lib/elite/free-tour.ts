// THE FIRST-RUN TOUR (Coach Yinka, Dec 1 2026: "make account and enjoy the
// free version. Maybe with a little click through tour to show them how
// add their friends and make their first post"). Three cards, shown once
// on a phone, the first time a new free player lands on Friends: bring
// your friends in, race them, post your first training. The last button
// starts the training clock. Pure words, shared with the phone
// (mobile/src/FreeTour.tsx); tests/free-tour.test.ts holds them to the
// copy rule (name the thing, never "they", one idea a card, no streaks,
// nothing about what was missed).
export type TourCard = {
  key: "friends" | "board" | "post";
  title: string;
  line: string;
  // a second, quiet action on the card itself
  extra: string | null;
};

export const FREE_TOUR: readonly TourCard[] = [
  {
    key: "friends",
    title: "Bring your friends in.",
    line: "Send your link. Once your friend accepts, you see each other's training.",
    extra: "Send my link",
  },
  {
    key: "board",
    title: "Race your friends.",
    line: "Every session you post moves you up your friends' board. It starts over every Monday.",
    extra: null,
  },
  {
    key: "post",
    title: "Post your first training.",
    line: "Take a photo when you start and one when you finish. The time in between is your training.",
    extra: null,
  },
];

// WHAT EACH CARD SHOWS (Dec 2 2026, Coach Yinka: "is the tour polished and
// optimized? its extremley important"; "none of those have actual profile
// pics"; "the start and finish should be the same as the vid"). Every card
// plays a small piece of the app itself with real photos: your own photo
// (set a moment before), Coach Yinka and Coach Gary as the friends (their
// own photos, bundled in mobile/assets/tour; never a player's photo, the
// repository is public), and the start and finish photos from the app
// walkthrough video. The numbers are minutes on this week's board.
export type TourFriend = { key: "yinka" | "gary"; name: string; initials: string };
export const TOUR_FRIENDS: readonly TourFriend[] = [
  { key: "yinka", name: "Coach Yinka", initials: "CY" },
  { key: "gary", name: "Coach Gary", initials: "CG" },
];
// the friend whose "accepted" line closes the first card
export const TOUR_ACCEPTED = TOUR_FRIENDS[1];

export type TourRow = { key: string; name: string; initials: string; mins: number; you: boolean };
export const TOUR_BOARD = {
  friends: [
    { key: "gary", name: "Coach Gary", initials: "CG", mins: 190 },
    { key: "yinka", name: "Coach Yinka", initials: "CY", mins: 125 },
  ],
  // your week before and after one session: you pass Coach Yinka
  youFrom: 70,
  youTo: 150,
} as const;

// The board with your minutes at `you`: most first, a tie keeps a friend in
// front (passing means getting ahead).
export function tourBoard(you: number): TourRow[] {
  const rows: TourRow[] = [
    ...TOUR_BOARD.friends.map((f) => ({ ...f, you: false })),
    { key: "you", name: "You", initials: "", mins: you, you: true },
  ];
  return rows.sort((a, b) => b.mins - a.mins || Number(a.you) - Number(b.you));
}

// Who you pass as your minutes go from `from` to `to` (none or more).
export function tourPassed(from: number, to: number): string[] {
  const before = tourBoard(from).findIndex((r) => r.you);
  const after = tourBoard(to).findIndex((r) => r.you);
  return tourBoard(from)
    .slice(after, before)
    .filter((r) => !r.you)
    .map((r) => r.name);
}

// The clock on the last card: a session of this many minutes, shown as the
// clock shows it ("45:00").
export const TOUR_CLOCK_MINUTES = 45;
export function clockFace(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(r).padStart(2, "0")}`;
}

export const TOUR_NEXT = "Next";
export const TOUR_LAST = "Start training";
export const TOUR_SKIP = "Skip";
export const TOUR_LATER = "Not now";

// Is the tour due on this phone? Only for a free player (a member who came
// through the free app has been in it already), once per account: the
// email that finished or skipped it is kept on the phone.
export function tourDue(i: { free: boolean; email: string | null | undefined; seen: string | null | undefined }): boolean {
  if (!i.free) return false;
  const email = (i.email ?? "").trim().toLowerCase();
  if (!email) return false;
  return (i.seen ?? "").trim().toLowerCase() !== email;
}
