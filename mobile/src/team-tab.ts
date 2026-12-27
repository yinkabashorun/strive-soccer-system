import { useEffect, useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ClubsSegment } from "@shared/official-teams";

// THE SWITCH AT THE TOP OF THE TEAM TAB, "Team · Crews" (Coach Yinka, Dec
// 27 2026). Opens on the team the first time; the app remembers the last
// side chosen on this phone, the way the Week tab remembers its board
// (src/board-tab.ts). A storage that cannot be read starts on the team.
export const TEAM_TAB_KEY = "strive.team-tab";

let tab: ClubsSegment = "official";
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(TEAM_TAB_KEY);
    const stored: ClubsSegment = raw === "crews" ? "crews" : "official";
    if (stored !== tab) {
      tab = stored;
      emit();
    }
  } catch {
    // the phone's storage could not be read: the team
  }
}

export function setTeamTab(next: ClubsSegment): void {
  loaded = true;
  if (next !== tab) {
    tab = next;
    emit();
  }
  void AsyncStorage.setItem(TEAM_TAB_KEY, next).catch(() => undefined);
}

export function useTeamTab(): [ClubsSegment, (t: ClubsSegment) => void] {
  useEffect(() => {
    void load();
  }, []);
  const now = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => tab,
  );
  return [now, setTeamTab];
}
