"use client";

import { useState } from "react";
import { PICK_EVENT } from "@/lib/elite/application-bar";

// One tap about their own player (Jan 1 2027, Coach Yinka: "Make the page
// more sticky"): pick the weak spot, see a drill for it. The clips are four
// of the app's own, cut short and small, and nothing is fetched until a
// tap. Nothing is saved: the quiz asks the player properly.
const PICKS = [
  { id: "weak", label: "Weak foot", drill: "Weak foot pop and juggle" },
  { id: "touch", label: "First touch", drill: "2 touch ball mastery" },
  { id: "speed", label: "Speed", drill: "Kneel and drive" },
  { id: "strength", label: "Strength", drill: "Split squat" },
] as const;

export function WeakSpotPick({ v }: { v: number }) {
  const [id, setId] = useState<(typeof PICKS)[number]["id"] | null>(null);
  const pick = PICKS.find((p) => p.id === id);
  return (
    <div>
      <h2 className="text-[26px] font-bold leading-tight text-white">What holds your player back most?</h2>
      <div className="mt-4 grid grid-cols-2 gap-2.5" role="group" aria-label="Pick one">
        {PICKS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === id}
            onClick={() => {
              setId(p.id);
              window.dispatchEvent(new Event(PICK_EVENT));
            }}
            className={
              "h-[54px] rounded-xl border text-[16px] font-semibold transition-colors " +
              (p.id === id ? "border-[#c8a858] bg-[#c8a858]/15 text-white" : "border-white/15 bg-white/[0.06] text-white/90")
            }
          >
            {p.label}
          </button>
        ))}
      </div>
      {pick && (
        <div className="mt-4 flex items-center gap-4 rounded-2xl bg-white/[0.06] p-3" aria-live="polite">
          <video
            key={pick.id}
            src={`/pro/pick-${pick.id}.mp4?v=${v}`}
            poster={`/pro/pick-${pick.id}.jpg?v=${v}`}
            autoPlay
            muted
            loop
            playsInline
            className="aspect-[9/16] w-[42%] shrink-0 rounded-xl bg-black object-cover"
          />
          <div>
            <p className="text-[13px] font-semibold text-[#d8bd78]">{pick.label}</p>
            <p className="mt-1 text-[19px] font-bold leading-tight text-white">{pick.drill}</p>
            <p className="mt-2 text-[15px] leading-snug text-white/75">
              One of the drills in the app. Tell us in the quiz, and your player&apos;s first week goes after it.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
