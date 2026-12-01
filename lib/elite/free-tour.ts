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
    line: "Send your link, or show your QR code to a friend next to you. Once your friend accepts, you see each other's training.",
    extra: "Send my link",
  },
  {
    key: "board",
    title: "Then race your friends.",
    line: "Your training goes up against your friends' every week. Every session moves you up the board.",
    extra: null,
  },
  {
    key: "post",
    title: "Post your first training.",
    line: "Take a photo when you start. Take one more when you finish. The time between your two photos is your training, and your friends see it.",
    extra: null,
  },
];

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
