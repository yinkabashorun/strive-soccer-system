import { useEffect, useRef } from "react";
import { useRouter, type Href } from "expo-router";
import { useZip } from "@/api/suggestions";

// THE ZIP POP-UP (111): for a player in the free app (Strive Elite on top of it
// too) whose zip code is not set, the sheet opens by itself when the app
// opens (app/friend/zip.tsx). It is due by the server's word only
// (lib/elite/suggestions.ts zipPromptDue), so a server before 111 never shows
// it; it comes back on every opening until the player saves a zip, taps
// "Remind me tomorrow" (24 hours) or "Never". Mounted in the free app's tabs
// only, so never for a coach, and the server answers a coach "not available"
// too. Once a visit at most: closing the app and opening it again asks again.
export function ZipPrompt() {
  const router = useRouter();
  const zip = useZip();
  const asked = useRef(false);
  const due = zip.data?.due === true;
  useEffect(() => {
    if (!due || asked.current) return;
    asked.current = true;
    // a moment after the tabs are drawn, so the sheet slides over them
    const t = setTimeout(() => router.push("/friend/zip?mode=ask" as Href), 600);
    return () => clearTimeout(t);
  }, [due, router]);
  return null;
}
