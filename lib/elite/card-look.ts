import { quoteById } from "./quotes";

// The training card's own points: the card is 1080 x 1920 pixels, drawn at
// three pixels a point (lib/elite/session-card.ts CARD_POINT).
const CARD_POINT = 3;

// ---- the quote, as the player sets it --------------------------------------
//
// Coach Yinka, Dec 26 2026: "on the card they need to be able to move the
// quote as theyd like and make it smaller or bigger. also they should be able
// to adjust the font as theyd like". The quote is dragged and pinched right
// on the card; a row of fonts and two colours sit under it. Where it sits is
// kept in the card's own points (360 x 640), so the screen and the saved
// picture are the same card.

export type QuoteFontId = "bold" | "classic" | "tall" | "bebas" | "modern" | "elegant";
export type QuoteFont = { id: QuoteFontId; label: string; family: string; upper: boolean; scale: number };

// Dec 26 2026, his "remove the bubble ass font. it needs to be proper /
// premium popular fonts": Marker, Script and Heavy are gone; Bebas Neue,
// Montserrat and Cormorant Garamond are in.
// family is the name the app loads the font under (mobile/app/_layout.tsx);
// scale evens out how big each face looks at the same size.
export const QUOTE_FONTS: readonly QuoteFont[] = [
  { id: "bold", label: "Bold", family: "Oswald-Bold", upper: true, scale: 1 },
  { id: "classic", label: "Classic", family: "PlayfairDisplay-BoldItalic", upper: false, scale: 0.95 },
  { id: "tall", label: "Tall", family: "Anton-Regular", upper: true, scale: 1.05 },
  { id: "bebas", label: "Bebas", family: "BebasNeue-Regular", upper: true, scale: 1.2 },
  { id: "modern", label: "Modern", family: "Montserrat-ExtraBold", upper: true, scale: 0.82 },
  { id: "elegant", label: "Elegant", family: "CormorantGaramond-BoldItalic", upper: false, scale: 1.15 },
];

export type QuoteColor = "white" | "gold" | "black";
export const QUOTE_COLORS: readonly QuoteColor[] = ["white", "gold", "black"];

// x, y: the quote box's top left, in card points. size: how much bigger or
// smaller than the quote's own size (quoteSize).
export type QuoteStyle = { x: number; y: number; size: number; font: QuoteFontId; color: QuoteColor };

export const QUOTE_SIZE_MIN = 0.5;
export const QUOTE_SIZE_MAX = 2.4;
// the quote box is this wide, in card points (the card less its margins)
export const QUOTE_BOX_W = 360 - (2 * 72) / CARD_POINT;

export function defaultQuoteStyle(withInset = false): QuoteStyle {
  return { x: 72 / CARD_POINT, y: (withInset ? 540 : 330) / CARD_POINT, size: 1, font: "bold", color: "white" };
}

export function quoteFont(id: QuoteFontId | string | null | undefined): QuoteFont {
  return QUOTE_FONTS.find((f) => f.id === id) ?? QUOTE_FONTS[0];
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// Keep the quote on the card: at least a fifth of it stays inside every edge,
// so a quote can never be dragged off and lost.
export function placeQuote(st: QuoteStyle, boxH = 120): QuoteStyle {
  const size = clamp(Number.isFinite(st.size) ? st.size : 1, QUOTE_SIZE_MIN, QUOTE_SIZE_MAX);
  const w = QUOTE_BOX_W * size;
  const h = boxH * size;
  return {
    ...st,
    size,
    x: clamp(Number.isFinite(st.x) ? st.x : 0, -w * 0.8, 360 - w * 0.2),
    y: clamp(Number.isFinite(st.y) ? st.y : 0, -h * 0.8, 640 - h * 0.2),
    font: quoteFont(st.font).id,
    color: (QUOTE_COLORS as readonly string[]).includes(st.color) ? st.color : "white",
  };
}

// A short text for the card's key (a moved or restyled quote is a new card
// and is saved to Photos once more).
export function quoteStyleKey(st: QuoteStyle | null | undefined): string {
  if (!st) return "";
  return `${Math.round(st.x)},${Math.round(st.y)},${st.size.toFixed(2)},${st.font},${st.color}`;
}

// THE QUOTE ON THE POST (Dec 26 2026: "make sure now all the posts on the
// feed are the same cards as the ones that will be saved to your phone"):
// the post keeps the quote and how it was set (115), so the feed draws the
// same card. What comes from a phone is checked here: a quote that is not on
// the list, or a look that can't be read, is dropped, never stored.
export type QuoteLook = { quoteId: string | null; quoteStyle: QuoteStyle | null };
export const NO_LOOK: QuoteLook = { quoteId: null, quoteStyle: null };

export function cleanQuoteLook(id: unknown, style: unknown): QuoteLook {
  const q = typeof id === "string" ? quoteById(id) : null;
  if (!q) return NO_LOOK;
  let raw: unknown = style;
  if (typeof style === "string") {
    try {
      raw = JSON.parse(style);
    } catch {
      raw = null;
    }
  }
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const base = defaultQuoteStyle();
  const st = r
    ? placeQuote(
        { x: num(r.x, base.x), y: num(r.y, base.y), size: num(r.size, 1), font: quoteFont(typeof r.font === "string" ? r.font : null).id, color: (typeof r.color === "string" ? r.color : "white") as QuoteColor },
        quoteBoxH(q.text)
      )
    : null;
  return { quoteId: q.id, quoteStyle: st };
}

// The columns a post is written with (nothing when there is no quote).
export function quoteLookColumns(l: QuoteLook): Record<string, unknown> {
  return l.quoteId ? { quote_id: l.quoteId, quote_style: l.quoteStyle } : {};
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

// The quote's line height, the app's headline line (mobile/src/theme.ts
// HEAD_LINE, held equal by a test).
export const QUOTE_LINE = 1.18;

// How tall the quote's box is on the card, in card points at size 1: the
// ONE measure the phone (moving it) and the server (keeping it on the card)
// both use, so a quote saved is a quote shown where it was put.
export function quoteBoxH(text: string): number {
  return (quoteSize(text) * QUOTE_LINE * Math.ceil(text.length / 26)) / CARD_POINT;
}

export const QUOTE_HINT = "Drag the quote to move it. Pinch to make it bigger or smaller.";

// Quotation marks around a quote wherever it is shown (Coach Yinka, Dec 26
// 2026: "add quotations to the begining and end of the quotes"). The list in
// quotes.ts keeps the words alone.
export function quoted(text: string): string {
  return `\u201c${text}\u201d`;
}
