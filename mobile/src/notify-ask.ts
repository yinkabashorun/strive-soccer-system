import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import { useRouter } from "expo-router";
import { prefsNow, setPref } from "./prefs";

// ASK EVERYONE TO TURN ON NOTIFICATIONS (Dec 30 2026, Coach Yinka: "have
// them turn notis on"; 19 of 285 players had them on, because the app only
// asked after a first post). A player whose phone does not allow them sees
// one screen (app/notify.tsx) when the app opens on Friends or Train.
// "Not now" puts it away for NOT_NOW_DAYS; a phone that said no in iOS gets
// the same screen with Open Settings, every SAID_NO_DAYS. Never on a phone
// that already allows them, never twice in one open.
import { nextAskAfter, notifyAskDue, type NotifyAskState } from "./notify-ask-rules";

export async function notifyState(): Promise<NotifyAskState> {
  if (Platform.OS !== "ios" || !Device.isDevice) return "on";
  const p = await Notifications.getPermissionsAsync().catch(() => null);
  if (!p) return "on";
  if (p.granted) return "on";
  return p.canAskAgain === false ? "settings" : "ask";
}

let shownThisOpen = false;
AppState.addEventListener("change", (s) => {
  if (s === "background") shownThisOpen = false;
});

// Called by Friends and Train. `hold` while another first-open screen is
// taking its turn (Who invited you?), so two screens never stack.
export function useNotifyAsk(ready: boolean, hold = false): void {
  const router = useRouter();
  useEffect(() => {
    if (!ready || hold || shownThisOpen) return;
    let live = true;
    const t = setTimeout(() => {
      void notifyState().then((state) => {
        if (!live || shownThisOpen) return;
        if (!notifyAskDue(state, prefsNow().notifyNextAsk, Date.now())) return;
        shownThisOpen = true;
        void setPref("notifyNextAsk", nextAskAfter(state, Date.now()));
        router.push({ pathname: "/notify", params: { s: state } });
      });
    }, 900);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [ready, hold, router]);
}
