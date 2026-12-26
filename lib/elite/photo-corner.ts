// THE SMALL PHOTO'S CORNER (Coach Yinka, Dec 26 2026: "you should be also
// able to control where the small photo is. like swipe it to the top right,
// or any other corner. everything must also look the same / intergrate to
// the actual feed"). On the training card the small photo is dragged and
// lands in the nearest corner; the corner, and which of the two photos is
// the big one, go up with the post, so the feed shows the post the way the
// card did. Pure: the server, the website and the iPhone app read it.

export type Corner = "tl" | "tr" | "bl" | "br";
export const CORNERS: readonly Corner[] = ["tl", "tr", "bl", "br"];
// where it sat before anyone could move it (the card's top right)
export const DEFAULT_CORNER: Corner = "tr";

export function cleanCorner(v: unknown): Corner {
  return typeof v === "string" && (CORNERS as readonly string[]).includes(v) ? (v as Corner) : DEFAULT_CORNER;
}

// Which photo is big: the finish photo (as always) or the start photo.
export type Lead = "finish" | "start";
export function cleanLead(v: unknown): Lead {
  return v === "start" ? "start" : "finish";
}

// The corner a dropped photo lands in: whichever quarter its middle is in.
export function nearestCorner(midX: number, midY: number, width: number, height: number): Corner {
  const top = midY < height / 2;
  const left = midX < width / 2;
  return top ? (left ? "tl" : "tr") : left ? "bl" : "br";
}

export function cornerLabel(c: Corner): string {
  return { tl: "top left", tr: "top right", bl: "bottom left", br: "bottom right" }[c];
}
