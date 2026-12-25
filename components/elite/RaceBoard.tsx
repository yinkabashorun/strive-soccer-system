"use client";

import { useState } from "react";
import type { RaceView } from "@/lib/elite/club-race";
import { RACE_HOW_LINES, RACE_HOW_LINK, RACE_HOW_TITLE, RACE_LAST_WEEK, RACE_PER_PLAYER, leagueBadge, raceTitle } from "@/lib/elite/club-race-words";
import { ActionSheet } from "./ActionSheet";
import { Crest } from "./FreeAvatar";

// The weekly club race on a club's page on the website (114): the 5 clubs,
// most time per player first, your club in gold, the places that move up
// and the one that drops marked, the line under it. Every word is
// lib/elite/club-race-words.ts's, the file the iPhone app reads; the
// numbers come from the same server function (club-race-server.ts raceFor).
export function RaceBoard({ race }: { race: RaceView }) {
  const [how, setHow] = useState(false);
  return (
    <section className="mx-[18px] mt-3 rounded-[22px] bg-[#141414] px-[18px] pb-3 pt-[15px]" aria-label={raceTitle(race.state)}>
      <div className="flex items-center justify-between">
        <h2 className="text-[11px] font-bold uppercase tracking-[2.2px] text-white/60">{raceTitle(race.state)}</h2>
        <span className="rounded-full border border-gold px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[1px] text-gold">{leagueBadge(race.league)}</span>
      </div>
      {race.rows.length > 0 && (
        <ol className="mt-3 space-y-1.5">
          {race.rows.map((r) => (
            <li
              key={r.id}
              className={"flex min-h-[44px] items-center gap-2.5 rounded-[14px] px-2.5 py-1.5 " + (r.you ? "border border-gold bg-gold/10 text-gold" : "bg-[#1c1c1c]")}
              aria-label={`${r.place}. ${r.name}: ${r.time} ${RACE_PER_PLAYER}${r.zone === "up" ? ". Moving up" : r.zone === "down" ? ". Dropping" : ""}`}
            >
              <span className="w-4 text-center text-[14px] font-bold">{r.place}</span>
              <Crest club={r} size={28} />
              <span className="min-w-0 flex-1 truncate text-[14.5px] font-bold">{r.name}</span>
              <span className="w-3 text-center text-[12px]">{r.zone === "up" ? "▲" : r.zone === "down" ? "▼" : ""}</span>
              <b className="font-display text-[20px] font-black leading-none">{r.time}</b>
            </li>
          ))}
        </ol>
      )}
      {race.rows.length > 0 && (
        <div className="mt-2 space-y-0.5 text-[12.5px]">
          {race.upLine && <p className="text-gold">{race.upLine}</p>}
          {race.downLine && <p className="text-white/60">{race.downLine}</p>}
        </div>
      )}
      <p className="mt-3 text-[15px] font-semibold">{race.line}</p>
      {race.last && (
        <p className="mt-1.5 text-[13px] text-white/60">
          {RACE_LAST_WEEK}: {race.last}
        </p>
      )}
      <button type="button" onClick={() => setHow(true)} className="mt-1 flex min-h-[44px] items-center text-[13.5px] font-semibold text-white/70">
        {RACE_HOW_LINK}
      </button>
      {how && (
        <ActionSheet label={RACE_HOW_TITLE} title={RACE_HOW_TITLE} onClose={() => setHow(false)}>
          <div className="space-y-3 px-[22px] pb-4">
            {RACE_HOW_LINES.map((line) => (
              <p key={line} className="text-[15px] leading-relaxed text-white/80">
                {line}
              </p>
            ))}
          </div>
        </ActionSheet>
      )}
    </section>
  );
}
