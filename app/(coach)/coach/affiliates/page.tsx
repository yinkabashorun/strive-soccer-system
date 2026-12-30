import { redirect } from "next/navigation";
import { AffiliatesAdmin } from "@/components/elite/AffiliatesAdmin";
import { FirstPromoterInvites } from "@/components/elite/FirstPromoterInvites";
import { getAffiliatesOverview } from "@/lib/elite/affiliate-coach";
import { getViewer } from "@/lib/elite/session";
import { AFFILIATE_COMMISSION_CENTS, AFFILIATE_DISCOUNT_PERCENT, dollars } from "@/lib/elite/affiliate";

export const metadata = { title: "Affiliates · Strive Soccer" };
export const dynamic = "force-dynamic";
// the FirstPromoter invite button walks every partner, one at a time
export const maxDuration = 300;

// The affiliate program, the coach's view (lib/elite/affiliate.ts): every
// affiliate with their link, how many players carry their code, how many
// pay now, the months paid and what that has earned them at a fixed $7.25
// a month. Until FirstPromoter is switched on this is the record to pay
// from; once it is on, FirstPromoter pays and this stays as the check.
export default async function CoachAffiliatesPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/coach/affiliates");
  if (viewer.role === "player") redirect("/dashboard");
  const data = viewer.demo ? null : await getAffiliatesOverview();

  return (
    <div>
      <h1 className="font-display text-4xl font-black uppercase tracking-tight">Affiliates</h1>
      <p className="mt-1 max-w-2xl text-sm text-white/60">
        Coaches, creators and parents share a code. Their players get {AFFILIATE_DISCOUNT_PERCENT}% off Strive Elite every
        month they stay, one code per account, never stacked. The affiliate earns {dollars(AFFILIATE_COMMISSION_CENTS)} for
        every month a player pays, and nothing on a month the player paid nothing.
      </p>
      {!data ? (
        <div className="elite-card mt-4 p-5 text-sm text-white/60">The example tour has no affiliates.</div>
      ) : !data.ready ? (
        <div className="elite-card mt-4 p-5 text-sm text-white/60">
          The affiliate program is not switched on in the database yet (migration 099).
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <Stat label="Players with a code" value={String(data.totals.players)} />
            <Stat label="Paying now" value={String(data.totals.paying)} />
            <Stat label="Paid months" value={String(data.totals.paidMonths)} />
            <Stat label="Earned by affiliates" value={dollars(data.totals.owedCents)} />
          </div>
          <div className="elite-card mt-4 p-4 text-sm text-white/70">
            {data.firstPromoter
              ? "FirstPromoter is on: it pays affiliates from your Stripe payments. This list is the check."
              : "FirstPromoter is off: nothing is paid out automatically. This list is the record of what each affiliate has earned."}
          </div>
          {data.firstPromoter && <FirstPromoterInvites />}
          <AffiliatesAdmin rows={data.rows} />
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="elite-card p-4">
      <div className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white/50">{label}</div>
      <div className="mt-1 font-display text-3xl font-black text-bone">{value}</div>
    </div>
  );
}
