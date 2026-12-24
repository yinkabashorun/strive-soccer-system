"use client";

import { useState, useTransition } from "react";
import { Film } from "lucide-react";
import { publishReplay, removeReplay } from "@/lib/elite/sunday-live-actions";
import { REPLAY_WORDS as R } from "@/lib/elite/live-call";
import type { CoachReplay } from "@/lib/elite/live-replays-server";

// REPLAYS (110; Coach Yinka, Dec 24 2026: "make it so i can delete or
// publish"), on /coach/calls. Every call with a recording or a replay link,
// newest first. A recording comes in as a Draft; members see it only once a
// coach taps Publish. Delete asks first, then removes the recording from Mux
// and from the app. Coaches only (the actions check).
export function LiveReplaysAdmin({ initial }: { initial: CoachReplay[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ id: string; text: string; error: boolean } | null>(null);
  const [, start] = useTransition();

  function run(id: string, act: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>) {
    setBusy(id);
    setNote(null);
    start(async () => {
      const res = await act().catch(() => ({ ok: false as const, error: "That didn't go through. Try again." }));
      setBusy(null);
      if (!res.ok) setNote({ id, text: res.error, error: true });
      else if (res.message) setNote({ id, text: res.message, error: false });
    });
  }

  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-tight">
        <Film className="h-4 w-4 text-accent" /> {R.coachTitle}
      </h3>
      <p className="text-sm text-white/50">{R.coachHow}</p>
      {initial.length === 0 ? (
        <p className="text-sm text-white/50">{R.coachNone}</p>
      ) : (
        <ul className="space-y-2">
          {initial.map((r) => (
            <li key={r.id} className="elite-card space-y-2 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-bone">{r.guest}</div>
                  <div className="text-xs text-white/50">{r.when}</div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] ${r.status === "published" ? "bg-accent/20 text-accent" : "bg-white/10 text-white/60"}`}
                >
                  {r.status === "published" ? R.published : R.draft}
                </span>
              </div>
              {r.recording ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy === r.id}
                    onClick={() => run(r.id, () => publishReplay(r.id, !r.published))}
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold disabled:opacity-50 ${r.published ? "border border-white/15 text-bone" : "bg-bone text-black"}`}
                  >
                    {r.published ? R.unpublish : R.publish}
                  </button>
                  <button
                    type="button"
                    disabled={busy === r.id}
                    onClick={() => {
                      if (window.confirm(R.confirmDelete)) run(r.id, () => removeReplay(r.id));
                    }}
                    className="rounded-full border border-red-400/40 px-4 py-1.5 text-sm text-red-300 disabled:opacity-50"
                  >
                    {R.delete}
                  </button>
                </div>
              ) : null}
              {r.link ? <p className="text-xs text-white/50">{r.recording ? R.linkAndRecording : R.linkNote}</p> : null}
              {note?.id === r.id ? <p className={`text-sm ${note.error ? "text-red-300" : "text-white/60"}`}>{note.text}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
