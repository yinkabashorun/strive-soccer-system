import { AD_TEST, KPIS, kpiState, kpiValue, type KpiState, type Verdict } from "@/lib/elite/ad-kpis";
import { AD_URL_PARAMETERS } from "@/lib/elite/ad-visit";
import type { AdReport } from "@/lib/elite/ad-report";
import type { MetaAds } from "@/lib/elite/meta-insights";

const usd = (v: number | null) => (v === null ? "–" : `$${v.toFixed(2).replace(/\.00$/, "")}`);
const pct = (v: number | null) => (v === null ? "–" : `${(v * 100).toFixed(1)}%`);

const STATE: Record<KpiState, { word: string; cls: string }> = {
  good: { word: "On target", cls: "text-emerald-400" },
  ok: { word: "Inside the limit", cls: "text-amber-300" },
  bad: { word: "Off", cls: "text-red-400" },
  none: { word: "", cls: "text-white/40" },
};
const VERDICT: Record<Verdict, { word: string; cls: string }> = {
  scale: { word: "Scale", cls: "bg-emerald-500/15 text-emerald-300" },
  keep: { word: "Keep", cls: "bg-amber-400/15 text-amber-200" },
  kill: { word: "Kill", cls: "bg-red-500/15 text-red-300" },
  early: { word: "Too early", cls: "bg-white/[0.07] text-white/70" },
  unknown: { word: "No spend yet", cls: "bg-white/[0.07] text-white/70" },
};
const GROUPS = ["The ad", "The page", "The trial", "The money"] as const;

export function AdReportView({ report, meta }: { report: AdReport; meta: MetaAds["state"] }) {
  const { totals: t, loss } = report;
  return (
    <>
      {meta !== "on" && (
        <p role="status" className="elite-card mt-4 p-4 text-sm text-white/70">
          {meta === "off"
            ? "Ad spend is missing because Meta isn't connected to this page yet. Visits, trials and payments are counting."
            : "Meta didn't answer just now, so ad spend is missing. Reload in a minute."}
        </p>
      )}
      {loss?.stop ? (
        <p role="alert" className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-[15px] font-semibold text-red-200">
          Stop spending. You&apos;re {usd(loss.down)} down and your limit is ${AD_TEST.maxLoss}.
        </p>
      ) : report.pause ? (
        <p role="alert" className="mt-4 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-[15px] font-semibold text-amber-100">
          Pause here. {t.trials - t.trialsEnded} trials haven&apos;t been charged yet.
        </p>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Spent" value={usd(t.spend)} />
        <Stat label="Trials" value={String(t.trials)} note={`${usd(t.costPerTrial)} each`} />
        <Stat label="Paid" value={String(t.paid)} note={`of ${t.trialsEnded} ended`} />
        <Stat label="Cash back" value={usd(t.cash)} note={loss ? `${usd(loss.left)} left to risk` : "after card fees"} />
      </div>

      <h2 className="mt-8 font-display text-2xl font-black uppercase">Each ad</h2>
      {report.ads.length === 0 ? (
        <div className="elite-card mt-3 p-5 text-sm text-white/60">No visits from an ad yet.</div>
      ) : (
        <ul className="mt-3 grid gap-3">
          {report.ads.map((a) => (
            <li key={a.key} className="elite-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="break-words text-[16px] font-semibold text-bone">{a.name}</div>
                  <div className="mt-0.5 text-[13px] text-white/60">{a.why}</div>
                </div>
                <span className={`flex-none rounded-full px-3 py-1 text-[13px] font-semibold ${VERDICT[a.verdict].cls}`}>{VERDICT[a.verdict].word}</span>
              </div>
              <dl className="mt-3 grid grid-cols-4 gap-x-3 gap-y-3 sm:grid-cols-8">
                <Cell k="Spent" v={usd(a.spend)} />
                <Cell k="Click rate" v={pct(a.ctr)} />
                <Cell k="Visits" v={String(a.visits)} />
                <Cell k="Sign-ups" v={String(a.signups)} />
                <Cell k="Trials" v={String(a.trials)} />
                <Cell k="Per trial" v={usd(a.costPerTrial)} />
                <Cell k="Paid" v={String(a.paid)} />
                <Cell k="Cash" v={usd(a.cash)} />
              </dl>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[13px] text-white/60">
        Not from an ad: {report.other.visits} visits, {report.other.trials} trials, {report.other.paid} paid.
      </p>

      <h2 className="mt-8 font-display text-2xl font-black uppercase">Your numbers</h2>
      <p className="mt-1 text-[13px] text-white/60">
        All ads together. Limit means losing ${AD_TEST.maxLoss} at most on ${AD_TEST.budget.toLocaleString("en-US")}.
      </p>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {GROUPS.map((g) => (
          <section key={g} className="elite-card p-4">
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white/60">{g}</h3>
            <ul className="mt-1 divide-y divide-white/[0.07]">
              {KPIS.filter((k) => k.group === g).map((k) => {
                const v = report.kpis[k.key];
                const s = STATE[kpiState(k, v)];
                const sign = k.good === "low" ? "or less" : "or more";
                return (
                  <li key={k.key} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <div className="text-[15px] font-medium text-bone">{k.label}</div>
                      <div className="text-[13px] text-white/60">
                        Goal {kpiValue(k, k.goal)} {sign}
                        {k.limit !== k.goal ? `, limit ${kpiValue(k, k.limit)}` : ""}
                      </div>
                    </div>
                    <div className="flex-none text-right">
                      <div className={`text-[16px] font-semibold ${s.cls}`}>{kpiValue(k, v)}</div>
                      {s.word ? <div className={`text-[12px] ${s.cls}`}>{s.word}</div> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <section className="elite-card mt-8 p-4">
        <h2 className="text-[16px] font-semibold text-bone">Setting up an ad in Meta</h2>
        <ol className="mt-2 list-decimal space-y-2 pl-5 text-[14px] text-white/70">
          <li>Put &ldquo;{AD_TEST.campaign}&rdquo; in the campaign name.</li>
          <li>Website address: https://thestriveapp.com/pro</li>
          <li>
            Paste this in the URL parameters box:
            <code className="mt-1 block select-all break-all rounded-lg bg-black/40 p-3 text-[13px] text-bone">{AD_URL_PARAMETERS}</code>
          </li>
          <li>Give every ad its own name.</li>
        </ol>
      </section>
    </>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="elite-card p-4">
      <div className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white/60">{label}</div>
      <div className="mt-1 font-display text-3xl font-black text-bone">{value}</div>
      {note ? <div className="mt-0.5 text-[13px] text-white/60">{note}</div> : null}
    </div>
  );
}
function Cell({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-[12px] text-white/60">{k}</dt>
      <dd className="text-[15px] font-semibold text-bone">{v}</dd>
    </div>
  );
}
