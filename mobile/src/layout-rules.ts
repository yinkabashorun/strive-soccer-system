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
