"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { resolveCrewMessageReport } from "@/lib/elite/crew-chat-actions";
import { crewReasonLabel, type ReportedCrewMessage } from "@/lib/elite/crew-chat";

// Reported comments, waiting for a coach (105): who wrote it, what it says,
// whose post it is on, who reported it and why. Remove the message or No
// action. Nothing here is shown to the player who reported it or to the
// one who wrote it.
export function CrewMessageReports({ reports }: { reports: ReportedCrewMessage[] }) {
  const router = useRouter();
  const [done, setDone] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const rows = reports.filter((r) => !done.has(r.id));
  if (rows.length === 0) return null;

  function act(id: string, remove: boolean) {
    setError(null);
    start(async () => {
      const res = await resolveCrewMessageReport(id, remove);
      if (!res.ok) return setError(res.error);
      setDone((d) => new Set(d).add(id));
      router.refresh();
    });
  }

  return (
    <section className="mt-8 max-w-2xl">
      <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-red-400">Reported crew messages</h2>
      <ul className="mt-3 space-y-3">
        {rows.map((r) => (
          <li key={r.id} className="elite-card p-4">
            <p className="text-[16px] font-semibold text-bone">{r.author}</p>
            <p className="mt-0.5 text-sm text-white/60">In {r.crew}</p>
            <p className="mt-3 whitespace-pre-wrap text-[15px] text-bone">{r.body}</p>
            <p className="mt-2 text-xs text-white/50">
              Reported by {r.reports.map((x) => `${x.reporter} (${crewReasonLabel(x.reason)})`).join(", ")}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => act(r.id, true)}
                className="h-11 rounded-lg border border-white/15 px-4 text-sm font-semibold text-bone disabled:opacity-60"
              >
                Remove the message
              </button>
              <button type="button" disabled={busy} onClick={() => act(r.id, false)} className="h-11 rounded-lg px-4 text-sm text-white/70 disabled:opacity-60">
                No action
              </button>
            </div>
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </section>
  );
}
