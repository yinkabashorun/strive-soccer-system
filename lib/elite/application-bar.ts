// THE APPLICATION BAR (Jan 1 2027, Coach Yinka: "at the top have a bar that
// says like your this far from being done with your application", then
// "have the bar to the end so it seems like they are close"). It opens near
// the end, moves a little as the video plays and when a weak spot is
// picked, and carries on through the sign-up's own screens. It never says
// a number of percent and never reads finished before the sign-up is.

export const APPLICATION_WORDS = { title: "Almost done with your application", left: "2 min left" };

export const PAGE_START = 88;
const WATCH = 4;
const PICK = 2;

// On the sales page: how much of the video has played, and the pick.
export function pageProgress(watched: number, picked: boolean): number {
  const w = Number.isFinite(watched) ? Math.min(1, Math.max(0, watched)) : 0;
  return PAGE_START + w * WATCH + (picked ? PICK : 0);
}

// On the sign-up: one step further on each screen, 98 on the last.
export function joinProgress(at: number, steps: number): number {
  const top = PAGE_START + WATCH + PICK;
  return Math.round(top + ((98 - top) * (Math.max(0, at) + 1)) / Math.max(1, steps));
}
export function joinLeftWords(at: number, steps: number): string {
  const n = steps - at;
  return n <= 1 ? "Last step" : `${n} quick steps left`;
}

// The page's pieces talk to the bar through this browser event.
export const PICK_EVENT = "strive:picked";
