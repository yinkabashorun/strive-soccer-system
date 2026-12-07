import Link from "next/link";
import type { AppClubCoachView } from "@/lib/elite/app-contract";
import { COACH_PERIODS, COACH_VIEW_EMPTY, sessionsWord } from "@/lib/elite/club-coaches";
import { FreeAvatar } from "./FreeAvatar";

// THE COACH VIEW on the website (lib/elite/club-coaches.ts), for a club's
// coaches (/log/club/[id]/coach) and Strive staff (/coach/free/club/[id]):
// the same read-only table the iPhone app shows. Every member, their timed
// training in the period and the last day they trained. Never a training
// photo, a post, a note or props; a row opens nothing.
export function ClubCoachView({ view, base }: { view: AppClubCoachView; base: string }) {
  const t = view.totals;
  return (
    <div className="px-[18px] pb-10">
      <h1 className="font-display text-[40px] font-black uppercase leading-[0.92]">{view.name}</h1>
      <p className="mt-2 text-[13.5px] text-white/70">{view.line}</p>

      <div className="mt-4 inline-flex rounded-xl bg-[#141414] p-1" role="tablist" aria-label="Period">
        {COACH_PERIODS.map((p) => (
          <Link
            key={p.id}
            href={p.id === "week" ? base : `${base}?period=four`}
            role="tab"
            aria-selected={view.period === p.id}
            className={
              "inline-flex min-h-[44px] items-center rounded-lg px-4 text-[14px] font-semibold " +
              (view.period === p.id ? "bg-bone text-black" : "text-white/70")
            }
          >
            {p.label}
          </Link>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat big={String(t.players)} small={t.players === 1 ? "player" : "players"} />
        <Stat big={String(t.trained)} small="trained" />
        <Stat big={t.total} small="total time" />
        <Stat big={t.perPlayer} small="per player" />
      </div>

      {view.rows.length === 0 ? (
        <p className="py-10 text-center text-[14px] text-white/60">{COACH_VIEW_EMPTY}</p>
      ) : (
        <ul className="mt-4">
          {view.rows.map((r) => (
            <li key={r.id} className="flex min-h-[72px] items-center gap-3 border-b border-white/[0.08] py-2">
              <FreeAvatar photo={r.photo} initials={r.initials} size={44} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[15.5px] font-bold">{r.name}</span>
                  <span className="shrink-0 text-[14px] tabular-nums text-bone">
                    {r.minutes > 0 ? `${sessionsWord(r.sessions)} · ${r.time}` : r.time}
                  </span>
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(r.share * 100)}%` }} />
                </span>
                <span className="mt-1 block text-[12.5px] text-white/60">{r.last}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Stat({ big, small }: { big: string; small: string }) {
  return (
    <div className="rounded-[16px] bg-[#141414] px-3 py-3 text-center">
      <div className="font-display text-[24px] font-black tabular-nums">{big}</div>
      <div className="mt-0.5 text-[11.5px] uppercase tracking-[0.12em] text-white/60">{small}</div>
    </div>
  );
}
