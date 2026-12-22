"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, Radio, Trash2 } from "lucide-react";
import { deleteLiveCall, saveLiveCall } from "@/lib/elite/live-call-actions";
import { LIVE_CALL_MINUTES, guestWords, liveWhen, type LiveCallRow } from "@/lib/elite/live-call";
import { nyDayOf } from "@/lib/elite/time";

const input =
  "w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-bone placeholder:text-white/25 focus:border-accent/40 focus:outline-none";

// The coach side of the Sunday live call (107): add the next one (Sunday
// 7:00 PM ET by default), the Zoom link, the guest and the line under their
// name, an optional guest photo on our own site; change any of it; add the
// replay link after; delete. Saving sends nothing: members get one push an
// hour before the call (lib/elite/live-call-server.ts), and see the Zoom
// link in the app only from 15 minutes before the start.
export function LiveCallAdmin({ calls, defaultDay, defaultTime }: { calls: LiveCallRow[]; defaultDay: string; defaultTime: string }) {
  const now = Date.now();
  const upcoming = calls
    .filter((c) => new Date(c.scheduled_at).getTime() + LIVE_CALL_MINUTES * 60_000 > now)
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const past = calls.filter((c) => !upcoming.includes(c));
  return (
    <section className="space-y-4">
      <h2 className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-tight">
        <Radio className="h-4 w-4 text-accent" /> Sunday live calls
      </h2>
      <p className="text-sm text-white/50">
        For every Strive Pro member and the lifetime families. Members get one push an hour before. The Zoom link
        shows in the app from 15 minutes before the start, never to free players.
      </p>
      <CallForm defaultDay={defaultDay} defaultTime={defaultTime} />
      {upcoming.length === 0 && <p className="text-sm text-white/45">No live call scheduled yet.</p>}
      {upcoming.map((c) => (
        <CallForm key={c.id} call={c} defaultDay={defaultDay} defaultTime={defaultTime} />
      ))}
      {past.length > 0 && (
        <details className="elite-card p-4">
          <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">
            Past live calls ({past.length}) · add the replay link here
          </summary>
          <div className="mt-3 space-y-3">
            {past.map((c) => (
              <CallForm key={c.id} call={c} defaultDay={defaultDay} defaultTime={defaultTime} />
            ))}
          </div>
        </details>
      )}
    </section>
  );
}

function parts(iso: string): { day: string; time: string } {
  const d = new Date(iso);
  return {
    day: nyDayOf(d),
    time: d.toLocaleTimeString("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" }),
  };
}

function CallForm({ call, defaultDay, defaultTime }: { call?: LiveCallRow; defaultDay: string; defaultTime: string }) {
  const at = call ? parts(call.scheduled_at) : { day: defaultDay, time: defaultTime };
  const [day, setDay] = useState(at.day);
  const [time, setTime] = useState(at.time);
  const [zoom, setZoom] = useState(call?.zoom_url ?? "");
  const [guest, setGuest] = useState(call?.guest_name ?? "");
  const [line, setLine] = useState(call?.guest_line ?? "");
  const [photo, setPhoto] = useState(call?.guest_photo_url ?? "");
  const [replay, setReplay] = useState(call?.replay_url ?? "");
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save() {
    setNote(null);
    setError(null);
    start(async () => {
      const res = await saveLiveCall({
        id: call?.id,
        day,
        time,
        zoom_url: zoom,
        guest_name: guest,
        guest_line: line,
        guest_photo_url: photo,
        replay_url: replay,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setNote("Saved.");
      if (!call) {
        setZoom("");
        setGuest("");
        setLine("");
        setPhoto("");
      }
    });
  }

  function remove() {
    if (!call || !window.confirm("Delete this live call?")) return;
    start(async () => {
      await deleteLiveCall(call.id);
    });
  }

  return (
    <div className="elite-card space-y-2 p-4">
      <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">
        {call ? `${liveWhen(call.scheduled_at)} · ${guestWords(call)}` : "Add a live call"}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <input aria-label="Day" type="date" value={day} onChange={(e) => setDay(e.target.value)} className={input} />
        <input aria-label="Time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={input} />
      </div>
      <input type="url" inputMode="url" placeholder="Zoom link (add it now or later)" value={zoom} onChange={(e) => setZoom(e.target.value)} className={input} />
      <div className="grid grid-cols-2 gap-2">
        <input type="text" placeholder="Guest name" value={guest} onChange={(e) => setGuest(e.target.value)} className={input} />
        <input type="text" placeholder="Under the name, e.g. Syracuse" value={line} onChange={(e) => setLine(e.target.value)} className={input} />
      </div>
      <input
        type="text"
        placeholder="Guest photo on our site (optional), e.g. /courses/strength.jpg"
        value={photo}
        onChange={(e) => setPhoto(e.target.value)}
        className={input}
      />
      {call && (
        <input type="url" inputMode="url" placeholder="Replay link (after the call)" value={replay} onChange={(e) => setReplay(e.target.value)} className={input} />
      )}
      <p className="text-xs text-white/40">Times are Virginia time. Saving sends nothing to members.</p>
      {error && <p className="text-xs text-red-300">{error}</p>}
      {note && (
        <p className="flex items-center gap-1.5 text-xs text-accent">
          <Check className="h-3.5 w-3.5" /> {note}
        </p>
      )}
      <div className="flex gap-2">
        <button onClick={save} disabled={pending} className="btn flex-1 py-2 text-sm">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : call ? "Save" : "Add the call"}
        </button>
        {call && (
          <button
            onClick={remove}
            disabled={pending}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 px-4 py-1.5 text-xs font-semibold text-white/55 hover:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        )}
      </div>
    </div>
  );
}
