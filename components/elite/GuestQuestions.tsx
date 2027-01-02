"use client";

import { useEffect, useRef, useState } from "react";

// PLAYERS' QUESTIONS COMING IN OVER THE GUEST'S PICTURE, the way they do on
// the carousel (Jan 2 2027, Coach Yinka: "do the same questions as on the
// carousel how they pop up and look nice"): one white message at a time pops
// in, the ones before it move up, the oldest fades, and the run starts over.
// Runs only while it is on screen; reduced motion shows two and holds still.
const EVERY = 1200;
const HOLD = 3; // steps the last ones stay, then a short empty beat

export function GuestQuestions({ questions }: { questions: string[] }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [step, setStep] = useState(-1);
  const last = questions.length - 1;

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStep(last);
      return;
    }
    const el = box.current;
    if (!el) return;
    let t: number | undefined;
    const seen = new IntersectionObserver(
      ([e]) => {
        window.clearInterval(t);
        if (e.isIntersecting) t = window.setInterval(() => setStep((s) => (s > last + HOLD ? 0 : s + 1)), EVERY);
      },
      { threshold: 0.3 },
    );
    seen.observe(el);
    return () => {
      window.clearInterval(t);
      seen.disconnect();
    };
  }, [last]);

  const gone = step > last + HOLD;
  const now = Math.min(step, last);
  return (
    <div ref={box} className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent from-45% to-black/70">
      <ul className="absolute inset-x-3 bottom-[88px] h-11">
        {questions.map((q, i) => {
          const up = now - i;
          const shown = !gone && up >= 0 && up < 2; // two at a time, clear of the face
          return (
            <li
              key={q}
              className="absolute bottom-0 left-0 origin-left w-max max-w-full rounded-[18px] bg-white px-3.5 py-2.5 text-[clamp(12.5px,3.5vw,15px)] font-semibold leading-snug tracking-[-0.01em] text-black shadow-[0_8px_24px_rgba(0,0,0,0.5)] transition-[transform,opacity] duration-[400ms] ease-[cubic-bezier(0.2,0.9,0.25,1.1)] motion-reduce:transition-none"
              style={{ opacity: shown ? 1 : 0, transform: up < 0 ? "translateY(26px) scale(0.9)" : `translateY(${-up * 52}px)` }}
            >
              {q}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
