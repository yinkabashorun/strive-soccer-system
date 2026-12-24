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
  return (
    <div className="space-y-10">
      <header className="animate-fade-up">
        <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40">Zoom</div>
        <h1 className="mt-1 font-display text-3xl font-black sm:text-4xl">Calls</h1>
        <p className="mt-2 text-white/50">
          The Sunday live call, the weekly Film Room and the monthly check-ins. Announce a Film Room or a check-in day and every active member and parent
          gets a text, a push and a note in the app.
        </p>
      </header>
      <AlertPhoneCard initial={alertPhone} />
      <LiveCallAdmin calls={liveCalls} defaultDay={live.day} defaultTime={live.time} />
      <LiveStreamAdmin initial={liveStream} />
      <LiveReplaysAdmin initial={replays} />
      <LiveQuestionsAdmin initial={liveQuestions} />
      <FilmRoomAdmin rooms={rooms} defaultDay={film.day} defaultTime={film.time} />
      <CheckinDaysAdmin days={days} defaultDay={nyToday()} />
    </div>
  );
}
