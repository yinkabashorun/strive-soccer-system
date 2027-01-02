// Pure layout rules for screens a phone showed wrong (Dec 2 2026), kept
// here so a test can hold them.

// (Coach Yinka, Dec 2 2026, on build 20: "what is all the black space?"):
// the drill tiles were sized as a percentage of the row with an aspect
// ratio, which the iPhone laid out as empty room. Each tile is sized in
// points from the screen: three across inside the page's 20 point sides,
// 8 between them.
export function drillTileSize(screenW: number): { width: number; height: number } {
  const w = Math.floor((screenW - 40 - 16) / 3);
  return { width: w, height: Math.round(w / 0.72) };
}
// A course name with a long word ("Transformation") is set a size smaller,
// so the word never breaks across lines on the card.
export function courseNameSize(name: string): number {
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length));
  return longest >= 12 ? 14 : longest >= 10 ? 15 : 17;
}
// A crew's name on its card (the Crews tab): the longest word set small
// enough to fit whole on a small iPhone, never broken mid-word ("RENEGADO /
// S FC", Dec 27 2026). Up to 7 letters keeps 24.
export function crewNameSize(name: string): number {
  const longest = Math.max(0, ...name.split(/\s+/).map((w) => w.length));
  return longest <= 7 ? 24 : Math.max(16, Math.floor((24 * 7) / longest));
}
// The scene's height: what the pager holds after its top padding (18), the
// gap above the words (28), the tallest card's words and a little air (12),
// between 180 and 360.
export function tourStage(pagerH: number, wordsH: number): number {
  return Math.max(180, Math.min(360, pagerH - 18 - 28 - wordsH - 12));
}

// The Strive Elite video on the locked Train tab (9:16): as tall as leaves
// the headline over it and the button under it on the same screen.
export function eliteVideoSize(screenW: number, screenH: number): { width: number; height: number } {
  const h = Math.min(Math.round(screenH * 0.44), Math.round(((screenW - 40) * 16) / 9));
  return { width: Math.round((h * 9) / 16), height: h };
}

// A box on "What do you need to work on?" (src/PickWork.tsx): three across,
// two rows, the clip as tall as the phone leaves room for, so the button
// under them is never pushed off a small iPhone.
export function pickTileSize(width: number, height: number): { width: number; height: number } {
  const w = Math.floor((width - 32 - 20) / 3);
  const room = Math.floor((height - 400) / 2) - 42;
  return { width: w, height: Math.max(84, Math.min(Math.round(w * 1.45), room)) };
}

// The guest's video behind the last screen (src/PickWork.tsx GuestBackdrop):
// full width, and moved up so his chin (63% of the way down the video) lands
// above the words, however tall they are. It never moves past the top of his
// hair by more than a small iPhone needs.
export function guestVideoBox(screenW: number, screenH: number, room: number): { height: number; up: number; frame: number } {
  const h = Math.round((screenW * 16) / 9);
  const free = Math.max(0, screenH - room);
  const up = Math.round(Math.min(h * 0.24, Math.max(0, h * 0.63 - free)));
  return { height: h, up, frame: Math.min(h - up, free + 60) };
}
