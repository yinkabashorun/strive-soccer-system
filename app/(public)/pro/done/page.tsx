import type { Metadata } from "next";
import { headers } from "next/headers";
import { Wordmark } from "@/components/elite/Wordmark";
import { PRO_PARENT_PARAM, PRO_SESSION_PARAM, PRO_WEB_PARAM, TRIAL_DAYS } from "@/lib/elite/pro";
import { PARENT_DONE } from "@/lib/elite/parent-link";
import { confirmProSessionInfo } from "@/lib/elite/pro-server";
import { getAppVersion } from "@/lib/elite/tracker-server";
import { MetaPixel } from "@/components/elite/MetaPixel";
import { META_PIXEL_ID } from "@/lib/elite/ad-visit";
import { pixelAllowed } from "@/lib/elite/app-links";
import { WebDone } from "@/components/elite/ProWebDone";
import { rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/elite/supabase/server";
import { NEEDS_PASSWORD } from "@/lib/elite/pro-story";

export const metadata: Metadata = { title: "Strive Elite", robots: { index: false } };
export const dynamic = "force-dynamic";

// Where a Strive Elite checkout opened from inside the iPhone app comes back
// to (lib/elite/pro.ts PRO_APP_RETURN). From build 13 the checkout runs in
// Safari (a purchase outside the app, Nov 29 2026); builds 12 and before
// open it in a sheet over the app. Neither has a sign-in of its own, so
// this page needs none: it says what happened and to go back to the app,
// in words that are true for both.
//
// With a checkout session in the address it also asks Stripe about that
// session, and a paid Strive Elite checkout switches its own member on here
// (the same call the webhook makes), so the app finds the membership on
// the moment the sheet closes. The id is only a pointer: nobody is
// switched on unless Stripe says that session was paid, and only the
// member that session was opened for.
export default async function ProDonePage({
  searchParams,
}: {
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const raw = searchParams?.[PRO_SESSION_PARAM];
  const sessionId = typeof raw === "string" ? raw : "";
  // a parent paid from the link their player sent: there is no app to go back to
  const byParent = searchParams?.[PRO_PARENT_PARAM] === "1";
  const ip = headers().get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const info = sessionId && rateLimit(`pro-done:${ip}`, 20, 10 * 60_000) ? await confirmProSessionInfo(sessionId) : { paid: false, trial: false };
  const paid = info.paid;

  // Started on the website (Dec 29 2026): the membership is on, now the
  // app. The quiz and the first week happen in the app after signing in.
  if (searchParams?.[PRO_WEB_PARAM] === "1" && !byParent) {
    const app = await getAppVersion();
    // the short sign-up made no password: it is picked here, first
    const me = await createClient()?.auth.getUser().catch(() => null);
    const needsPassword = me?.data.user?.app_metadata?.[NEEDS_PASSWORD] === true;
    return (
      <>
        {/* Meta hears "a trial started" only here: a browser checkout that
            Stripe says went through (never a parent's link, never the app) */}
        {paid && info.trial && pixelAllowed(headers().get("user-agent")) && (
          <MetaPixel id={META_PIXEL_ID} strict event="StartTrial" />
        )}
        <WebDone
          state={paid ? (info.trial ? "trial" : "paid") : sessionId ? "confirming" : "on"}
          trialDays={TRIAL_DAYS}
          appLink={app.link}
          needsPassword={needsPassword}
        />
      </>
    );
  }

  return (
    <div className="mx-auto flex min-h-[100svh] w-full max-w-md flex-col items-center justify-center px-6 text-center">
      <Wordmark href={null} size="lg" />
      <h1 className="mt-8 font-display text-[34px] font-black uppercase leading-none">
        {paid ? "You're in." : sessionId ? "Almost there." : "No charge was made."}
      </h1>
      <p className="mt-3 max-w-sm text-[15px] leading-relaxed text-white/70">
        {byParent
          ? paid
            ? PARENT_DONE.paid
            : sessionId
              ? PARENT_DONE.confirming
              : PARENT_DONE.nothing
          : paid
            ? "Your Strive Elite is on. Go back to the Strive Soccer app to start your week."
            : sessionId
              ? "Your payment is being confirmed. Go back to the Strive Soccer app. Strive Elite turns on by itself."
              : "Nothing was charged. Go back to the Strive Soccer app whenever you're ready."}
      </p>
    </div>
  );
}
