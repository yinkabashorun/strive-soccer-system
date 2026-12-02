import { useEffect, useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { FeedKind } from "@shared/tracker";
import { cleanFeedTab } from "./social-view";

// THE TWO FEEDS on the Friends tab, Friends and Clubs (Coach Yinka, Nov 30
// 2026: like TikTok's Following and For You). The app remembers the last
// one chosen, on this phone (the way the one upgrade card remembers "Not
// now", src/UpgradeCard.tsx), and a post lands on the feed its audience
// reaches (app/post.tsx, landingTab). Read once from the phone's storage;
// a storage that cannot be read starts on Friends.
export const FEED_TAB_KEY = "strive.feed-tab";

let tab: FeedKind = "friends";
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const stored = cleanFeedTab(await AsyncStorage.getItem(FEED_TAB_KEY));
    if (stored !== tab) {
      tab = stored;
      emit();
    }
  } catch {
    // the phone's storage could not be read: Friends
  }
}

export function setFeedTab(next: FeedKind): void {
  loaded = true;
  if (next !== tab) {
    tab = next;
    emit();
  }
  void AsyncStorage.setItem(FEED_TAB_KEY, next).catch(() => undefined);
}

export function useFeedTab(): [FeedKind, (t: FeedKind) => void] {
  useEffect(() => {
    void load();
  }, []);
  const now = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => tab
  );
  return [now, setFeedTab];
}
