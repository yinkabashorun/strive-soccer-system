"use client";

import { useEffect, useState } from "react";
import { untilCall } from "@/lib/elite/first-guest";

// Time until the Sunday call, to the minute. `from` is the server's clock,
// so the first draw is already right.
export function CallCountdown({ from, startsAt }: { from: string; startsAt: string }) {
  const [now, setNow] = useState(() => new Date(from));
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  const left = untilCall(now, startsAt);
  if (!left) return <p className="text-[18px] font-bold text-[#d8bd78]">Live now</p>;
  const parts: [number, string][] = [
    [left.days, left.days === 1 ? "day" : "days"],
    [left.hours, left.hours === 1 ? "hour" : "hours"],
    [left.minutes, "min"],
  ];
  return (
    <div className="grid grid-cols-3 gap-2" role="timer" aria-label="Time until the call">
      {parts.map(([n, unit]) => (
        <div key={unit} className="rounded-xl bg-black/50 py-2.5 text-center">
          <p className="text-[28px] font-bold leading-none tabular-nums text-white">{n}</p>
          <p className="mt-1 text-[13px] text-white/70">{unit}</p>
        </div>
      ))}
    </div>
  );
}
