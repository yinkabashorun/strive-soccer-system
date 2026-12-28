import type { RefObject } from "react";
import { cardKey, instagramWay, rememberSaved, savedAlready, type QuoteStyle } from "@shared/session-card";
import { makeCardFile, saveCard, shareMore, shareToStory } from "@/card-native";
import { FIXTURES, META_APP_ID } from "@/config";
import { loadPrefs, setPref } from "@/prefs";
import type { CardView } from "@/SessionCard";

// MAKE THE CARD'S PICTURE, SAVE IT TO PHOTOS, AND (when asked) SEND IT ON TO
// INSTAGRAM. One place for both screens that share a card: the post screen
// the moment a post is up (app/post.tsx), and a card made later
// (app/card.tsx).
//
// EVERY SHARE SAVES FIRST ("every time you post it must save to camera
// roll"), ONCE PER CARD VERSION: the same photo with the same quote and the
// same line is never saved twice (the versions kept on this phone,
// prefs.cardsSaved). The iPhone asks for add-only access at the first save
// with our sentence (app.json NSPhotoLibraryAddUsageDescription). A no
// never stops the share.
//
// INSTAGRAM (lib/elite/session-card.ts instagramWay): with a Meta app ID in
// the build it opens on a new story with the card filling it; with none,
// the phone's own share sheet opens with the card. An Instagram that will
// not open falls back to the share sheet.
//
// What comes back: "saved" (in Photos now), "already" (this phone saved
// this version before), "refused" (the phone said no to Photos), "failed"
// (the picture could not be made or saved). The example build (the
// simulator, the browser preview) captures, saves and shares nothing and
// answers "saved".
export type Shared = "saved" | "already" | "refused" | "failed";

export async function shareCard(o: {
  view: RefObject<CardView | null>;
  photoKey: string;
  quoteId: string | null;
  line: string | null;
  // where the quote sits and how it looks: a moved quote is a new card
  style?: QuoteStyle | null;
  // the small photo's corner: a moved photo is a new card too
  corner?: string;
  instagram: boolean;
}): Promise<Shared> {
  if (FIXTURES) return "saved";
  let file: string;
  try {
    file = await makeCardFile(o.view);
  } catch {
    return "failed";
  }
  const key = cardKey(o.photoKey, o.quoteId, o.line, o.style ?? null) + (o.corner && o.corner !== "tr" ? `|${o.corner}` : "");
  const kept = await saveOnce(key, file);
  if (o.instagram) {
    if (instagramWay(META_APP_ID) === "story" && META_APP_ID) await shareToStory(file, META_APP_ID).catch(() => shareMore(file));
    else await shareMore(file);
  }
  return kept;
}

async function saveOnce(key: string, file: string): Promise<Shared> {
  const p = await loadPrefs();
  const kept = Array.isArray(p.cardsSaved) ? p.cardsSaved : [];
  if (savedAlready(kept, key)) return "already";
  const r = await saveCard(file);
  if (r === "saved") await setPref("cardsSaved", rememberSaved(kept, key));
  return r;
}

// THE CREW'S STORY CARD (src/CrewInviteCard.tsx, 120): the same picture,
// the same save once (keyed by the crew and what is on the card) and the
// same way to Instagram. "Save to Photos" alone is instagram: false.
export async function shareCrewCard(o: { view: RefObject<CardView | null>; key: string; instagram: boolean }): Promise<Shared> {
  if (FIXTURES) return "saved";
  let file: string;
  try {
    file = await makeCardFile(o.view);
  } catch {
    return "failed";
  }
  const kept = await saveOnce(`crew|${o.key}`, file);
  if (o.instagram) {
    if (instagramWay(META_APP_ID) === "story" && META_APP_ID) await shareToStory(file, META_APP_ID).catch(() => shareMore(file));
    else await shareMore(file);
  }
  return kept;
}
