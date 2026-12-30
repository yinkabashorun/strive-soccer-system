import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useRouter } from "expo-router";
import type { AppBootstrap } from "@shared/app-contract";
import { keys } from "@/api/queries";
import { queryClient } from "@/api/queryClient";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { confirmUpgrade, rereadMe, startUpgrade } from "@/api/free";
import { openHome } from "@/go-home";
import { openInSafari } from "@/links";
import { hasTrain } from "@/navigation";

// START STRIVE ELITE, one piece for every button that starts it (the offer,
// and "Keep Strive Elite" on Week once a free month ends, Dec 1 2026).
//
// The server makes or reuses this account's own Strive Elite row and answers
// with the card checkout's address, which opens in Safari (a purchase
// outside the app, Nov 29 2026). Coming back to the app asks the server
// whether it was paid and reads this account again; a paid one opens
// Train, an unpaid one stays where it was.
// under the button once the checkout is open in Safari
export const SAFARI_LINE = "Finish in Safari, then come back here. Strive Elite turns on by itself.";

export function useStartPro() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // true once the checkout is open in Safari: coming back to the app checks it
  const [inSafari, setInSafari] = useState(false);

  async function start() {
    setError(null);
    setBusy(true);
    try {
      const res = await startUpgrade();
      // THE QUIZ BEFORE THE 3 FREE DAYS (Coach Yinka, Dec 12 2026): an
      // account that has not answered it opens it now; the offer after it
      // starts the checkout, and the week is built the moment the card is in.
      if (!res.ok && res.needsQuiz) return router.push("/onboarding");
      if (!res.ok) return setError(res.error);
      await openInSafari(res.url);
      setInSafari(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!inSafari) return;
    const back = async () => {
      await confirmUpgrade().catch(() => null);
      await rereadMe();
      if (hasTrain(queryClient.getQueryData<AppBootstrap>(keys.me)?.state)) openHome(router);
    };
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void back().catch(() => undefined);
    });
    return () => sub.remove();
  }, [inSafari, router]);

  return { start, busy, error, inSafari };
}
