"use client";

import { useEffect, useState } from "react";
import { APPLICATION_WORDS, PICK_EVENT, PAGE_START, pageProgress } from "@/lib/elite/application-bar";

// The bar alone: the words, and the gold line filled to `value`. It fills
// from empty by CSS, so it moves before any script has loaded.
export function ApplicationBar({ value, left = APPLICATION_WORDS.left }: { value: number; left?: string }) {
  return (
    <div className="w-full px-4 py-2.5">
      <div className="flex items-baseline justify-between gap-3 text-[13px] leading-none">
        <span className="font-semibold text-white">{APPLICATION_WORDS.title}</span>
        <span className="shrink-0 text-[#d8bd78]">{left}</span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-white/15"
        role="progressbar"
        aria-label={APPLICATION_WORDS.title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value)}
      >
        <div className="app-bar-fill h-full rounded-full" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

// On the sales page: stays at the top, and follows the video and the pick.
export function PageApplicationBar() {
  const [watched, setWatched] = useState(0);
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    const v = document.querySelector<HTMLVideoElement>("#vsl video");
    const onTime = () => {
      if (v && v.duration > 0) setWatched((w) => Math.max(w, v.currentTime / v.duration));
    };
    const onPick = () => setPicked(true);
    v?.addEventListener("timeupdate", onTime);
    window.addEventListener(PICK_EVENT, onPick);
    return () => {
      v?.removeEventListener("timeupdate", onTime);
      window.removeEventListener(PICK_EVENT, onPick);
    };
  }, []);
  return (
    <div className="sticky top-0 z-30 border-b border-white/10 bg-black/90 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto max-w-[460px]">
        <ApplicationBar value={Math.max(PAGE_START, pageProgress(watched, picked))} />
      </div>
    </div>
  );
}
