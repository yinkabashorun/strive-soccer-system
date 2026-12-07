"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addClubCoachAction, removeClubCoachAction } from "@/lib/elite/club-coaches-actions";
import { CLUB_COACHES_MAX, COACHES_OFF } from "@/lib/elite/club-coaches";
import type { StaffClubCoaches } from "@/lib/elite/club-coaches-server";

// The Club coaches card on /coach/free (102): Strive staff add a partner
// club's coach to that club, by the coach's exact email or @username (the
// coach makes a free account in the app first), and remove one. A club's
// captain can never do this. Each club's coach view opens from here.
export function ClubCoachesAdmin({ data }: { data: StaffClubCoaches }) {
  const router = useRouter();
  const [club, setClub] = useState("");
  const [handle, setHandle] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  function act(run: () => Promise<{ ok: true; line?: string } | { ok: false; error: string }>, then?: () => void) {
    setError(null);
    setNote(null);
    start(async () => {
      const res = await run();
      if (!res.ok) return setError(res.error);
      if (res.line) setNote(res.line);
      then?.();
      router.refresh();
    });
  }

  const live = data.clubs.filter((c) => !c.ended);
  const coached = data.clubs.filter((c) => c.coaches.length > 0);

  return (
    <section className="elite-card mt-8 max-w-2xl p-5">
      <h2 className="font-display text-2xl font-black uppercase">Club coaches</h2>
      <p className="mt-1 text-sm text-white/60">
        A partner club&apos;s coach sees the club&apos;s timed training: each player&apos;s time, sessions and last day trained. Never their training
        photos or posts. The coach makes a free account in the app first. {CLUB_COACHES_MAX} coaches a club at most. Captains cannot add
        coaches.
      </p>

      {!data.available ? (
        <p className="mt-4 text-sm text-white/70">{COACHES_OFF}</p>
      ) : (
        <>
          <form
            className="mt-4 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!club) return setError("Pick a club.");
              act(() => addClubCoachAction(club, handle), () => setHandle(""));
            }}
          >
            <select
              value={club}
              onChange={(e) => setClub(e.target.value)}
              aria-label="Club"
              className="h-11 min-w-[180px] rounded-xl bg-[#141414] px-3 text-[15px]"
            >
              <option value="">Pick a club</option>
              {live.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="Coach's email or @username"
              aria-label="Coach's email or @username"
              className="h-11 min-w-[220px] flex-1 rounded-xl bg-[#141414] px-3 text-[16px]"
            />
            <button type="submit" disabled={busy} className="h-11 rounded-xl bg-bone px-5 text-[15px] font-bold text-black disabled:opacity-50">
              Add
            </button>
          </form>
          {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
          {note && <p className="mt-2 text-sm text-white/80">{note}</p>}

          {coached.length === 0 ? (
            <p className="mt-4 text-sm text-white/60">No club has a coach yet.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {coached.map((c) => (
                <li key={c.id} className="rounded-xl bg-[#101010] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">
                      {c.name}
                      {c.ended ? <span className="ml-2 text-xs text-white/50">Ended</span> : null}
                    </span>
                    <Link href={`/coach/free/club/${c.id}`} className="inline-flex min-h-[44px] items-center text-sm text-bone underline">
                      Coach view
                    </Link>
                  </div>
                  <ul className="mt-1 space-y-1">
                    {c.coaches.map((k) => (
                      <li key={k.id} className="flex items-center justify-between gap-2 text-sm">
                        <span className="text-white/80">
                          {k.name || "No name"} <span className="text-white/50">{k.email}</span>
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => act(() => removeClubCoachAction(c.id, k.id))}
                          className="min-h-[44px] px-2 text-white/70 underline disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
