import { useEffect, useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { cleanBoardTab, type BoardTab } from "@shared/discovery";

// THE TWO BOARDS on the Week tab, "Friends · Everyone" (Coach Yinka, Dec 7
// 2026: "add a public leaderboard too"). The app remembers the last one
// chosen on this phone, the way the Friends tab remembers its feed
// (src/feed-tab.ts). Read once from the phone's storage; a storage that
// cannot be read starts on Friends.
export const BOARD_TAB_KEY = "strive.board-tab";

let tab: BoardTab = "friends";
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const stored = cleanBoardTab(await AsyncStorage.getItem(BOARD_TAB_KEY));
    if (stored !== tab) {
      tab = stored;
      emit();
    }
  } catch {
    // the phone's storage could not be read: Friends
  }
}

export function setBoardTab(next: BoardTab): void {
  loaded = true;
  if (next !== tab) {
    tab = next;
    emit();
  }
  void AsyncStorage.setItem(BOARD_TAB_KEY, next).catch(() => undefined);
}

export function useBoardTab(): [BoardTab, (t: BoardTab) => void] {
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
  return [now, setBoardTab];
}
