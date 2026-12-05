"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { dismissClubPhotoReports, removeClubPhoto } from "@/lib/elite/club-photo-actions";
import type { ReportedClubPhoto } from "@/lib/elite/club-photo";

// Reported club pictures, waiting for a coach (094): the club's name, the
// photo, Remove the photo or No action. A coach never sets a club's photo.
// Nothing here is shown to the player who reported it or to the club.
export function ClubPhotoReports({ reports }: { reports: ReportedClubPhoto[] }) {
  const router = useRouter();
  const [done, setDone] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const rows = reports.filter((r) => !done.has(r.club_id));
  if (rows.length === 0) return null;

  function act(clubId: string, run: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setError(null);
    start(async () => {
      const res = await run();
      if (!res.ok) return setError(res.error);
      setDone((d) => new Set(d).add(clubId));
      router.refresh();
    });
  }

  return (
    <section className="mt-8 max-w-2xl">
      <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-red-400">Reported club pictures</h2>
      <ul className="mt-3 space-y-3">
        {rows.map((r) => (
          <li key={r.club_id} className="elite-card p-4">
            <p className="text-[16px] font-semibold text-bone">{r.name}</p>
            <p className="mt-0.5 text-sm text-white/60">{r.captain ? `Captain: ${r.captain}` : "No captain"}</p>
            {r.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.photoUrl} alt={`The club logo of ${r.name}`} className="mt-3 h-32 w-32 rounded-full object-cover" />
            ) : null}
            {r.backdropUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.backdropUrl} alt={`The club backdrop of ${r.name}`} className="mt-3 max-h-48 w-full rounded-xl object-cover" />
            ) : null}
            <p className="mt-2 text-xs text-white/50">Reported by {r.reports.map((x) => x.reporter).join(", ")}</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => act(r.club_id, () => removeClubPhoto(r.club_id))}
                className="h-11 rounded-lg border border-white/15 px-4 text-sm font-semibold text-bone disabled:opacity-60"
              >
                Remove the pictures
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => act(r.club_id, () => dismissClubPhotoReports(r.club_id))}
                className="h-11 rounded-lg px-4 text-sm text-white/70 disabled:opacity-60"
              >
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
