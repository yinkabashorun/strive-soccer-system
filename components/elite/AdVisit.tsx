"use client";

import { useEffect } from "react";

// Tells our own server this page was opened, with the ad's tags off the
// link (lib/elite/ad-visit.ts). Draws nothing and waits for nothing.
export function AdVisit({ step }: { step: "visit" | "signup" }) {
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const tags = Object.fromEntries(["utm_source", "utm_campaign", "utm_content", "ad_id"].map((k) => [k, q.get(k)]));
    fetch("/api/pro/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step, tags }),
      keepalive: true,
    }).catch(() => undefined);
  }, [step]);
  return null;
}
