"use client";

import { useState, useTransition } from "react";
import { sendFirstPromoterInvites } from "@/lib/elite/affiliate-actions";

// One button on /coach/affiliates: puts every partner into FirstPromoter,
// which emails each of them to set up how they get paid.
export function FirstPromoterInvites() {
  const [pending, start] = useTransition();
  const [line, setLine] = useState<string | null>(null);
  return (
    <div className="elite-card mt-4 flex flex-wrap items-center gap-3 p-4 text-sm text-white/70">
      <div className="min-w-0 flex-1">
        Partners who did not get the FirstPromoter email: send it now. Anyone already in FirstPromoter is skipped.
      </div>
      <button
        type="button"
        disabled={pending}
        className="min-h-[44px] rounded-full bg-bone px-5 font-semibold text-black disabled:opacity-50"
        onClick={() =>
          start(async () => {
            setLine(null);
            const r = await sendFirstPromoterInvites();
            if (!r.ok) return setLine(r.error);
            setLine(
              `Sent to ${r.added} partner${r.added === 1 ? "" : "s"}. ${r.already} already had it.` +
                (r.failed.length ? ` FirstPromoter refused: ${r.failed.join(", ")}.` : ""),
            );
          })
        }
      >
        {pending ? "Sending..." : "Send the FirstPromoter emails"}
      </button>
      {line && <div className="w-full text-white/80">{line}</div>}
    </div>
  );
}
