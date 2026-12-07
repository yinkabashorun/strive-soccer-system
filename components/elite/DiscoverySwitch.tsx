"use client";

import { useState, useTransition } from "react";
import { setDiscoverable } from "@/lib/elite/discovery-actions";
import { DISCOVERY_DETAIL, DISCOVERY_ROW } from "@/lib/elite/discovery";
import { cn } from "@/lib/utils";

// "Show me in search and on the leaderboard" (lib/elite/discovery.ts), in the
// free app's Settings on the website. Drawn the way the notification choices
// are (NoticeChoices.tsx): one switch, every tap saves at once, a save that
// does not go through puts the switch back and says so in one line. Not drawn
// at all until migration 101 is applied (the page passes no switch).
export function DiscoverySwitch({ on: start }: { on: boolean }) {
  const [on, setOn] = useState(start);
  const [error, setError] = useState<string | null>(null);
  const [pending, run] = useTransition();

  function flip() {
    const want = !on;
    setError(null);
    setOn(want);
    run(async () => {
      const saved = await setDiscoverable(want);
      if (saved.ok) setOn(saved.on);
      else {
        setOn(!want);
        setError(saved.error);
      }
    });
  }

  return (
    <div>
      <button role="switch" aria-checked={on} disabled={pending} onClick={flip} className="flex min-h-[56px] w-full items-center gap-4 p-4 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-bone">{DISCOVERY_ROW}</span>
          <span className="mt-0.5 block text-sm text-white/60">{DISCOVERY_DETAIL}</span>
        </span>
        <span className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-accent" : "bg-white/15")}>
          <span className={cn("absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform", on ? "translate-x-[22px]" : "translate-x-0.5")} />
        </span>
      </button>
      {error && (
        <p role="alert" className="p-4 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
