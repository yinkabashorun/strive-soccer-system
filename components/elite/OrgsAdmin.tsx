"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { closeMessageReportAction, removeOrgAction, verifyOrgAction } from "@/lib/elite/official-teams-actions";
import { OFFICIAL_WORDS, ORG_EARNS_LINE } from "@/lib/elite/official-teams";
import type { StaffOrgs } from "@/lib/elite/official-teams-server";

// CLUBS (103) on /coach/free, for Strive staff. Any account can start a club
// in the app; nothing here groups teams by hand. Verify a real club in one
// tap: it gets the verified mark and its partner code (players on its teams
// get 10% off Strive Elite; the club is paid for each paid month). Unverify
// takes both off for new players. Remove ends the club and its teams.
export function OrgsAdmin({ data }: { data: StaffOrgs }) {
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  function act(run: () => Promise<{ ok: true; line?: string } | { ok: false; error: string }>) {
    setError(null);
    setNote(null);
    start(async () => {
      const res = await run();
      if (!res.ok) return setError(res.error);
      if (res.line) setNote(res.line);
      router.refresh();
    });
  }

  return (
    <section className="elite-card mt-8 max-w-2xl p-5">
      <h2 className="font-display text-2xl font-black uppercase">Clubs</h2>
      <p className="mt-1 text-sm text-white/60">
        A club director starts a club in the app and sends its code to the coaches. Each coach makes a team with it. Verify only a real club. {ORG_EARNS_LINE}
      </p>
      {!data.available ? (
        <p className="mt-4 text-sm text-white/70">{OFFICIAL_WORDS.notReady}</p>
      ) : data.orgs.length === 0 ? (
        <p className="mt-4 text-sm text-white/70">No clubs yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {data.orgs.map((o) => (
            <li key={o.id} className="rounded-xl border border-white/[0.08] p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">
                  {o.name}
                  {o.verified ? <span className="ml-2 text-xs text-accent">Verified</span> : null}
                  {o.ended ? <span className="ml-2 text-xs text-white/50">Removed</span> : null}
                </span>
                <span className="text-xs text-white/60">
                  Code {o.code}
                  {o.partnerCode ? ` · Partner code ${o.partnerCode}` : ""}
                </span>
              </div>
              <p className="mt-1 text-xs text-white/60">
                Director: {o.director ? `${o.director.name} (${o.director.email})` : "none"} · {o.teams.length} teams · {o.players} players
              </p>
              {o.teams.length ? <p className="mt-1 text-xs text-white/50">{o.teams.map((t) => `${t.name} (${t.players})`).join(", ")}</p> : null}
              {!o.ended ? (
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => act(() => verifyOrgAction(o.id, !o.verified))}
                    className="h-10 rounded-xl bg-bone px-4 text-sm font-bold text-black disabled:opacity-50"
                  >
                    {o.verified ? "Unverify" : "Verify"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (confirm(`Remove ${o.name}? Its teams end.`)) act(() => removeOrgAction(o.id));
                    }}
                    className="h-10 rounded-xl border border-white/20 px-4 text-sm disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {data.reported.length ? (
        <div className="mt-6">
          <h3 className="font-display text-lg font-black uppercase">Reported coach messages</h3>
          <ul className="mt-2 space-y-2">
            {data.reported.map((r) => (
              <li key={r.id} className="rounded-xl border border-white/[0.08] p-3 text-sm">
                <p className="text-white/60">
                  {r.team} · {r.reports} {r.reports === 1 ? "report" : "reports"}
                </p>
                <p className="mt-1">{r.body}</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={busy} onClick={() => act(() => closeMessageReportAction(r.id, true))} className="h-9 rounded-xl bg-bone px-3 font-bold text-black">
                    Remove the message
                  </button>
                  <button type="button" disabled={busy} onClick={() => act(() => closeMessageReportAction(r.id, false))} className="h-9 rounded-xl border border-white/20 px-3">
                    No action
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {note ? <p className="mt-3 text-sm text-white/80">{note}</p> : null}
      {error ? <p className="mt-3 text-sm text-red-400">{error}</p> : null}
    </section>
  );
}
