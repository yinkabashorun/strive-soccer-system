"use client";

import { useState, useTransition } from "react";
import { Check, ChevronDown, Loader2, Plus, Trash2 } from "lucide-react";
import { deleteLiveCall, saveLiveCall } from "@/lib/elite/live-call-actions";
import { LIVE_CALL_MINUTES, guestWords, liveWhen, type LiveCallRow } from "@/lib/elite/live-call";
import { nyDayOf } from "@/lib/elite/time";

const input =
  "w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-bone placeholder:text-white/30 focus:border-accent/50 focus:outline-none";
const label = "mb-1 block text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45";

// The coach side of the Sunday live call (107). One line per call; tap a
// call to change it. "Add a call" opens one empty form, set to the Sunday
// after the last call, and closes once the call is added, so a call is never
// shown twice. Saving sends nothing: members get one push an hour before the
// call (lib/elite/live-call-server.ts).
export function LiveCallAdmin({ calls, defaultDay, defaultTime }: { calls: LiveCallRow[]; defaultDay: string; defaultTime: string }) {
  const now = Date.now();
  const upcoming = calls
    .filter((c) => new Date(c.scheduled_at).getTime() + LIVE_CALL_MINUTES * 60_000 > now)
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const past = calls.filter((c) => !upcoming.includes(c)).sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at));
  const [adding, setAdding] = useState(false);
  const last = upcoming[upcoming.length - 1];
  const nextDay = last ? weekAfter(parts(last.scheduled_at).day) : defaultDay;

  return (
    <div className="space-y-3">
      {upcoming.length === 0 && !adding && (
        <div className="rounded-2xl border border-dashed border-white/15 px-5 py-8 text-center text-sm text-white/50">
          No Sunday Live on the schedule yet.
        </div>
      )}
      {upcoming.map((c, i) => (
        <CallRow key={c.id} call={c} next={i === 0} />
      ))}
      {adding ? (
        <div className="elite-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="font-display text-lg font-bold">New call</div>
            <button onClick={() => setAdding(false)} className="text-xs font-semibold text-white/50 hover:text-bone">
              Cancel
            </button>
          </div>
          <CallForm defaultDay={nextDay} defaultTime={defaultTime} onDone={() => setAdding(false)} />
        </div>
      ) : (
        <button
          onClick={() => setAdding(true)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/12 py-3.5 text-sm font-semibold text-bone hover:border-white/25"
        >
          <Plus className="h-4 w-4" /> Add a call
        </button>
      )}
      {past.length > 0 && (
        <details className="group pt-2">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-semibold text-white/45 hover:text-white/70">
            <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" /> Past calls ({past.length})
          </summary>
          <div className="mt-3 space-y-3">
            {past.map((c) => (
              <CallRow key={c.id} call={c} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function CallRow({ call, next = false }: { call: LiveCallRow; next?: boolean }) {
  const [open, setOpen] = useState(false);
  const d = new Date(call.scheduled_at);
  const month = d.toLocaleDateString("en-US", { month: "short", timeZone: "America/New_York" }).toUpperCase();
  const day = d.toLocaleDateString("en-US", { day: "numeric", timeZone: "America/New_York" });
  return (
    <div className={`elite-card overflow-hidden ${next ? "ring-1 ring-accent/30" : ""}`}>
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-4 p-4 text-left">
        <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-white/[0.06]">
          <div className="text-[10px] font-semibold tracking-[0.14em] text-accent">{month}</div>
          <div className="font-display text-2xl font-black leading-none">{day}</div>
        </div>
        <div className="min-w-0 flex-1">
          {next && <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">Next up</div>}
          <div className="truncate font-semibold text-bone">{liveWhen(call.scheduled_at)}</div>
          <div className="truncate text-sm text-white/55">
            {guestWords(call)}
            {!call.guest_name && <span className="text-white/35"> · no guest yet</span>}
          </div>
        </div>
        <span className="shrink-0 text-xs font-semibold text-white/50">{open ? "Close" : "Edit"}</span>
      </button>
      {open && (
        <div className="border-t border-white/10 p-4">
          <CallForm call={call} defaultDay="" defaultTime="" onDone={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

// "2027-01-10" -> "2027-01-17". Pure date math on the day string.
function weekAfter(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  return new Date(Date.UTC(y, m - 1, d + 7)).toISOString().slice(0, 10);
}

function parts(iso: string): { day: string; time: string } {
  const d = new Date(iso);
  return {
    day: nyDayOf(d),
    time: d.toLocaleTimeString("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" }),
  };
}

function CallForm({
  call,
  defaultDay,
  defaultTime,
  onDone,
}: {
  call?: LiveCallRow;
  defaultDay: string;
  defaultTime: string;
  onDone: () => void;
}) {
  const at = call ? parts(call.scheduled_at) : { day: defaultDay, time: defaultTime };
  const [day, setDay] = useState(at.day);
  const [time, setTime] = useState(at.time);
  const [zoom, setZoom] = useState(call?.zoom_url ?? "");
  const [guest, setGuest] = useState(call?.guest_name ?? "");
  const [line, setLine] = useState(call?.guest_line ?? "");
  const [photo, setPhoto] = useState(call?.guest_photo_url ?? "");
  const [replay, setReplay] = useState(call?.replay_url ?? "");
  const [more, setMore] = useState(Boolean(call?.zoom_url || call?.guest_photo_url || call?.replay_url));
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
      if (call) setNote("Saved.");
      onDone();
    });
  }

  function remove() {
    if (!call || !window.confirm("Delete this call?")) return;
    start(async () => {
      await deleteLiveCall(call.id);
    });
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={label}>Day</label>
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} className={input} />
        </div>
        <div>
          <label className={label}>Time (Virginia)</label>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={input} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={label}>Guest</label>
          <input type="text" placeholder="Leave blank for just you" value={guest} onChange={(e) => setGuest(e.target.value)} className={input} />
        </div>
        <div>
          <label className={label}>Under their name</label>
          <input type="text" placeholder="e.g. Syracuse" value={line} onChange={(e) => setLine(e.target.value)} className={input} />
        </div>
      </div>
      {more ? (
        <>
          <div>
            <label className={label}>Zoom link (only if you're not streaming in the app)</label>
            <input type="url" inputMode="url" placeholder="https://zoom.us/j/..." value={zoom} onChange={(e) => setZoom(e.target.value)} className={input} />
          </div>
          <div>
            <label className={label}>Guest photo on our site</label>
            <input type="text" placeholder="/courses/strength.jpg" value={photo} onChange={(e) => setPhoto(e.target.value)} className={input} />
          </div>
          {call && (
            <div>
              <label className={label}>Replay link (only for a call not streamed in the app)</label>
              <input type="url" inputMode="url" placeholder="https://..." value={replay} onChange={(e) => setReplay(e.target.value)} className={input} />
            </div>
          )}
        </>
      ) : (
        <button onClick={() => setMore(true)} className="text-xs font-semibold text-white/45 hover:text-bone">
          + Zoom link, guest photo{call ? ", replay link" : ""}
        </button>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
      {note && (
        <p className="flex items-center gap-1.5 text-sm text-accent">
          <Check className="h-4 w-4" /> {note}
        </p>
      )}
      <div className="flex items-center gap-2 pt-1">
        <button onClick={save} disabled={pending} className="btn flex-1 py-2.5 text-sm">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : call ? "Save" : "Add the call"}
        </button>
        {call && (
          <button
            onClick={remove}
            disabled={pending}
            aria-label="Delete this call"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/12 text-white/55 hover:text-red-300"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      <p className="text-xs text-white/35">Saving sends nothing. Members get one push an hour before the call.</p>
    </div>
  );
}
