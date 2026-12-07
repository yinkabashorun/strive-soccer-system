"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startOrgOnWeb, startTeamOnWeb } from "@/lib/elite/official-teams-actions";
import { OFFICIAL_WORDS } from "@/lib/elite/official-teams";

// Start your club, and Start a team, on the website (103): the same rules
// as the app, one plain line each, one button each.
export function OfficialForms({ canStartOrg, canStartTeam }: { canStartOrg: boolean; canStartTeam: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState<"org" | "team" | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [age, setAge] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  function submit() {
    setError(null);
    setNote(null);
    start(async () => {
      const res = open === "org" ? await startOrgOnWeb(name) : await startTeamOnWeb(code, name, age);
      if (!res.ok) return setError(res.error);
      setNote(`${res.line ?? ""}${res.code ? ` Code ${res.code}.` : ""}`);
      setName("");
      setCode("");
      setAge("");
      router.refresh();
    });
  }

  const input = "h-12 w-full rounded-xl bg-[#141414] px-3 text-[16px]";
  return (
    <div className="mt-4 px-[18px]">
      <div className="flex gap-2">
        {canStartTeam ? (
          <button type="button" onClick={() => setOpen(open === "team" ? null : "team")} className="h-11 flex-1 rounded-xl border border-white/15 text-[14px] font-semibold">
            {OFFICIAL_WORDS.startTeam}
          </button>
        ) : null}
        {canStartOrg ? (
          <button type="button" onClick={() => setOpen(open === "org" ? null : "org")} className="h-11 flex-1 rounded-xl border border-white/15 text-[14px] font-semibold">
            {OFFICIAL_WORDS.startOrg}
          </button>
        ) : null}
      </div>
      {open ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <p className="text-[13px] text-white/60">{open === "org" ? OFFICIAL_WORDS.orgStartBody : OFFICIAL_WORDS.teamStartBody}</p>
          {open === "team" ? <input className={input} value={code} onChange={(e) => setCode(e.target.value)} placeholder={OFFICIAL_WORDS.orgCodeLabel} aria-label={OFFICIAL_WORDS.orgCodeLabel} /> : null}
          <input
            className={input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={open === "org" ? OFFICIAL_WORDS.orgNamePlaceholder : OFFICIAL_WORDS.teamNamePlaceholder}
            aria-label={open === "org" ? OFFICIAL_WORDS.orgNameLabel : OFFICIAL_WORDS.teamNameLabel}
          />
          {open === "team" ? <input className={input} value={age} onChange={(e) => setAge(e.target.value)} placeholder={OFFICIAL_WORDS.agePlaceholder} aria-label={OFFICIAL_WORDS.ageLabel} /> : null}
          <button type="submit" disabled={busy || !name.trim()} className="h-12 w-full rounded-xl bg-bone text-[15px] font-bold text-black disabled:opacity-50">
            {open === "org" ? OFFICIAL_WORDS.orgStartTitle : OFFICIAL_WORDS.teamStartTitle}
          </button>
        </form>
      ) : null}
      {note ? <p className="mt-2 text-[13.5px] text-white/80">{note}</p> : null}
      {error ? <p className="mt-2 text-[13.5px] text-red-400">{error}</p> : null}
    </div>
  );
}
