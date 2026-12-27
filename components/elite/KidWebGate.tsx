import { KID_WEB_LINE, KID_WEB_TITLE } from "@/lib/elite/kid-mode";

// KID MODE (116, lib/elite/kid-mode.ts) on the website: a kid account
// trains in the iPhone app, where the clock, the drill bank and the
// courses are. The website's free pages are the feed, friends and clubs, so
// a kid account is shown this instead of any of them. Changing the
// password and deleting the account are always one tap away.
export function KidWebGate({ appLink, signOut }: { appLink: string | null; signOut: () => Promise<void> }) {
  return (
    <div className="mx-auto flex min-h-[100svh] w-full max-w-md flex-col bg-black px-[22px] pb-[calc(32px+env(safe-area-inset-bottom))] pt-[calc(96px+env(safe-area-inset-top))] text-bone">
      <h1 className="font-display text-[46px] font-black uppercase leading-[0.9]">{KID_WEB_TITLE}</h1>
      <p className="mt-3 text-[15.5px] leading-[1.4] text-white/70">{KID_WEB_LINE}</p>
      <div className="mt-auto space-y-3">
        {appLink && (
          <a
            href={appLink}
            className="flex min-h-[58px] w-full items-center justify-center rounded-[18px] bg-bone px-6 font-display text-[23px] font-black uppercase text-black"
          >
            Get the app
          </a>
        )}
        <a href="/account/password" className="flex min-h-[48px] items-center justify-center text-[15px] text-white/70">
          Change password
        </a>
        <a href="/account/delete" className="flex min-h-[48px] items-center justify-center text-[15px] text-white/70">
          Delete the account
        </a>
        <form action={signOut}>
          <button type="submit" className="flex min-h-[48px] w-full items-center justify-center text-[15px] text-white/70">
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
