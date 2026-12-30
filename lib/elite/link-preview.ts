// WHAT A SHARED LINK LOOKS LIKE (Coach Yinka, Dec 1 2026: "when sharing the
// strive pro link. it needs to have the same level display as it does in
// the app. and thats with sharing any link. also change the link names from
// strive elite to Strive Soccer").
//
// Every link the app hands a player to share opens a card in iMessage,
// Instagram and WhatsApp drawn the way the app is: black, STRIVE SOCCER in
// gold, the headline face, one line, a real drill still. One set of words
// per kind of link, here, so the page's title and the picture can never
// say different things. The picture is drawn by app/api/og/card (and the
// invite's by app/api/og/invite, from lib/elite/invite-preview.ts).
//
// Only a first name is ever said (the same each page already shows anyone
// with the link), never a photo of a player or a last name. Pure.

import { AFFILIATE_COMMISSION_CENTS, AFFILIATE_DISCOUNT_PERCENT } from "./affiliate";

export const SITE_NAME = "Strive Soccer";
export const APP_LINE = "Train, post it, and see who puts in more work.";

export type LinkKind = "app" | "pro" | "parent" | "partners";

export type LinkPreview = {
  // the link's title, and the big words on the picture
  title: string;
  head: string;
  // the line under it
  description: string;
  // the small gold word above the headline
  eyebrow: string;
  // the photo on the picture: a drill still (public/drills/posters), or
  // og-<name> for a photo in public/og
  still: string;
};

export function linkPreview(kind: LinkKind, first?: string | null): LinkPreview {
  const name = (first ?? "").trim();
  if (kind === "parent") {
    return {
      title: name ? `${name} asked for Strive Elite` : "Strive Elite on Strive Soccer",
      head: name ? `${name} asked for Strive Elite` : "Strive Elite",
      description: "A new week of training every Monday, built around your player. Every drill on video.",
      eyebrow: "STRIVE ELITE",
      still: "og-parent-cones",
    };
  }
  if (kind === "partners") {
    // The partners page, /partners (Dec 3 2026, Coach Yinka: "change the
    // cover for just the affiliate link"). Its own card, not Strive Elite's.
    const per = `$${(AFFILIATE_COMMISSION_CENTS / 100).toFixed(2)}`;
    return {
      title: `Get paid ${per} a month for every player you bring`,
      head: `Get paid ${per} a month for every player you bring`,
      description: `Share your code. Your players get ${AFFILIATE_DISCOUNT_PERCENT}% off Strive Elite. You get paid every month they stay.`,
      eyebrow: "STRIVE PARTNERS",
      still: "og-partners-juggle",
    };
  }
  if (kind === "pro") {
    return {
      title: "Strive Elite on Strive Soccer",
      head: "A week built around your game",
      description: "A new week every Monday. Every drill on video. Courses for speed, strength and your weak foot.",
      eyebrow: "STRIVE ELITE",
      // Coach Yinka's own chest-control photo (Dec 30 2026, his pick)
      still: "og-pro-chest",
    };
  }
  return {
    title: SITE_NAME,
    head: "Train. Post it. Compete.",
    description: APP_LINE,
    eyebrow: "STRIVE SOCCER",
    still: "og-app-sprint",
  };
}

// The picture's address. The parent link carries its own code, so the
// picture can name the player who asked; nothing else rides along.
export function linkPreviewImage(kind: LinkKind, code?: string | null): string {
  const q = new URLSearchParams({ kind });
  if (kind === "parent" && code) q.set("code", code);
  return `/api/og/card?${q.toString()}`;
}

// The metadata a page gives its link: title, line, picture, and the site's
// name, for iMessage (Open Graph) and X (the large card).
export function linkMetadata(p: { title: string; description: string }, image: string) {
  const img = { url: image, width: 1200, height: 630, alt: p.title };
  return {
    title: p.title,
    description: p.description,
    openGraph: { title: p.title, description: p.description, type: "website" as const, siteName: SITE_NAME, images: [img] },
    twitter: { card: "summary_large_image" as const, title: p.title, description: p.description, images: [image] },
  };
}
