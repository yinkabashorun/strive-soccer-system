import { PartnerForm } from "./PartnerForm";
import { VslFilePlayer } from "./VslFilePlayer";
import { PARTNER_DM, PARTNER_EXAMPLES, PARTNER_VIDEO, PARTNER_WORDS as W, partnerApplyMailto, partnerEarnings } from "@/lib/elite/partners";

// THE PARTNERS PAGE (/partners), plain on purpose (Dec 3 2026, Coach Yinka:
// "the page looks WAYYYY TO AI, just make it easy to injest"). Every number is
// from lib/elite/partners.ts.
export function PartnersLanding() {
  return (
    <div className="mx-auto w-full max-w-md px-[22px] pb-[calc(40px+env(safe-area-inset-bottom))] pt-[calc(22px+env(safe-area-inset-top))]">
      <p className="font-display text-[15px] font-black tracking-[3px] text-bone">
        STRIVE <span className="text-accent">SOCCER</span>
      </p>

      {/* Coach Yinka's own video, at the top (Dec 3 2026: "just put this at the top of the page"). */}
      <div className="mt-6">
        <VslFilePlayer src={PARTNER_VIDEO} />
      </div>

      <h1 className="mt-10 font-display text-[40px] font-black uppercase leading-[1.05] text-bone">{W.title}</h1>
      <p className="mt-4 text-[17px] leading-[1.5] text-white/80">{W.body}</p>
      <p className="mt-2 text-[17px] leading-[1.5] text-white/80">{W.playerGets[0]}</p>

      <a
        href="#make"
        className="mt-7 flex h-[56px] w-full items-center justify-center rounded-[16px] bg-bone text-[18px] font-bold text-black"
      >
        {W.make}
      </a>

      <h2 className="mt-12 text-[14px] font-semibold uppercase tracking-[0.12em] text-white/60">{W.tableTitle}</h2>
      <table className="mt-2 w-full text-left text-[17px]">
        <tbody>
          {PARTNER_EXAMPLES.map((n) => (
            <tr key={n} className="border-b border-white/10">
              <td className="py-3 text-bone">{n} players</td>
              <td className="py-3 text-right font-semibold text-accent">{partnerEarnings(n).month} a month</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[14px] text-white/50">{W.calcNote}</p>

      <h2 className="mt-12 text-[14px] font-semibold uppercase tracking-[0.12em] text-white/60">How it works</h2>
      <ol className="mt-3 space-y-4">
        {W.steps.map((s, i) => (
          <li key={s.title} className="text-[17px] leading-[1.45]">
            <span className="font-semibold text-bone">
              {i + 1}. {s.title}.
            </span>{" "}
            <span className="text-white/70">{s.body}</span>
          </li>
        ))}
      </ol>

      <h2 className="mt-12 text-[14px] font-semibold uppercase tracking-[0.12em] text-white/60">The rules</h2>
      <ul className="mt-3 space-y-2">
        {W.rules.map((r) => (
          <li key={r} className="text-[16px] text-white/70">
            {r}
          </li>
        ))}
      </ul>

      <section id="make" className="mt-12 scroll-mt-6">
        <h2 className="font-display text-[30px] font-black uppercase text-bone">{W.formTitle}</h2>
        <PartnerForm />
      </section>

      <p className="mt-10 text-center text-[15px] text-white/60">
        <a href={PARTNER_DM} className="underline underline-offset-4">
          {W.questions}
        </a>{" "}
        <a href={partnerApplyMailto()} className="underline underline-offset-4">
          {W.email}
        </a>
      </p>
    </div>
  );
}
