"use client";

import { useEffect, useRef, useState } from "react";
import { GuestQuestions } from "@/components/elite/GuestQuestions";

// THE GUEST'S PICTURE, AND A SWIPE AWAY THE GUEST TALKING (Jan 2 2027, Coach
// Yinka: "allow players to swipe from Tom's picture to his video on the
// landing page"). The swipe is the browser's own side scroll, so it feels
// like any photo post; the button and the dots do the same for a mouse or a
// keyboard. The video is fetched only once it is swiped to, starts by
// itself (with sound where the phone allows it, else one tap turns it on),
// stops when it leaves the screen, and never talks over the sales video.
export function GuestSwipe({ photo, questions, name, first, clip, still }: { photo: string; questions: string[]; name: string; first: string; clip: string; still: string }) {
  const rail = useRef<HTMLDivElement | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const [at, setAt] = useState(0);
  const [heard, setHeard] = useState(false);

  const go = (i: number) => {
    const r = rail.current;
    if (r) r.scrollTo({ left: i * r.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const hushOthers = (v: HTMLVideoElement) => document.querySelectorAll("video").forEach((o) => { if (o !== v) o.pause(); });

  const speak = () => {
    const v = video.current;
    if (!v) return;
    if (heard && !v.paused) {
      v.pause();
      return;
    }
    if (!heard) v.currentTime = 0;
    v.muted = false;
    hushOthers(v);
    v.play().then(() => setHeard(true)).catch(() => {});
  };

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let on = false;
    const seen = new IntersectionObserver(
      ([e]) => {
        const now = e.intersectionRatio >= 0.6;
        if (now === on) return;
        on = now;
        if (!now) return v.pause();
        v.muted = false;
        v.play()
          .then(() => {
            hushOthers(v);
            setHeard(true);
          })
          .catch(() => {
            // Refused with sound, or already swiped past.
            if (!on) return;
            v.muted = true;
            setHeard(false);
            v.play().catch(() => {});
          });
      },
      { threshold: [0, 0.6] },
    );
    seen.observe(v);
    return () => seen.disconnect();
  }, []);

  const dot = (i: number, label: string) => (
    <button key={i} type="button" onClick={() => go(i)} aria-label={label} aria-current={at === i} className="no-press flex h-11 w-8 items-center justify-center">
      <span className={`h-2 rounded-full transition-all ${at === i ? "w-5 bg-[#d8bd78]" : "w-2 bg-white/40"}`} />
    </button>
  );

  return (
    <div>
      <div
        ref={rail}
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div className="relative aspect-[4/5] w-full flex-none snap-start snap-always">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt={name} loading="lazy" className="h-full w-full object-cover object-top" />
          <GuestQuestions questions={questions} />
          <button type="button" onClick={() => go(1)} className="no-press absolute bottom-4 right-4 flex h-12 items-center gap-2 rounded-full bg-black/80 px-5 text-[16px] font-semibold text-white">
            Swipe to hear {first} <span aria-hidden>→</span>
          </button>
        </div>
        <div className="relative aspect-[4/5] w-full flex-none snap-start snap-always bg-black">
          <video ref={video} src={clip} poster={at === 1 ? still : undefined} preload="none" playsInline loop className="h-full w-full object-cover" style={{ objectPosition: "50% 20%" }} />
          <button type="button" onClick={speak} aria-label={heard ? `Pause or play ${first}'s video` : `Hear ${first}`} className="no-press absolute inset-0 flex items-end justify-end p-4">
            {!heard && <span className="flex h-12 items-center rounded-full bg-white px-5 text-[16px] font-bold text-black">Tap to hear {first}</span>}
          </button>
        </div>
      </div>
      <div className="-mb-4 mt-1 flex justify-center">
        {dot(0, `${first}'s picture`)}
        {dot(1, `${first}'s video`)}
      </div>
    </div>
  );
}
