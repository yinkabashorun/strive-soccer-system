"use client";

import { useState, useTransition } from "react";
import { addCodeToAccount, createAffiliate, setAffiliateActive } from "@/lib/elite/affiliate-actions";
import {
  AFFILIATE_COMMISSION_CENTS,
  AFFILIATE_DISCOUNT_PERCENT,
  AFFILIATE_KINDS,
  AFFILIATE_KIND_LABEL,
  dollars,
  type AffiliateRowView,
} from "@/lib/elite/affiliate";

const field =
  "rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[16px] text-bone focus:border-accent/40 focus:outline-none";
const label = "block text-[12px] font-semibold uppercase tracking-[0.12em] text-white/50";

// The coach's controls for the affiliate program (lib/elite/affiliate.ts):
// add an affiliate, switch one off, put a code on an account by hand.
export function AffiliatesAdmin({ rows }: { rows: AffiliateRowView[] }) {
  return (
    <div>
      <AddAffiliate />
      <div className="elite-card mt-4 overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-[12px] uppercase tracking-[0.1em] text-white/50">
            <tr>
              <th className="px-4 py-3">Affiliate</th>
              <th className="px-4 py-3">Link</th>
              <th className="px-4 py-3 text-right">Players</th>
              <th className="px-4 py-3 text-right">Paying now</th>
              <th className="px-4 py-3 text-right">Paid months</th>
              <th className="px-4 py-3 text-right">Owed</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-white/60">
                  No affiliates yet. Add the first one above.
                </td>
              </tr>
            ) : (
              rows.map((r) => <Row key={r.code} r={r} />)
            )}
          </tbody>
        </table>
      </div>
      <AddToAccount />
    </div>
  );
}

function Row({ r }: { r: AffiliateRowView }) {
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  return (
    <tr className={`border-t border-white/8 ${r.active ? "" : "opacity-50"}`}>
      <td className="px-4 py-3">
        <div className="font-semibold text-bone">{r.name}</div>
        <div className="text-white/55">
          {r.code} · {AFFILIATE_KIND_LABEL[r.kind]}
          {r.email ? ` · ${r.email}` : ""}
        </div>
      </td>
      <td className="px-4 py-3">
        <button
          type="button"
          className="tap text-accent hover:underline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(r.link);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              // the link is on the screen to read
            }
          }}
        >
          {copied ? "Copied" : r.link.replace(/^https:\/\//, "")}
        </button>
      </td>
      <td className="px-4 py-3 text-right">{r.players}</td>
      <td className="px-4 py-3 text-right">{r.paying}</td>
      <td className="px-4 py-3 text-right">{r.paidMonths}</td>
      <td className="px-4 py-3 text-right font-semibold text-bone">{dollars(r.owedCents)}</td>
      <td className="px-4 py-3 text-right">
        <button
          type="button"
          disabled={pending}
          className="tap text-white/70 hover:text-white"
          onClick={() => start(async () => void (await setAffiliateActive(r.code, !r.active)))}
        >
          {r.active ? "Switch off" : "Switch on"}
        </button>
      </td>
    </tr>
  );
}

function AddAffiliate() {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<string>("coach");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="elite-card mt-4 p-5">
      <div className="text-[15px] font-semibold text-bone">Add an affiliate</div>
      <div className="mt-0.5 text-sm text-white/60">
        Their players get {AFFILIATE_DISCOUNT_PERCENT}% off Strive Elite every month they stay. They earn{" "}
        {dollars(AFFILIATE_COMMISSION_CENTS)} for every month a player pays. Affiliates are 18 or older.
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <div>
          <label className={label} htmlFor="aff-code">Code</label>
          <input id="aff-code" className={`mt-1.5 block w-full uppercase ${field}`} autoCapitalize="characters" autoCorrect="off" placeholder="MIKE" value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
        <div>
          <label className={label} htmlFor="aff-name">Name players see</label>
          <input id="aff-name" className={`mt-1.5 block w-full ${field}`} placeholder="Coach Mike" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className={label} htmlFor="aff-kind">Who</label>
          <select id="aff-kind" className={`mt-1.5 block w-full ${field}`} value={kind} onChange={(e) => setKind(e.target.value)}>
            {AFFILIATE_KINDS.map((k) => (
              <option key={k} value={k}>
                {AFFILIATE_KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="aff-email">Email (optional)</label>
          <input id="aff-email" className={`mt-1.5 block w-full ${field}`} inputMode="email" autoCapitalize="none" autoCorrect="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
      </div>
      {error ? <div className="mt-3 text-sm text-red-400">{error}</div> : null}
      {note ? <div className="mt-3 text-sm text-white/70">{note}</div> : null}
      <button
        type="button"
        className="btn mt-4"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            setNote(null);
            setDone(false);
            const res = await createAffiliate({ code, name, kind, email });
            if (!res.ok) return setError(res.error);
            setDone(true);
            setNote(res.line ?? null);
            setCode("");
            setName("");
            setEmail("");
          })
        }
      >
        {pending ? "Adding" : done ? "Added" : "Add affiliate"}
      </button>
    </div>
  );
}

function AddToAccount() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [line, setLine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="elite-card mt-4 p-5">
      <div className="text-[15px] font-semibold text-bone">Add a code to an account</div>
      <div className="mt-0.5 text-sm text-white/60">
        For a player who used a code that didn&apos;t stick. Only before their first payment, and one code per account, ever.
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="acct-email">Player&apos;s email</label>
          <input id="acct-email" className={`mt-1.5 block w-full ${field}`} inputMode="email" autoCapitalize="none" autoCorrect="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className={label} htmlFor="acct-code">Code</label>
          <input id="acct-code" className={`mt-1.5 block w-full uppercase ${field}`} autoCapitalize="characters" autoCorrect="off" value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
      </div>
      {error ? <div className="mt-3 text-sm text-red-400">{error}</div> : null}
      {line ? <div className="mt-3 text-sm text-accent">{line}</div> : null}
      <button
        type="button"
        className="btn mt-4"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            setLine(null);
            const res = await addCodeToAccount(email, code);
            if (!res.ok) return setError(res.error);
            setLine(res.line ?? "Done.");
          })
        }
      >
        {pending ? "Adding" : "Add code"}
      </button>
    </div>
  );
}
