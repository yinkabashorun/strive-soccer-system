"use client";

import { useEffect } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { setFirstPassword } from "@/lib/elite/auth-actions";
import { FIRST_PASSWORD } from "@/lib/elite/pro-story";

// The first thing after the free days start: one box. Before the card it
// was one more reason to quit (Jan 2 2027, lib/elite/pro-story.ts).
export function FirstPassword({ onDone }: { onDone: () => void }) {
  const [state, action] = useFormState(setFirstPassword, {});
  useEffect(() => {
    if (state.ok) onDone();
  }, [state.ok, onDone]);
  return (
    <form action={action} noValidate className="flex min-h-[100svh] flex-col bg-white px-6 pb-12 pt-[calc(3rem+env(safe-area-inset-top))] text-[#111]" style={{ fontFamily: "var(--font-inter), system-ui, -apple-system, sans-serif" }}>
      <div className="mx-auto w-full max-w-md">
        <h1 className="text-[34px] font-semibold leading-[1.12] tracking-[-0.02em]">{FIRST_PASSWORD.title}</h1>
        <p className="mt-3 text-[17px] leading-relaxed text-[#4a4a4a]">{FIRST_PASSWORD.line}</p>
        <label className="mt-8 block">
          <span className="mb-2 block text-[14px] font-semibold">Password</span>
          <input name="password" type="password" autoComplete="new-password" placeholder="At least 8 characters" autoFocus className="h-14 w-full rounded-xl border border-[#ccc] bg-white px-4 text-[17px] text-[#111] placeholder:text-[#6b6b6b] focus:border-[#111] focus:outline-none" />
        </label>
        {state.error && (
          <p role="alert" className="mt-3 text-[15px] text-[#b00020]">
            {state.error}
          </p>
        )}
        <Save />
      </div>
    </form>
  );
}
function Save() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="mt-6 flex h-[54px] w-full items-center justify-center rounded-xl bg-[#111] text-[16px] font-semibold text-white disabled:opacity-60">
      {pending ? "Saving" : FIRST_PASSWORD.button}
    </button>
  );
}
