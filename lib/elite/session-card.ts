// THE TRAINING CARD (Coach Yinka, Nov 28 2026: "the card is like strava you
// complete your session and take the picture with text over it. literally
// copy strava with our own spin"; "an option to add a quote to it, then you
// can push it to your story"; "every time you post it must save to camera
// roll"; "just do insta"). Nov 28, after seeing it on a phone screen: "I
// think it should just be the time of their session and they can put what
// they worked on": the row of three numbers (this week, all time, level)
// came off, and the card screen has a box for the line. And: "what do you
// mean more. it should be share to feed, which saves to photos, and share to
// feed and instagram below, which also saves": the card is made BEFORE the
// post, on the post screen, with exactly those two buttons; "Save to
// Photos" and "More" are gone from a new post. And, from his phone on build
// 11: "When I post it should take me directly to the friends feed where I
// see my post": the picture is made and saved from the post screen itself
// the moment the post is up, and the player lands on Friends. There is no
// screen in between.
//
// A story-size picture, 1080 x 1920, made ON THE PHONE from the player's
// own photo of the session, full bleed, with a dark fall top and bottom so
// the words read:
//   top     STRIVE ELITE, then the day and the player's short name
//   quote   only when the player picked one (Dec 26 2026: the words only,
//           no name under them; who said it stays on the list in quotes.ts)
//   bottom  "Trained today" (or "Gym today"), the session's time big, and
//           what they worked on: the post's one line, which they can write
//           or change on the card screen (the card's words only; the post
//           is not changed)
//   link    Strive Soccer on the App Store (the App Store record's name, Nov 30 2026)
//   badge   the App Store badge, only once the app is live there
//
// What is never on it: a friend's name, a place on a board, a total or a
// level, anything not done, and nothing that says a typed entry was timed.
//
// The small rules of the screen are here too: which buttons show, and the
// key that saves a card to Photos once per version (same photo, same quote
// and same line is never saved twice). Pure: shared with the phone
// ("@shared/session-card"), tested in tests/session-card.test.ts.
import { quoteById, type Quote } from "./quotes";
import { fmtDuration } from "./time-trained";
import { CAPTION_MAX, dayLabel, type Kind } from "./tracker";
import { pickLine } from "./voice";

// ---- the picture ---------------------------------------------------------

export const CARD_PIXELS = { width: 1080, height: 1920 } as const;

// The card is laid out in points, one point for three pixels of the
// picture: on a phone that draws three pixels a point it is drawn at the
// picture's own size.
export const CARD_POINT = 3;
export const CARD_POINTS = { width: CARD_PIXELS.width / CARD_POINT, height: CARD_PIXELS.height / CARD_POINT } as const;

// What react-native-view-shot is asked for: a JPEG file in the app's own
// temporary folder, of EXACTLY 1080 x 1920 pixels on any iPhone.
//
// On iOS its width and height are POINTS, not pixels: it draws the view
// into a picture of that many points at the screen's own scale
// (ios/RNViewShot.mm: UIGraphicsImageRenderer initWithSize:size, format
// scale 0 = the screen's scale). So the size asked for is the picture's
// pixels divided by the phone's pixels a point: 360 x 640 on a phone that
// draws three, 540 x 960 on one that draws two. Asking for 1080 x 1920 on
// a three-a-point phone would hand over 3240 x 5760.
export function cardCapture(pixelRatio: number) {
  const ratio = Number.isFinite(pixelRatio) && pixelRatio > 0 ? pixelRatio : CARD_POINT;
  return { format: "jpg", quality: 0.92, width: CARD_PIXELS.width / ratio, height: CARD_PIXELS.height / ratio, result: "tmpfile" } as const;
}

// "Download on the App Store" goes on the card only once the app is live on
// the App Store: Apple's artwork is licensed only for an app that can be
// downloaded there (docs/app-store/share-kits-research-2026-11-28.md,
// section 7). Off: nothing is drawn in its place.
export const APP_STORE_BADGE_LIVE = false;

export const CARD_LINK = "Strive Soccer on the App Store";

// The dark falls, as [where 0 to 1 down the card, how dark]. With a quote
// the top fall runs further down, under the quote.
//
// The bottom fall is already dark where the words start (CARD_WORDS_TOP:
// the small gold "Trained today" line, the highest of the bottom words). On
// the first simulator pictures (Nov 28 2026) the fall was still nearly clear
// there, and the gold line could not be read over bright grass. Held by
// tests/session-card.test.ts with shadeAt. With the row of three numbers
// gone the words start lower, so more of the photo is left untouched.
export const CARD_WORDS_TOP = 0.64;
export const CARD_WORDS_DARK = 0.6;
export function cardShade(hasQuote: boolean): [number, number][] {
  return hasQuote
    ? [
        [0, 0.7],
        [0.36, 0.42],
        [0.5, 0],
        [CARD_WORDS_TOP, CARD_WORDS_DARK + 0.02],
        [0.82, 0.84],
        [1, 0.92],
      ]
    : [
        [0, 0.55],
        [0.22, 0],
        [0.48, 0],
        [CARD_WORDS_TOP, CARD_WORDS_DARK + 0.02],
        [0.82, 0.84],
        [1, 0.92],
      ];
}

// How dark a fall is at one point down the card (straight lines between
// its stops).
export function shadeAt(stops: [number, number][], at: number): number {
  if (at <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [a, da] = stops[i - 1];
    const [b, db] = stops[i];
    if (at <= b) return da + ((at - a) / (b - a)) * (db - da);
  }
  return stops[stops.length - 1][1];
}

// How big the quote is set, in the picture's pixels: a short quote big, a
// long one smaller, so the longest (160 letters) still sits above the time.
export function quoteSize(text: string): number {
  const n = text.length;
  if (n <= 36) return 66;
  if (n <= 64) return 58;
  if (n <= 100) return 50;
  return 44;
}

// The quote's place, size, font and colour, and the quote on a post, live
// in ./card-look (no import of ./tracker, so the feed's reader can use them).
export * from "./card-look";
import { quoteStyleKey, quoted, type QuoteStyle } from "./card-look";


// ---- what is on it -------------------------------------------------------

export type CardInput = {
  day: string; // the entry's day, YYYY-MM-DD (New York)
  today: string; // today in New York, YYYY-MM-DD
  name: string; // "Marcus B."
  minutes: number; // the entry's own minutes
  kind: Kind;
  note: string | null; // what they worked on, their one line
  quoteId: string | null;
};

export type CardFace = {
  dateLine: string; // "Sat, Nov 28 · Marcus B."
  quote: Quote | null;
  eyebrow: string;
  time: string;
  note: string | null;
  link: string;
  badge: boolean;
};

// What they worked on, as it is set on the card: one line, no line breaks,
// the post's own length at most.
export function cardLine(text: string | null | undefined): string | null {
  const line = (text ?? "").replace(/\s+/g, " ").trim().slice(0, CAPTION_MAX);
  return line || null;
}

export function cardFace(i: CardInput): CardFace {
  const name = i.name.trim();
  const note = cardLine(i.note);
  const isToday = i.day === i.today;
  // a card made later from an older post says the day, not "today"
  const eyebrow = i.kind === "gym" ? (isToday ? "Gym today" : "Gym") : isToday ? "Trained today" : "Trained";
  return {
    dateLine: name ? `${dayLabel(i.day)} · ${name}` : dayLabel(i.day),
    quote: quoteById(i.quoteId),
    eyebrow,
    time: fmtDuration(Math.max(0, i.minutes)),
    note,
    link: CARD_LINK,
    badge: APP_STORE_BADGE_LIVE,
  };
}

// What a screen reader says for the card: the picture's words, in order.
export function cardSaid(f: CardFace): string {
  return [
    "Strive Soccer",
    f.dateLine,
    f.quote ? quoted(f.quote.text) : null,
    `${f.eyebrow}, ${f.time}`,
    f.note,
    f.link,
  ]
    .filter(Boolean)
    .join(". ");
}

// ---- the screen ----------------------------------------------------------

// A NEW POST (app/post.tsx), his two buttons, in his order:
//   "Share to feed"                the post goes up, the card is saved to Photos
//   "Share to feed and Instagram"  the same, then Instagram opens with the card
// The second shows only when Instagram is on the phone AND the switch below
// is on.
//
// HELD OFF (Coach Yinka, Nov 30 2026: "hold off on the share to instagram
// part for now to make room", for the "Who sees it" row): the second button
// is not shown on a new post. Its path is kept whole (toInstagram,
// src/card-share.ts); this one switch brings it back. A card made later
// from a post (app/card.tsx, cardButtons) keeps its own "Share to
// Instagram": that is a different button, on a different screen.
export const POST_INSTAGRAM_BUTTON = false;
export type ShareButton = "feed" | "feedInstagram";
export function shareButtons(input: { instagram: boolean }): ShareButton[] {
  return input.instagram && POST_INSTAGRAM_BUTTON ? ["feed", "feedInstagram"] : ["feed"];
}

// Does this button send the card on to Instagram once the post is up and
// the card is saved? (src/card-share.ts)
export function toInstagram(button: ShareButton): boolean {
  return button === "feedInstagram";
}

// A CARD MADE LATER from a post that is already on the feed ("Make my
// card"): "Save to Photos", and "Share to Instagram" (which saves too) when
// Instagram is on the phone. There is no "More".
export type CardButton = "save" | "instagram";
export function cardButtons(input: { instagram: boolean }): CardButton[] {
  return input.instagram ? ["save", "instagram"] : ["save"];
}

// How the card reaches Instagram. With a Meta app ID in the build it opens
// straight on a new story with the card filling it (Instagram refuses a
// story from an app without one). With none set, the phone's own share
// sheet opens with the card, and Instagram is picked there.
export function instagramWay(metaAppId: string | null | undefined): "story" | "sheet" {
  const id = typeof metaAppId === "string" ? metaAppId.trim() : "";
  return /^\d{5,20}$/.test(id) ? "story" : "sheet";
}

// One card version: the photo (the post's own key), the quote and the line.
// Sharing it again, or Save to Photos after a share, does not put a second
// copy in Photos; a new quote or a changed line is a new card and is saved
// once more.
export function cardKey(photoKey: string, quoteId: string | null, line: string | null = null, style: QuoteStyle | null = null): string {
  const look = quoteId && style ? `|${quoteStyleKey(style)}` : "";
  return `${photoKey}|${quoteId ?? "none"}|${cardLine(line) ?? ""}${look}`;
}

export const SAVED_KEEP = 40;

export function savedAlready(saved: readonly string[], key: string): boolean {
  return saved.includes(key);
}

// The list of saved card versions kept on this phone, newest last.
export function rememberSaved(saved: readonly string[], key: string, keep = SAVED_KEEP): string[] {
  return [...saved.filter((k) => k !== key), key].slice(-keep);
}

// The words on the screen. Buttons are plain labels. The line at the top
// is one of three, each true of any post (lib/elite/voice.ts pickLine).
export const CARD_WORDS = {
  eyebrow: "Your card",
  titles: ["In the books.", "That one's yours.", "Locked in."],
  line: "What did you work on?",
  quoteRow: "Add a quote",
  quoteChange: "Change the quote",
  quoteSheet: "Pick a quote",
  quoteNone: "No quote",
  quoteShuffle: "Shuffle",
  shareFeed: "Share to feed",
  shareFeedInstagram: "Share to feed and Instagram",
  save: "Save to Photos",
  shareInstagram: "Share to Instagram",
  saved: "Saved to Photos.",
  notSaved: "Your card wasn't saved to Photos. To save it, let Strive Soccer add photos in Settings.",
  notSavedTitle: "Your post is up",
  ok: "OK",
  openSettings: "Open Settings",
  failed: "We couldn't make your card just now. Try again.",
  make: "Make my card",
  close: "Close",
} as const;

export function cardTitle(seed: string): string {
  return pickLine(CARD_WORDS.titles, `${seed}:card`);
}
