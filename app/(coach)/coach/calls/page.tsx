import { getCheckinDaysForCoach, getFilmRoomsForCoach } from "@/lib/elite/film-room-data";
import { defaultFilmRoom } from "@/lib/elite/film-room";
import { nyToday } from "@/lib/elite/time";
import { getViewer } from "@/lib/elite/session";
import { getAlertPhone } from "@/lib/elite/coach-alerts";
import { AlertPhoneCard } from "@/components/elite/AlertPhoneCard";
import { FilmRoomAdmin } from "@/components/elite/FilmRoomAdmin";
import { CheckinDaysAdmin } from "@/components/elite/CheckinDaysAdmin";
import { LiveCallAdmin } from "@/components/elite/LiveCallAdmin";
import { getLiveCallsForCoach } from "@/lib/elite/live-call-data";
import { defaultLiveCall } from "@/lib/elite/live-call";
import { LiveQuestionsAdmin } from "@/components/elite/LiveQuestionsAdmin";
import { questionsForCoach } from "@/lib/elite/live-questions-server";
import { LiveStreamAdmin } from "@/components/elite/LiveStreamAdmin";
import { liveStreamForCoach } from "@/lib/elite/sunday-live-server";
import { LiveReplaysAdmin } from "@/components/elite/LiveReplaysAdmin";
import { replaysForCoach } from "@/lib/elite/live-replays-server";

export const metadata = { title: "Calls · Strive Soccer" };

// The Zoom side (062, Coach Yinka Nov 5 2026; 107, Dec 22 2026): the
// Sunday live call for every paying member, the weekly Film Room with
// Coach Gary and the monthly 1:1 check-in calls. Dates and times are
// Virginia time.
export default async function CoachCallsPage() {
  const viewer = await getViewer();
  const [rooms, days, alertPhone, liveCalls, liveQuestions, liveStream, replays] = await Promise.all([
    getFilmRoomsForCoach(),
    getCheckinDaysForCoach(),
    viewer ? getAlertPhone(viewer.profile.id) : Promise.resolve(""),
    getLiveCallsForCoach(),
    questionsForCoach(),
    liveStreamForCoach().catch(() => ({ configured: false, missing: [], stream: null })),
    replaysForCoach().catch(() => []),
  ]);
  const film = defaultFilmRoom(nyToday());
  const live = defaultLiveCall(nyToday());
  const streaming = liveStream.stream?.status === "active";
  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <header className="animate-fade-up">
        <h1 className="font-display text-3xl font-black sm:text-4xl">Calls</h1>
        <p className="mt-1.5 text-white/50">Sunday Live for every Strive Elite member, 7 PM ET.</p>
      </header>

      <Section
        title="Sunday Live"
        badge={streaming ? <span className="rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-bold text-white">LIVE NOW</span> : null}
      >
        <LiveCallAdmin calls={liveCalls} defaultDay={live.day} defaultTime={live.time} />
      </Section>

      {liveQuestions.callId && (
        <Section title="Questions">
          <LiveQuestionsAdmin initial={liveQuestions} />
        </Section>
      )}

      <Section title="Replays">
        <LiveReplaysAdmin initial={replays} />
      </Section>

      <div className="space-y-3">
        <Fold title="Stream settings" hint="Server and stream key for StreamYard">
          <LiveStreamAdmin initial={liveStream} />
        </Fold>
        <Fold title="Your phone for alerts" hint="Texts when a player sends a clip">
          <AlertPhoneCard initial={alertPhone} />
        </Fold>
        <Fold title="Film Room and check-in calls" hint="Only for the lifetime coaching families">
          <div className="space-y-8">
            <FilmRoomAdmin rooms={rooms} defaultDay={film.day} defaultTime={film.time} />
            <CheckinDaysAdmin days={days} defaultDay={nyToday()} />
          </div>
        </Fold>
      </div>
    </div>
  );
}

function Section({ title, badge, children }: { title: string; badge?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="flex items-center gap-2.5 font-display text-xl font-bold">
        {title} {badge}
      </h2>
      {children}
    </section>
  );
}

function Fold({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <details className="group elite-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4">
        <div>
          <div className="font-semibold text-bone">{title}</div>
          <div className="text-xs text-white/45">{hint}</div>
        </div>
        <span className="text-white/40 transition group-open:rotate-180">⌄</span>
      </summary>
      <div className="border-t border-white/10 p-4">{children}</div>
    </details>
  );
}
