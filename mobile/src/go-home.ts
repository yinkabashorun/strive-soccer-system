import type { Href, useRouter } from "expo-router";
import type { AppBootstrap } from "@shared/app-contract";
import { keys } from "@/api/queries";
import { queryClient } from "@/api/queryClient";
import { areaFor, areaHome, hasTrain, homeOf } from "@/navigation";

// A step that is finished leaves for the app's first screen, and takes the
// steps before it off the stack: after "Start my week" there is no offer
// to swipe back to, and after a payment there is no offer left on screen.
//
// Why a screen has to do this itself: the gatekeeper (app/_layout.tsx)
// only moves someone who is OUTSIDE their area, and the week's set-up and
// the offer are both inside the free app's area too (they open again from
// the Week tab). So once the account is read again and belongs in the free
// app, nothing else would move them. Found by the simulator Nov 25 2026:
// "Start my week" saved, the button turned into "Save", and the player was
// left on the same screen.
//
// Call it after rereadMe(): it reads who this is from what was just read.
export function openHome(router: Pick<ReturnType<typeof useRouter>, "canDismiss" | "dismissAll" | "replace">): void {
  const state = queryClient.getQueryData<AppBootstrap>(keys.me)?.state;
  if (router.canDismiss()) router.dismissAll();
  router.replace(homeOf(state) as Href);
}

// THE PHOTO AND @USERNAME ARE DONE: on to wherever this account belongs
// now (the free app, the app, or a member's door and quiz). profile-setup
// is allowed in the app and the free app (it opens again from Settings), so
// once both are saved the gatekeeper sees someone already inside their area
// and moves nobody: the photo screen stayed on screen and Next did nothing
// a player could see. Coach Yinka on build 18, Dec 2 2026: "at the sign up
// the profile pic got frozen i couldnt continue". Call it after the account
// was read again.
export function openArea(router: Pick<ReturnType<typeof useRouter>, "canDismiss" | "dismissAll" | "replace">): void {
  const me = queryClient.getQueryData<AppBootstrap>(keys.me);
  const area = areaFor(true, me?.state, me?.profileSetup, me?.emailConfirm);
  if (!area || area === "profile") return; // still owed or still reading: stay
  if (router.canDismiss()) router.dismissAll();
  router.replace(areaHome(area, hasTrain(me?.state)) as Href);
}

// A POST WENT UP: straight to the Friends feed, where the player's own post
// is at the top (Coach Yinka, Nov 28 2026). The post screen, and a finished
// session's screen under it, come off the stack; whichever tab posting
// started from, the player lands on Friends. src/just-posted.ts tells the
// tab a post just went up.
export const FEED = "/(free)/friends" as Href;
export function openFeed(router: Pick<ReturnType<typeof useRouter>, "canDismiss" | "dismissAll" | "navigate">): void {
  if (router.canDismiss()) router.dismissAll();
  router.navigate(FEED);
}

// KID MODE (116, lib/elite/kid-mode.ts): a kid account has no Friends tab,
// so a post lands on their own You, where their photos are (seen by them
// alone).
export const KID_HOME_AFTER_POST = "/(free)/me" as Href;
export function openKidHome(router: Pick<ReturnType<typeof useRouter>, "canDismiss" | "dismissAll" | "navigate">): void {
  if (router.canDismiss()) router.dismissAll();
  router.navigate(KID_HOME_AFTER_POST);
}
