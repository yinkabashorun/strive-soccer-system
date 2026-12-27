import { useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { APP_API } from "@shared/app-contract";
import { api } from "@/api/client";
import { queryClient } from "@/api/queryClient";
import { teamDrillKeys } from "@/api/team-drills";
import { outcomeOf, parseTicks, queueTick, retryDelayMs, settle, type Tick } from "@/outbox-core";

// THE TEAM DRILLS' OUTBOX (117): a Done on one of the coach's drills is kept
// on this phone and sent until the server answers, the same rules as a
// session's ticks (lib/elite/tick-outbox.ts, src/outbox.ts): it survives
// the app being closed with no signal, and it is sent when made, when the
// app opens or comes back to the front, and on a timer while anything is
// still waiting. A team drill is only ever marked done, never undone.
// `clock`: a training clock was running on this phone when the drill was
// done, so the server leaves the minutes to the clock (never counted twice).
export const TEAM_OUTBOX_KEY = "strive.team-outbox.v1";

type TeamTick = Tick & { clock?: boolean };

let ticks: TeamTick[] = [];
let loaded = false;
let sending = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const save = () => void AsyncStorage.setItem(TEAM_OUTBOX_KEY, JSON.stringify(ticks)).catch(() => undefined);

export function parseTeamTicks(raw: string | null): TeamTick[] {
  const clocks = new Map<string, boolean>();
  try {
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(v)) for (const t of v) if (t && typeof t.id === "string" && t.clock === true) clocks.set(t.id, true);
  } catch {
    /* parseTicks reads nothing either */
  }
  return parseTicks(raw)
    .filter((t) => t.completed)
    .map((t) => (clocks.get(t.id) ? { ...t, clock: true } : t));
}

// Done on this phone, not yet confirmed by the server.
export function useTeamTicks(): readonly TeamTick[] {
  return useSyncExternalStore(subscribe, () => ticks, () => ticks);
}

export async function loadTeamOutbox(): Promise<void> {
  if (loaded) return;
  loaded = true;
  const stored = parseTeamTicks(await AsyncStorage.getItem(TEAM_OUTBOX_KEY).catch(() => null));
  const made = new Set(ticks.map((t) => t.id));
  ticks = [...stored.filter((t) => !made.has(t.id)), ...ticks];
  emit();
  void sendTeamOutbox();
}

export function doneTeamDrill(id: string, seconds: number, clock: boolean): void {
  const queued = queueTick(ticks, id, true, Date.now(), seconds) as TeamTick[];
  ticks = queued.map((t) => (t.id === id && clock ? { ...t, clock: true } : t));
  save();
  emit();
  void sendTeamOutbox();
}

export async function clearTeamOutbox(): Promise<void> {
  ticks = [];
  if (timer) clearTimeout(timer);
  timer = null;
  emit();
  await AsyncStorage.removeItem(TEAM_OUTBOX_KEY).catch(() => undefined);
}

export async function sendTeamOutbox(): Promise<void> {
  if (sending) return;
  sending = true;
  if (timer) clearTimeout(timer);
  timer = null;
  try {
    for (;;) {
      const next = ticks[0];
      if (!next) return;
      try {
        await api(APP_API.freeTeamDrills, { method: "POST", body: { do: "done", id: next.id, seconds: next.seconds ?? null, clock: next.clock === true } });
        ticks = settle(ticks, next, "saved") as TeamTick[];
      } catch (e) {
        const outcome = outcomeOf((e as { status?: number })?.status ?? 0);
        ticks = settle(ticks, next, outcome) as TeamTick[];
        if (outcome === "retry") {
          save();
          emit();
          timer = setTimeout(() => void sendTeamOutbox(), retryDelayMs(next.tries));
          return;
        }
      }
      save();
      emit();
      void queryClient.invalidateQueries({ queryKey: teamDrillKeys.mine });
      void queryClient.invalidateQueries({ queryKey: ["free"] });
    }
  } finally {
    sending = false;
  }
}

if (Platform.OS !== "web") {
  AppState.addEventListener("change", (s) => {
    if (s === "active") void sendTeamOutbox();
  });
}
