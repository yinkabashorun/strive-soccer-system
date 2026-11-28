import { useEffect, useState } from "react";
import { instagramReady } from "@/card-native";
import { FIXTURES } from "@/config";

// Is Instagram on this phone? It decides whether "Share to feed and
// Instagram" (the post screen) and "Share to Instagram" (a card made later)
// are offered (lib/elite/session-card.ts shareButtons, cardButtons).
//
// The example build (the simulator, the browser preview) has no Instagram
// and never shares anything; it says yes, so the buttons are pictured where
// a phone with Instagram shows them.
export function useInstagram(): boolean {
  const [on, setOn] = useState(FIXTURES);
  useEffect(() => {
    if (FIXTURES) return;
    void instagramReady().then(setOn);
  }, []);
  return on;
}
