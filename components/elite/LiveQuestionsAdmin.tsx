"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { Check, EyeOff, Flag, MessageCircleQuestion } from "lucide-react";
import { hideQuestion, loadLiveQuestionsForCoach, markQuestionAsked } from "@/lib/elite/live-questions-actions";
import { LIVE_QUESTIONS_REFRESH_MS, voteWords, type CoachLiveQuestions } from "@/lib/elite/live-questions";

// The questions members sent for this week's live call (108), most wanted
// first, for Coach Yinka on his phone during the call. It reads the list
// again every 15 seconds. "Asked" marks a question asked on the call and
// tells its writer once (a second mark after taking it off sends nothing);
// "Hide" takes it off everyone's list but its writer's, who is not told.
// A question a member reported carries a Reported mark.
export function LiveQuestionsAdmin({ initial }: { initial: CoachLiveQuestions }) {
  const [data, setData] = useState(initial);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const next = await loadLiveQuestionsForCoach().catch(() => null);
    if (next) setData(next);
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") void reload();
    }, LIVE_QUESTIONS_REFRESH_MS);
    return () => clearInterval(t);
  }, [reload]);

  function act(id: string, work: () => Promise<{ ok: boolean }>) {
    setBusy(id);
    start(async () => {
      await work().catch(() => ({ ok: false }));
      await reload();
      setBusy(null);
    });
  }

  if (!data.callId) return null;
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-tight">
        <MessageCircleQuestion className="h-4 w-4 text-accent" /> {data.title}
      </h3>
      <p className="text-sm text-white/50">
        Most wanted first. Updates every 15 seconds. Tap Asked once you ask one on the call, and the member who sent it gets one
        notification. Hide takes a question off every member&apos;s list.
      </p>
      {data.questions.length === 0 && <p className="text-sm text-white/45">No questions yet.</p>}
      <ul className="space-y-2">
        {data.questions.map((q) => (
          <li key={q.id} className={`elite-card p-4 ${q.hidden ? "opacity-50" : ""}`}>
            <div className="flex flex-wrap items-center gap-2 text-xs text-white/50">
              <span className="font-semibold text-bone">{q.name}</span>
              <span>{voteWords(q.votes)}</span>
              {q.asked && <span className="text-accent">Asked</span>}
              {q.hidden && <span>Hidden</span>}
              {q.reports > 0 && (
                <span className="inline-flex items-center gap-1 text-red-300">
                  <Flag className="h-3 w-3" /> Reported{q.reports > 1 ? ` (${q.reports})` : ""}
                </span>
              )}
            </div>
            <p className="mt-2 text-[15px] text-bone">{q.body}</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={pending && busy === q.id}
                onClick={() => act(q.id, () => markQuestionAsked(q.id, !q.asked))}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold ${
                  q.asked ? "border border-accent/60 text-accent" : "border border-white/15 text-bone"
                }`}
              >
                <Check className="h-4 w-4" /> {q.asked ? "Asked" : "Mark asked"}
              </button>
              <button
                type="button"
                disabled={pending && busy === q.id}
                onClick={() => act(q.id, () => hideQuestion(q.id, !q.hidden))}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 px-4 text-sm font-semibold text-bone"
              >
                <EyeOff className="h-4 w-4" /> {q.hidden ? "Show" : "Hide"}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
