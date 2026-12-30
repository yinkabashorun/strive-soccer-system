import { useMemo } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  APP_API,
  appCoursePath,
  appLiveQuestionPath,
  appLiveWatchPath,
  type AppBootstrap,
  type AppCourse,
  type AppCourseList,
  type AppDrillBank,
  type AppKidHome,
  type AppExtra,
  type AppFirstWeek,
  type AppInbox,
  type AppLive,
  type AppLiveQuestions,
  type AppLiveWatch,
  type AppLiveReplays,
  type AppNoticePrefs,
  type AppNoticePrefsSaved,
  type AppWeek,
  type AppYou,
} from "@shared/app-contract";
import type { QuizAnswers } from "@shared/quiz";
import { LIVE_POLL_MS } from "@shared/sunday-live";
import type { MyAnswers } from "@shared/my-answers";
import type { ProManage } from "@shared/pro-manage";
import type { FreeAnswers } from "@shared/free-intake";
import { useAuth } from "@/auth/session";
import { api } from "./client";
import { queryClient } from "./queryClient";
import { overlay } from "@/outbox-core";
import { tickDrill, useTicks } from "@/outbox";

export const keys = {
  me: ["me"] as const,
  week: ["week"] as const,
  you: ["you"] as const,
  extra: ["extra"] as const,
  drills: ["drills"] as const,
  answers: ["answers"] as const,
  // every Courses query starts with this, so one call refreshes them all
  courses: ["courses"] as const,
  inbox: ["inbox"] as const,
  noticePrefs: ["notice-prefs"] as const,
  proManage: ["pro-manage"] as const,
  live: ["live"] as const,
  liveQuestions: ["live-questions"] as const,
  liveWatch: ["live-watch"] as const,
  liveReplays: ["live-replays"] as const,
  kidHome: ["kid-home"] as const,
};

export function useMe() {
  const { signedIn } = useAuth();
  return useQuery({
    queryKey: keys.me,
    queryFn: () => api<AppBootstrap>(APP_API.me),
    // who this is and which screen they belong on is read on every open
    staleTime: 0,
    enabled: signedIn,
  });
}

export function useInApp(): boolean {
  const me = useMe();
  return me.data?.state.kind === "ok";
}

// KID MODE (116, lib/elite/kid-mode.ts): a player under 13 whose parent
// made the account. Every drill and every course is theirs, free.
export function useIsKid(): boolean {
  return useMe().data?.kid === true;
}

// The drill bank and the courses: a member's, and a kid account's.
export function useTrainingLibrary(): boolean {
  const me = useMe();
  return me.data?.state.kind === "ok" || me.data?.kid === true;
}

// A kid account's own Train, Week and You, in one read (app/api/app/free/kid).
export function useKidHome() {
  const kid = useIsKid();
  return useQuery({
    queryKey: keys.kidHome,
    queryFn: () => api<AppKidHome>(APP_API.freeKid),
    enabled: kid,
  });
}

// The week: the server's copy with the ticks this phone has not sent yet
// laid over it (src/outbox-core.ts), so a drill ticked with no signal stays
// ticked through a refresh and is never shown as undone.
export function useWeek() {
  const inApp = useInApp();
  const q = useQuery({
    queryKey: keys.week,
    queryFn: async () => (await api<{ week: AppWeek }>(APP_API.week)).week,
    enabled: inApp,
  });
  const ticks = useTicks();
  const data = useMemo(() => (q.data ? overlay(q.data, ticks) : q.data), [q.data, ticks]);
  return { ...q, data };
}

// The Sunday live call (107): this week's call for a member whose offer
// includes it, or null. Read again whenever Home or Train comes into view,
// so Join shows the moment the window opens.
export function useLive() {
  const inApp = useInApp();
  return useQuery({
    queryKey: keys.live,
    queryFn: async () => (await api<AppLive>(APP_API.live)).live,
    enabled: inApp,
    staleTime: 60_000,
  });
}

// QUESTIONS FOR THE LIVE CALL (108): this week's call's questions as this
// member sees them, most wanted first. Read again every 30 seconds while
// the screen is open, so votes and new questions come in during the call.
export function useLiveQuestions() {
  const inApp = useInApp();
  return useQuery({
    queryKey: keys.liveQuestions,
    queryFn: () => api<AppLiveQuestions>(APP_API.liveQuestions),
    enabled: inApp,
    refetchInterval: 30_000,
  });
}
type Answer = { ok: boolean; error?: string };
export const askLiveQuestion = (body: string) => api<Answer & { id?: string }>(APP_API.liveQuestions, { method: "POST", body: { body } });
export const voteLiveQuestion = (id: string, on: boolean) => api<Answer>(APP_API.liveQuestionVote, { method: "POST", body: { id, on } });
export const reportLiveQuestion = (id: string) => api<Answer>(APP_API.liveQuestionReport, { method: "POST", body: { id } });
export const deleteLiveQuestion = (id: string) => api<Answer>(appLiveQuestionPath(id), { method: "DELETE" });
// SUNDAY LIVE IN THE APP (109): the screen. Read every 5 seconds while the
// call is live (the question on the call now, who is watching, the fires),
// every 30 seconds otherwise.
// `callId` (110): a past show from the library, read once (a replay does not
// change while it plays).
export function useLiveWatch(callId?: string | null) {
  const inApp = useInApp();
  return useQuery({
    queryKey: callId ? [...keys.liveWatch, callId] : keys.liveWatch,
    queryFn: async () => (await api<AppLiveWatch>(appLiveWatchPath(callId))).view,
    enabled: inApp,
    retry: callId ? false : undefined,
    refetchInterval: callId ? false : (q) => (q.state.data?.mode === "live" ? LIVE_POLL_MS : 30_000),
  });
}
// PAST SHOWS (110): published replays, newest first.
export function useLiveReplays() {
  const inApp = useInApp();
  return useQuery({
    queryKey: keys.liveReplays,
    queryFn: async () => (await api<AppLiveReplays>(APP_API.liveReplays)).replays,
    enabled: inApp,
    staleTime: 60_000,
  });
}
// "Still watching", every 30 seconds while the screen is open.
export const sayStillWatching = () => api<Answer>(APP_API.liveWatch, { method: "POST", body: {} });
// The fire taps made since the last send.
export const sendFires = (n: number) => api<Answer>(APP_API.liveReact, { method: "POST", body: { n } });

// The list and the card's count change together.
export function refreshLiveQuestions(): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.liveQuestions }),
    queryClient.invalidateQueries({ queryKey: keys.live }),
  ]);
}

export function useYou() {
  const inApp = useInApp();
  return useQuery({
    queryKey: keys.you,
    queryFn: async () => (await api<{ you: AppYou }>(APP_API.you)).you,
    enabled: inApp,
  });
}

// The Courses library changes when a coach edits it, not while a player
// trains: it is drawn from the phone's copy and looked up again after five
// minutes, or at once on a pull.
const LIBRARY_STALE_MS = 5 * 60_000;

// The shelf. A member gets it open; any other signed-in account gets the
// same shelf locked (lib/elite/app-courses.ts). The two are kept apart on
// the phone, so an account that becomes a member never opens on its old
// locked shelf.
export function useCourses() {
  const { signedIn } = useAuth();
  const me = useMe();
  // a kid account gets the shelf open too (kid mode, 116)
  const member = me.data?.state.kind === "ok" || me.data?.kid === true;
  return useQuery({
    queryKey: [...keys.courses, member ? "open" : "locked"],
    queryFn: () => api<AppCourseList>(APP_API.courses),
    enabled: signedIn && Boolean(me.data),
    staleTime: LIBRARY_STALE_MS,
  });
}

// One course: a member's only (the server refuses anyone else, so nobody
// else asks). A course that is no longer in the library answers 404, which
// asking again does not change.
export function useCourse(slug: string | undefined) {
  const inApp = useTrainingLibrary();
  return useQuery({
    queryKey: [...keys.courses, "course", slug ?? ""],
    queryFn: async () => (await api<{ course: AppCourse }>(appCoursePath(slug ?? ""))).course,
    enabled: inApp && Boolean(slug),
    staleTime: LIBRARY_STALE_MS,
    retry: (count, error) => {
      const status = (error as { status?: number })?.status ?? 0;
      return status !== 401 && status !== 403 && status !== 404 && count < 2;
    },
  });
}

// The drill bank: every filmed drill, grouped by area (lib/elite/drill-bank.ts).
// Like the Courses library it changes when a coach edits the bank, so it is
// drawn from the phone's copy and looked up again after five minutes.
export function useDrillBank() {
  const inApp = useTrainingLibrary();
  return useQuery({
    queryKey: keys.drills,
    queryFn: () => api<AppDrillBank>(APP_API.bank),
    enabled: inApp,
    staleTime: LIBRARY_STALE_MS,
  });
}

// Your goals and answers (app/answers): every quiz answer, read fresh each
// time the screen opens, and one answer changed at a time.
export function useMyAnswers() {
  return useQuery({ queryKey: keys.answers, queryFn: () => api<MyAnswers>(APP_API.answers), staleTime: 0 });
}

export function useSaveAnswer() {
  return useMutation({
    mutationFn: (v: { step: string; answers: FreeAnswers }) => api<MyAnswers>(APP_API.answers, { method: "POST", body: v }),
    onSuccess: (data) => {
      queryClient.setQueryData(keys.answers, data);
      // what the rest of the app reads from the answers follows the change
      void queryClient.invalidateQueries({ queryKey: keys.me });
      void queryClient.invalidateQueries({ queryKey: keys.drills });
    },
  });
}

export function useExtra(enabled: boolean) {
  return useQuery({ queryKey: keys.extra, queryFn: () => api<AppExtra>(APP_API.extra), enabled, staleTime: 0 });
}

// A drill done (or undone): on screen at once, kept on the phone and sent
// until the server answers (src/outbox.ts). Never sent once and forgotten.
export function useToggleDrill() {
  return { mutate: (v: { id: string; completed: boolean; seconds?: number }) => tickDrill(v.id, v.completed, v.seconds) };
}

export function useAddExtra() {
  return useMutation({
    mutationFn: (v: { shelf: string } | { drillIds: string[] }) =>
      api<{ ok: boolean; session?: number | null; error?: string }>(APP_API.extra, { method: "POST", body: v }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.week }),
  });
}

export function useCheckin() {
  return useMutation({
    mutationFn: (v: { rating: number; energy: number; went_well: string; struggled: string; note: string }) =>
      api<{ ok: boolean }>(APP_API.checkin, { method: "POST", body: v }),
  });
}

export function useConsent() {
  return useMutation({
    mutationFn: (v: { guardian: boolean; terms: boolean; guardianName: string }) =>
      api<{ ok: boolean }>(APP_API.consent, { method: "POST", body: v }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.me }),
  });
}

export function useSubmitQuiz() {
  return useMutation({
    mutationFn: (answers: QuizAnswers) => api<{ ok: boolean }>(APP_API.onboarding, { method: "POST", body: { answers } }),
  });
}

export function buildFirstWeek(): Promise<AppFirstWeek> {
  return api<AppFirstWeek>(APP_API.firstWeek, { method: "POST", timeoutMs: 130_000 });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (v: { current: string; next: string }) => api<{ ok: boolean }>(APP_API.accountPassword, { method: "POST", body: v }),
  });
}

// Manage Strive Elite (pro-manage.ts): where the card payment stands, read
// from Stripe each time the screen opens; cancel it, or take the cancel back.
export function useProManage() {
  return useQuery({
    queryKey: keys.proManage,
    queryFn: () => api<{ manage: ProManage }>(APP_API.proManage),
    staleTime: 0,
  });
}

export function useChangePro() {
  return useMutation({
    mutationFn: (what: "cancel" | "resume") => api<{ ok: boolean; manage: ProManage | null }>(APP_API.proManage, { method: "POST", body: { do: what } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.proManage }),
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: (password: string) => api<{ ok: boolean }>(APP_API.accountDelete, { method: "POST", body: { password }, timeoutMs: 60_000 }),
  });
}

// The Inbox: the same notes as the website's bell (lib/elite/bell.ts).
// Read fresh each time it is opened.
export function useInbox() {
  const inApp = useInApp();
  return useQuery({
    queryKey: keys.inbox,
    queryFn: async () => (await api<AppInbox>(APP_API.notices)).notices,
    enabled: inApp,
    staleTime: 0,
  });
}

// Opening the Inbox is reading it: every note is marked read on the
// server and Home's gold dot goes. The rows already on screen keep their
// own dots until the Inbox is left, so the player can see which were new.
export function markInboxRead(): Promise<void> {
  return api<{ ok: boolean }>(APP_API.notices, { method: "POST" })
    .then(() => {
      queryClient.setQueryData<AppBootstrap>(keys.me, (me) => (me ? { ...me, unread: 0 } : me));
    })
    .catch(() => undefined);
}

// What this person may be told about, and when the one reminder comes
// (lib/elite/notice-prefs.ts): a member and a free account alike.
export function useNoticePrefs() {
  const { signedIn } = useAuth();
  return useQuery({
    queryKey: keys.noticePrefs,
    queryFn: async () => (await api<AppNoticePrefs>(APP_API.noticePrefs)).prefs,
    enabled: signedIn,
    staleTime: 0,
  });
}

type Prefs = AppNoticePrefs["prefs"];

// One tap, saved at once. The switch moves on screen first; a save that
// does not go through puts it back.
export function useSaveNoticePrefs() {
  return useMutation({
    mutationFn: (v: { topic: string; on: boolean } | { reminder: string }) =>
      api<AppNoticePrefsSaved>(APP_API.noticePrefs, { method: "POST", body: v }),
    onMutate: async (v) => {
      await queryClient.cancelQueries({ queryKey: keys.noticePrefs });
      const before = queryClient.getQueryData<Prefs>(keys.noticePrefs);
      if (before) {
        queryClient.setQueryData<Prefs>(
          keys.noticePrefs,
          "topic" in v
            ? { ...before, topics: before.topics.map((t) => (t.key === v.topic ? { ...t, on: v.on } : t)) }
            : before.reminder
              ? { ...before, reminder: { ...before.reminder, chosen: v.reminder as NonNullable<Prefs["reminder"]>["chosen"] } }
              : before
        );
      }
      return { before };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) queryClient.setQueryData(keys.noticePrefs, ctx.before);
    },
    onSuccess: (saved) => {
      if (saved.ok) queryClient.setQueryData(keys.noticePrefs, saved.prefs);
    },
  });
}
