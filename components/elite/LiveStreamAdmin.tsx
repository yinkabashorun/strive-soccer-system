"use client";

import { useState, useTransition } from "react";
import { Radio } from "lucide-react";
import { setUpSundayLive } from "@/lib/elite/sunday-live-actions";
import { MUX_RTMP_URL, SUNDAY_LIVE_WORDS as W } from "@/lib/elite/sunday-live";
import type { CoachLiveStream } from "@/lib/elite/sunday-live-server";

// SUNDAY LIVE IN THE APP (109), on /coach/calls. Off until the Mux keys are
// in Vercel (it names the missing ones). Then one button makes the stream
// every Sunday uses, and the page shows the server address and the stream
// key to paste into StreamYard or Zoom's custom live stream settings, with
// Copy, and whether the stream is live right now. Coaches only.
export function LiveStreamAdmin({ initial }: { initial: CoachLiveStream }) {
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const s = initial.stream;

  function copy(what: string, text: string) {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    });
  }

  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-tight">
        <Radio className="h-4 w-4 text-accent" /> {W.coachTitle}
        {s ? (
          <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] ${s.status === "active" ? "bg-red-500/80 text-white" : "bg-white/10 text-white/60"}`}>
            {s.status === "active" ? W.coachLive : W.coachIdle}
          </span>
        ) : null}
      </h3>
      {!initial.configured ? (
        <p className="text-sm text-white/50">
          {W.coachOff} {initial.missing.join(", ")}. Until then members get the Zoom link, as before.
        </p>
      ) : !s ? (
        <div className="space-y-2">
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const res = await setUpSundayLive().catch(() => ({ ok: false as const, error: "That didn't go through. Try again." }));
                if (!res.ok) setError(res.error);
              })
            }
            className="rounded-full bg-bone px-4 py-2 text-sm font-semibold text-black disabled:opacity-50"
          >
            {pending ? "Setting up..." : W.coachSetUp}
          </button>
          {error && <p className="text-sm text-red-300">{error}</p>}
        </div>
      ) : (
        <div className="elite-card space-y-3 p-4">
          <p className="text-sm text-white/60">{W.coachReady}</p>
          {[
            { what: "server", label: W.coachServer, value: MUX_RTMP_URL },
            { what: "key", label: W.coachKey, value: s.stream_key },
          ].map((row) => (
            <div key={row.what} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] uppercase tracking-[0.18em] text-white/50">{row.label}</div>
                <div className="truncate font-mono text-sm text-bone">{row.value}</div>
              </div>
              <button type="button" onClick={() => copy(row.what, row.value)} className="rounded-full border border-white/15 px-3 py-1.5 text-xs">
                {copied === row.what ? W.coachCopied : W.coachCopy}
              </button>
            </div>
          ))}
          <p className="text-xs text-white/50">{W.coachHow}</p>
        </div>
      )}
    </section>
  );
}
