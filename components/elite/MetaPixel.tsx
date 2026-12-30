"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { pixelAllowed } from "@/lib/elite/app-links";
import { isNativeApp } from "@/lib/elite/native";

// Meta Pixel for the ad landing page only (/demo). Fires PageView on load
// and a Lead event when the embedded GHL survey reports a submission.
// Deliberately NOT on the app itself: members (minors) training in the
// app are not an ad audience, and the privacy policy doesn't cover it.
declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

//
// `strict` (the Strive Elite page, Dec 30 2026): the pixel is told NOT to
// read the page by itself (autoConfig off, so no form fields and no button
// text) and not to follow page changes, and Stripe's session id is taken
// off the address before the script loads. `event` is one event sent once
// per browser after PageView.
export function MetaPixel({ id, strict = false, event }: { id: string; strict?: boolean; event?: "StartTrial" }) {
  // The pixel never loads inside the App Store app (the listing says the
  // app does no tracking). The /demo page already sends the app away and
  // leaves this component out for the app's user agent; this is the last
  // guard, decided in the browser itself before any script is added.
  // null = not known yet (first paint), so nothing loads until it is.
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (strict && url.searchParams.has("session_id")) {
      url.searchParams.delete("session_id");
      window.history.replaceState(window.history.state, "", url.toString());
    }
    setAllowed(pixelAllowed(navigator.userAgent) && !isNativeApp());
  }, [strict]);

  useEffect(() => {
    if (!id || !allowed) return;
    // GHL's embed posts messages from the survey iframe. The exact event
    // names vary by widget version, so match broadly on "submit" coming
    // from a leadconnector origin. Best-effort: a miss just means the
    // Lead fires on the confirmation page instead.
    const onMessage = (e: MessageEvent) => {
      const origin = String(e.origin || "");
      if (!/leadconnectorhq|msgsndr|gohighlevel/i.test(origin)) return;
      let text = "";
      try {
        text = typeof e.data === "string" ? e.data : JSON.stringify(e.data ?? "");
      } catch {
        text = "";
      }
      if (/submit/i.test(text) && window.fbq) {
        window.fbq("track", "Lead");
        window.removeEventListener("message", onMessage);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [id, allowed]);

  if (!id || allowed === false) return null;
  return (
    <>
      {allowed && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');${strict ? `fbq('set','autoConfig',false,'${id}');fbq.disablePushState=true;` : ""}fbq('init','${id}');fbq('track','PageView');${event ? `try{if(!localStorage.getItem('sent-${event}')){fbq('track','${event}',{value:0,currency:'USD'});localStorage.setItem('sent-${event}','1')}}catch(e){fbq('track','${event}',{value:0,currency:'USD'})}` : ""}`}
        </Script>
      )}
      {/* not on strict pages: this image goes out before the address is
          cleaned, and was seen counting a second PageView (Dec 30 2026) */}
      {!strict && (
        <noscript>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            height="1"
            width="1"
            style={{ display: "none" }}
            alt=""
            src={`https://www.facebook.com/tr?id=${id}&ev=PageView&noscript=1`}
          />
        </noscript>
      )}
    </>
  );
}
