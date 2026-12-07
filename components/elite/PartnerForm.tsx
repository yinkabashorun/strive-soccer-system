"use client";

import { useState } from "react";
import { partnerSignup } from "@/lib/elite/partner-actions";
import { PARTNER_WORDS as W, suggestCode } from "@/lib/elite/partners";

// The self-serve form on /partners: name, email, code, the agree box. On
// success: the code, the link and the bio line, each with Copy.
export function PartnerForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: string; link: string; bio: string } | null>(null);

  if (done) {
    return (
      <div className="mt-4">
        <p className="font-display text-[30px] font-black uppercase leading-tight text-bone">{W.doneTitle}</p>
        <CopyRow label={W.codeLabel} value={done.code} big />
        <CopyRow label={W.linkLabel} value={done.link.replace(/^https:\/\//, "")} />
        <CopyRow label={W.bioLabel} value={done.bio} />
        <p className="mt-5 text-[16px] leading-[1.45] text-white/70">{W.payoutLine}</p>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await partnerSignup({ name, email, code, adult }).catch(() => ({
      ok: false as const,
      error: "That didn't go through. Try again.",
    }));
    setBusy(false);
    if (r.ok) setDone(r);
    else setError(r.error);
  }

  const field = "mt-1.5 h-[52px] w-full rounded-[14px] border border-white/15 bg-white/[0.04] px-4 text-[16px] text-bone outline-none focus:border-accent";
  return (
    <form onSubmit={submit} className="mt-4 space-y-5">
      <label className="block">
        <span className="text-[15px] font-semibold text-bone">{W.nameLabel}</span>
        <input
          className={field}
          value={name}
          maxLength={60}
          autoComplete="name"
          onChange={(e) => {
            setName(e.target.value);
            if (!codeTouched) setCode(suggestCode(e.target.value));
          }}
        />
        <span className="mt-1 block text-[14px] text-white/55">{W.nameHint}</span>
      </label>
      <label className="block">
        <span className="text-[15px] font-semibold text-bone">{W.emailLabel}</span>
        <input className={field} type="email" value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="block">
        <span className="text-[15px] font-semibold text-bone">{W.codeLabel}</span>
        <input
          className={`${field} font-semibold uppercase tracking-[1px]`}
          value={code}
          maxLength={20}
          autoCapitalize="characters"
          onChange={(e) => {
            setCodeTouched(true);
            setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
          }}
        />
        <span className="mt-1 block text-[14px] text-white/55">{W.codeHint}</span>
      </label>
      <label className="flex min-h-[44px] items-start gap-3">
        <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="mt-1 h-5 w-5 accent-[#c8a858]" />
        <span className="text-[15px] leading-[1.45] text-white/80">{W.adult}</span>
      </label>
      {error ? <p className="rounded-[12px] border border-red-400/40 bg-red-500/10 px-4 py-3 text-[15px] text-red-200">{error}</p> : null}
      <button
        type="submit"
        disabled={busy}
        className="flex h-[56px] w-full items-center justify-center rounded-[16px] bg-bone text-[18px] font-bold text-black disabled:opacity-50"
      >
        {busy ? "Making your code..." : W.make}
      </button>
    </form>
  );
}

function CopyRow({ label, value, big }: { label: string; value: string; big?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-5">
      <p className="text-[14px] font-semibold uppercase tracking-[0.12em] text-white/60">{label}</p>
      <div className="mt-1.5 flex items-center gap-3 rounded-[14px] border border-white/15 bg-white/[0.04] px-4 py-3">
        <p className={`min-w-0 flex-1 break-words ${big ? "font-display text-[28px] font-black tracking-[1px] text-accent" : "text-[16px] text-bone"}`}>
          {value}
        </p>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(value).then(() => setCopied(true), () => setCopied(false));
          }}
          className="min-h-[44px] shrink-0 rounded-[10px] border border-white/20 px-3 text-[15px] font-semibold text-bone"
        >
          {copied ? W.copied : W.copy}
        </button>
      </div>
    </div>
  );
}
