"use client";

import { useEffect, useRef, useState } from "react";

// A silent clip that always moves. An iPhone can refuse to start a video by
// itself (Low Power Mode, some in-app browsers), which left the pick boxes
// frozen on their stills. So the clip is asked to play out loud: again when
// the page comes back and on the first touch. Until it does, `moving` (an
// animated picture of the same clip, which a phone never refuses) shows.
export function LiveClip({ src, poster, moving, className, style }: { src: string; poster: string; moving: string; className: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    let gone = false;
    v.muted = true;
    v.defaultMuted = true;
    const play = () => {
      if (!v.paused || document.hidden) return;
      v.play().catch((e: { name?: string }) => {
        if (!gone && e?.name === "NotAllowedError") setRefused(true);
      });
    };
    const onPlaying = () => setRefused(false);
    play();
    v.addEventListener("playing", onPlaying);
    window.addEventListener("pageshow", play);
    document.addEventListener("visibilitychange", play);
    document.addEventListener("touchend", play);
    document.addEventListener("click", play);
    return () => {
      gone = true;
      v.removeEventListener("playing", onPlaying);
      window.removeEventListener("pageshow", play);
      document.removeEventListener("visibilitychange", play);
      document.removeEventListener("touchend", play);
      document.removeEventListener("click", play);
    };
  }, [src]);

  return (
    <>
      <video ref={ref} src={src} poster={poster} autoPlay muted loop playsInline aria-hidden className={className + (refused ? " !hidden" : "")} style={style} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {refused && <img src={moving} alt="" aria-hidden className={className} style={style} />}
    </>
  );
}
