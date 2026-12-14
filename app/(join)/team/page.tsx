import type { Metadata } from "next";
import Link from "next/link";
import { orgBadgeForCode } from "@/lib/elite/official-teams-server";
import { OFFICIAL_LINK_LINE, OFFICIAL_LINK_STEPS } from "@/lib/elite/official-teams";
import { linkMetadata } from "@/lib/elite/link-preview";
import { cleanReferralCode, crestOf } from "@/lib/elite/tracker";
import { getAppVersion } from "@/lib/elite/tracker-server";

// A club's coach link (103): /team?org=CODE. What the director sends the
// club's coaches. The club's crest and name, the club code big in gold,
// three plain steps, and the App Store. Its preview is the same card
// (app/api/og/org). Never a player, never a drill still.
export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }: { searchParams?: { org?: string } }): Promise<Metadata> {
  const code = cleanReferralCode(searchParams?.org);
  const org = code ? await orgBadgeForCode(code).catch(() => null) : null;
  const title = org ? `${org.name} on Strive Soccer` : "Strive Soccer";
  return { ...linkMetadata({ title, description: OFFICIAL_LINK_LINE }, `/api/og/org${code ? `?code=${code}` : ""}`), robots: { index: false } };
}

export default async function CoachLinkPage({ searchParams }: { searchParams?: { org?: string } }) {
  const code = cleanReferralCode(searchParams?.org);
  const org = code ? await orgBadgeForCode(code).catch(() => null) : null;
  const app = (await getAppVersion().catch(() => null))?.link ?? null;
  if (!org) {
    return (
      <div className="mx-auto flex min-h-[100svh] w-full max-w-md flex-col justify-end px-6 pb-[calc(40px+env(safe-area-inset-bottom))]">
        <p className="text-[16px] leading-relaxed text-white/80">We couldn&apos;t find that club. Check the link with your club director.</p>
      </div>
    );
  }
  const c = crestOf({ id: org.id, name: org.name });
  return (
    <div className="mx-auto flex min-h-[100svh] w-full max-w-md flex-col px-6 pb-[calc(40px+env(safe-area-inset-bottom))] pt-14">
      <p className="text-center text-[12px] font-semibold uppercase tracking-[0.3em] text-accent">Strive Soccer</p>
      <div className="mx-auto mt-8 flex h-[132px] w-[132px] items-center justify-center rounded-full bg-gradient-to-br from-[#f0dca0] via-[#c8a858] to-[#8c6d2c]">
        {org.crest ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={org.crest} alt="" className="h-[124px] w-[124px] rounded-full object-cover" />
        ) : (
          <span
            className="flex h-[124px] w-[124px] items-center justify-center rounded-full font-display text-[46px] font-black"
            style={{ background: `linear-gradient(160deg, ${c.from}, ${c.to})`, color: c.ink }}
          >
            {c.letters}
          </span>
        )}
      </div>
      <h1 className="mt-6 text-center font-display text-[40px] font-black uppercase leading-[0.95]">{org.name}</h1>
      <p className="mt-3 text-center text-[15px] text-white/70">{OFFICIAL_LINK_LINE}</p>
      <div className="mt-7 rounded-[20px] border border-white/[0.08] bg-[#0e0e0e] py-5 text-center">
        <p className="text-[12.5px] text-white/60">Club code</p>
        <p className="mt-1 bg-gradient-to-br from-[#f0dca0] via-[#c8a858] to-[#8c6d2c] bg-clip-text font-display text-[46px] font-black tracking-[0.12em] text-transparent">{org.code}</p>
      </div>
      <ol className="mt-7 space-y-3">
        {OFFICIAL_LINK_STEPS.map((s, i) => (
          <li key={s} className="flex gap-3 text-[15px] text-white/85">
            <span className="font-display text-[18px] text-accent">{i + 1}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      {app ? (
        <a href={app} className="tap mt-8 flex h-[54px] items-center justify-center rounded-[18px] bg-bone font-display text-[21px] font-black uppercase text-black">
          Get the app
        </a>
      ) : (
        <Link href="/join" className="tap mt-8 flex h-[54px] items-center justify-center rounded-[18px] bg-bone font-display text-[21px] font-black uppercase text-black">
          Join free
        </Link>
      )}
    </div>
  );
}
