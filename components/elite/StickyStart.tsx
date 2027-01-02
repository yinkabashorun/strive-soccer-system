"use client";

import { useEffect, useState } from "react";
import { ProStartLink } from "./ProStartLink";

// The same button, held at the bottom of the screen once the one under the
// video has scrolled away.
export function StickyStart({ href, button, line }: { href: string; button: string; line: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const main = document.getElementById("cta-top");
    if (!main || !("IntersectionObserver" in window)) return;
    const o = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.top < 0));
    o.observe(main);
    return () => o.disconnect();
  }, []);
  return (
    <div
      className={"fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-black/90 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur transition-transform duration-300 " + (show ? "translate-y-0" : "invisible translate-y-full")}
      aria-hidden={!show}
    >
      <div className="mx-auto max-w-[420px]">
        <ProStartLink id="cta-sticky" href={href} className="no-press flex h-[52px] w-full items-center justify-center rounded-xl bg-white text-[17px] font-bold text-black">
          {button}
        </ProStartLink>
        <p className="mt-1.5 text-center text-[12px] text-white/70">{line}</p>
      </div>
    </div>
  );
}
