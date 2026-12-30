import Link from "next/link";
import { redirect } from "next/navigation";
import { AdReportView } from "@/components/elite/AdReportView";
import { getAdReport } from "@/lib/elite/ad-report-server";
import { getViewer } from "@/lib/elite/session";

export const metadata = { title: "Ads · Strive Soccer" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const RANGES = [7, 14, 30, 60];

// The ad test (Coach Yinka, Dec 30 2026): his numbers (lib/elite/ad-kpis.ts)
// beside what is really happening, and one line per ad: keep it, scale it
// or kill it.
export default async function CoachAdsPage({ searchParams }: { searchParams?: { days?: string } }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/coach/ads");
  if (viewer.role === "player") redirect("/dashboard");
  const days = RANGES.includes(Number(searchParams?.days)) ? Number(searchParams?.days) : 14;
  const data = viewer.demo ? null : await getAdReport(days);

  return (
    <div>
      <h1 className="font-display text-4xl font-black uppercase tracking-tight">Ads</h1>
      <p className="mt-1 max-w-2xl text-sm text-white/60">Strive Elite, 3 days free. Every ad from the first click to the first payment.</p>
      <div className="mt-4 flex gap-2">
        {RANGES.map((d) => (
          <Link
            key={d}
            href={`/coach/ads?days=${d}`}
            className={`rounded-full px-4 py-2 text-[13px] font-semibold ${d === days ? "bg-bone text-black" : "bg-white/[0.06] text-white/70"}`}
          >
            {d} days
          </Link>
        ))}
      </div>
      {!data ? (
        <div className="elite-card mt-4 p-5 text-sm text-white/60">The example tour has no ads.</div>
      ) : !data.ready ? (
        <div className="elite-card mt-4 p-5 text-sm text-white/60">Ad tracking is not switched on in the database yet (migration 123).</div>
      ) : (
        <AdReportView report={data.report} meta={data.meta} />
      )}
    </div>
  );
}
