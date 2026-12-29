import { Wordmark } from "@/components/elite/Wordmark";
import { APP_STORE_SEARCH } from "@/lib/elite/start-page";

// The page a Strive Pro checkout started on the website comes back to
// (Dec 29 2026, Coach Yinka: "pay on the site then download it"). The
// membership is on; the player quiz and the first week happen in the app,
// so the one thing to do here is download it and sign in.
export function WebDone({
  state,
  trialDays,
  appLink,
}: {
  state: "trial" | "paid" | "confirming" | "on";
  trialDays: number;
  appLink: string | null;
}) {
  const head = state === "confirming" ? "Almost there." : "You're in.";
  const line =
    state === "trial"
      ? `Your ${trialDays} free days of Strive Pro have started.`
      : state === "confirming"
        ? "Your payment is being confirmed. Strive Pro turns on by itself in a minute."
        : "Your Strive Pro is on.";
  return (
    <div className="mx-auto flex min-h-[100svh] w-full max-w-md flex-col items-center justify-center px-6 py-12 text-center">
      <Wordmark href={null} size="lg" second="Soccer" />
      <h1 className="mt-8 font-display text-[44px] font-black uppercase leading-none">{head}</h1>
      <p className="mt-3 max-w-sm text-[16px] leading-relaxed text-white/75">{line}</p>

      <ol className="mt-8 w-full space-y-3 text-left">
        <Step n="1" title="Download Strive Soccer" body="Free on the App Store, iPhone." />
        <Step
          n="2"
          title="Sign in"
          body="Tap Sign in and use the email and password you just made."
        />
        <Step n="3" title="Answer the quiz" body="A few taps about the player's game. Their first week is built around the answers." />
      </ol>

      {appLink ? (
        <a href={appLink} className="tap mt-8 inline-block" aria-label="Download Strive Soccer on the App Store">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/appstore-badge.svg" alt="Download on the App Store" width={220} height={73} />
        </a>
      ) : null}
      <p className="mt-4 text-[13px] text-white/55">{APP_STORE_SEARCH}</p>
    </div>
  );
}

function Step({ n, title, body }: { n: string; title: string; body: string }) {
  return (
    <li className="flex gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
      <span className="font-display text-2xl font-black leading-none text-accent">{n}</span>
      <div>
        <div className="text-[16px] font-semibold text-bone">{title}</div>
        <p className="mt-0.5 text-[14px] leading-relaxed text-white/65">{body}</p>
      </div>
    </li>
  );
}
