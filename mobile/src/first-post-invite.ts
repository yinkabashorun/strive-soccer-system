import AsyncStorage from "@react-native-async-storage/async-storage";
import { firstPostInvite } from "./social-view";

// "Show your squad. Send my link." under a player's first post, ONCE EVER
// on this phone (Coach Yinka, Nov 30 2026: the quieter invite, no new
// screen, nothing pops up). The rule is social-view.ts firstPostInvite;
// this is the phone's memory that it was shown. A storage that cannot be
// read never shows it (better silent than said twice).
export const FIRST_POST_INVITE_KEY = "strive.first-post-invite";

export async function claimFirstPostInvite(i: { justPosted: boolean; ownPosts: number }): Promise<boolean> {
  if (!i.justPosted) return false;
  let seen = true;
  try {
    seen = (await AsyncStorage.getItem(FIRST_POST_INVITE_KEY)) !== null;
  } catch {
    return false;
  }
  if (!firstPostInvite({ ...i, seen })) return false;
  await AsyncStorage.setItem(FIRST_POST_INVITE_KEY, String(Date.now())).catch(() => undefined);
  return true;
}
