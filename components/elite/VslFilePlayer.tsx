"use client";

import { useEffect, useRef, useState } from "react";

// Autoplaying VSL from a direct video file (mp4/mov on a CDN).
//
// Sound, in order of what the browser allows (Oct 9 2026, Coach Yinka:
// "make it so they don't have to tap for sound"):
//   1. Try to start WITH sound. Desktop Chrome/Safari allow this for sites
//      the person has used before, and some in-app browsers allow it after
//      the tap that opened the link. If it works, no overlay at all.
//   2. If the browser refuses (iPhone Safari always does on a fresh load),
//      start muted so the picture is moving the instant the page opens,
//      and turn the sound on at the FIRST touch anywhere on the page, not
//      just on the video. A thumb landing anywhere, a scroll-tap, a tap on
//      the headline: sound comes on and the video restarts from 0:00.
//   3. The "Tap for sound" pill stays on the video as the obvious target
//      until that first touch.
// There is no way around step 2 on phones: audio needs one user gesture
// on the page, by browser policy, for every site on the internet.
//
// Orientation is read from the file itself, so a vertical upload gets a
// phone-width centered frame and a wide one goes full width.
// `vertical` fixes the frame to 9:16 before the file loads, so the page
// never jumps and the frame never collapses while the video is loading.
//
// SPEED (Jan 1 2027, Coach Yinka: "make sure it loads as fast as freaking
// possible"): the tag itself carries autoplay and muted, so the picture
// starts moving before any of our script has loaded; the script only adds
// the sound. `hevc` is the same video at about half the size for browsers
// that play it (every iPhone); the rest take `src`.
export function VslFilePlayer({ src, hevc, poster, vertical }: { src: string; hevc?: string; poster?: string; vertical?: boolean }) {
  const video = useRef<HTMLVideoElement | null>(null);
  const [unmuted, setUnmuted] = useState(false);
  const [portrait, setPortrait] = useState<boolean | null>(null);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let cancelled = false;
    const onMeta = () => { setPortrait(v.videoHeight > v.videoWidth); };
    v.addEventListener("loadedmetadata", onMeta);
    // The file can load before the page finishes starting; then the event
    // has already fired.
    if (v.readyState >= 1) onMeta();

    const cleanupGesture: (() => void)[] = [];
    const soundOnFirstTouch = () => {
      // Any first interaction on the page unlocks audio; restart so they
      // hear it from the top (a VSL only works from the first line).
      // A scroll is a touch too, but an iPhone does not count it and stops
      // a video that is unmuted then: the picture goes back to mute, keeps
      // moving, and waits for the next touch.
      let trying = false;
      const on = () => {
        if (cancelled || trying) return;
        trying = true;
        v.muted = false;
        v.volume = 1;
        v.play()
          .then(() => {
            if (cancelled) return;
            v.currentTime = 0;
            setUnmuted(true);
            off();
          })
          .catch(() => {
            if (cancelled) return;
            v.muted = true;
            v.play().catch(() => {});
          })
          .finally(() => { trying = false; });
      };
      const events = ["pointerdown", "touchstart", "touchend", "click", "keydown"] as const;
      const off = () => events.forEach((e) => document.removeEventListener(e, on, true));
      events.forEach((e) => document.addEventListener(e, on, true));
      cleanupGesture.push(off);
    };

    // 1. sound first
    v.muted = false;
    v.volume = 1;
    v.play()
      .then(() => {
        if (cancelled) return;
        // the picture may have been running on mute: heard from the top
        if (v.currentTime > 0.5) v.currentTime = 0;
        setUnmuted(true);
      })
      .catch(() => {
        // 2. refused: muted now, sound at the first touch anywhere
        if (cancelled) return;
        v.muted = true;
        v.play().catch(() => {});
        soundOnFirstTouch();
      });

    return () => {
      cancelled = true;
      v.removeEventListener("loadedmetadata", onMeta);
      for (const off of cleanupGesture) off();
    };
  }, [src]);

  const tapForSound = () => {
    const v = video.current;
    if (!v) return;
    v.muted = false;
    v.volume = 1;
    v.currentTime = 0;
    v.play().catch(() => {});
    setUnmuted(true);
  };

  const frame = vertical
    ? "relative mx-auto aspect-[9/16] w-full max-w-[420px] overflow-hidden rounded-2xl bg-black"
    : portrait
    ? "relative mx-auto w-full max-w-[420px] overflow-hidden rounded-2xl border border-white/8 bg-black"
    : "relative overflow-hidden rounded-2xl border border-white/8 bg-black";

  return (
    <div className={frame}>
      <video
        ref={video}
        src={hevc ? undefined : src}
        poster={poster}
        className={vertical ? "block h-full w-full object-cover" : "block h-auto w-full"}
        autoPlay
        muted={!unmuted}
        playsInline
        preload="auto"
        controls={unmuted}
      >
        {hevc ? (
          <>
            <source src={hevc} type='video/mp4; codecs="hvc1.1.6.L93.B0, mp4a.40.2"' />
            <source src={src} type="video/mp4" />
          </>
        ) : null}
      </video>
      {!unmuted ? (
        <button
          type="button"
          onClick={tapForSound}
          aria-label="Tap for sound"
          className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors hover:bg-black/35"
        >
          <span className="flex items-center gap-3 rounded-full border border-white/25 bg-black/70 px-6 py-3.5 font-display text-base font-black uppercase tracking-wider text-white backdrop-blur-sm">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-accent" />
            Tap for sound
          </span>
        </button>
      ) : null}
    </div>
  );
}
